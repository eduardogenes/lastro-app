// ACADEMIAS E MÁQUINAS (docs/catalogo/00-desenho.md, etapa 2; Fase E do
// checklist; protótipo G8AiesYv58NPRhijxQza68). As regras puras da hora do
// treino: qual máquina serve um exercício na academia de hoje, de onde vem a
// referência de carga e qual passo de peso vale. A camada coletiva mora no
// Supabase (supabase/migrations/20261202130000_academias.sql); aqui só se lê.
//
// Decisões do dono (25/11/2026): academia por ponto no mapa; uma confirmação
// de outra pessoa tira o "nova"; a foto da máquina é visível para todos.

export interface Academia {
  id: string;
  nome: string;
  bairro: string | null;
  cidade: string | null;
  lat: number | null;
  lng: number | null;
  situacao: 'aberta' | 'fechou';
  nova: boolean;
  unida_em: string | null;
}

export interface Modelo {
  id: string;
  marca: string;
  modelo: string;
  equipamento: string;
  passo: number | null;
  peso_inicial: number | null;
  polia: '1:1' | '2:1' | null;
  unido_em?: string | null;
}

export interface Maquina {
  id: string;
  academia: string;
  modelo: string | null;
  equipamento: string;
  apelido: string;
  quantidade: number;
  foto: string | null;
  barra: number | null;
  passo: number | null;
  polia: '1:1' | '2:1' | null;
  peso_inicial: number | null;
  exercicios: string[];
  situacao: 'ativa' | 'saiu';
  nova: boolean;
  unida_em: string | null;
}

/**
 * A PARTE PESSOAL, no estado (documento `academias` da sincronia). Ninguém mais
 * vê: onde ela treina, qual máquina escolheu para cada exercício em cada
 * academia, e os ajustes dela em cada máquina (banco 4, trava 3).
 */
export interface AcademiasDaPessoa {
  /** a escolha do dia: uma academia, ou "em casa ou na rua" (`casa`) */
  hoje?: { id?: string; casa?: 1; dia: string } | null;
  /** as que ela frequenta: nome guardado (abre sem internet), última vez e quantas vezes */
  minhas?: Record<string, { n: string; ultima: number; vezes: number }>;
  /** academia → exercício → máquina */
  escolhas?: Record<string, Record<string, string>>;
  /** máquina → ajustes, em ordem: [["banco", "30°"], ["trava", "4"]] */
  ajustes?: Record<string, [string, string][]>;
}

/**
 * A academia de hoje: a escolhida hoje; senão, a última usada (sugerida, sem
 * perguntar); sem nenhuma, `null` — e o treino segue como sempre.
 */
export function academiaDeHoje(p: AcademiasDaPessoa | null | undefined, hoje: string):
  { id: string; n: string; escolhida: boolean } | { casa: true; escolhida: true } | null {
  if (!p) return null;
  const m = p.minhas || {};
  if (p.hoje && p.hoje.dia === hoje) {
    if (p.hoje.casa) return { casa: true, escolhida: true };
    if (p.hoje.id && m[p.hoje.id]) return { id: p.hoje.id, n: m[p.hoje.id].n, escolhida: true };
  }
  const ultima = Object.keys(m).sort((a, b) => m[b].ultima - m[a].ultima)[0];
  return ultima ? { id: ultima, n: m[ultima].n, escolhida: false } : null;
}

/** Marca a academia de hoje (ou "em casa"), e conta a visita na lista dela. */
export function escolheAcademia(p: AcademiasDaPessoa | null | undefined, alvo: { id: string; n: string } | 'casa', hoje: string, agora: number): AcademiasDaPessoa {
  const out: AcademiasDaPessoa = JSON.parse(JSON.stringify(p || {}));
  if (alvo === 'casa') { out.hoje = { casa: 1, dia: hoje }; return out; }
  out.minhas = out.minhas || {};
  const ja = out.minhas[alvo.id];
  const novaVisita = !(out.hoje && out.hoje.id === alvo.id && out.hoje.dia === hoje);
  out.minhas[alvo.id] = { n: alvo.n, ultima: agora, vezes: (ja ? ja.vezes : 0) + (novaVisita ? 1 : 0) };
  out.hoje = { id: alvo.id, dia: hoje };
  return out;
}

