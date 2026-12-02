// A caixa de propostas no app (H2/H3): quando aparece, a resposta local por
// cima da do servidor, a situação da decisão e o aviso de programa mudado.
import { test } from 'vitest';
import assert from 'node:assert';
import {
  idadeEmDias, lerProposta, naFila, programaMudouDesde, propostaAberta, propostaNoHoje, propostasDa,
  seloDaSituacao, semConfirmada, situacaoDaDecisao, type ItemDaCaixa, type RespostaLocal
} from '../../src/dominio/caixa';

const T0 = Date.UTC(2026, 10, 25, 0, 40);
const DIA = 864e5;
const item = (id: number, criado: number, situacao = 'aberta', extra: Partial<ItemDaCaixa> = {}): ItemDaCaixa => ({
  id, criado: new Date(criado).toISOString(), de: 'treinador', para: 'dono', tipo: 'proposta', situacao,
  conteudo: { porque: 'porque sim, para o teste', texto: 'Treino SB · B\n- Pullover · 4 x 10', treinos: ['SB'], base: { prog: T0 - DIA, mtime: T0 } },
  resposta: null, respondido: null, ...extra
});

test('a aberta é a mais nova com situação aberta; substituída e respondida não contam', () => {
  const ps = propostasDa([item(1, T0 - DIA, 'substituida'), item(3, T0, 'aberta'), item(2, T0 - 2 * DIA, 'aceita')]);
  assert.deepStrictEqual(ps.map(p => p.id), [3, 1, 2], 'a mais nova primeiro');
  assert.strictEqual(propostaAberta(ps)!.id, 3);
  assert.strictEqual(propostaAberta(propostasDa([item(1, T0, 'recusada')])), null);
});

test('no Hoje só até 7 dias, e nunca com treino aberto; no Plano continua', () => {
  const ps = propostasDa([item(1, T0)]);
  assert.strictEqual(propostaNoHoje(ps, T0 + 6 * DIA, false)!.id, 1);
  assert.strictEqual(propostaNoHoje(ps, T0 + 7 * DIA, false), null, 'sai do Hoje no 7º dia');
  assert.strictEqual(propostaAberta(ps)!.id, 1, 'e continua aberta, para o Plano');
  assert.strictEqual(propostaNoHoje(ps, T0 + DIA, true), null, 'no meio do treino, nada');
  assert.strictEqual(idadeEmDias(ps[0], T0 + 12 * DIA + 5), 12);
});

test('a resposta local vale por cima da do servidor até ser confirmada', () => {
  const r: RespostaLocal = { id: 1, situacao: 'parcial', resposta: { entrou: ['SB a'], fora: ['SC b'], recado: 'longo' }, em: T0 + DIA };
  const fila = naFila([], r);
  const p = lerProposta(item(1, T0), fila)!;
  assert.strictEqual(p.situacao, 'parcial');
  assert.strictEqual(seloDaSituacao(p), 'parcial · 1 de 2');
  assert.strictEqual(propostaAberta([p]), null, 'respondida aqui, já sai da caixa');
  const nova: RespostaLocal = { ...r, situacao: 'desfeita', em: T0 + 2 * DIA };
  const f2 = naFila(fila, nova);
  assert.strictEqual(f2.length, 1, 'uma por proposta: a mais nova vence');
  assert.deepStrictEqual(semConfirmada(f2, r), f2, 'confirmar a antiga não tira a nova');
  assert.deepStrictEqual(semConfirmada(f2, nova), []);
});

test('proposta sem texto ou de outro tipo não vira cartão', () => {
  assert.strictEqual(lerProposta(item(1, T0, 'aberta', { conteudo: { porque: 'x', texto: '  ' } })), null);
  assert.strictEqual(lerProposta(item(1, T0, 'aberta', { tipo: 'recado' })), null);
});

test('a situação sai do que entrou e do que ficou de fora', () => {
  assert.strictEqual(situacaoDaDecisao(4, 0), 'aceita');
  assert.strictEqual(situacaoDaDecisao(3, 1), 'parcial');
  assert.strictEqual(situacaoDaDecisao(0, 4), 'recusada');
});

test('programa mudado: só quando o carimbo de agora passa o que o treinador leu', () => {
  const p = lerProposta(item(1, T0))!;
  assert.strictEqual(programaMudouDesde(p, T0 - DIA), false);
  assert.strictEqual(programaMudouDesde(p, T0), true);
  assert.strictEqual(programaMudouDesde(p, undefined), false);
  assert.strictEqual(programaMudouDesde({ ...p, base: null }, T0), false);
});
