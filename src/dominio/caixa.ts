// A CAIXA DE PROPOSTAS no app (H2/H3; protótipo FBzFae3KG6746yTThVMwzF,
// aprovado em 02/12/2026). O treinador manda a revisão pelo conector (tabela
// `equipe`, src/mcp/caixa.ts); aqui ficam as regras puras de quando e como ela
// aparece e de como a resposta volta.
//
// Decisões do dono (02/12/2026): sem prazo de validade — depois de 7 dias o
// cartão sai do Hoje e fica só no Plano; uma nova substitui a aberta (o banco
// marca a antiga como `substituida`); sem notificação.
//
// A resposta pode nascer sem internet: vai para uma fila no aparelho e sobe na
// próxima sincronia. Enquanto isso, a tela já mostra a resposta local.

export interface ItemDaCaixa {
  id: number;
  criado: string;
  de: string;
  para: string;
  tipo: string;
  conteudo: unknown;
  situacao: string;
  resposta: unknown;
  respondido: string | null;
}

export interface Proposta {
  id: number;
  criado: number;
  de: string;
  situacao: string;
  porque: string;
  texto: string;
  treinos: string[];
  base: { prog: number | null; mtime: number | null } | null;
  resposta: RespostaLocal['resposta'] | null;
  respondido: number | null;
}

/** Uma resposta ainda não confirmada pelo servidor. */
export interface RespostaLocal {
  id: number;
  situacao: 'aceita' | 'parcial' | 'recusada' | 'desfeita';
  resposta: { entrou?: string[]; fora?: string[]; motivo?: string; recado?: string };
  em: number;
}

export const DIAS_NO_HOJE = 7;
const DIA = 864e5;

function txt(v: unknown): string { return typeof v === 'string' ? v : ''; }

/** O item cru do banco, já com a resposta local por cima, numa forma que as telas usam. */
export function lerProposta(i: ItemDaCaixa, fila: RespostaLocal[] = []): Proposta | null {
  if (!i || i.tipo !== 'proposta' || typeof i.id !== 'number') return null;
  const c = (i.conteudo && typeof i.conteudo === 'object' ? i.conteudo : {}) as Record<string, unknown>;
  const texto = txt(c.texto);
  if (!texto.trim()) return null;
  const local = fila.filter(f => f.id === i.id).sort((a, b) => b.em - a.em)[0];
  const criado = Date.parse(i.criado);
  const base = c.base && typeof c.base === 'object' ? c.base as Proposta['base'] : null;
  return {
    id: i.id, criado: isNaN(criado) ? 0 : criado, de: i.de,
    situacao: local ? local.situacao : i.situacao,
    porque: txt(c.porque), texto,
    treinos: Array.isArray(c.treinos) ? (c.treinos as unknown[]).filter(x => typeof x === 'string') as string[] : [],
    base,
    resposta: local ? local.resposta : (i.resposta && typeof i.resposta === 'object' ? i.resposta as RespostaLocal['resposta'] : null),
    respondido: local ? local.em : (i.respondido ? Date.parse(i.respondido) || null : null)
  };
}

/** As propostas, a mais nova primeiro. */
export function propostasDa(itens: ItemDaCaixa[], fila: RespostaLocal[] = []): Proposta[] {
  return (itens || []).map(i => lerProposta(i, fila)).filter(Boolean as unknown as (p: Proposta | null) => p is Proposta)
    .sort((a, b) => b.criado - a.criado);
}

/** A proposta aberta (só uma por papel: a nova substitui), a mais nova. */
export function propostaAberta(ps: Proposta[]): Proposta | null {
  return ps.filter(p => p.situacao === 'aberta')[0] || null;
}

/** Dias inteiros desde que chegou. */
export function idadeEmDias(p: Proposta, agora: number): number {
  return Math.max(0, Math.floor((agora - p.criado) / DIA));
}

/** O cartão do Hoje: só a aberta, só até 7 dias, e nunca com um treino aberto. */
export function propostaNoHoje(ps: Proposta[], agora: number, treinoAberto: boolean): Proposta | null {
  if (treinoAberto) return null;
  const p = propostaAberta(ps);
  return p && idadeEmDias(p, agora) < DIAS_NO_HOJE ? p : null;
}

/** A situação que a decisão gera: tudo, parte ou nada do que a proposta mudava. */
export function situacaoDaDecisao(entrou: number, fora: number): 'aceita' | 'parcial' | 'recusada' {
  if (!entrou) return 'recusada';
  return fora ? 'parcial' : 'aceita';
}

/** Junta uma resposta nova à fila: a mais nova de cada proposta vence. */
export function naFila(fila: RespostaLocal[], r: RespostaLocal): RespostaLocal[] {
  return (fila || []).filter(f => f.id !== r.id).concat([r]);
}

/** Tira da fila a resposta que o servidor confirmou (só se ainda for a mesma). */
export function semConfirmada(fila: RespostaLocal[], r: RespostaLocal): RespostaLocal[] {
  return (fila || []).filter(f => !(f.id === r.id && f.em === r.em));
}

/**
 * O programa mudou depois que o treinador escreveu? A base é o carimbo do
 * programa que ele leu; um carimbo mais novo aqui quer dizer que houve edição.
 * Sem base (proposta antiga ou sem carimbo), não afirma nada.
 */
export function programaMudouDesde(p: Proposta, carimboAgora: number | null | undefined): boolean {
  if (!p.base || typeof p.base.prog !== 'number' || typeof carimboAgora !== 'number') return false;
  return carimboAgora > p.base.prog;
}

const SITUACAO: Record<string, string> = {
  aberta: 'aberta', aceita: 'aceita', parcial: 'parcial', recusada: 'recusada',
  substituida: 'substituída', desfeita: 'desfeita'
};
/** O selo da situação, com "3 de 4" na parcial. */
export function seloDaSituacao(p: Proposta): string {
  const s = SITUACAO[p.situacao] || p.situacao;
  const r = p.resposta;
  if (p.situacao === 'parcial' && r && r.entrou && r.fora) return s + ' · ' + r.entrou.length + ' de ' + (r.entrou.length + r.fora.length);
  return s;
}
