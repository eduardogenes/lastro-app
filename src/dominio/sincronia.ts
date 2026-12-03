// A fusão de dois estados.
//
// Este módulo existe por causa de um modo de falha específico, e silencioso:
// você treina e registra no celular; chega em casa e abre o notebook, que ainda
// tem o estado de ontem; o notebook salva qualquer coisa e sobrescreve a nuvem.
// A sessão da academia some sem erro nenhum.
//
// Sincronizar documento inteiro com "o último a escrever vence" faz exatamente
// isso. Por isso a nuvem guarda o estado, mas quem decide o que fica é esta
// função — pura, sem rede e sem estado global, testável contra fixtures como
// as migrações ao lado.
//
// A regra vem da forma do dado, não de uma preferência:
//
//   Coleções com chave natural (séries, sessões, medidas, cardio) são unidas
//   pela chave. Nada se perde, porque os dois lados só acrescentam.
//
//   Documentos que se edita por cima (programa, plano de comida, cadência) não
//   têm fusão possível: vence, inteiro, o lado onde AQUELE documento foi
//   alterado por último. Cada documento leva o próprio carimbo (`carimbos`),
//   posto pelo app só quando ele muda de verdade. Antes valia o carimbo do
//   estado inteiro, e um copo de água marcado no aparelho desatualizado trazia
//   de volta o programa velho por cima da edição feita no outro.
//
//   Apagar precisa de LÁPIDE. Sem ela, unir por chave RESSUSCITA o que você
//   apagou no outro aparelho — o registro ainda existe lá, e a união o traz de
//   volta. A lápide diz "isto foi apagado em T", e vence qualquer cópia mais
//   antiga que T.

import type {
  Cardio, Corpo, Estado, EntradaProgLog, FotoRef, IdEx, Log, Marca, ModeloDeAula, PoseId,
  ItemDaLixeira, PedidoDeAvaliacao, PromoPendente, QualMarca, Sessao, SessaoFoto
} from './tipos';
import type { ComoFoiARefeicao, DiaComida, DiaComidaHist } from './nutricao/tipos';
import { chaveDeDescanso, chaveDeFalta, frequenciaDifere, uneFrequencia } from './frequencia';
import { MARCAS_DO_CORPO } from './corpo';
import { ALIMENTOS_BASE } from './nutricao/alimentos';
import { tamanhosDaMarca } from './nutricao/calculo';
import { chaveDaLixeira, vivaDesde } from './lixeira';
import { fundeProgramas, guardaVivoNaCopia, diasAbertos, mesmoPrograma, guardadoQueCasa, levaLetrasParaCopias } from './programas';
import type { Programas } from './programas';
import type { LeituraDeGordura } from './corpo';

/**
 * Limites por coleção. O app aplica os mesmos ao gravar, lendo daqui: eram duas
 * listas, e um número trocado numa delas cortava o histórico de um lado só.
 *
 * O peso tinha teto de 400 e o cardio de 200: pesando todo dia, as pesagens
 * mais antigas começavam a sair, sem aviso, depois de uns 13 meses. Os tetos
 * de hoje passam de dez anos de uso diário; o que limita o resto é o tamanho do
 * estado, que é regravado inteiro a cada série.
 */
export const TETO = { logs: 500, done: 3000, progLog: 300, body: 4000, cardio: 3000, protocolo: 200, aulas: 60, comida: 4000, promo: 60 };

/** Lápides mais velhas que isto são podadas: o que sumiu há meses já sumiu dos dois lados. */
export const LAPIDE_DIAS = 90;

// O carimbo de alteração não tem o mesmo nome em toda coleção, e não adianta
// fingir que tem: `u` já significa "exercício por tempo" em Log, e `m` já é o
// modal em Cardio. Em vez de uma forma comum torturada, cada coleção diz como
// se lê o carimbo dela — e a fusão só recebe a função.
const carimboM = (x: { m?: number }) => typeof x.m === 'number' ? x.m : 0;
const carimboAlt = (x: { alt?: number }) => typeof x.alt === 'number' ? x.alt : 0;

/** O que a fusão fez, para o app poder contar em vez de mudar o histórico em silêncio. */
export interface ResumoDaFusao {
  /** entradas de série que vieram do outro lado */
  series: number;
  sessoes: number;
  medidas: number;
  cardio: number;
  /** fotos de acompanhamento que vieram do outro lado */
  fotosCorpo: number;
  /**
   * ajustes de foto que só existem DESTE lado.
   *
   * Conta separado de `fotosCorpo` porque não é foto nova: é recorte que o
   * outro aparelho ainda não viu, e é o que obriga a empurrar depois de uma
   * fusão que, no resto, não trouxe nada.
   */
  ajustesCorpo: number;
  /** registros que uma lápide removeu */
  apagados: number;
  /**
   * marcas de refeição (e tamanhos de uma marca que os dois lados têm) que só
   * existem DESTE lado. Como `ajustesCorpo`: não é registro que veio, é o que
   * o outro lado ainda não tem, e obriga a empurrar — o tamanho recuperado
   * depois de um build antigo ter fundido o dia sem ele, por exemplo.
   */
  comidaDaqui: number;
  /** A conta ainda precisa receber uma resposta de frequência ou sua lápide. */
  frequenciaDaqui: boolean;
  /** de que lado vieram os documentos (programa, plano de comida, cadência) */
  documentos: 'local' | 'remoto' | 'iguais';
  /** true quando nada mudou de nenhum lado — o app não precisa nem salvar */
  identicos: boolean;
}

// ---------- chaves ----------
// A chave de lápide e a chave de fusão precisam ser a MESMA string, senão a
// lápide não alcança o registro que ela deveria matar. Por isso as duas saem
// daqui, e nunca de uma concatenação escrita à mão no meio do app.

/**
 * A identidade de uma série no histórico.
 *
 * Não é só o `sid`: o mesmo aparelho pode ser usado em duas posições do mesmo
 * treino, e aí são duas entradas na mesma sessão. Quem separa é a posição de
 * origem, que é o que `sl` guarda quando difere da chave.
 */
export function chaveDeLog(idEx: IdEx, l: Pick<Log, 'sid' | 'sl'>): string {
  return 'log:' + idEx + ':' + l.sid + ':' + (l.sl || idEx);
}
export function chaveDeSessao(m: Pick<Sessao, 'sid'>): string { return 'done:' + m.sid; }
/**
 * Uma medida do corpo. A chave é a grandeza mais o instante.
 *
 * `qual` é `QualMarca` e não `'peso' | 'cintura'`: as cinco chaves da
 * bioimpedância entraram na migração 9 → 10, e uma chave de fusão que não
 * alcançasse `bioGordura` faria a medida nova nunca morrer por lápide — o
 * outro aparelho a traria de volta depois de apagada.
 */
export function chaveDeMarca(qual: QualMarca, x: Pick<Marca, 't'>): string {
  return qual + ':' + x.t;
}
export function chaveDeCardio(c: Pick<Cardio, 't'>): string { return 'cardio:' + c.t; }
/** Um dia de comida do histórico. A chave é a data — duas não existem. */
export function chaveDeDiaComida(h: Pick<DiaComidaHist, 'd'>): string { return 'comida:' + h.d; }
/** Uma refeição marcada dentro de um dia. Desmarcar precisa de lápide própria. */
export function chaveDeRefeicaoFeita(dia: string, refId: string): string {
  return 'comida:' + dia + ':' + refId;
}

/**
 * Uma pergunta de programa que espera decisão. A chave é o `sid` da sessão.
 *
 * `sid` sozinho, e não `day + sid`: `sid` já é a identidade de uma sessão neste
 * módulo — `chaveDeSessao` usa só ele —, nasce no começo da sessão e nunca é
 * reatribuído. `day` é editável no meio do treino, e entrar na chave faria a
 * MESMA pergunta fundir como duas entradas se os dois aparelhos tivessem
 * registrado letras diferentes para a mesma sessão; ele responderia duas vezes.
 *
 * Entrada anterior ao plano 10 não tem `sid`, e a migração o preencheu com `t`.
 * O `|| p.t` aqui é o mesmo caminho, para o caso de um backup antigo chegar por
 * fora da migração.
 */
export function chaveDePromo(p: Pick<PromoPendente, 'sid' | 't'>): string {
  return 'promo:' + (typeof p.sid === 'number' ? p.sid : p.t);
}

/** O modelo de aula. A chave é o id, que nasce com ele e não muda ao renomear. */
export function chaveDeAula(a: Pick<ModeloDeAula, 'id'>): string { return 'aula:' + a.id; }
export { chaveDeDescanso } from './frequencia';
export function chaveDeLeitura(l: { d: string }): string { return 'gordura:' + l.d; }
/** O pedido de avaliação: o par com a pose. */
export function chaveDePedido(p: { pose: string; de: string; ate: string }): string { return 'avaliar:' + p.pose + ':' + p.de + ':' + p.ate; }
/** Os pedidos que a fusão guarda: os mais recentes bastam para os agentes. */
export const TETO_PEDIDOS = 40;
export function chaveDeFoto(idEx: IdEx): string { return 'foto:' + idEx; }

/**
 * A sessão de fotos do corpo. A chave é a DATA — é a chave natural do
 * protocolo, e duas sessões no mesmo dia não existem.
 */