/** Distância em metros entre dois pontos (haversine), a mesma conta de `academias_perto`. */
export function distanciaM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (x: number) => x * Math.PI / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(h)));
}

/** "a 120 m", "a 1,4 km". */
export function distanciaDita(m: number): string {
  if (m < 1000) return 'a ' + Math.max(10, Math.round(m / 10) * 10) + ' m';
  return 'a ' + (Math.round(m / 100) / 10).toString().replace('.', ',') + ' km';
}

/**
 * Segue os redirecionamentos de uma união (academia ou máquina unida a outra):
 * o histórico que aponta para o id antigo continua resolvendo. Um ciclo (que o
 * moderador não deveria criar) para no primeiro repetido.
 */
export function resolveId<T extends { id: string; unida_em?: string | null }>(id: string, porId: Record<string, T>): string {
  const vistos: Record<string, 1> = {};
  let atual = id;
  while (porId[atual] && porId[atual].unida_em && !vistos[atual]) {
    vistos[atual] = 1;
    atual = porId[atual].unida_em as string;
  }
  return atual;
}

/** As máquinas da academia que servem o exercício: ativas e não unidas. */
export function maquinasQueServem(exId: string, maquinas: Maquina[]): Maquina[] {
  return maquinas.filter(m => m.situacao === 'ativa' && !m.unida_em && m.exercicios.indexOf(exId) >= 0);
}

export type Resolucao =
  | { k: 'maquina'; maquina: Maquina; lembrada: boolean }
  | { k: 'escolher'; opcoes: Maquina[] }
  | { k: 'equivalentes'; opcoes: { ex: string; maquina: Maquina }[] }
  | { k: 'naoTrocar' }
  | { k: 'naoTem' };

/**
 * O que o exercício vira na academia de hoje (protótipo, "Como funciona"):
 * - uma máquina só que serve: entra direto;
 * - duas ou mais: a escolha lembrada para aquela academia, ou pergunta uma vez;
 * - nenhuma: os equivalentes do catálogo que existem ali — a não ser que o
 *   treinador tenha marcado "não trocar", que vira aviso, nunca troca;
 * - nada serve: "não tem aqui".
 * A escolha lembrada que não existe mais (a máquina saiu) é ignorada.
 */
export function resolveExercicio(exId: string, maquinas: Maquina[], o: { lembrada?: string | null; equivalentes?: string[]; naoTrocar?: boolean } = {}): Resolucao {
  const servem = maquinasQueServem(exId, maquinas);
  if (o.lembrada) {
    const m = servem.filter(x => x.id === o.lembrada)[0];
    if (m) return { k: 'maquina', maquina: m, lembrada: true };
  }
  if (servem.length === 1) return { k: 'maquina', maquina: servem[0], lembrada: false };
  if (servem.length > 1) return { k: 'escolher', opcoes: servem };
  if (o.naoTrocar) return { k: 'naoTrocar' };
  const opcoes: { ex: string; maquina: Maquina }[] = [];
  (o.equivalentes || []).forEach(ex => { maquinasQueServem(ex, maquinas).forEach(m => opcoes.push({ ex, maquina: m })); });
  return opcoes.length ? { k: 'equivalentes', opcoes } : { k: 'naoTem' };
}

/** Uma entrada do histórico, só com o que a referência precisa. */
export interface EntradaComMaquina { t: number; maq?: string | null }

/**
 * DE ONDE VEM A REFERÊNCIA DE CARGA (desenho, "A carga segue a máquina"):
 * o histórico naquela máquina; sem ele, o de outra máquina do mesmo modelo;
 * sem isso, o do exercício em qualquer lugar — e aí a tela avisa que a
 * referência é de outro aparelho. Sem máquina hoje, vale o histórico inteiro,
 * como sempre foi.
 */
