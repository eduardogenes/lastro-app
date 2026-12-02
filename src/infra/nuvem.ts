// A nuvem: autenticação e leitura/escrita do estado no Supabase.
//
// Fala HTTP puro com a API REST. Não há SDK de propósito — a regra do projeto
// é não ter dependência de runtime, e o que o Supabase expõe já é REST comum:
// `/auth/v1` para entrar, `/rest/v1` para ler e gravar.
//
// A verdade continua sendo local. Este módulo é RÉPLICA: o app funciona
// inteiro sem rede, e sincronizar é uma coisa que acontece por cima, quando dá.
// Nada aqui pode fazer o app parar de gravar no aparelho.
//
// O endereço e a chave pública moram em `./supabase.ts`, que explica por que a
// chave pode ir no bundle.

import { DB } from './db';
import { ANON, BUCKET_APARELHOS, BUCKET_CORPO, URL_BASE } from './supabase';
import type { CatalogoBruto } from '../dominio/catalogo';

/**
 * A sessão é DO APARELHO: não entra no estado sincronizado, e por isso tem
 * chave própria.
 *
 * A chave já se chamou `treino-nuvem-v1`, de quando o produto se chamava
 * "Treino". Aqui NÃO cabe a fusão que a chave do histórico faz: não há o que
 * fundir entre dois pares de tokens, e o pior que uma escolha errada custa é
 * um login — o estado do aparelho continua sendo a verdade, e nada nesta
 * camada grava série. Então a regra é a mais simples que funciona: a chave
 * nova manda quando existe, a velha é promovida quando é a única, e some das
 * duas formas. A pergunta é "a velha existe?", nunca "já migrei?" — se o build
 * antigo rodar de novo entre duas aberturas, a migração roda de novo.
 *
 * O que não pode acontecer é deslogar em silêncio: renomear sem promover
 * apagaria a sessão sem dizer nada, e a lei 7 é persistência silenciosa, não
 * perda silenciosa.
 */
const CHAVE_SESSAO = 'lastro-nuvem-v1';
const CHAVE_SESSAO_LEGADO = 'treino-nuvem-v1';

export interface SessaoNuvem {
  token: string;
  refresh: string;
  /** instante em que o token expira */
  expira: number;
  uid: string;
  email: string;
}

/**
 * Por que resultado tipado em vez de exceção: o app precisa DISTINGUIR sem
 * rede de senha errada de conflito de versão. Só o primeiro é normal e
 * silencioso; os outros dois exigem coisas diferentes da tela.
 */
export type Falha = 'rede' | 'auth' | 'conflito' | 'servidor';
export type Resultado<T> = { ok: true; v: T } | { ok: false; erro: Falha; msg: string };

function falha(erro: Falha, msg: string): Resultado<never> { return { ok: false, erro: erro, msg: msg }; }

let sessao: SessaoNuvem | null = null;
let carregada = false;

async function leSessao(): Promise<SessaoNuvem | null> {
  if (carregada) return sessao;
  carregada = true;
  try {
    let r = await DB.get(CHAVE_SESSAO);
    const velho = await DB.get(CHAVE_SESSAO_LEGADO);
    if (velho && velho.value) {
      // Promove antes de apagar. Falhar no meio custa migrar de novo na
      // próxima abertura, nunca a sessão.
      if (!r || !r.value) { await DB.set(CHAVE_SESSAO, velho.value); r = velho; }
      await DB.delete(CHAVE_SESSAO_LEGADO);
    }
    if (r && r.value) sessao = JSON.parse(r.value);
  } catch (e) { sessao = null; }
  return sessao;
}

async function gravaSessao(s: SessaoNuvem | null): Promise<void> {
  sessao = s;
  carregada = true;
  if (s) await DB.set(CHAVE_SESSAO, JSON.stringify(s));
  // Sair apaga as duas: a velha pode ter sobrado de uma migração interrompida,
  // e sessão órfã com token vivo é pior do que uma chave a mais.
  else { await DB.delete(CHAVE_SESSAO); await DB.delete(CHAVE_SESSAO_LEGADO); }
}

function deTokens(j: Record<string, unknown>, emailPadrao: string): SessaoNuvem {
  const u = (j.user || {}) as { id?: string; email?: string };
  return {
    token: String(j.access_token || ''),
    refresh: String(j.refresh_token || ''),
    // 60 s de folga: token que expira no meio do voo vira 401 e um round-trip a mais
    expira: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 60000,
    uid: String(u.id || ''),
    email: String(u.email || emailPadrao)
  };
}