export function chaveDeSessaoFoto(d: string): string { return 'corpo:' + d; }

/**
 * Uma foto dentro da sessão. Precisa de lápide PRÓPRIA: refazer uma pose apaga
 * a anterior, e sem esta chave o outro aparelho a traria de volta na fusão —
 * a sessão continuaria existindo, então a lápide da sessão não a alcançaria.
 */
export function chaveDeFotoDoCorpo(d: string, pose: PoseId): string { return 'corpo:' + d + ':' + pose; }

/**
 * Uma linha do diário do programa. A chave é o instante mais o dia.
 *
 * Estava escrita à mão dentro de `funde`, e é a única que estava: as outras
 * todas saem daqui justamente para a lápide e a fusão não poderem divergir.
 * `lapidesDoApagamento` precisa dela pelo mesmo motivo que as demais.
 */
export function chaveDeProgLog(x: Pick<EntradaProgLog, 't' | 'day'>): string {
  return 'prog:' + x.t + ':' + x.day;
}

// ---------- o apagamento em bloco ----------

/**
 * Toda chave de fusão que um estado OCUPA, coleção por coleção.
 *
 * Espelha `funde` linha por linha, guardas inclusive: chave que existe aqui e
 * não lá seria lápide que não mata nada, e chave que existe lá e não aqui é
 * registro que o apagamento não alcança. As duas formas de errar são silenciosas,
 * e é por isso que esta função não filtra "registro estranho" por conta própria
 * — se a fusão o une sob uma chave, é essa chave que a lápide precisa ter.
 */
function chavesDoEstado(S: Partial<Estado> | null | undefined): Record<string, 1> {
  const k: Record<string, 1> = {};
  if (!S) return k;
  const lista = function <T>(x: unknown): T[] { return Array.isArray(x) ? (x as T[]) : []; };

  const logs = (S.logs || {}) as Record<string, Log[]>;
  Object.keys(logs).forEach(function (idEx) {
    lista<Log>(logs[idEx]).forEach(function (l) { if (l) k[chaveDeLog(idEx, l)] = 1; });
  });
  lista<Sessao>(S.done).forEach(function (x) { if (x) k[chaveDeSessao(x)] = 1; });
  lista<Cardio>(S.cardio).forEach(function (x) { if (x) k[chaveDeCardio(x)] = 1; });
  lista<EntradaProgLog>(S.progLog).forEach(function (x) { if (x) k[chaveDeProgLog(x)] = 1; });
  lista<ModeloDeAula>(S.aulas).forEach(function (x) { if (x) k[chaveDeAula(x)] = 1; });
  lista<PromoPendente>(S.promoPendente).forEach(function (x) { if (x) k[chaveDePromo(x)] = 1; });
  lista<LeituraDeGordura>(S.gordura).forEach(function (x) { if (x) k[chaveDeLeitura(x)] = 1; });
  lista<PedidoDeAvaliacao>(S.paraAvaliar).forEach(function (x) { if (x) k[chaveDePedido(x)] = 1; });

  // o dia de comida e, DENTRO dele, cada refeição marcada: a fusão tem lápide
  // para as duas, e desmarcar uma refeição nunca foi apagar o dia
  lista<DiaComidaHist>(S.comidaHist).forEach(function (h) {
    if (!h || !h.d) return;
    k[chaveDeDiaComida(h)] = 1;
    Object.keys(h.done || {}).forEach(function (id) { k[chaveDeRefeicaoFeita(h.d, id)] = 1; });
  });

  // O dia ABERTO, só pelas MARCAS. Elas não estão em `comidaHist` — o dia só
  // fecha lá na virada da data — e a fusão as une pela mesma chave de refeição,
  // então sem isto a marca de hoje voltava do outro aparelho depois do
  // apagamento. Medido: voltava.
  //
  // Só as marcas, e não o dia: `S.dia` é DOCUMENTO, e o que não é coleção vem
  // do lado com `mtime` mais novo. A água é a exceção dentro da exceção — é
  // contador que fica com o MAIOR dos dois, por desenho, e por isso não há
  // lápide que a alcance.
  const aberto = S.dia as DiaComida | null | undefined;
  if (aberto && aberto.data) {
    Object.keys(aberto.done || {}).forEach(function (id) {
      k[chaveDeRefeicaoFeita(aberto.data, id)] = 1;
    });
  }

  MARCAS_DO_CORPO.forEach(function (qual) {
    lista<Marca>(S.body && S.body[qual]).forEach(function (x) {
      if (x) k[chaveDeMarca(qual, x)] = 1;
    });
  });

  Object.keys(S.falta || {}).forEach(d => { k[chaveDeFalta(d)] = 1; });
  Object.keys(S.descanso || {}).forEach(function (d) { k[chaveDeDescanso(d)] = 1; });
  // referência sem versão a fusão descarta dos DOIS lados, e por isso ela não
  // ressuscita: lápide para ela seria peso sem efeito
  const fotos = (S.fotos || {}) as Record<string, FotoRef>;
  Object.keys(fotos).forEach(function (id) {
    const f = fotos[id];
    if (f && typeof f.v === 'number') k[chaveDeFoto(id)] = 1;
  });

  lista<ItemDaLixeira>(S.lixeira).forEach(function (x) {
    if (x && x.ref && typeof x.ref.v === 'number') k[chaveDaLixeira(x)] = 1;
  });
  lista<SessaoFoto>(S.protocolo && S.protocolo.sessoes).forEach(function (s) {
    if (!s || !s.d) return;
    k[chaveDeSessaoFoto(s.d)] = 1;
    Object.keys(s.fotos || {}).forEach(function (pose) {
      const ref = s.fotos[pose];
      if (ref && typeof ref.v === 'number') k[chaveDeFotoDoCorpo(s.d, pose)] = 1;
    });
  });

  return k;
}

/**
 * As lápides de um apagamento em BLOCO.
 *
 * `wipe` não apaga registro por registro: ele monta um estado novo e esvazia as
 * coleções de uma vez. Guardar as lápides antigas não resolveria nada — elas
 * falam dos registros apagados ANTES —, e sem lápide nova a fusão lê o que
 * sobrou no outro aparelho como registro que este simplesmente não tem, e o traz
 * de volta. O aviso promete "isso não tem volta", e tinha.
 *
 * O conserto é fazer o apagamento em bloco virar o que a fusão já sabe ler:
 * **uma lápide por registro que saiu**, com a mesma chave natural que a fusão
 * usa para uni-lo. Daí a forma desta função ser um DIFERENÇA entre dois estados,
 * e não "lápide para tudo que havia": se amanhã o apagamento decidir preservar
 * uma coleção, ela deixa de aparecer no diff e nenhuma lápide a persegue. A
 * decisão de escopo fica num lugar só, que é o estado novo.
 *
 * **O alcance é o que ESTE aparelho conhecia**, e isso é deliberado. Registro
 * que só existe no outro lado não tem lápide e sobrevive; registro que o outro
 * lado editar DEPOIS do apagamento sobrevive também, pela regra que a fusão já
 * tem ("lápide só mata o que é mais velho que ela"). Apagar de menos se conserta
 * repetindo o gesto no outro aparelho; apagar de mais não se conserta.
 */
export function lapidesDoApagamento(
  antes: Partial<Estado> | null | undefined,
  depois: Partial<Estado> | null | undefined,
  agora: number
): Record<string, number> {
  const ficou = chavesDoEstado(depois);
  const saida: Record<string, number> = {};
  Object.keys(chavesDoEstado(antes)).forEach(function (k) {
    if (ficou[k]) return;
    const em = k.startsWith('falta:') ? antes?.falta?.[k.slice(6)]?.m :
      k.startsWith('descanso:') ? antes?.descanso?.[k.slice(9)] : 0;
    saida[k] = Math.max(agora, em || 0);
  });
  return saida;
}

// ---------- as peças ----------

/**
 * Une duas listas pela chave natural.
 *
 * Presente dos dois lados: vence o carimbo mais novo. Sem carimbo os dois — é
 * registro anterior à sincronização — os dois são a mesma coisa de qualquer
 * forma, e fica o local para a fusão ser estável ao repetir.
 *
 * `mortos` é consultado por último: lápide mais nova que o registro o remove.
 */
function uneLista<T>(
  local: T[], remoto: T[],
  chave: (x: T) => string, carimbo: (x: T) => number,
  mortos: Record<string, number>
): { itens: T[]; vindos: number; apagados: number } {
  const por: Record<string, T> = {};
  const daqui: Record<string, 1> = {};
  (Array.isArray(local) ? local : []).forEach(function (x) {
    const k = chave(x); por[k] = x; daqui[k] = 1;
  });
  let vindos = 0;
  (Array.isArray(remoto) ? remoto : []).forEach(function (x) {
    const k = chave(x);
    const meu = por[k];
    if (!meu) { por[k] = x; vindos++; return; }
    if (carimbo(x) > carimbo(meu)) por[k] = x;
  });

  let apagados = 0;
  const itens: T[] = [];
  Object.keys(por).forEach(function (k) {
    const morto = mortos[k];
    // a lápide só mata o que é mais velho que ela: registro editado DEPOIS de
    // apagado é ressurreição deliberada, e o app tem que respeitar
    if (morto != null && carimbo(por[k]) <= morto) {
      apagados++;
      if (!daqui[k]) vindos--;   // veio e morreu no mesmo passo: não contar
      return;
    }
    itens.push(por[k]);
  });
  return { itens: itens, vindos: Math.max(0, vindos), apagados: apagados };
}

