// TROCAR A POSIÇÃO DAS FOTOS (pedido do dono, 02/12/2026; protótipo
// EnKrBfFKv2xpNksbR1H7LK): a foto vai inteira para a outra pose; com foto lá,
// as duas trocam; desfazer volta; o original vai junto.
import { test } from 'vitest';
import assert from 'node:assert';
import { app } from './harness.js';
import { cacheFalso, cameraFalsa } from './dubles.js';

const D = '2026-12-02';
async function comDuas(a, terceira) {
  cacheFalso(a);
  await a.E(`(async function () {
    const c = await caches.open('lastro-corpo');
    const poe = async function (pose, txt, v, ext) { await c.put('./corpo/${D}/' + pose + '.' + (ext || 'webp'), new Response(new Blob([txt]), { headers: { 'Content-Type': 'image/webp', 'X-Lastro-Versao': String(v) } })); };
    await poe('frente-relaxado', 'BRAÇOS AFASTADOS', 10);
    await poe('frente-bracos-afastados', 'RELAXADO', 20);
    await poe('frente-relaxado', 'ORIGINAL-A', 10, 'orig.10.jpeg');
    S.protocolo.sessoes = [{ d: '${D}', t: 1, m: 1, fotos: {
      'frente-relaxado': { v: 10, ext: 'webp', orig: { ext: 'jpeg', l: 3024, a: 4032 }, cap: { via: 'app', l: 3024, a: 4032 }, enq: { x: 1 } },
      'frente-bracos-afastados': { v: 20, ext: 'webp' } } }];
  })()`);
}
const bytes = (a, pose, ext) => a.E(`(async function () { const c = await caches.open('lastro-corpo'); const r = await c.match('./corpo/${D}/${pose}.${ext || 'webp'}'); if (!r) return null; const b = await r.blob(); return await new Promise(function (ok) { const f = new FileReader(); f.onload = function () { ok(f.result); }; f.readAsText(b); }); })()`);

test('trocar duas fotos: os bytes, o original e o que a foto sabia vão juntos; desfazer volta', async () => {
  const a = await app();
  await comDuas(a);
  assert.strictEqual(await a.E(`CTX.trocaPosicaoDaFoto('${D}', 'frente-relaxado', 'frente-bracos-afastados')`), true);
  const f = a.S().protocolo.sessoes[0].fotos;
  assert.strictEqual(await bytes(a, 'frente-relaxado'), 'RELAXADO', 'a pose 1 agora tem a foto certa');
  assert.strictEqual(await bytes(a, 'frente-bracos-afastados'), 'BRAÇOS AFASTADOS');
  assert.ok(f['frente-bracos-afastados'].enq && f['frente-bracos-afastados'].cap.l === 3024, 'o alinhamento e a captura foram junto');
  assert.ok(f['frente-relaxado'].v > 20 && f['frente-bracos-afastados'].v > 20, 'versões novas: o outro aparelho baixa');
  const vo = f['frente-bracos-afastados'].v;
  assert.strictEqual(await bytes(a, 'frente-bracos-afastados', 'orig.' + vo + '.jpeg'), 'ORIGINAL-A', 'o original foi junto, no nome novo');
  assert.strictEqual(await bytes(a, 'frente-relaxado', 'orig.10.jpeg'), null, 'o nome velho saiu');
  assert.ok(a.J('sync.apagar').some(x => x.pose === 'frente-relaxado' && x.ext === 'orig.10.jpeg'), 'e sai da nuvem também');
  assert.strictEqual((a.S().lixeira || []).length, 0, 'nada foi para a lixeira');
  a.clicar('[data-a="aviso-acao"]');
  await a.esperar(120);
  assert.strictEqual(await bytes(a, 'frente-relaxado'), 'BRAÇOS AFASTADOS', 'desfazer destroca');
  a.fechar();
});

test('levar para uma pose vazia: a de origem fica para tirar de novo', async () => {
  const a = await app();
  await comDuas(a);
  assert.strictEqual(await a.E(`CTX.trocaPosicaoDaFoto('${D}', 'frente-bracos-afastados', 'costas-relaxado')`), true);
  const f = a.S().protocolo.sessoes[0].fotos;
  assert.ok(f['costas-relaxado'] && !f['frente-bracos-afastados']);
  assert.strictEqual(await bytes(a, 'costas-relaxado'), 'RELAXADO');
  assert.strictEqual(await bytes(a, 'frente-bracos-afastados'), null);
  assert.ok(a.J('sync.apagar').some(x => x.pose === 'frente-bracos-afastados' && x.ext === 'webp'), 'o endereço velho sai da nuvem');
  a.fechar();
});

test('sem os bytes aqui e sem internet, não troca e diz por quê', async () => {
  const a = await app();
  await comDuas(a);
  a.E("S.protocolo.sessoes[0].fotos['costas-relaxado'] = { v: 30, ext: 'webp' }");
  assert.strictEqual(await a.E(`CTX.trocaPosicaoDaFoto('${D}', 'frente-relaxado', 'costas-relaxado')`), false);
  assert.ok(a.S().protocolo.sessoes[0].fotos['frente-relaxado'].v === 10, 'nada mudou');
  a.fechar();
});

test('arrumar posições: toque na foto, depois no lugar certo; desfazer volta', async () => {
  const a = await app({ aba: 'corpo' });
  await a.pronto();
  await comDuas(a);
  cameraFalsa(a);
  a.v('ctx.abreProtocolo');
  await a.esperar(30);
  a.E(`view.protocolo.d = '${D}'; view.protocolo.montagem = false; render();`);
  a.v('ctx.abreArrumar');
  await a.esperar(30);
  assert.ok(a.$('[data-a="arrumar-frente-relaxado"]'));
  a.clicar('[data-a="arrumar-costas-relaxado"]');
  assert.strictEqual(a.vJ('ctx.arrumarV3').sel, null, 'começa por uma foto, não por um lugar vazio');
  a.clicar('[data-a="arrumar-frente-relaxado"]');
  assert.strictEqual(a.vJ('ctx.arrumarV3').sel, 'frente-relaxado');
  a.clicar('[data-a="arrumar-frente-bracos-afastados"]');
  await a.esperar(150);
  assert.strictEqual(await bytes(a, 'frente-relaxado'), 'RELAXADO');
  assert.ok(a.texto('.v3-arr-faixa').includes('Trocadas'));
  a.clicar('[data-a="arrumar-desfaz"]');
  await a.esperar(150);
  assert.strictEqual(await bytes(a, 'frente-relaxado'), 'BRAÇOS AFASTADOS');
  assert.deepStrictEqual(a.E('JSON.stringify(camadasAbertas(view))'), JSON.stringify(['protocolo', 'arrumar']));
  a.v('ctx.fechaArrumar');
  a.fechar();
});

test('de qual pose?: escolher a pose certa troca as duas', async () => {
  const a = await app();
  await comDuas(a);
  a.E(`view.protocolo = { d: '${D}', pose: 'frente-relaxado', montagem: false }; render();`);
  const l = a.vJ('ctx.qualPoseV3', 'frente-relaxado');
  assert.strictEqual(l.length, 11);
  assert.ok(l[0].atual && l[1].tem);
  await a.v('ctx.escolhePoseDaFoto', 'frente-relaxado', 'frente-bracos-afastados');
  await a.esperar(100);
  assert.strictEqual(await bytes(a, 'frente-relaxado'), 'RELAXADO');
  a.fechar();
});
