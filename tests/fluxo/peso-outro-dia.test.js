// PESAR EM OUTRO DIA (02/12/2026): a pesagem esquecida entra no dia dela, sem
// hora, e corrigir aquele dia não mexe nos outros.
import { test } from 'vitest';
import assert from 'node:assert';
import { app } from './harness.js';

test('a pesagem de ontem entra ontem; o dia passa a ter pesagem; de novo, corrige', async () => {
  const a = await app();
  const ontem = a.E('hojeISO(Date.now() - 864e5)');
  const dias = a.vJ('ctx.diasDePesoV3', null);
  assert.strictEqual(dias.length, 7);
  assert.deepStrictEqual(dias.slice(0, 2).map(d => d.n), ['Hoje', 'Ontem']);
  assert.strictEqual(dias[1].tem, false);
  await a.v('ctx.pesaNoDia', 82.4, ontem);
  const p = a.S().body.peso.filter(x => a.E('hojeISO(' + x.t + ')') === ontem);
  assert.strictEqual(p.length, 1);
  assert.ok(p[0].v === 82.4 && p[0].semHora === 1, 'entra no dia, sem hora');
  assert.strictEqual(a.vJ('ctx.diasDePesoV3', null)[1].tem, true);
  assert.strictEqual(a.vJ('ctx.pesoDoDiaV3', ontem).valor, 82.4);
  await a.v('ctx.pesaNoDia', 82.1, ontem);
  assert.strictEqual(a.S().body.peso.filter(x => a.E('hojeISO(' + x.t + ')') === ontem).length, 1, 'corrige, não duplica');
  assert.strictEqual(a.vJ('ctx.diasDePesoV3', null)[0].tem, false, 'hoje continua sem pesagem');
  assert.strictEqual(await a.v('ctx.pesaNoDia', 80, '2999-01-01'), false, 'data futura não entra');
  const velho = a.vJ('ctx.diasDePesoV3', '2026-10-05');
  assert.ok(velho.length === 8 && velho[7].on, 'data do calendário aparece escolhida');
  a.fechar();
});