/**
 * Une as sessões de fotos do corpo.
 *
 * Não dá para reusar `uneLista`: quando os dois lados têm a MESMA data, vencer
 * pelo carimbo descartaria as poses que só existem do outro lado. E esse caso é
 * real — a sessão é longa, e nada impede que quatro poses saiam num aparelho e
 * as outras cinco no outro depois de o primeiro ficar sem bateria.
 *
 * Então a data une a sessão, e DENTRO dela cada pose une pela própria versão,
 * exatamente como `S.fotos` já faz com a foto do aparelho.
 *
 * Com uma exceção, que é o AJUSTE. Recortar não gera bytes novos e por isso não
 * muda `v`: os dois lados continuam com a mesma foto. Sem desempate, o lado que
 * não foi recortado empataria e o recorte sumiria na volta. Quando `v` empata,
 * quem ganha é o ajuste mais recente.
 */
function uneSessoesDeFoto(
  local: SessaoFoto[], remoto: SessaoFoto[], mortos: Record<string, number>
): { itens: SessaoFoto[]; fotosVindas: number; ajustesDaqui: number; apagados: number } {
  const por: Record<string, SessaoFoto> = {};
  const fotosDaqui: Record<string, 1> = {};
  const ajusteRemoto: Record<string, number> = {};
  let apagados = 0;

  function carimbo(s: SessaoFoto): number { return typeof s.m === 'number' ? s.m : 0; }

  /** Quando o ajuste daquela foto mudou. Foto sem ajuste é o marco zero. */
  function carimboDoAjuste(f: FotoRef): number {
    return f && f.enq && typeof f.enq.m === 'number' ? f.enq.m : 0;
  }

  function absorve(lista: SessaoFoto[], daqui: boolean): void {
    (Array.isArray(lista) ? lista : []).forEach(function (s) {
      if (!s || !s.d) return;
      const meu = por[s.d];
      if (!meu) {
        // Campo a campo, de propósito: a sessão é remontada aqui, e campo de
        // sessão que não estiver nesta linha some na primeira sincronização.
        por[s.d] = { d: s.d, t: s.t, fotos: {}, obs: s.obs, m: s.m };
        if (Array.isArray(s.muda) && s.muda.length) por[s.d].muda = s.muda.slice();
      } else {
        // o instante é o da PRIMEIRA foto: o menor dos dois é o verdadeiro
        if (typeof s.t === 'number' && (typeof meu.t !== 'number' || s.t < meu.t)) meu.t = s.t;
        if (carimbo(s) > carimbo(meu)) {
          meu.obs = s.obs; meu.m = s.m;
          if (Array.isArray(s.muda) && s.muda.length) meu.muda = s.muda.slice(); else delete meu.muda;
        }
      }
      const alvo = por[s.d];
      // as quedas da câmera se somam dos dois lados (cada uma pelo instante)
      if (Array.isArray(s.quedas) && s.quedas.length) {
        const vistas: Record<number, 1> = {};
        alvo.quedas = (alvo.quedas || []).concat(s.quedas).filter(function (q) {
          if (!q || typeof q.em !== 'number' || vistas[q.em]) return false;
          vistas[q.em] = 1; return true;
        }).sort(function (a, b) { return a.em - b.em; }).slice(-10);
      }
      Object.keys(s.fotos || {}).forEach(function (pose) {
        const ref = s.fotos[pose];
        if (!ref || typeof ref.v !== 'number') return;
        const k = s.d + ':' + pose;
        if (daqui) fotosDaqui[k] = 1;
        else ajusteRemoto[k] = carimboDoAjuste(ref);
        const atual = alvo.fotos[pose];
        if (!atual || ref.v > atual.v) { alvo.fotos[pose] = ref; return; }
        // a mesma foto, restaurada da lixeira de um lado: a restauração vence
        if (ref.v === atual.v && (ref.r || 0) > (atual.r || 0)) { alvo.fotos[pose] = ref; return; }
        // mesma foto dos dois lados: desempata o ajuste
        if (ref.v === atual.v) {
          let fica = atual;
          if (carimboDoAjuste(ref) > carimboDoAjuste(atual)) fica = ref;
          // a revisão do "fora do padrão" anda sozinha, pelo carimbo dela
          const outra = fica === ref ? atual : ref;
          if ((outra.foraM || 0) > (fica.foraM || 0)) {
            const cap: NonNullable<FotoRef['cap']> = Object.assign({}, fica.cap || {}) as NonNullable<FotoRef['cap']>;
            if (outra.cap && Array.isArray(outra.cap.fora) && outra.cap.fora.length) cap.fora = outra.cap.fora.slice(); else delete cap.fora;
            fica = Object.assign({}, fica, { cap: cap, foraM: outra.foraM });
          }
          alvo.fotos[pose] = fica;
        }
      });
    });
  }

  absorve(local, true);
  absorve(remoto, false);

  let fotosVindas = 0;
  let ajustesDaqui = 0;
  const itens: SessaoFoto[] = [];
  Object.keys(por).forEach(function (d) {
    const s = por[d];
    const mortaSessao = mortos[chaveDeSessaoFoto(d)];
    if (mortaSessao != null && carimbo(s) <= mortaSessao) {
      apagados += Object.keys(s.fotos).length || 1;
      return;
    }
    Object.keys(s.fotos).forEach(function (pose) {
      const morta = mortos[chaveDeFotoDoCorpo(d, pose)];
      // `vivaDesde`: a foto restaurada da lixeira tem a versão antiga, e o
      // carimbo de restauração é o que a põe depois da lápide
      if (morta != null && vivaDesde(s.fotos[pose]) <= morta) { delete s.fotos[pose]; apagados++; return; }
      const k = d + ':' + pose;
      if (!fotosDaqui[k]) { fotosVindas++; return; }
      // a foto já era nossa, mas o ajuste que venceu é mais novo que o do outro
      // lado: ele está desatualizado e precisa receber a volta
      if (carimboDoAjuste(s.fotos[pose]) > (ajusteRemoto[k] || 0)) ajustesDaqui++;
    });
    // sessão que ficou sem foto nenhuma sai — ela nasce na primeira foto e não
    // tem por que sobreviver à última
    if (!Object.keys(s.fotos).length) return;
    itens.push(s);
  });

  itens.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  return { itens: itens, fotosVindas: fotosVindas, ajustesDaqui: ajustesDaqui, apagados: apagados };
}

/** Une dois mapas simples. Em conflito de chave, vence o lado mais recente. */
/**
 * Une os dias de comida CAMPO A CAMPO, e não como documento inteiro.
 *
 * O motivo é o mesmo que fez `uneSessoesDeFoto` existir: marcar o almoço no
 * iPhone e a água no iPad, no mesmo dia, com os dois offline. Vencedor-leva-
 * tudo por carimbo descartaria o dia INTEIRO de um dos lados — o bug de
 * sempre, só que na comida.
 *
 * Cada campo funde do jeito que a natureza dele pede:
 *
 * - `done` é PRESENÇA: união das duas chaves, com lápide para o desmarcado.
 *   É a mesma forma de `S.descanso`, e pelo mesmo motivo — união simples faria
 *   desmarcar num aparelho ser desfeito pelo outro.
 * - `como` é ATRIBUTO da marca, e viaja com ela: o lado cuja marca entrou traz
 *   o "fora do plano" ou o "não comi" junto, e a lápide que mata a marca mata o
 *   atributo também. Fundido à parte, ele descreveria uma marca que não existe.
 *   `tam` (o tamanho do "comi outra coisa") é atributo da mesma marca e anda
 *   do mesmo jeito.
 * - A lápide passa PRIMEIRO pelo que este lado tem, e só depois vem a união.
 *   Na ordem inversa, a marca refeita no outro aparelho depois de desfeita (o
 *   "Comi", "Desfazer", "Comi outra coisa") era recusada porque este lado ainda
 *   tinha a marca velha, e logo em seguida a marca velha morria pela lápide: a
 *   refeição ficava sem marca nenhuma até a próxima sincronia.
 * - Os dois lados com a mesma refeição marcada e viva: fica a DESTE lado, com o
 *   `como`, o `tam` e a porção dela. Corrigir uma marca é desmarcar e marcar de
 *   novo (no Hoje e no pôr em dia), e é a lápide que leva a correção ao outro
 *   aparelho: a marca velha morre lá, e a nova entra pela união. "Vale a marca
 *   mais nova" foi tentado e saiu (revisão de dado, 18/11/2026): o instante de
 *   uma marca nem sempre é uma afirmação sobre a refeição (a resposta do dia
 *   marca com a hora da resposta; o pôr em dia de um build antigo recarimba o
 *   dia inteiro), e a marca "como o plano" da resposta das 21h venceria o
 *   "outra coisa, bem mais" das 12h40 do outro aparelho. O limite que fica:
 *   duas marcas DIFERENTES da mesma refeição, feitas sem os aparelhos se verem,
 *   não convergem; cada aparelho fica com a sua, e nenhuma se perde.
 * - Com o mesmo instante é a mesma marca, e o tamanho que só um lado tem (o
 *   outro passou por um build que não o conhecia) vale para os dois.
 * - A porção de uma refeição marcada (`escala[id]`) é da marca que ficou
 *   quando a marca veio de um lado só, ou quando os dois lados têm marcas
 *   DIFERENTES: senão o "Comi metade" que veio do outro aparelho virava "tudo"
 *   sempre que este lado tivesse mexido em outra coisa do dia depois, e o
 *   tamanho de um lado se misturava com a porção do outro. Com a MESMA marca
 *   dos dois lados, a porção continua vindo do lado que mexeu por último
 *   (`setEscala` ajusta a porção de uma refeição já marcada). A porção de
 *   refeição que ficou sem marca sai: era da marca que a lápide levou.
 * - O que só este lado tem (o dia, a marca, o tamanho de uma marca dos dois)
 *   é contado em `soDaqui`, para a sincronia saber que precisa empurrar.
 * - `agua` é contador que só cresce ao longo do dia: fica o MAIOR. Carimbar um
 *   inteiro custaria mais que o risco, e subestimar um copo é ruído aceitável.
 * - `aguaNaoContada` é o único campo em que CONTAR vence: declarar que não
 *   contou e, no outro aparelho, ter contado são afirmações sobre o mesmo dia, e
 *   a segunda tem dado por trás. Então o fato cai quando a união dá copo.
 * - `escala`, `tot`, `pv` e o enquadramento do dia vêm do lado com carimbo mais
 *   novo. São decisões tomadas uma vez, e a corrida entre dois aparelhos no
 *   mesmo dia é rara — mas quando houver, o registro mais recente é a leitura
 *   mais provável de estar certa.
 */