export function referenciaDeCarga<E extends EntradaComMaquina>(entradas: E[], maquina: Maquina | null, modeloDe: (maqId: string) => string | null):
  { entradas: E[]; origem: 'maquina' | 'modelo' | 'qualquer' | 'sempre'; deOutra: boolean } {
  if (!maquina) return { entradas: entradas, origem: 'sempre', deOutra: false };
  const naMaquina = entradas.filter(e => e.maq === maquina.id);
  if (naMaquina.length) return { entradas: naMaquina, origem: 'maquina', deOutra: false };
  if (maquina.modelo) {
    const doModelo = entradas.filter(e => e.maq && e.maq !== maquina.id && modeloDe(e.maq) === maquina.modelo);
    if (doModelo.length) return { entradas: doModelo, origem: 'modelo', deOutra: false };
  }
  return { entradas: entradas, origem: 'qualquer', deOutra: entradas.length > 0 };
}

/**
 * O passo do peso e o que muda a carga: da máquina, depois do modelo, depois
 * do padrão do exercício, nessa ordem. A correção pessoal (`S.carga`) continua
 * por cima, em quem chama.
 */
export function cargaDaMaquina(maquina: Maquina | null, modelo: Modelo | null, padrao: { passo: number }):
  { passo: number; barra: number | null; polia: '1:1' | '2:1' | null; pesoInicial: number | null; de: 'maquina' | 'modelo' | 'exercicio' } {
  const passo = maquina && maquina.passo != null ? maquina.passo : modelo && modelo.passo != null ? modelo.passo : null;
  return {
    passo: passo != null ? passo : padrao.passo,
    barra: maquina ? maquina.barra : null,
    polia: (maquina && maquina.polia) || (modelo && modelo.polia) || null,
    pesoInicial: maquina && maquina.peso_inicial != null ? maquina.peso_inicial : modelo ? modelo.peso_inicial : null,
    de: maquina && maquina.passo != null ? 'maquina' : modelo && modelo.passo != null ? 'modelo' : 'exercicio'
  };
}

/** Normaliza uma linha do banco (numeric chega como texto pelo PostgREST). */
export function lerMaquina(l: Record<string, unknown>): Maquina | null {
  if (!l || typeof l.id !== 'string' || typeof l.academia !== 'string') return null;
  const num = (v: unknown) => (v == null || v === '' ? null : isFinite(Number(v)) ? Number(v) : null);
  return {
    id: l.id, academia: l.academia, modelo: typeof l.modelo === 'string' ? l.modelo : null,
    equipamento: String(l.equipamento || ''), apelido: String(l.apelido || ''), quantidade: Number(l.quantidade) || 1,
    foto: typeof l.foto === 'string' ? l.foto : null, barra: num(l.barra), passo: num(l.passo),
    polia: l.polia === '1:1' || l.polia === '2:1' ? l.polia : null, peso_inicial: num(l.peso_inicial),
    exercicios: Array.isArray(l.exercicios) ? (l.exercicios as unknown[]).filter(x => typeof x === 'string') as string[] : [],
    situacao: l.situacao === 'saiu' ? 'saiu' : 'ativa', nova: l.nova !== false, unida_em: typeof l.unida_em === 'string' ? l.unida_em : null
  };
}

export function lerAcademia(l: Record<string, unknown>): Academia | null {
  if (!l || typeof l.id !== 'string' || typeof l.nome !== 'string') return null;
  const num = (v: unknown) => (v == null || v === '' ? null : isFinite(Number(v)) ? Number(v) : null);
  return {
    id: l.id, nome: l.nome, bairro: typeof l.bairro === 'string' ? l.bairro : null, cidade: typeof l.cidade === 'string' ? l.cidade : null,
    lat: num(l.lat), lng: num(l.lng), situacao: l.situacao === 'fechou' ? 'fechou' : 'aberta', nova: l.nova !== false,
    unida_em: typeof l.unida_em === 'string' ? l.unida_em : null
  };
}