async function chama(caminho: string, init: RequestInit): Promise<Response> {
  const h = Object.assign({ apikey: ANON, 'Content-Type': 'application/json' }, init.headers || {});
  return fetch(URL_BASE + caminho, Object.assign({}, init, { headers: h }));
}

/** Renova o token quando está perto de vencer. Falhou renovar = sessão morreu. */
async function token(): Promise<Resultado<SessaoNuvem>> {
  const s = await leSessao();
  if (!s) return falha('auth', 'sem sessão');
  if (Date.now() < s.expira) return { ok: true, v: s };

  let r: Response;
  try {
    r = await chama('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', body: JSON.stringify({ refresh_token: s.refresh })
    });
  } catch (e) { return falha('rede', 'sem conexão'); }

  if (!r.ok) { await gravaSessao(null); return falha('auth', 'a sessão expirou, entre de novo'); }
  const novo = deTokens(await r.json(), s.email);
  await gravaSessao(novo);
  return { ok: true, v: novo };
}

/** Lê uma tabela inteira, de 1000 em 1000, conferindo o total. Falhou → null. */
const PAGINA = 1000;
async function todasAsLinhas(caminho: string, h: Record<string, string>): Promise<Record<string, unknown>[] | null> {
  const out: Record<string, unknown>[] = [];
  for (let de = 0; ; de += PAGINA) {
    const r = await chama(caminho + '&limit=' + PAGINA + '&offset=' + de, {
      method: 'GET', headers: Object.assign({ Prefer: 'count=exact' }, h)
    });
    if (!r.ok && r.status !== 206) return null;
    const pagina = await r.json() as Record<string, unknown>[];
    if (!Array.isArray(pagina)) return null;
    out.push(...pagina);
    // "0-999/1234": o total depois da barra
    const total = Number(String(r.headers.get('Content-Range') || '').split('/')[1]);
    if (isFinite(total) && out.length >= total) return out.length === total ? out : null;
    if (pagina.length < PAGINA) return isFinite(total) ? null : out;
  }
}

export interface AcessoDoAgente { papel: string; ferramenta: string; resumo: string; cliente: string | null; em: string }
export interface GrantDoAgente { client: { id: string; name?: string }; scopes?: string[]; granted_at?: string }
/** Um item da caixa da equipe (tabela `equipe`; formato em src/mcp/caixa.ts). */
export interface ItemDaEquipe { id: number; criado: string; de: string; para: string; tipo: string; conteudo: unknown; situacao: string; resposta: unknown; respondido: string | null }

export interface LinhaDoEstado {
  v: number;
  data: unknown;
}

/**
 * O bucket das fotos de aparelho.
 *
 * Elas atravessam a rede como DADO, não como asset: a cópia que a tela usa é a
 * do Cache Storage do aparelho, e sem rede tudo continua desenhando. Isto aqui
 * é só o que leva a foto de um aparelho para o outro.
 *
 * As do corpo vão para `BUCKET_CORPO`, separado deste e não uma pasta dentro
 * dele: são dois assuntos com sensibilidade diferente, e um bucket próprio é o
 * que permite apagar tudo de uma vez sem varrer nome de arquivo.
 */
const BUCKET = BUCKET_APARELHOS;

/**
 * O endereço de um objeto no Storage.
 *
 * O primeiro segmento é SEMPRE o uid — é sobre ele que a política RLS decide,
 * e é o que faz o nome do arquivo não precisar ser secreto.
 */
function endereco(uid: string, bucket: string, partes: string[]): string {
  return URL_BASE + '/storage/v1/object/' + bucket + '/' + encodeURIComponent(uid) + '/' +
         partes.map(encodeURIComponent).join('/');
}

/**
 * Os três verbos do Storage, parametrizados pelo bucket e pelo caminho.
 *
 * Existem separados das funções de foto de aparelho porque o corpo entrou
 * depois e precisava exatamente do mesmo tratamento de erro — 401 derruba a
 * sessão, 404 na leitura não é erro, rede é falha silenciosa. Duplicar isso
 * seria ter dois lugares para consertar quando o Supabase mudar um código.
 */