export function uneDiasDeComida(
  local: DiaComidaHist[], remoto: DiaComidaHist[], mortos: Record<string, number>
): { itens: DiaComidaHist[]; vindos: number; apagados: number; soDaqui: number } {
  const por: Record<string, DiaComidaHist> = {};
  const daqui: Record<string, 1> = {};
  const vistosLa: Record<string, 1> = {};
  let vindos = 0, apagados = 0, soDaqui = 0;

  (Array.isArray(local) ? local : []).forEach(function (x) {
    if (x && x.d) { por[x.d] = JSON.parse(JSON.stringify(x)); daqui[x.d] = 1; }
  });

  (Array.isArray(remoto) ? remoto : []).forEach(function (x) {
    if (!x || !x.d) return;
    vistosLa[x.d] = 1;
    const meu = por[x.d];
    if (!meu) { por[x.d] = JSON.parse(JSON.stringify(x)); vindos++; return; }

    // o que ESTE lado tem passa primeiro pela lápide: a marca morta sai antes
    // da união, para a refeita do outro lado poder entrar no lugar dela
    if (!meu.done) meu.done = {};
    Object.keys(meu.done).forEach(function (id) {
      const morto = mortos[chaveDeRefeicaoFeita(x.d, id)];
      if (morto != null && meu.done[id] <= morto) {
        delete meu.done[id];
        if (meu.como) delete meu.como[id];
        if (meu.tam) delete meu.tam[id];
        apagados++;
      }
    });
    // done: união, respeitando a lápide de cada refeição. `como` e `tam`
    // acompanham a marca que entrou: são atributos dela, não registro próprio,
    // e vêm exatamente como estão do lado de lá (inclusive ausentes)
    const veioDeLa: Record<string, 1> = {};
    const vivasLa: Record<string, 1> = {};
    const mesmaMarca: Record<string, 1> = {};
    Object.keys(x.done || {}).forEach(function (id) {
      const quando = x.done[id];
      if (typeof quando !== 'number') return;
      const morto = mortos[chaveDeRefeicaoFeita(x.d, id)];
      if (morto != null && quando <= morto) return;
      vivasLa[id] = 1;
      if (meu.done[id] == null) {
        meu.done[id] = quando; vindos++; veioDeLa[id] = 1;
        const como = x.como && x.como[id];
        if (como) { if (!meu.como) meu.como = {}; meu.como[id] = como; }
        else if (meu.como) delete meu.como[id];
        const tam = x.tam && x.tam[id];
        if (tam) { if (!meu.tam) meu.tam = {}; meu.tam[id] = tam; }
        else if (meu.tam) delete meu.tam[id];
      } else if (quando === meu.done[id]) {
        mesmaMarca[id] = 1;
        // a mesma marca dos dois lados: o tamanho que só lá existe é a mesma
        // afirmação, desde que o "como" seja o mesmo
        const tam = x.tam && x.tam[id];
        const mesmoComo = ((x.como && x.como[id]) || null) === ((meu.como && meu.como[id]) || null);
        if (tam && mesmoComo && !(meu.tam && meu.tam[id])) { if (!meu.tam) meu.tam = {}; meu.tam[id] = tam; }
        // e o tamanho que só ESTE lado tem precisa subir
        if (!tam && mesmoComo && meu.tam && meu.tam[id]) soDaqui++;
      }
      // marcas diferentes da mesma refeição, feitas sem se ver: fica a deste lado
    });
    // a marca viva que só este lado tem também precisa subir
    Object.keys(meu.done).forEach(function (id) { if (!vivasLa[id]) soDaqui++; });
    // a porção de cada refeição marcada é da marca que ficou (ver acima)
    const escalaDeLa = Object.assign({}, x.escala || {});
    const escalaDaqui = Object.assign({}, meu.escala || {});

    if (typeof meu.aguaM === 'number' && typeof x.aguaM === 'number') {
      // Os dois lados carimbam a água: vale a conta que mudou por último,
      // inclusive a correção para menos, que o maior desfazia.
      if (x.aguaM > meu.aguaM) {
        meu.agua = x.agua || 0; meu.aguaM = x.aguaM;
        if (x.aguaNaoContada) meu.aguaNaoContada = 1; else delete meu.aguaNaoContada;
      }
    } else {
      meu.agua = Math.max(meu.agua || 0, x.agua || 0);
      // o fato "não contei" só sobrevive se NENHUM dos dois lados contou
      if (!x.aguaNaoContada || !meu.aguaNaoContada) delete meu.aguaNaoContada;
      if (meu.agua > 0) delete meu.aguaNaoContada;
      if (typeof x.aguaM === 'number' && !(typeof meu.aguaM === 'number' && meu.aguaM >= x.aguaM)) meu.aguaM = x.aguaM;
    }

    if (carimboM(x) > carimboM(meu)) {
      meu.escala = Object.assign({}, x.escala || {});
      meu.tot = x.tot; meu.pv = x.pv;
      meu.cadencia = x.cadencia; meu.alta = x.alta; meu.turno = x.turno; meu.aj = x.aj;
      // `aderencia` faltava nesta lista, e por isso o enquadramento do dia era o
      // do lado local sempre, mesmo quando o outro aparelho o tinha respondido
      // depois. É decisão tomada uma vez, como a cadência e o turno
      meu.aderencia = x.aderencia;
      // `pordia` anda junto da `aderencia`: os dois são a mesma resposta
      if (x.pordia) meu.pordia = 1; else delete meu.pordia;
      meu.m = x.m;
    }
    // a porção das refeições marcadas é a da marca que ficou, não a do dia mais
    // novo (com a mesma marca dos dois lados, vale o dia mais novo, acima)
    Object.keys(meu.done).forEach(function (id) {
      if (mesmaMarca[id]) return;
      const fonte = veioDeLa[id] ? escalaDeLa : escalaDaqui;
      if (fonte[id] != null) { if (!meu.escala) meu.escala = {}; meu.escala[id] = fonte[id]; }
      else if (meu.escala) delete meu.escala[id];
    });
    // e a porção de refeição que ficou sem marca sai: era da marca que a lápide
    // levou, e cairia na próxima ("outra coisa, bem mais" com "porção 50%")
    Object.keys(meu.escala || {}).forEach(function (id) { if (meu.done[id] == null) delete meu.escala[id]; });
  });

  const itens: DiaComidaHist[] = [];
  Object.keys(por).forEach(function (d) {
    const morto = mortos[chaveDeDiaComida({ d: d })];
    if (morto != null && carimboM(por[d]) <= morto) { apagados++; return; }
    // `como` sem marca não descreve nada: a invariante é que ele é atributo de
    // quem está em `done`, e deixá-lo solto viraria "fora do plano" numa
    // refeição que o dia não diz ter acontecido
    const h = por[d];
    if (h.como) {
      Object.keys(h.como).forEach(function (id) {
        if (h.done == null || h.done[id] == null) delete h.como![id];
      });
      if (!Object.keys(h.como).length) delete h.como;
    }
    // o dia que só este lado tem precisa subir
    if (daqui[d] && !vistosLa[d]) soDaqui++;
    // e o tamanho só fica onde ainda há marca `'fora'` (a guarda é uma só)
    const tam = tamanhosDaMarca(h);
    if (tam) h.tam = tam; else delete h.tam;
    itens.push(h);
  });
  itens.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  return { itens: itens, vindos: vindos, apagados: apagados, soDaqui: soDaqui };
}

/** A lápide de uma entrada do catálogo dele. */
export function chaveDeCatalogo(idEx: IdEx): string { return 'ex:' + idEx; }

