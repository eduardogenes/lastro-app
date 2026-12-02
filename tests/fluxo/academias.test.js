// ACADEMIAS (Fase E): a academia de hoje, a folha de trocar e "Sua academia".
// Sem sessão na nuvem (o harness), buscar e criar dizem que precisam de conta.
import { test } from 'vitest';
import assert from 'node:assert';
import { app } from './harness.js';

test('a academia de hoje: escolher, "em casa" só hoje, e a última vem sugerida', async () => {
  const a = await app();
  assert.strictEqual(a.vJ('ctx.academiaDeHojeV3').k, 'nenhuma', 'sem academia, como sempre');
  a.E("S.academias = { minhas: { porao: { n: 'Porão Iconiq', ultima: Date.now() - 864e5, vezes: 3 } } }");
  const s = a.vJ('ctx.academiaDeHojeV3');
  assert.ok(s.k === 'academia' && s.n === 'Porão Iconiq' && !s.escolhida, 'a última, sugerida sem perguntar');
  a.v('ctx.escolheAcademiaHoje', 'casa');
  assert.strictEqual(a.vJ('ctx.academiaDeHojeV3').k, 'casa');
  a.v('ctx.escolheAcademiaHoje', 'porao');
  const h = a.vJ('ctx.academiaDeHojeV3');
  assert.ok(h.escolhida && h.id === 'porao');
  assert.strictEqual(a.S().academias.minhas.porao.vezes, 4, 'a visita conta');
  assert.strictEqual(a.vJ('ctx.academiasDaPessoaV3')[0].on, true);
  a.fechar();
});

test('"Sua academia": explica a localização uma vez; criar precisa de nome e de conta', async () => {
  const a = await app();
  a.v('ctx.abreAcademias');
  assert.strictEqual(a.vJ('ctx.academiasV3').passo, 'local', 'na primeira vez, explica antes de pedir');
  a.v('ctx.pedeLocalizacaoNao');
  assert.strictEqual(a.vJ('ctx.academiasV3').passo, 'lista');
  a.v('ctx.fechaAcademias');
  a.v('ctx.abreAcademias');
  assert.strictEqual(a.vJ('ctx.academiasV3').passo, 'lista', 'depois, vai direto à lista');
  a.v('ctx.comecaCriarAcademia');
  const c = a.vJ('ctx.academiasV3');
  assert.strictEqual(c.passo, 'criar');
  assert.strictEqual(c.criar.semPonto, true, 'sem localização, o ponto só vale se ela arrastar');
  a.v('ctx.moveAlfinete', -3.7261, -38.4987);
  assert.strictEqual(a.vJ('ctx.academiasV3').criar.semPonto, false);
  await a.v('ctx.criaAcademia');
  assert.ok(/nome/.test(a.vJ('ctx.academiasV3').erro), 'sem nome, não cria');
  a.v('ctx.campoDaAcademiaNova', 'nome', 'Porão Aldeota');
  await a.v('ctx.criaAcademia');
  assert.ok(/conta/.test(a.vJ('ctx.academiasV3').erro), 'sem conta, diz o que falta');
  a.fechar();
});