async function subir(bucket: string, partes: string[], blob: Blob): Promise<Resultado<true>> {
  const t = await token();
  if (!t.ok) return t;
  let r: Response;
  try {
    r = await fetch(endereco(t.v.uid, bucket, partes), {
      method: 'POST',
      headers: {
        apikey: ANON,
        Authorization: 'Bearer ' + t.v.token,
        'Content-Type': blob.type || 'image/webp',
        'x-upsert': 'true'
      },
      body: blob
    });
  } catch (e) { return falha('rede', 'sem conexão'); }
  if (r.status === 401) { await gravaSessao(null); return falha('auth', 'a sessão expirou, entre de novo'); }
  if (!r.ok) return falha('servidor', 'o servidor recusou a foto (' + r.status + ')');
  return { ok: true, v: true };
}

async function baixa(bucket: string, partes: string[]): Promise<Resultado<Blob | null>> {
  const t = await token();
  if (!t.ok) return t;
  let r: Response;
  try {
    r = await fetch(endereco(t.v.uid, bucket, partes), {
      method: 'GET', headers: { apikey: ANON, Authorization: 'Bearer ' + t.v.token }
    });
  } catch (e) { return falha('rede', 'sem conexão'); }
  if (r.status === 401) { await gravaSessao(null); return falha('auth', 'a sessão expirou, entre de novo'); }
  // 404 não é erro: é uma referência cuja foto ainda não subiu do outro lado
  if (r.status === 404) return { ok: true, v: null };
  if (!r.ok) return falha('servidor', 'não deu para buscar a foto (' + r.status + ')');
  return { ok: true, v: await r.blob() };
}

async function apaga(bucket: string, partes: string[]): Promise<Resultado<true>> {
  const t = await token();
  if (!t.ok) return t;
  let r: Response;
  try {
    r = await fetch(endereco(t.v.uid, bucket, partes), {
      method: 'DELETE', headers: { apikey: ANON, Authorization: 'Bearer ' + t.v.token }
    });
  } catch (e) { return falha('rede', 'sem conexão'); }
  // O que já não existe está apagado. Qualquer outra recusa NÃO é apagado: quem
  // chamou guarda o pedido e tenta de novo, em vez de dar a foto por apagada.
  if (!r.ok && r.status !== 404 && r.status !== 400) return falha('servidor', 'o servidor recusou apagar (' + r.status + ')');
  return { ok: true, v: true };
}

/**
 * GET (sem corpo) ou chamada de função (POST com corpo) com o token da pessoa.
 * 404 (tabela ou função ainda não criada) vira falha de servidor: quem chama
 * segue sem a academia, como antes.
 */
async function rpcOuGet<T = Record<string, unknown>[]>(caminho: string, corpo?: Record<string, unknown>): Promise<Resultado<T>> {
  const t = await token();
  if (!t.ok) return t;
  try {
    const r = await chama(caminho, corpo
      ? { method: 'POST', headers: { Authorization: 'Bearer ' + t.v.token }, body: JSON.stringify(corpo) }
      : { method: 'GET', headers: { Authorization: 'Bearer ' + t.v.token } });
    if (r.status === 401) return falha('auth', 'a sessão expirou, entre de novo');
    if (!r.ok) {
      const j = await r.json().catch(() => ({})) as { message?: string };
      return falha('servidor', (j && j.message) || ('indisponível (' + r.status + ')'));
    }
    const txt = await r.text();
    return { ok: true, v: (txt ? JSON.parse(txt) : null) as T };
  } catch (e) { return falha('rede', 'sem conexão'); }
}