/** A lápide de um apelido (chave do nome, `slugEx`). */
export function chaveDeApelido(nome: string): string { return 'apelido:' + nome; }

function uneCatalogo<T>(
  local: Record<string, T>, remoto: Record<string, T>,
  remotoManda: boolean, mortos: Record<string, number>, primeiraConta: boolean,
  chave: (k: string) => string = chaveDeCatalogo
): Record<string, T> {
  const saida: Record<string, T> = {};
  const carimbo = function (x: T | undefined) {
    const m = x ? (x as { m?: unknown }).m : undefined;
    return typeof m === 'number' ? m : 0;
  };
  const chaves: Record<string, 1> = {};
  Object.keys(local || {}).forEach(function (k) { chaves[k] = 1; });
  Object.keys(remoto || {}).forEach(function (k) { chaves[k] = 1; });
  Object.keys(chaves).forEach(function (k) {
    const a = (local || {})[k], b = (remoto || {})[k];
    let x = b || a;
    if (a && b && !primeiraConta) x = carimbo(b) > carimbo(a) ? b : carimbo(a) > carimbo(b) ? a : (remotoManda ? b : a);
    const morto = mortos[chave(k)];
    if (morto != null && carimbo(x) <= morto) return;
    saida[k] = x as T;
  });
  return saida;
}

function porTempo<T extends { t: number }>(a: T, b: T): number { return a.t - b.t; }

/** Une as lápides dos dois lados e poda o que já é história antiga. */
export function uneLapides(
  a: Record<string, number>, b: Record<string, number>, agora: number
): Record<string, number> {
  const corte = agora - LAPIDE_DIAS * 86400000;
  const saida: Record<string, number> = {};
  [a || {}, b || {}].forEach(function (m) {
    Object.keys(m).forEach(function (k) {
      const t = m[k];
      if (typeof t !== 'number' || t < corte) return;
      if (saida[k] == null || t > saida[k]) saida[k] = t;
    });
  });
  return saida;
}

// ---------- a fusão ----------

/**
 * Os documentos: o que se edita por cima e não tem fusão campo a campo. `poses`
 * é a ordem das fotos do corpo, que mora dentro de `protocolo`.
 */
export const DOCUMENTOS = [
  'prog', 'rot', 'progTreinador', 'comida', 'cadencia', 'compras',
  'ajuste', 'ajusteHist', 'perfManual',
  'sessao', 'draft', 'mods', 'deload', 'dia', 'poses',
  // O que aparece (dominio/modulos.ts): preferência da pessoa, editada à mão
  // e raramente, e decidida inteira de uma vez, como a cadência.
  'modulos',
  // O tipo de carga corrigido por exercício: um mapa pequeno, editado à mão e
  // raramente. Unido chave a chave, voltar ao padrão (que apaga a chave) era
  // desfeito pelo outro aparelho, que ainda a tinha.
  'carga',
  // Os programas (dominio/programas.ts): nome, períodos e a cópia dos que não
  // são o ativo. O build 13 não o conhece: ele o carrega junto do estado do
  // lado que vence, sem carimbo, e por isso a fusão daqui decide pelo carimbo
  // deste lado (o do 13 chega sem carimbo para ele).
  'programas',
  // A parte PESSOAL das academias (Fase E): a academia de hoje, as que ela
  // frequenta, a máquina escolhida por exercício em cada academia e os ajustes
  // dela em cada máquina. Pequeno, editado à mão, decidido inteiro. O build
  // anterior não o conhece e o carrega no clone do lado que vence.
  'academias'
] as const;
export type Documento = typeof DOCUMENTOS[number];
const TREINO = ['prog', 'progTreinador', 'rot'] as const;
// Os programas acompanham o programa ativo na primeira fusão com a conta: os
// dois vêm do mesmo lado (`criterioTreino`).
const PRESCRICAO = new Set<Documento>([...TREINO, 'programas', 'comida', 'cadencia']);

/** O valor de um documento dentro do estado. */
export function valorDoDocumento(S: Partial<Estado> | null | undefined, d: Documento): unknown {
  if (!S) return null;
  if (d === 'poses') return S.protocolo ? S.protocolo.poses : null;
  return (S as Record<string, unknown>)[d];
}

/**
 * Os carimbos por documento só valem se o app que gravou por último os
 * mantinha. O app que os mantém grava `carimbosEm` igual ao `mtime`; um app de
 * versão anterior muda o `mtime` e deixa `carimbosEm` para trás — e aí os
 * carimbos dele estão velhos, e a fusão volta à regra do estado inteiro.
 */
export function carimbosConfiaveis(S: Partial<Estado> | null | undefined): boolean {
  return !!S && !!S.carimbos && typeof S.carimbos === 'object' &&
         typeof S.carimbosEm === 'number' && S.carimbosEm === mtimeDe(S);
}

/** Quando o estado foi tocado pela última vez. Desempata os documentos. */
export function mtimeDe(S: Partial<Estado> | null | undefined): number {
  return (S && typeof (S as { mtime?: number }).mtime === 'number')
    ? (S as { mtime: number }).mtime : 0;
}

function semItens(m: unknown): boolean {
  return m == null || typeof m === 'object' && Object.keys(m).length === 0;
}

/** Na primeira fusão um carimbo, sozinho, não faz de um documento vazio uma prescrição. */
function temPrescricao(s: Estado, d: Documento): boolean {
  // O plano alimentar é feito de refeições; um alimento cadastrado ou oculto não é plano.
  if (d === 'comida') return !semItens(s.comida?.plano);
  // Uma semana toda em descanso, mesmo carimbada (marcou e desmarcou), não é cadência.
  if (d === 'cadencia') return Array.isArray(s.cadencia) && s.cadencia.some(v => v !== 'descanso');
  if (d === 'progTreinador') return !semItens(s.progTreinador?.dias);
  return !semItens(valorDoDocumento(s, d)) && !documentoInicial(s, d);
}

/** Um documento inicial cede ao que a pessoa editou, mesmo se a conta ainda não tinha carimbos. */
function documentoInicial(s: Estado, d: Documento): boolean {
  if (!s.primeiraVez) return false;
  if (d === 'dia' && s.dia) {
    const dia = s.dia;
    // Só ler o Hoje já prepara a data.
    return !dia.agua && !dia.aguaM && !dia.aguaNaoContada && !dia.turno && !dia.cadencia &&
      !dia.alta && !dia.aderencia && !dia.pordia && [dia.done, dia.escala, dia.como, dia.tam].every(semItens);
  }
  if (s.carimbos?.[d]) return false; // inclui a edição que retirou a última refeição
  const valor = valorDoDocumento(s, d);
  if (d === 'modulos' || semItens(valor)) return true;
  if (d === 'comida') return [s.comida.plano, s.comida.alimentos, s.comida.ocultos].every(semItens);
  if (d === 'compras') return s.compras.dias === 7 && [s.compras.comprado, s.compras.extras, s.compras.removidas].every(semItens);
  if (d === 'cadencia') return Array.isArray(s.cadencia) && s.cadencia.every(v => v === 'descanso');
  return valor === false || valor === 0;
}

function temRegistros(s: Estado): boolean {
  return ![s.done, s.logs, s.cardio, s.progLog, s.comidaHist, s.aulas, s.ex, s.fotos, s.gordura,
    s.protocolo?.sessoes, s.descanso, s.falta, s.quadro, s.lousa, s.lixeira, s.apagados, s.promoPendente,
    s.paraAvaliar, ...Object.values(s.body || {})].every(semItens);
}

export function soTemAbertura(s: Estado): boolean {
  return !!s.primeiraVez && !temRegistros(s) && DOCUMENTOS.every(d => documentoInicial(s, d));
}

/**
 * Funde o estado local com o que veio da nuvem.
 *
 * Não altera nenhum dos dois: devolve um terceiro. O app substitui o seu por
 * este resultado e escreve o mesmo resultado de volta na nuvem, de modo que os
 * dois lados convergem para o MESMO documento — e uma segunda fusão dos mesmos
 * dois estados não muda mais nada.
 */
