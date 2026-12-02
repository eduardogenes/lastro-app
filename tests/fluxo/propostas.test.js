// A CAIXA DE PROPOSTAS no app (H2/H3): o cartão aparece no Hoje e no Plano, a
// capa abre, decidir é a tela de revisão de sempre, e a resposta (o que entrou,
// o que ficou de fora, o recado) vai para a fila que sobe na sincronia.
// Sem sessão na nuvem (o harness), a fila fica no aparelho: é o caso sem internet.
import { test } from 'vitest';
import assert from 'node:assert';
import { app } from './harness.js';

/** Uma proposta que sobe uma série no primeiro exercício do treino E, montada do próprio programa. */
function poeProposta(a, extra) {
  a.v('go', 'E');
  a.E(`(function () {
    const t = S.prog.E;
    const linhas = t.ex.map(function (sl, i) {
      return '- ' + nomeEx(sl.id) + ' · ' + (sl.s + (i === 0 ? 1 : 0)) + ' x ' + (sl.r || '8-12');
    });
    CAIXA.itens = [{ id: 7, criado: new Date(Date.now() - 3600e3).toISOString(), de: 'treinador', para: 'dono', tipo: 'proposta',
      situacao: 'aberta', resposta: null, respondido: null,
      conteudo: Object.assign({ porque: 'Primeira semana fechada: mais uma série no primeiro exercício.',
        texto: 'Treino E · ' + t.name + '\\n' + linhas.join('\\n'), treinos: ['E'], base: null }, ${JSON.stringify(extra || {})}) }];
    CAIXA.fila = [];
  })()`);
  a.v('render');
}

test('o cartão aparece no Hoje e no Plano; com treino aberto, some do Hoje', async () => {
  const a = await app();
  poeProposta(a);
  const c = a.vJ('ctx.propostaNoHojeV3');
  assert.ok(c, 'no Hoje');
  assert.strictEqual(c.id, 7);
  assert.deepStrictEqual(c.treinos, ['E']);
  assert.ok(a.vJ('ctx.propostaNoPlanoV3'), 'no Plano');
  a.E('S.sessao = { day: "E", inicio: Date.now(), ultima: Date.now(), sid: Date.now(), pausas: [], pulados: [] };');
  assert.strictEqual(a.vJ('ctx.propostaNoHojeV3'), null, 'nunca no meio do treino');
  a.fechar();
});

test('depois de 7 dias sai do Hoje e continua no Plano', async () => {
  const a = await app();
  poeProposta(a);
  a.viajar(8 * 864e5);
  assert.strictEqual(a.vJ('ctx.propostaNoHojeV3'), null);
  const c = a.vJ('ctx.propostaNoPlanoV3');
  assert.ok(c && c.idade >= 7, 'no Plano, com a idade');
  a.relogioNormal();
  a.fechar();
});

test('a capa mostra o porquê e o impacto; aplicar manda a resposta com o recado e tira o cartão', async () => {
  const a = await app();
  poeProposta(a);
  a.v('ctx.abreProposta', 7);
  const p = a.vJ('ctx.propostaV3');
  assert.ok(p.porque.indexOf('Primeira semana') === 0);
  assert.strictEqual(p.impacto.treinos[0].k, 'E');
  assert.strictEqual(p.impacto.treinos[0].series, 1, '+1 série no E');
  assert.ok(p.aberta);
  a.v('ctx.decideProposta');
  const r = a.vJ('ctx.revisao');
  assert.ok(r.lida && r.proposta && r.proposta.id === 7, 'a revisão abre já lida e presa à proposta');
  a.E('view.revisao.recado = "O E já está longo."');
  if (a.vJ('ctx.revisao').escolha) a.v('ctx.escolheModoDaRevisao', 'revisao');
  await a.v('ctx.incorporaRevisao');
  const fila = a.J('CAIXA.fila');
  assert.strictEqual(fila.length, 1);
  assert.strictEqual(fila[0].id, 7);
  assert.strictEqual(fila[0].situacao, 'aceita');
  assert.ok(fila[0].resposta.entrou.length >= 1, 'o que entrou');
  assert.strictEqual(fila[0].resposta.recado, 'O E já está longo.');
  assert.strictEqual(a.vJ('ctx.propostaNoHojeV3'), null, 'respondida, sai do Hoje');
  assert.strictEqual(a.vista().proposta, null, 'a capa fecha junto');
  const h = a.vJ('ctx.propostasAntigasV3');
  assert.strictEqual(h[0].situacao, 'aceita', 'e entra nas decididas do Plano');
  assert.strictEqual(a.S().prog.E.ex[0].s, a.J('JSON.parse(CAIXA.itens[0].conteudo.texto.split("\\n")[1].split(" · ")[1].split(" x ")[0])'), 'o programa mudou');
  a.fechar();
});

test('recusar manda o motivo e o recado, e o programa não muda', async () => {
  const a = await app();
  poeProposta(a);
  const antes = a.S().prog.E.ex[0].s;
  a.v('ctx.abreProposta', 7);
  a.v('ctx.confirmaRecusa', { id: 7, motivo: 'Agora não é o momento', recado: 'Depois do deload.' });
  const fila = a.J('CAIXA.fila');
  assert.strictEqual(fila[0].situacao, 'recusada');
  assert.strictEqual(fila[0].resposta.motivo, 'Agora não é o momento');
  assert.strictEqual(fila[0].resposta.recado, 'Depois do deload.');
  assert.strictEqual(a.S().prog.E.ex[0].s, antes);
  assert.strictEqual(a.vJ('ctx.propostaNoPlanoV3'), null);
  a.fechar();
});

test('H5: o registro do assistente aplica pela porta da tela; fora do dia, água e refeição não entram', async () => {
  const a = await app();
  const hoje = a.E('hojeISO()');
  a.E('S.modulos = Object.assign({}, S.modulos, { agua: true, comida: true })');
  const antes = a.J('CTX.agua().n');
  const o = a.J(`(function () { const o = oQueFazComORegistro({ tipo: 'agua', copos: 2, dia: '${hoje}' }); o.faz(); return { txt: o.txt }; })()`);
  assert.strictEqual(o.txt, '2 copos');
  assert.strictEqual(a.J('CTX.agua().n'), antes + 2, 'somou na água de hoje');
  const velho = a.J(`oQueFazComORegistro({ tipo: 'agua', copos: 1, dia: '2020-01-01' })`);
  assert.ok(velho.recusa && velho.recusa.indexOf('depois do dia') >= 0, 'água de outro dia não entra');
  const p = a.J(`(function () { const o = oQueFazComORegistro({ tipo: 'peso', kg: 82.4, dia: '${hoje}' }); o.faz(); return o.txt; })()`);
  assert.strictEqual(p, 'peso 82,4 kg');
  assert.strictEqual(a.S().body.peso.slice(-1)[0].v, 82.4, 'o peso entrou em hoje');
  const ref = a.J(`oQueFazComORegistro({ tipo: 'refeicao', refeicao: 'refeição que não existe', dia: '${hoje}' })`);
  assert.ok(ref.recusa, 'refeição fora do plano é dita, não chutada');
  a.fechar();
});