export const NUVEM = {
  /**
   * O relatório da sonda de tela (`src/ui/sonda.js`). Vai como arquivo para a
   * pasta `diagnostico/` do dono no bucket dos aparelhos: não entra no estado,
   * não muda o formato de nada e não sincroniza entre aparelhos. É lido no
   * computador por `ferramentas/sonda/le.ts`.
   */
  async enviaDiagnostico(nome: string, texto: string): Promise<Resultado<true>> {
    return subir(BUCKET, ['diagnostico', nome], new Blob([texto], { type: 'application/json' }));
  },

  /** A sessão atual, ou null. Síncrono depois do primeiro `pronta()`. */
  sessao(): SessaoNuvem | null { return sessao; },

  /** Carrega a sessão do disco. Chamar uma vez no boot. */
  async pronta(): Promise<SessaoNuvem | null> { return leSessao(); },

  async entrar(email: string, senha: string): Promise<Resultado<SessaoNuvem>> {
    let r: Response;
    try {
      r = await chama('/auth/v1/token?grant_type=password', {
        method: 'POST', body: JSON.stringify({ email: email, password: senha })
      });
    } catch (e) { return falha('rede', 'sem conexão'); }

    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const m = String((j as { error_description?: string; msg?: string }).error_description ||
                       (j as { msg?: string }).msg || '');
      return falha('auth', /Invalid login/i.test(m) ? 'e-mail ou senha não conferem' : (m || 'não deu para entrar'));
    }
    const s = deTokens(await r.json(), email);
    await gravaSessao(s);
    return { ok: true, v: s };
  },

  async sair(): Promise<void> { await gravaSessao(null); },

  /**
   * O catálogo do sistema (docs/catalogo/00-desenho.md), só se a versão do
   * banco passar `vLocal`. `null` = nada mais novo. A tabela ainda não existir
   * (404) é falha de servidor, e quem chama ignora: o app segue com a semente.
   *
   * Paginado e em ordem de id: o PostgREST corta em 1000 linhas sem avisar, e
   * um catálogo cortado perderia ids (que a validação recusaria, mas o app
   * ficaria preso na semente). Cada página confere o total do Content-Range.
   */
  /**
   * Os agentes (Ajustes › Agentes, docs/mcp/00-desenho.md): o que leram desde
   * `desde` (tabela `acessos`), a chave "Pode ler" por papel (tabela `agentes`)
   * e os clientes OAuth que a pessoa permitiu (grants do Supabase). Sem as
   * tabelas (SQL ainda não aplicado), as leituras vêm vazias, não com erro.
   */
  async agentes(desde: string, limite = 200): Promise<Resultado<{ acessos: AcessoDoAgente[]; ligados: Record<string, boolean>; grants: GrantDoAgente[] }>> {
    const t = await token();
    if (!t.ok) return t;
    const h = { Authorization: 'Bearer ' + t.v.token };
    try {
      const [ra, rl, rg] = await Promise.all([
        chama('/rest/v1/acessos?select=papel,ferramenta,resumo,cliente,em&em=gte.' + encodeURIComponent(desde) + '&order=em.desc&limit=' + limite, { method: 'GET', headers: h }),
        chama('/rest/v1/agentes?select=papel,ligado', { method: 'GET', headers: h }),
        chama('/auth/v1/user/oauth/grants', { method: 'GET', headers: h })
      ]);
      if (ra.status === 401 || rg.status === 401) return falha('auth', 'a sessão expirou, entre de novo');
      const acessos = ra.ok ? await ra.json() as AcessoDoAgente[] : [];
      const ligados: Record<string, boolean> = {};
      if (rl.ok) (await rl.json() as { papel: string; ligado: boolean }[]).forEach(function (x) { ligados[x.papel] = x.ligado !== false; });
      const grants = rg.ok ? (await rg.json() as GrantDoAgente[]) : [];
      return { ok: true, v: { acessos: Array.isArray(acessos) ? acessos : [], ligados: ligados, grants: Array.isArray(grants) ? grants : [] } };
    } catch (e) { return falha('rede', 'sem conexão'); }
  },

  /** Liga ou desliga a leitura de um papel (upsert na tabela `agentes`). */
  async ligaAgente(papel: string, ligado: boolean): Promise<Resultado<true>> {
    const t = await token();
    if (!t.ok) return t;
    try {
      const r = await chama('/rest/v1/agentes?on_conflict=dono,papel', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + t.v.token, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ papel: papel, ligado: ligado, em: new Date().toISOString() })
      });
      if (r.status === 401) return falha('auth', 'a sessão expirou, entre de novo');
      if (!r.ok) return falha('servidor', 'não deu para guardar (' + r.status + ')');
      return { ok: true, v: true };
    } catch (e) { return falha('rede', 'sem conexão'); }
  },

  /**
   * As propostas dos agentes para a pessoa (tabela `equipe`, H2): a mais nova
   * primeiro. Sem a tabela (SQL ainda não aplicado), vem vazia, não com erro.
   */
  async caixa(limite = 30): Promise<Resultado<ItemDaEquipe[]>> {
    const t = await token();
    if (!t.ok) return t;
    try {
      const r = await chama('/rest/v1/equipe?select=id,criado,de,para,tipo,conteudo,situacao,resposta,respondido&tipo=eq.proposta&para=eq.dono&order=criado.desc&limit=' + limite,
        { method: 'GET', headers: { Authorization: 'Bearer ' + t.v.token } });
      if (r.status === 401) return falha('auth', 'a sessão expirou, entre de novo');
      if (r.status === 404) return { ok: true, v: [] };
      if (!r.ok) return falha('servidor', 'caixa indisponível (' + r.status + ')');
      const l = await r.json();
      return { ok: true, v: Array.isArray(l) ? l as ItemDaEquipe[] : [] };
    } catch (e) { return falha('rede', 'sem conexão'); }
  },

  /**
   * ACADEMIAS E MÁQUINAS (Fase E): a camada coletiva. Ler é direto nas tabelas;
   * gravar é só pelas funções do banco (`rpc`), que registram a edição. O
   * ponto de "perto de mim" vai na chamada e não é gravado.
   */
  async academiasPerto(lat: number, lng: number, raio = 5000): Promise<Resultado<Record<string, unknown>[]>> {
    return rpcOuGet('/rest/v1/rpc/academias_perto', { p_lat: lat, p_lng: lng, p_raio_m: raio });
  },
  async buscaAcademias(nome: string): Promise<Resultado<Record<string, unknown>[]>> {
    const q = String(nome || '').trim().replace(/[%*,()]/g, ' ').slice(0, 60);
    if (q.length < 2) return { ok: true, v: [] };
    return rpcOuGet('/rest/v1/academia?select=id,nome,bairro,cidade,lat,lng,situacao,nova,unida_em&nome=ilike.*' + encodeURIComponent(q) + '*&order=nome&limit=20');
  },
  async maquinasDa(academia: string): Promise<Resultado<Record<string, unknown>[]>> {
    return rpcOuGet('/rest/v1/maquina?select=*&academia=eq.' + encodeURIComponent(academia) + '&order=apelido');
  },
  async academiaCria(a: { nome: string; bairro?: string; cidade?: string; lat: number | null; lng: number | null }): Promise<Resultado<string>> {
    return rpcOuGet('/rest/v1/rpc/academia_cria', { p_nome: a.nome, p_bairro: a.bairro || '', p_cidade: a.cidade || '', p_lat: a.lat, p_lng: a.lng }) as Promise<Resultado<string>>;
  },
  async academiaEdita(id: string, campos: Record<string, unknown>): Promise<Resultado<unknown>> {
    return rpcOuGet('/rest/v1/rpc/academia_edita', { p_id: id, p_campos: campos });
  },
  async maquinaCria(academia: string, equipamento: string, apelido: string, campos: Record<string, unknown>): Promise<Resultado<string>> {
    return rpcOuGet('/rest/v1/rpc/maquina_cria', { p_academia: academia, p_equipamento: equipamento, p_apelido: apelido, p_campos: campos }) as Promise<Resultado<string>>;
  },
  async maquinaEdita(id: string, campos: Record<string, unknown>): Promise<Resultado<unknown>> {
    return rpcOuGet('/rest/v1/rpc/maquina_edita', { p_id: id, p_campos: campos });
  },
  async confirma(alvoTipo: 'academia' | 'maquina', alvo: string, tipo: 'confirma' | 'nao_vi' | 'errado', nota?: string): Promise<Resultado<unknown>> {
    return rpcOuGet('/rest/v1/rpc/confirma', { p_alvo_tipo: alvoTipo, p_alvo: alvo, p_tipo: tipo, p_nota: nota || '' });
  },

  /** Os registros do assistente ainda não aplicados (H5), o mais antigo primeiro. */
  async registrosAbertos(): Promise<Resultado<ItemDaEquipe[]>> {
    const t = await token();
    if (!t.ok) return t;
    try {
      const r = await chama('/rest/v1/equipe?select=id,criado,de,para,tipo,conteudo,situacao,resposta,respondido&tipo=eq.registro&situacao=eq.aberta&order=criado.asc&limit=50',
        { method: 'GET', headers: { Authorization: 'Bearer ' + t.v.token } });
      if (r.status === 401) return falha('auth', 'a sessão expirou, entre de novo');
      if (r.status === 404) return { ok: true, v: [] };
      if (!r.ok) return falha('servidor', 'caixa indisponível (' + r.status + ')');
      const l = await r.json();
      return { ok: true, v: Array.isArray(l) ? l as ItemDaEquipe[] : [] };
    } catch (e) { return falha('rede', 'sem conexão'); }
  },

  /**
   * Fecha um item SÓ se ele ainda estiver aberto, e diz se fechou. É a reserva
   * do registro: o aparelho que fecha é o que aplica, e dois aparelhos abertos
   * ao mesmo tempo não somam o mesmo copo duas vezes.
   */
  async fechaSeAberto(id: number, situacao: string, resposta: unknown): Promise<Resultado<boolean>> {
    const t = await token();
    if (!t.ok) return t;
    try {
      const r = await chama('/rest/v1/equipe?id=eq.' + encodeURIComponent(String(id)) + '&situacao=eq.aberta', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + t.v.token, Prefer: 'return=representation' },
        body: JSON.stringify({ situacao: situacao, resposta: resposta, respondido: new Date().toISOString() })
      });
      if (r.status === 401) return falha('auth', 'a sessão expirou, entre de novo');
      if (!r.ok) return falha('servidor', 'não deu para fechar (' + r.status + ')');
      const l = await r.json();
      return { ok: true, v: Array.isArray(l) && l.length > 0 };
    } catch (e) { return falha('rede', 'sem conexão'); }
  },

  /** Grava a resposta da pessoa a uma proposta: a situação, o que entrou e ficou de fora, o recado. */
  async respondeCaixa(id: number, situacao: string, resposta: unknown, em: string): Promise<Resultado<true>> {
    const t = await token();
    if (!t.ok) return t;
    try {
      const r = await chama('/rest/v1/equipe?id=eq.' + encodeURIComponent(String(id)), {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + t.v.token, Prefer: 'return=minimal' },
        body: JSON.stringify({ situacao: situacao, resposta: resposta, respondido: em })
      });
      if (r.status === 401) return falha('auth', 'a sessão expirou, entre de novo');
      if (!r.ok) return falha('servidor', 'não deu para responder (' + r.status + ')');
      return { ok: true, v: true };
    } catch (e) { return falha('rede', 'sem conexão'); }
  },

  /** Revoga a permissão de um cliente OAuth (o conector do Claude). Sem volta. */
  async revogaGrant(clienteId: string): Promise<Resultado<true>> {
    const t = await token();
    if (!t.ok) return t;
    try {
      const r = await chama('/auth/v1/user/oauth/grants?client_id=' + encodeURIComponent(clienteId), { method: 'DELETE', headers: { Authorization: 'Bearer ' + t.v.token } });
      if (r.status === 401) return falha('auth', 'a sessão expirou, entre de novo');
      if (!r.ok && r.status !== 404) return falha('servidor', 'não deu para desconectar (' + r.status + ')');
      return { ok: true, v: true };
    } catch (e) { return falha('rede', 'sem conexão'); }
  },

  async catalogo(vLocal: number): Promise<Resultado<CatalogoBruto | null>> {
    const t = await token();
    if (!t.ok) return t;
    const h = { Authorization: 'Bearer ' + t.v.token };
    try {
      const rv = await chama('/rest/v1/catalogo_versao?select=v&id=eq.1', { method: 'GET', headers: h });
      if (!rv.ok) return falha('servidor', 'catálogo indisponível (' + rv.status + ')');
      const lv = await rv.json() as { v?: unknown }[];
      const v = lv && lv[0] ? Number(lv[0].v) : NaN;
      if (!isFinite(v) || v <= vLocal) return { ok: true, v: null };
      const ex = await todasAsLinhas('/rest/v1/catalogo_exercicio?select=*&order=id', h);
      const redir = await todasAsLinhas('/rest/v1/catalogo_redirecionamento?select=de,para&order=de', h);
      if (!ex || !redir) return falha('servidor', 'catálogo indisponível');
      return { ok: true, v: { v: v, ex: ex, redir: redir as { de: string; para: string }[] } };
    } catch (e) { return falha('rede', 'sem conexão'); }
  },

  /**
   * Lê a linha do usuário. `null` no lugar da linha quer dizer que ela ainda
   * não existe — primeiro aparelho a sincronizar — e não que deu erro.
   */
  async puxa(): Promise<Resultado<LinhaDoEstado | null>> {
    const t = await token();
    if (!t.ok) return t;
    let r: Response;
    try {
      r = await chama('/rest/v1/estado?select=v,data&dono=eq.' + encodeURIComponent(t.v.uid), {
        method: 'GET', headers: { Authorization: 'Bearer ' + t.v.token }
      });
    } catch (e) { return falha('rede', 'sem conexão'); }
    if (r.status === 401) { await gravaSessao(null); return falha('auth', 'a sessão expirou, entre de novo'); }
    if (!r.ok) return falha('servidor', 'o servidor recusou a leitura (' + r.status + ')');
    const linhas = await r.json() as LinhaDoEstado[];
    return { ok: true, v: linhas && linhas.length ? linhas[0] : null };
  },

  /**
   * Grava. `deV` é a versão de que este aparelho partiu — `null` quando a linha
   * ainda não existe.
   *
   * O filtro `v=eq.<deV>` é a trava: se outro aparelho gravou nesse meio-tempo,
   * a versão mudou, nenhuma linha casa e a escrita não acontece. O app relê,
   * funde e tenta de novo. Sem isso, o último a escrever apagaria o primeiro.
   */
  /** Manda os bytes de uma foto de aparelho. `upsert` porque trocar a foto reescreve. */
  subirFoto(idEx: string, blob: Blob, ext: string): Promise<Resultado<true>> {
    return subir(BUCKET, [idEx + '.' + ext], blob);
  },

  baixaFoto(idEx: string, ext: string): Promise<Resultado<Blob | null>> {
    return baixa(BUCKET, [idEx + '.' + ext]);
  },

  /** Tira os bytes de lá. Sem isto o arquivo ficaria órfão no bucket. */
  apagaFoto(idEx: string, ext: string): Promise<Resultado<true>> {
    return apaga(BUCKET, [idEx + '.' + ext]);
  },

  // ---------- as fotos do corpo ----------
  // Uma pasta por sessão: 'uid/2026-09-01/frente-relaxado.webp'. Ver a sessão
  // inteira no painel do Supabase é o que torna possível conferir, um dia, se
  // um byte se perdeu — com tudo numa pasta só isso seria um grep.

  subirCorpo(d: string, pose: string, blob: Blob, ext: string): Promise<Resultado<true>> {
    return subir(BUCKET_CORPO, [d, pose + '.' + ext], blob);
  },

  baixaCorpo(d: string, pose: string, ext: string): Promise<Resultado<Blob | null>> {
    return baixa(BUCKET_CORPO, [d, pose + '.' + ext]);
  },

  apagaCorpo(d: string, pose: string, ext: string): Promise<Resultado<true>> {
    return apaga(BUCKET_CORPO, [d, pose + '.' + ext]);
  },

  async empurra(deV: number | null, data: unknown): Promise<Resultado<number>> {
    const t = await token();
    if (!t.ok) return t;

    const cabeca = {
      Authorization: 'Bearer ' + t.v.token,
      Prefer: 'return=representation'
    };
    let r: Response;
    try {
      r = deV == null
        ? await chama('/rest/v1/estado?select=v', {
            method: 'POST', headers: cabeca,
            body: JSON.stringify({ dono: t.v.uid, data: data })
          })
        : await chama('/rest/v1/estado?select=v&dono=eq.' + encodeURIComponent(t.v.uid) + '&v=eq.' + deV, {
            method: 'PATCH', headers: cabeca,
            body: JSON.stringify({ data: data })
          });
    } catch (e) { return falha('rede', 'sem conexão'); }

    if (r.status === 401) { await gravaSessao(null); return falha('auth', 'a sessão expirou, entre de novo'); }
    // linha já existe e tentamos criar: outro aparelho chegou primeiro
    if (r.status === 409) return falha('conflito', 'outro aparelho gravou antes');
    if (!r.ok) return falha('servidor', 'o servidor recusou a escrita (' + r.status + ')');

    const linhas = await r.json() as Array<{ v: number }>;
    // zero linhas com PATCH é exatamente a trava agindo: a versão não bateu
    if (!linhas || !linhas.length) return falha('conflito', 'outro aparelho gravou antes');
    return { ok: true, v: linhas[0].v };
  }
};