export function funde(local: Estado, remoto: Estado, agora?: number, primeiraConta = false): { estado: Estado; resumo: ResumoDaFusao } {
  const t = agora == null ? Date.now() : agora;
  const iniciais = (s: Estado) => s.primeiraVez ? new Set(DOCUMENTOS.filter(d => documentoInicial(s, d))) : null;
  const nl = iniciais(local), nr = iniciais(remoto);
  const soInicioL = nl?.size === DOCUMENTOS.length, soInicioR = nr?.size === DOCUMENTOS.length;
  let remotoManda = mtimeDe(remoto) > mtimeDe(local);
  if (soInicioL !== soInicioR) remotoManda = soInicioL;
  else if (soInicioL && soInicioR) {
    const registrosL = temRegistros(local), registrosR = temRegistros(remoto);
    if (registrosL !== registrosR) remotoManda = registrosR;
    else if (local.primeiraVez !== remoto.primeiraVez) remotoManda = remoto.primeiraVez! > local.primeiraVez!;
    else {
      // Entre duas aberturas vazias, uma escolha confirmada vale mais do que pular tudo.
      const escolheu = (s: Estado) => (['comida', 'peso', 'agua', 'cardio', 'fotos'] as const).some(k => s.modulos?.[k] !== 0);
      if (escolheu(local) !== escolheu(remoto)) remotoManda = escolheu(remoto);
    }
  }

  // clone do lado que manda nos documentos: tudo que não é coleção vem dele
  // inteiro, e as coleções são sobrescritas logo abaixo
  // A versão 13 acrescentou só a coleção de faltas. Os apelidos e a redução de
  // `ex` a referência (catálogo do sistema) entraram SEM subir o plano —
  // coleções, sem mudar documento —, porque o build 13 funde pelo estado
  // inteiro um plano que não conhece. O 14 já fica aceito aqui para quando um
  // plano novo vier, desde que mantenha os documentos do 12.
  const compativel = (p: number) => p >= 12 && p <= 14;
  const mesmoFormato = local.plano === remoto.plano || (compativel(local.plano) && compativel(remoto.plano));
  if (primeiraConta && !mesmoFormato) remotoManda = true;
  const base: Estado = JSON.parse(JSON.stringify(remotoManda ? remoto : local));

  // o maior dos dois: a migração do menor já foi feita do lado maior, e o que o
  // menor trouxe de coleção não precisa dela (é dado igual ao do catálogo)
  if (mesmoFormato && local.plano !== remoto.plano) base.plano = Math.max(local.plano, remoto.plano);

  if (local.primeiraVez && remoto.primeiraVez) {
    base.primeiraVez = local.primeiraVez >= remoto.primeiraVez ? local.primeiraVez : remoto.primeiraVez;
  } else {
    delete base.primeiraVez;
  }

  // Uma exclusão de exercício anterior ao login também cede ao catálogo da conta.
  const lapidesLocais = local.apagados || {};
  const mortos = uneLapides(
    primeiraConta ? Object.fromEntries(Object.entries(lapidesLocais).filter(([k]) =>
      !k.startsWith('ex:') || !remoto.ex?.[k.slice(3)])) : lapidesLocais,
    (remoto as Estado & { apagados?: Record<string, number> }).apagados || {},
    t
  );

  const resumo: ResumoDaFusao = {
    series: 0, sessoes: 0, medidas: 0, cardio: 0, fotosCorpo: 0, ajustesCorpo: 0, apagados: 0,
    comidaDaqui: 0, frequenciaDaqui: false,
    documentos: 'iguais',
    identicos: false
  };

  // ---- os documentos, um por um ----
  // Vence o lado onde aquele documento mudou por último. Empate (os dois sem
  // carimbo, ou o mesmo instante) e carimbos em que não dá para confiar caem na
  // regra antiga, a do estado inteiro.
  //
  // Formatos diferentes também caem nela, de propósito: `plano` vem no clone
  // junto com os documentos do mesmo lado, e é isso que faz a abertura seguinte
  // migrar o documento velho que venceu. Misturar documentos dos dois lados
  // deixaria um deles no formato errado sem migração nenhuma.
  const porDocumento = carimbosConfiaveis(local) && carimbosConfiaveis(remoto) &&
                       mesmoFormato;
  const cl = (local.carimbos || {}) as Record<string, number>;
  const cr = (remoto.carimbos || {}) as Record<string, number>;
  const carimbos: Record<string, number> = {};
  const remotoVence: Partial<Record<Documento, boolean>> = {};
  const datasDiferentes = local.dia && remoto.dia && local.dia.data !== remoto.dia.data;
  // O programa leva a sequência e a referência, inclusive a nula do dono. Também se pode só guardar a revisão.
  const criterioTreino = primeiraConta ? TREINO.find(d => temPrescricao(remoto, d) || temPrescricao(local, d)) : undefined;
  let vieram = 0, ficaram = 0;
  DOCUMENTOS.forEach(function (d) {
    const sl = typeof cl[d] === 'number' ? cl[d] : 0;
    const sr = typeof cr[d] === 'number' ? cr[d] : 0;
    const outraData = d === 'dia' && datasDiferentes;
    const inicialL = !outraData && !!nl?.has(d), inicialR = !outraData && !!nr?.has(d);
    const desempate = outraData ? mtimeDe(remoto) > mtimeDe(local) : remotoManda;
    let la = mesmoFormato && inicialL !== inicialR ? inicialL
      : porDocumento ? (sr > sl || (sr === sl && desempate)) : desempate;
    const vl = valorDoDocumento(local, d), vr = valorDoDocumento(remoto, d);
    const iguais = JSON.stringify(vl === undefined ? null : vl) === JSON.stringify(vr === undefined ? null : vr);
    carimbos[d] = Math.max(inicialL ? 0 : sl, inicialR ? 0 : sr);
    // Pela regra antiga, o documento que veio de lá é, para este aparelho, um
    // fato novo: o carimbo passa a dizer isso.
    if (!porDocumento && la && !iguais && !inicialL && !inicialR) carimbos[d] = t;
    if (primeiraConta && PRESCRICAO.has(d)) {
      const criterio = d === 'comida' || d === 'cadencia' ? d : criterioTreino ?? d;
      if (temPrescricao(remoto, criterio)) { la = true; carimbos[d] = sr; }
      else if (temPrescricao(local, criterio)) { la = false; carimbos[d] = Math.max(sl, sr + 1); }
    }
    remotoVence[d] = la;
    if (!iguais) { if (la) vieram++; else ficaram++; }
    if (d === 'poses') return;           // vai junto do protocolo, mais abaixo
    const v = la ? vr : vl;
    (base as unknown as Record<string, unknown>)[d] = v === undefined ? null : JSON.parse(JSON.stringify(v));
  });
  // ---- os programas: fundidos POR PROGRAMA, e o ativo inteiro de um lado só ----
  // (P1–P4 da revisão de dado da etapa 1; dominio/programas.ts, `fundeProgramas`)
  type ComP = Estado & { programas?: Programas | null };
  const progL = (local as ComP).programas, progR = (remoto as ComP).programas;
  const vivoDe = function (lado: 'L' | 'R') {
    const s = lado === 'L' ? local : remoto, c = lado === 'L' ? cl : cr;
    return { prog: s.prog, rot: s.rot, progTreinador: s.progTreinador || null, carimbo: typeof c.prog === 'number' ? c.prog : 0 };
  };
  if (!primeiraConta) {
    (base as ComP).programas = fundeProgramas(progL, progR, vivoDe);
    const PM = (base as ComP).programas;
    const vL = progL && progL.lista && progL.ativo && progL.lista[progL.ativo] ? progL : null;
    const vR = progR && progR.lista && progR.ativo && progR.lista[progR.ativo] ? progR : null;
    // um carimbo só, acima de todos os dos dois lados: o build 13 do outro
    // aparelho adota o conjunto inteiro, e ele não se mistura de novo
    const acima = 1 + Math.max(0, ...TREINO.map(d => Math.max(typeof cl[d] === 'number' ? cl[d] : 0, typeof cr[d] === 'number' ? cr[d] : 0)));
    const temLetras = (p: Estado['prog']) => !!p && Object.keys(p).some(d => diasAbertos(p).indexOf(d) < 0);
    // Os dois lados são PROGRAMAS DIFERENTES? Pelo id do ativo quando os dois
    // têm `programas`; pelos exercícios sempre (nunca pelo conjunto de letras).
    const diferentes = !!PM && ((!!vL && !!vR && vL.ativo !== vR.ativo) ||
      (temLetras(local.prog) && temLetras(remoto.prog) && !mesmoPrograma(local.prog, remoto.prog)));
    if (diferentes) {
      // os três documentos do ativo vêm juntos do lado que é o ativo da fusão
      const cand = (['L', 'R'] as const).filter(l => { const v = l === 'L' ? vL : vR; return !!v && v.ativo === PM!.ativo; });
      let forca: 'L' | 'R';
      if (cand.length === 1) forca = cand[0];
      else {
        // os dois (ou nenhum) dizem ser o ativo: o que é de um programa guardado não é
        const velhoL = !!guardadoQueCasa(PM!, local.prog), velhoR = !!guardadoQueCasa(PM!, remoto.prog);
        forca = velhoL && !velhoR ? 'R' : velhoR && !velhoL ? 'L' : remotoVence.prog ? 'R' : 'L';
      }
      const lado = forca === 'R' ? remoto : local;
      TREINO.forEach(function (d) {
        remotoVence[d] = forca === 'R';
        const v = valorDoDocumento(lado, d);
        (base as unknown as Record<string, unknown>)[d] = v === undefined ? null : JSON.parse(JSON.stringify(v));
        carimbos[d] = acima;
      });
      // o que o outro lado editou num programa que agora é guardado vai para a cópia dele
      guardaVivoNaCopia(PM!, vivoDe(forca === 'R' ? 'L' : 'R'), forca === 'R' ? progL : progR);
    } else if (PM && base.prog) {
      // MESMO programa: a fusão por documento de sempre, completada letra a letra
      // (itens 3 e 4 da conferência). Uma revisão de um lado e uma edição do
      // outro convivem, e o programa que o build 13 somou se reparte:
      const outroProg = remotoVence.prog ? local : remoto;
      const carProg = typeof (remotoVence.prog ? cr : cl).prog === 'number' ? (remotoVence.prog ? cr : cl).prog as number : 0;
      const P: Record<string, import("./tipos").Treino> = base.prog = JSON.parse(JSON.stringify(base.prog));
      const rot = base.rot || [], dt = (base.progTreinador && base.progTreinador.dias) || {};
      const abertos = diasAbertos(P);
      let mudou = false;
      // - as letras fora da rotação e do treinador que são de um programa guardado vão para a cópia dele
      const soltas = Object.keys(P).filter(d => abertos.indexOf(d) < 0 && rot.indexOf(d) < 0 && !dt[d]);
      levaLetrasParaCopias(PM, P, carProg, soltas).forEach(d => { delete P[d]; mudou = true; });
      // - as letras do ativo que só o outro lado tem (a revisão que somou treinos) entram
      rot.forEach(d => { if (!P[d] && outroProg.prog && outroProg.prog[d]) { P[d] = JSON.parse(JSON.stringify(outroProg.prog[d])); mudou = true; } });
      // - as edições do outro lado nas letras de um guardado (o 13 que editou o somado) vão para a cópia
      if (outroProg.prog) {
        const carOutro = typeof (remotoVence.prog ? cl : cr).prog === 'number' ? (remotoVence.prog ? cl : cr).prog as number : 0;
        const delas = Object.keys(outroProg.prog).filter(d => !P[d] && rot.indexOf(d) < 0 && !dt[d]);
        levaLetrasParaCopias(PM, outroProg.prog, carOutro, delas);
      }
      if (mudou) carimbos.prog = acima;
      // - uma rotação com treino que não existe (o lado misturado pelo build 13
      //   não serve de modelo): vale a rotação do lado que é coerente com o programa
      if (rot.some(d => !P[d])) {
        const coerente = [local, remoto].filter(x => x.rot && x.rot.length && x.rot.every(d => !!P[d]));
        if (coerente.length) { base.rot = JSON.parse(JSON.stringify(coerente[0].rot)); carimbos.rot = acima; }
      }
    }
  }
  // Redundância: quando o aparelho vence, o carimbo já passa o da conta (acima).
  const sr0 = typeof cr.comida === 'number' ? cr.comida : 0;
  if (primeiraConta && base.comida) {
    // A biblioteca de alimentos se une nos dois sentidos; num id comum vale a da conta.
    const outro = remotoVence.comida ? local.comida : remoto.comida;
    const acrescimos = Object.entries(outro?.alimentos || {}).filter(([id, alimento]) => {
      if (ALIMENTOS_BASE[id]) return false;
      const atual = base.comida.alimentos?.[id];
      if (remotoVence.comida) return !atual && !base.comida.ocultos?.[id];
      return JSON.stringify(atual) !== JSON.stringify(alimento);
    });
    if (acrescimos.length) {
      base.comida.alimentos = { ...(base.comida.alimentos || {}) };
      for (const [id, alimento] of acrescimos) base.comida.alimentos[id] = { ...alimento };
      // Só o bastante para chegar aos outros aparelhos com o mesmo plano: um
      // carimbo de agora venceria uma edição mais nova que ainda não subiu.
      carimbos.comida = Math.max(carimbos.comida || 0, remotoVence.comida ? 0 : sr0) + 1;
      ficaram++;
    }
  }
  resumo.documentos = ficaram ? 'local' : (vieram ? 'remoto' : 'iguais');

  // ---- séries: mapa de exercício -> lista ----
  const logs: Record<IdEx, Log[]> = {};
  const chavesEx: Record<string, 1> = {};
  Object.keys(local.logs || {}).forEach(function (k) { chavesEx[k] = 1; });
  Object.keys(remoto.logs || {}).forEach(function (k) { chavesEx[k] = 1; });
  Object.keys(chavesEx).forEach(function (idEx) {
    const r = uneLista<Log>(
      (local.logs || {})[idEx] || [], (remoto.logs || {})[idEx] || [],
      function (x) { return chaveDeLog(idEx, x); }, carimboM, mortos
    );
    resumo.series += r.vindos;
    resumo.apagados += r.apagados;
    if (!r.itens.length) return;             // exercício que ficou sem histórico sai do mapa
    r.itens.sort(porTempo);
    logs[idEx] = r.itens.slice(-TETO.logs);
  });
  base.logs = logs;

  // ---- sessões ----
  const d = uneLista<Sessao>(local.done || [], remoto.done || [], chaveDeSessao, carimboM, mortos);
  d.itens.sort((a, b) => porTempo(a, b) || a.sid - b.sid);
  base.done = d.itens.slice(-TETO.done);
  resumo.sessoes = d.vindos;
  resumo.apagados += d.apagados;

  // ---- cardio ----
  const c = uneLista<Cardio>(local.cardio || [], remoto.cardio || [], chaveDeCardio, carimboAlt, mortos);
  c.itens.sort(porTempo);
  base.cardio = c.itens.slice(-TETO.cardio);
  resumo.cardio = c.vindos;
  resumo.apagados += c.apagados;

  // ---- dias de comida ----
  const cm = uneDiasDeComida(local.comidaHist || [], remoto.comidaHist || [], mortos);
  // A virada já foi gravada de um lado. O outro ainda pode ter uma marca
  // naquela data aberta. Só o dia fechado conhece o plano e os totais de então.
  if (mesmoFormato && datasDiferentes && base.dia) {
    const aberto = remotoVence.dia ? local.dia! : remoto.dia!;
    const i = cm.itens.findIndex(h => h.d === aberto.data);
    if (aberto.data < base.dia.data && i >= 0) {
      const fechado = cm.itens[i];
      const { data, ...registro } = aberto;
      const pendente = { ...registro, d: data, m: 0, pv: fechado.pv, tot: fechado.tot };
      const unidos = uneDiasDeComida([fechado], [pendente], mortos);
      cm.itens.splice(i, 1, ...unidos.itens);
      resumo.comidaDaqui += unidos.vindos;
    }
  }
  base.comidaHist = cm.itens.slice(-TETO.comida);
  resumo.apagados += cm.apagados;
  resumo.comidaDaqui += cm.soDaqui;

  // ---- o dia ABERTO ----
  // Ele é o que mais colide, e era o único que ainda vinha inteiro do lado que
  // gravou por último: marcar o almoço no iPhone e a água no iPad, hoje, fazia
  // um dos dois sumir. É o mesmo dado dos dias fechados, então funde pela
  // mesma função — só volta à forma de `DiaComida` no fim.
  if (local.dia && remoto.dia && local.dia.data === remoto.dia.data) {
    // Antes da migração 9 → 10 esta conversão achatava a marca em `1` nos dois
    // sentidos, porque era a forma do dia aberto. Com `done` convergido, o
    // INSTANTE atravessa: é ele que a lápide de `chaveDeRefeicaoFeita` compara,
    // e achatá-lo fazia toda marca do dia aberto parecer de 1970 — qualquer
    // lápide a mataria.
    //
    // O carimbo do dia aberto é o `mtime` DO ESTADO. `DiaComida` não tem campo
    // de alteração — o dia zera com a data, e carimbá-lo custaria uma escrita a
    // cada toque —, e sem carimbo os dois lados empatavam em 0: as decisões
    // tomadas uma vez (escala, cadência, turno, enquadramento) vinham SEMPRE do
    // lado local, mesmo quando o outro aparelho as havia respondido depois. O
    // `mtime` é o mesmo sinal que já decide os documentos duas linhas acima.
    const comoHist = function (d: DiaComida, mtime: number, inicial: boolean): DiaComidaHist {
      return { d: d.data, done: Object.assign({}, d.done || {}), agua: d.agua || 0,
               aguaNaoContada: d.aguaNaoContada, aguaM: d.aguaM,
               escala: Object.assign({}, d.escala || {}),
               como: d.como ? Object.assign({}, d.como) : undefined,
               tam: d.tam ? Object.assign({}, d.tam) : undefined,
               // `aderencia` não entrava nesta conversão, e o `base.dia`
               // reconstruído abaixo não a devolvia: fundir dois aparelhos no
               // mesmo dia APAGAVA o enquadramento ("saí do plano", "dia
               // perdido") sem dizer nada
               aderencia: d.aderencia, pordia: d.pordia,
               cadencia: d.cadencia, alta: d.alta, turno: d.turno,
               tot: { kcal: 0, p: 0, c: 0, g: 0 }, pv: 0,
               m: inicial ? 0 : (d as DiaComida & { m?: number }).m || mtime };
    };
    const ja = uneDiasDeComida(
      [comoHist(local.dia, porDocumento ? (cl.dia || 0) : mtimeDe(local), !!nl?.has('dia'))],
      [comoHist(remoto.dia, porDocumento ? (cr.dia || 0) : mtimeDe(remoto), !!nr?.has('dia'))],
      mortos
    );
    resumo.comidaDaqui += ja.soDaqui;
    const j = ja.itens[0];
    if (j) {
      base.dia = { data: j.d, done: j.done, agua: j.agua, escala: j.escala,
                   cadencia: j.cadencia, alta: j.alta, turno: j.turno };
      // `m` não volta para `base.dia`: `DiaComida` não tem o campo, e o carimbo
      // que importa para a próxima fusão é o `mtime` do estado, logo abaixo.
      // A simples leitura do Hoje não desfaz a resposta explícita do outro aparelho.
      if (j.aguaNaoContada || (!j.agua && (nl?.has('dia') && remoto.dia.aguaNaoContada ||
          nr?.has('dia') && local.dia.aguaNaoContada))) base.dia.aguaNaoContada = 1;
      if (typeof j.aguaM === 'number') base.dia.aguaM = j.aguaM;
      if (j.como) base.dia.como = j.como;
      if (j.tam) base.dia.tam = j.tam;
      if (j.aderencia) base.dia.aderencia = j.aderencia;
      if (j.pordia) base.dia.pordia = 1;
    }
  }

  // ---- modelos de aula ----
  // Coleção e não documento: um modelo salvo no iPhone não pode sumir porque o
  // outro aparelho gravou qualquer outra coisa depois.
  const au = uneLista<ModeloDeAula>(local.aulas || [], remoto.aulas || [], chaveDeAula, carimboM, mortos);
  au.itens.sort(porTempo);
  base.aulas = au.itens.slice(-TETO.aulas);
  resumo.apagados += au.apagados;

  // ---- as perguntas de programa que esperam ----
  // Coleção e não documento, e a troca conserta uma perda que já existia: como
  // `promoPendente` não era coleção, ela vinha INTEIRA do lado com `mtime` mais
  // novo, e a pergunta guardada no celular sumia porque o notebook sincronizou
  // depois. Lápide porque responder é resolver: sem ela, o outro aparelho
  // traria de volta a pergunta que ele acabou de responder.
  const pp = uneLista<PromoPendente>(
    Array.isArray(local.promoPendente) ? local.promoPendente : [],
    Array.isArray(remoto.promoPendente) ? remoto.promoPendente : [],
    chaveDePromo, carimboM, mortos
  );
  pp.itens.sort(porTempo);
  base.promoPendente = pp.itens.slice(-TETO.promo);
  resumo.apagados += pp.apagados;

  // ---- o quadro do box de hoje ----
  // Documento e não coleção: é o quadro do dia em curso, e existe um só. Vence
  // o mais novo, que é o aparelho onde ele acabou de colar a lousa.
  const ql = local.quadro, qr = remoto.quadro;
  base.quadro = (qr && (!ql || (qr.t || 0) > (ql.t || 0))) ? qr : (ql || null);
  // o quadro que virou nota de uma sessão fechada tem lápide: não volta
  if (base.quadro && mortos['quadro:' + base.quadro.t] != null) base.quadro = null;

  // ---- a foto da lousa da aula em curso ----
  // A mesma regra do quadro: documento do dia, vence o mais novo. Sem esta
  // linha ela viria só do lado que gravou por último, e sumiria se fosse o
  // outro aparelho.
  const ll = local.lousa, lr = remoto.lousa;
  base.lousa = (lr && (!ll || (lr.t || 0) > (ll.t || 0))) ? lr : (ll || null);
  if (base.lousa && mortos['lousa:' + base.lousa.v] != null) base.lousa = null;

  // ---- leituras de gordura visual ----
  // Coleção como as outras: a resposta dada no computador não pode sumir
  // porque o iPhone gravou outra coisa depois.
  const go = uneLista<LeituraDeGordura>(
    local.gordura || [], remoto.gordura || [], chaveDeLeitura,
    function (x) { return typeof x.t === 'number' ? x.t : 0; }, mortos
  );
  go.itens.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  base.gordura = go.itens.slice(-TETO.protocolo);
  resumo.apagados += go.apagados;

  // ---- os pedidos de avaliação ("Mandar para os agentes") ----
  // Coleção: o pedido feito no computador não some porque o iPhone mandou
  // outro depois. Só aparece no estado quando um dos lados tem pedido.
  if (Array.isArray(local.paraAvaliar) || Array.isArray(remoto.paraAvaliar)) {
    const pa = uneLista<PedidoDeAvaliacao>(
      local.paraAvaliar || [], remoto.paraAvaliar || [], chaveDePedido,
      function (x) { return typeof x.t === 'number' ? x.t : 0; }, mortos
    );
    pa.itens.sort(function (a, b) { return a.t - b.t; });
    base.paraAvaliar = pa.itens.slice(-TETO_PEDIDOS);
    resumo.apagados += pa.apagados;
  }

  // ---- as medidas do corpo ----
  // Enumera `MARCAS_DO_CORPO` e não uma lista escrita aqui: foram duas listas —
  // esta e a do tipo — que mantiveram `S.body` fechado em `{ peso, cintura }`, e
  // a migração 9 → 10 abriu as duas no mesmo passo. Grandeza que entrar na
  // tabela de `corpo.ts` passa a fundir sem ninguém editar este arquivo.
  base.body = {} as Corpo;
  MARCAS_DO_CORPO.forEach(function (qual) {
    const r = uneLista<Marca>(
      (local.body && local.body[qual]) || [], (remoto.body && remoto.body[qual]) || [],
      function (x) { return chaveDeMarca(qual, x); }, carimboM, mortos
    );
    r.itens.sort(porTempo);
    base.body[qual] = r.itens.slice(-TETO.body);
    resumo.medidas += r.vindos;
    resumo.apagados += r.apagados;
  });

  // ---- histórico de mudanças do programa: só cresce ----
  const pl = uneLista<EntradaProgLog>(
    local.progLog || [], remoto.progLog || [],
    chaveDeProgLog, carimboM, mortos
  );
  pl.itens.sort(porTempo);
  base.progLog = pl.itens.slice(-TETO.progLog);

  Object.assign(base, uneFrequencia(local, remoto, mortos));
  resumo.frequenciaDaqui = frequenciaDifere(base, remoto, mortos, remoto.apagados);

  // ---- fotos: mapa de referência, vence a mais recente ----
  // Só a referência funde aqui. Os bytes vivem no Cache Storage de cada
  // aparelho, e cada um busca os que não tem — trocar a referência é o que
  // avisa o outro lado de que há algo novo para buscar.
  const fotos: Record<IdEx, FotoRef> = {};
  [local.fotos || {}, remoto.fotos || {}].forEach(function (m) {
    Object.keys(m).forEach(function (k) {
      const f = m[k];
      if (!f || typeof f.v !== 'number') return;
      const morto = mortos[chaveDeFoto(k)];
      if (morto != null && f.v <= morto) return;
      if (!fotos[k] || f.v > fotos[k].v) fotos[k] = f;
    });
  });
  base.fotos = fotos;

  // ---- as sessões de foto do corpo ----
  // Coleção com chave natural, igual às séries: os dois lados só acrescentam, e
  // por isso nada se perde. `poses` não entra aqui — é documento, e já veio no
  // clone do lado que manda.
  const cf = uneSessoesDeFoto(
    (local.protocolo && local.protocolo.sessoes) || [],
    (remoto.protocolo && remoto.protocolo.sessoes) || [],
    mortos
  );
  const poses = valorDoDocumento(remotoVence.poses ? remoto : local, 'poses') as PoseId[] | null;
  base.protocolo = { poses: poses || null, sessoes: cf.itens.slice(-TETO.protocolo) };

  // ---- a lixeira das fotos do corpo ----
  // Coleção com chave natural (sessão, pose e versão) e lápide: restaurar ou
  // apagar de vez num aparelho tira o item do outro.
  const lx = uneLista<ItemDaLixeira>(
    local.lixeira || [], remoto.lixeira || [], chaveDaLixeira,
    function (x) { return typeof x.em === 'number' ? x.em : 0; }, mortos
  );
  base.lixeira = lx.itens.sort(function (a, b) { return a.em - b.em; }).slice(-600);
  resumo.apagados += lx.apagados;
  resumo.fotosCorpo = cf.fotosVindas;
  resumo.ajustesCorpo = cf.ajustesDaqui;
  resumo.apagados += cf.apagados;

  // ---- o catálogo dele: por exercício, com carimbo e lápide ----
  // Um cadastro feito no iPhone e outro no notebook ficam os dois; a mesma
  // entrada nos dois lados vem do lado que a mudou por último; e voltar ao nome
  // do treinador (que tira a entrada) não é desfeito pelo outro aparelho.
  base.ex = uneCatalogo(local.ex || {}, remoto.ex || {}, remotoManda, mortos, primeiraConta);
  // os apelidos, pela mesma regra: um nome decidido num aparelho vale no outro
  if (local.apelidos || remoto.apelidos) {
    base.apelidos = uneCatalogo(local.apelidos || {}, remoto.apelidos || {}, remotoManda, mortos, primeiraConta, chaveDeApelido);
  }

  // o último backup é o mais recente dos dois: é fato sobre o passado, e o
  // maior dos dois é o verdadeiro em ambos
  base.export = Math.max(local.export || 0, remoto.export || 0);

  (base as Estado & { apagados: Record<string, number> }).apagados = mortos;
  (base as Estado & { mtime: number }).mtime = Math.max(mtimeDe(local), mtimeDe(remoto));
  base.carimbos = carimbos;
  base.carimbosEm = base.mtime;

  resumo.identicos = resumo.series === 0 && resumo.sessoes === 0 && resumo.medidas === 0 &&
                     resumo.cardio === 0 && resumo.fotosCorpo === 0 && resumo.ajustesCorpo === 0 &&
                     resumo.comidaDaqui === 0 && !resumo.frequenciaDaqui && !frequenciaDifere(base, local, mortos, local.apagados) &&
                     resumo.apagados === 0 && resumo.documentos !== 'remoto';

  return { estado: base, resumo: resumo };
}
