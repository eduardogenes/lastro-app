// A sessão de fotos no visual novo (direção 3, Fase 1), no app montado:
// quem segura, os três passos, "tudo como da última vez?", as três luzes que
// destravam o disparo, "tirar mesmo assim" e o fim com a ressalva.
// Especificação: docs/redesign-3/03-lotes.md e 02-captura.md.

import { test } from 'vitest';
import assert from 'node:assert';
import { app } from './harness.js';
import { cacheFalso, cameraFalsa } from './dubles.js';

const DIA = 86400000;
function iso(t) {
  const d = new Date(t);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** O app com o visual novo, a câmera e o cache falsos, e a nova sessão aberta. */
async function novaSessao(antes) {
  const a = await app({ aba: 'corpo' });
  await a.pronto();
  cacheFalso(a);
  cameraFalsa(a);
  if (antes) antes(a);
  a.v('ctx.abreProtocolo');
  await a.esperar();
  return a;
}
async function abreCamera(a) {
  a.clicar('[data-a="sessao-camera"]');
  await a.esperar(80);
}
const confereTudo = async a => {
  for (const k of ['nivel', 'altura', 'distancia']) a.clicar(`[data-a="luz-${k}"]`);
  await a.esperar();
};
const fotoDeHoje = (a, pose = 'frente-relaxado') => {
  const s = a.S().protocolo.sessoes.filter(x => x.d === iso(Date.now()))[0];
  return s && s.fotos[pose];
};
const comSessaoAnterior = a => a.E(`S.protocolo.sessoes = [{ d: ${JSON.stringify(iso(Date.now() - 14 * DIA))}, t: 1, m: 1,
  fotos: { 'frente-relaxado': { v: 1, ext: 'webp' } } }]`);

test('nova sessão: três cenários, e "alguém que nunca fez" passa pelos três passos antes da câmera', async () => {
  const a = await novaSessao();
  assert.strictEqual(a.$$('.v3-esc').length, 3);
  assert.strictEqual(a.$('[data-a="quem-sempre"]').getAttribute('aria-checked'), 'true', 'o padrão é a pessoa de sempre');
  assert.ok(a.$('[data-a="sessao-camera"]'));

  a.clicar('[data-a="quem-novo"]');
  await a.esperar();
  assert.strictEqual(a.E('quemTira'), 'alguem', 'alguém novo é o mesmo modo de câmera');
  a.clicar('[data-a="sessao-passar"]');
  await a.esperar();
  assert.ok(a.texto('.v3-passos').includes('Sente na cadeira marcada'));
  assert.deepStrictEqual(a.E('JSON.stringify(camadasAbertas(view))'), JSON.stringify(['protocolo', 'passos']), 'os passos são uma camada');

  a.v('ctx.fechaPassosDasFotos');
  await a.esperar();
  assert.ok(a.$('[data-a="sessao-passar"]'), 'voltar devolve a nova sessão');

  a.clicar('[data-a="sessao-passar"]');
  await a.esperar();
  a.clicar('[data-a="passos-entendi"]');
  await a.esperar(80);
  assert.ok(a.vista().camera, 'entendi abre a câmera');
  assert.ok(!a.vista().protocolo.passos, 'e os passos saem da pilha: fechar a câmera volta à sessão');
  assert.ok(a.$('.v3-cam'), 'a câmera do visual novo');
  a.fechar();
});

test('sozinho fica guardado como o modo do aparelho; "novo" não', async () => {
  const a = await novaSessao();
  a.clicar('[data-a="quem-sozinho"]');
  await a.esperar();
  assert.strictEqual(a.E('quemTira'), 'sozinho');
  a.clicar('[data-a="quem-novo"]');
  await a.esperar();
  assert.strictEqual(a.E('quemTira'), 'alguem');
  assert.strictEqual(a.vista().protocolo.novo, true);
  a.fechar();
});

test('"tudo como da última vez?" só aparece com sessão anterior, e o que mudou entra na sessão', async () => {
  let a = await novaSessao();
  assert.ok(!a.$('.v3-cond'), 'primeira sessão: não há última vez');
  a.fechar();

  a = await novaSessao(comSessaoAnterior);
  a.clicar('[data-a="muda-luz"]');
  await a.esperar();
  assert.strictEqual(a.$('[data-a="muda-luz"]').getAttribute('aria-pressed'), 'true');
  assert.ok(/outra luz/.test(a.texto('[data-a="muda-luz"]')));
  await abreCamera(a);
  await confereTudo(a);
  a.clicar('[data-a="cam-ajustado"]');
  await a.esperar();
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(150);
  const ses = a.S().protocolo.sessoes.filter(x => x.d === iso(Date.now()))[0];
  assert.deepStrictEqual(ses.muda, ['luz'], 'a sessão nasce com o que mudou');
  a.fechar();
});

test('o botão só destrava com as três luzes; a foto no padrão sai sem marca', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  assert.strictEqual(a.$('[data-a="cam-ajustado"]').disabled, true, 'travado até ficar verde');
  a.v('ctx.ajustado');
  a.v('ctx.disparaCamera');
  await a.esperar(100);
  assert.strictEqual(a.S().protocolo.sessoes.length, 0, 'nem pela porta de trás');

  a.clicar('[data-a="luz-nivel"]');
  a.clicar('[data-a="luz-altura"]');
  await a.esperar();
  assert.strictEqual(a.$('[data-a="cam-ajustado"]').disabled, true, 'duas não bastam');
  assert.ok(/cabeça e pés nas linhas/.test(a.texto('.v3-cam-aviso')), 'e o aviso diz o que falta: ' + a.texto('.v3-cam-aviso'));
  a.clicar('[data-a="luz-distancia"]');
  await a.esperar();
  assert.strictEqual(a.$('[data-a="cam-ajustado"]').disabled, false);
  a.clicar('[data-a="cam-ajustado"]');
  await a.esperar();
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(150);
  const f = fotoDeHoje(a);
  assert.ok(f, 'a foto saiu');
  assert.strictEqual(f.cap.fora, undefined, 'no padrão, sem marca');
  a.fechar();
});

test('"tirar mesmo assim" pergunta, destrava, e cada foto guarda o que ficou sem acertar', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  a.clicar('[data-a="luz-nivel"]');
  await a.esperar();
  a.clicar('[data-a="cam-mesmo-assim"]');
  await a.esperar(40);
  assert.ok(a.$('.v3-folha'), 'a confirmação abriu');
  assert.strictEqual(a.texto('.v3-folha .v3-btn.p'), 'Voltar e acertar', 'o caminho seguro é o principal');
  a.clicar('[data-a="aviso-sim"]');
  await a.esperar(40);
  assert.strictEqual(a.vista().camera.ajuste, false, 'o ajuste acabou');
  assert.ok(/Fora do padrão: altura, distância sem acertar/.test(a.texto('.v3-cam-aviso')), a.texto('.v3-cam-aviso'));
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(150);
  assert.deepStrictEqual(fotoDeHoje(a).cap.fora, ['altura', 'distancia']);
  a.fechar();
});

test('celular girando no disparo: a foto entra marcada como tremida', async () => {
  const a = await novaSessao(x => x.E('window.DeviceMotionEvent = function () {}'));
  await abreCamera(a);
  a.E(`const e = new Event('devicemotion');
       e.accelerationIncludingGravity = { x: 0, y: 9.81, z: 0 };
       e.rotationRate = { alpha: 12, beta: 0, gamma: 0 };
       for (let i = 0; i < 40; i++) window.dispatchEvent(e);`);
  await a.esperar(260);
  a.clicar('[data-a="luz-altura"]');
  a.clicar('[data-a="luz-distancia"]');
  await a.esperar();
  assert.strictEqual(a.vJ('ctx.cameraV3').luzes.medida.nivel, true, 'o nível vem do sensor');
  a.clicar('[data-a="cam-ajustado"]');
  await a.esperar();
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(150);
  assert.deepStrictEqual(fotoDeHoje(a).cap.fora, ['tremida']);
  a.fechar();
});

test('o fim diz a ressalva, marca a foto fora do padrão e leva a medir', async () => {
  const a = await novaSessao(x => x.E(`
    const d = hojeISO(), fotos = {};
    ordemDePoses().forEach(function (id, i) {
      fotos[id] = { v: i + 1, ext: 'webp', cap: { via: 'app', l: 1, a: 1 } };
    });
    fotos['frente-relaxado'].cap.fora = ['altura'];
    S.protocolo.sessoes = [{ d: d, t: 1, m: 1, muda: ['luz'], fotos: fotos }];`));
  assert.ok(/uma fora do padrão/.test(a.texto('.v3-bloco-t')), a.texto('.v3-bloco-t'));
  assert.ok(/Anotado nesta sessão: outra luz/.test(a.texto('.v3-bloco-a')));
  assert.strictEqual(a.$$('.v3-grade .v3-foto-m').length, 1, 'uma marca, na foto fora');
  assert.ok(a.$('[data-a="fim-foto-frente-relaxado"] .v3-foto-m'));
  a.clicar('[data-a="fim-medir"]');
  await a.esperar();
  assert.strictEqual(a.vista().protocolo, null, 'a sessão sai');
  assert.ok(a.vista().medidas, 'e as medidas entram');
  a.fechar();
});

test('a câmera fechada no meio volta à sessão pela metade, com os dois caminhos', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  a.clicar('[data-a="cam-sair"]');
  await a.esperar();
  assert.strictEqual(a.vista().camera, null);
  assert.ok(a.$('[data-a="sessao-camera"]'), 'continuar na câmera do app');
  assert.ok(a.$('label.v3-saida input[type="file"]'), 'e a câmera do sistema');
  assert.strictEqual(a.$$('.v3-lin').length, a.vJ('ctx.sessaoDeFotos').total, 'as poses, para escolher');
  a.fechar();
});

test('sozinho, o toque que começa a sessão também espera as três luzes', async () => {
  const a = await novaSessao();
  a.clicar('[data-a="quem-sozinho"]');
  await a.esperar();
  await abreCamera(a);
  a.v('ctx.setTimerDaCamera', 0);
  assert.strictEqual(a.$('[data-a="cam-disparo"]').disabled, true);
  a.v('ctx.disparaCamera');
  await a.esperar(120);
  assert.strictEqual(a.S().protocolo.sessoes.length, 0, 'nem pela porta de trás');
  assert.strictEqual(a.vista().camera.seguido, false, 'a sequência não começou');
  await confereTudo(a);
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(150);
  assert.ok(fotoDeHoje(a), 'com as três verdes, sai');
  a.fechar();
});

test('refazer uma foto pelo fim (abrir a foto, Refazer) abre a câmera com o disparo, e só depois dele vem "Ver a sessão"', async () => {
  const a = await novaSessao(x => x.E(`
    const fotos = {};
    ordemDePoses().forEach(function (id, i) { fotos[id] = { v: i + 1, ext: 'webp' }; });
    S.protocolo.sessoes = [{ d: hojeISO(), t: 1, m: 1, fotos: fotos }];`));
  // tocar na foto abre ela (ver, trocar, refazer); refazer é um toque a mais
  a.clicar('[data-a="fim-foto-frente-relaxado"]');
  await a.esperar(40);
  assert.ok(a.$('[data-a="foto-trocar"]'), 'tocar não refaz direto: abre a foto');
  a.clicar('[data-a="foto-refazer"]');
  await a.esperar(80);
  assert.strictEqual(a.vista().protocolo.pose, 'frente-relaxado');
  assert.ok(a.$('[data-a="cam-disparo"]'), 'o disparo, e não "Ver a sessão"');
  assert.ok(!a.$('[data-a="cam-ver-sessao"]'));
  await confereTudo(a);
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(150);
  assert.ok(a.$('[data-a="cam-ver-sessao"]'), 'refeita, a sessão está completa de novo');
  a.fechar();
});

/** Uma síntese de voz falsa: guarda o que foi falado; `muda` não dispara o início (o iPhone que engoliu a fala). */
function vozFalsa(a, muda) {
  a.E(`window.__falas = []; window.__falaPresa = null;
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    window.speechSynthesis = { speaking: false, pending: false, cancel: function () {}, resume: function () {}, getVoices: function () { return []; },
      speak: function (u) { __falas.push(u.text); ${muda ? '' : 'setTimeout(function () { u.onstart && u.onstart(); u.onend && u.onend(); }, 5);'} } };`);
}

test('a voz é liberada NO TOQUE que abre a câmera, antes de a câmera abrir (o iPhone exige)', async () => {
  const a = await novaSessao(function (a) { vozFalsa(a, false); });
  a.E("window.__falasAntes = null; (function () { const md = navigator.mediaDevices, g = md.getUserMedia; md.getUserMedia = function () { window.__falasAntes = __falas.slice(); return g.apply(md, arguments); }; })()");
  await abreCamera(a);
  assert.deepStrictEqual(a.J('window.__falasAntes'), [' '], 'a fala muda sai antes de qualquer espera');
  assert.ok(a.J('window.__falas').length >= 2, 'e depois a instrução de verdade');
  a.fechar();
});

test('a voz que não sai vira aviso na câmera, com a frase', async () => {
  const a = await novaSessao(function (a) { vozFalsa(a, true); });
  await abreCamera(a);
  await a.esperar(2700);
  const c = a.vJ('ctx.cameraViva');
  assert.ok(c.semVoz && c.semVoz.length > 5, 'a frase que devia ter sido dita');
  assert.ok(a.texto('.v3-cam-aviso').includes('A voz não saiu'));
  a.fechar();
}, 10000);

test('a câmera segura a tela acesa e volta sozinha quando o iOS a desliga em segundo plano', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  assert.strictEqual(a.E('querSegurar'), true, 'sozinho no apoio, a tela não pode apagar');
  a.E("streamCamera.getVideoTracks()[0].readyState = 'ended'");
  await a.E('reabreCameraSeParou()');
  await a.esperar(50);
  assert.strictEqual(a.E("streamCamera.getVideoTracks()[0].readyState === 'ended'"), false, 'outro stream, vivo');
  assert.strictEqual(a.vJ('ctx.cameraViva').pronta, true);
  a.v('ctx.fechaCamera');
  assert.strictEqual(a.E('querSegurar'), false);
  a.fechar();
});

test('"Era outra pose": a foto que acabou de sair vai para a pose certa, e a sessão segue pela que falta', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  await confereTudo(a);
  a.clicar('[data-a="cam-ajustado"]');
  await a.esperar();
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(200);
  assert.ok(fotoDeHoje(a, 'frente-relaxado'), 'saiu na pose 1');
  assert.ok(a.$('[data-a="cam-outra-pose"]'), 'a miniatura oferece "Era outra pose"');
  a.clicar('[data-a="cam-outra-pose"]');
  await a.esperar(40);
  a.clicar('[data-a="qual-pose-frente-bracos-afastados"]');
  await a.esperar(200);
  assert.ok(fotoDeHoje(a, 'frente-bracos-afastados') && !fotoDeHoje(a, 'frente-relaxado'), 'a foto foi para a pose 2');
  assert.strictEqual(a.vista().protocolo.pose, 'frente-relaxado', 'a que vagou é a próxima');
  a.fechar();
});

test('testar a voz antes: fala a primeira instrução e pergunta se ouviu; não ouviu, diz o que conferir', async () => {
  const a = await novaSessao(function (a) { vozFalsa(a, false); });
  a.clicar('[data-a="voz-testa"]');
  await a.esperar();
  assert.ok(a.J('window.__falas').some(t => /^Pose 1 de \d+\. Frente relaxado/.test(t)), 'a primeira instrução, falada');
  assert.ok(a.$('[data-a="voz-ouvi"]'));
  a.clicar('[data-a="voz-nao"]');
  await a.esperar();
  assert.ok(a.texto('.v3-voz-chk').includes('Bluetooth'));
  a.clicar('[data-a="voz-testa"]');
  await a.esperar();
  a.clicar('[data-a="voz-ouvi"]');
  await a.esperar();
  assert.ok(a.texto('body').includes('A voz está chegando'));
  a.fechar();
});

test('sem memória numa foto: não diz "saiu preta", tenta de novo, guarda e liga o modo leve', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  await confereTudo(a);
  a.clicar('[data-a="cam-ajustado"]');
  await a.esperar();
  a.E('globalThis.__vazio = 1');                 // o primeiro desenho sai vazio (Safari sem memória)
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(700);
  const f = fotoDeHoje(a);
  assert.ok(f, 'a nova tentativa guardou a foto');
  assert.strictEqual(f.cap.mem, 1, 'e anotou que faltou memória');
  assert.ok(!a.texto('body').includes('saiu preta'), 'não culpou a câmera');
  assert.strictEqual(a.vJ('ctx.cameraViva').leve, true, 'o resto da sessão segue leve');
  assert.ok(a.E("localStorage.getItem('lastro-camera-leve-2')"), 'e a próxima sessão começa leve');
  a.fechar();
});

test('sem memória mesmo depois de tentar: nada guardado, aviso de memória, e a pose continua a mesma', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  await confereTudo(a);
  a.clicar('[data-a="cam-ajustado"]');
  await a.esperar();
  a.E('globalThis.__vazio = true');
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(700);
  assert.ok(!fotoDeHoje(a));
  assert.strictEqual(a.vista().protocolo.pose, 'frente-relaxado');
  assert.ok(!a.texto('body').includes('saiu preta'));
  assert.strictEqual(a.vJ('ctx.cameraViva').leve, true);
  a.E('globalThis.__vazio = false');
  a.fechar();
});

test('uma coisa de cada vez: enquanto guarda, a tela não é repintada e diz "Guardando a foto…"', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  a.E('view.camera.guardando = true; render();');
  await a.esperar();
  assert.strictEqual(a.E("CTX.pintaTelaDaCamera(document.createElement('canvas'), document.createElement('video'))"), false);
  assert.ok(a.texto('.v3-cam-aviso').includes('Guardando a foto'));
  a.E('view.camera.guardando = false; render();');
  a.fechar();
});

test('a câmera que caiu: na volta, o app diz em que foto foi, anota na sessão e a próxima começa leve', async () => {
  const a = await novaSessao(x => x.E(`S.protocolo.sessoes = [{ d: hojeISO(), t: 1, m: 1, fotos: { 'frente-relaxado': { v: 1, ext: 'webp' } } }];`));
  a.E(`localStorage.removeItem('lastro-camera-leve-2');
    localStorage.setItem('lastro-camera-viva', JSON.stringify({ d: hojeISO(), pose: 'frente-duplo-biceps', feitas: 2, em: Date.now() - 60000, fundo: false }));`);
  await a.E('conferirQuedaDaCamera()');
  await a.esperar();
  const ses = a.S().protocolo.sessoes[0];
  assert.deepStrictEqual(ses.quedas.map(q => [q.pose, q.feitas]), [['frente-duplo-biceps', 2]]);
  assert.ok(a.E("localStorage.getItem('lastro-camera-leve-2')"));
  assert.strictEqual(a.E("localStorage.getItem('lastro-camera-viva')"), null, 'a marca sai');
  // ir para o fundo não é queda
  a.E(`localStorage.removeItem('lastro-camera-leve-2'); localStorage.setItem('lastro-camera-viva', JSON.stringify({ d: hojeISO(), pose: 'x', feitas: 1, em: Date.now(), fundo: true }));`);
  await a.E('conferirQuedaDaCamera()');
  assert.strictEqual(a.S().protocolo.sessoes[0].quedas.length, 1);
  assert.strictEqual(a.E("localStorage.getItem('lastro-camera-leve-2')"), null);
  a.fechar();
});

test('o zoom 1× é pedido JUNTO com o tamanho: sozinho, o Safari caía no menor formato (192×144)', async () => {
  const a = await novaSessao(x => cameraFalsa(x, { faixaDeZoom: { min: 0.5, max: 10 }, zoom: 1 }));
  await abreCamera(a);
  const p = a.J('globalThis.__zoomPedidos')[0];
  assert.ok(p && p.width && p.width.ideal === 1920 && p.height.ideal === 1440 && p.advanced[0].zoom === 1, JSON.stringify(p));
  a.fechar();
});

test('trava de qualidade: imagem pequena demais não é guardada; a câmera reabre; se insistir, guarda marcada', async () => {
  const a = await novaSessao();
  await abreCamera(a);
  await confereTudo(a);
  a.clicar('[data-a="cam-ajustado"]');
  await a.esperar();
  a.E('globalThis.__quadro = [144, 192]');
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(300);
  assert.ok(!fotoDeHoje(a), 'a de 144×192 não entrou');
  assert.ok(a.texto('body').includes('pequena demais'));
  await a.esperar(100);
  a.clicar('[data-a="cam-disparo"]');
  await a.esperar(300);
  const f = fotoDeHoje(a);
  assert.ok(f && f.cap.baixa === 1, 'na segunda, guardada e marcada');
  assert.deepStrictEqual(f.cap.vid, [144, 192], 'com o tamanho do quadro vivo');
  a.E('globalThis.__quadro = null');
  a.fechar();
});

test('modo leve desligado por você não religa sozinho, nem por memória nem por queda; ligar de volta na nova sessão', async () => {
  const a = await novaSessao(x => x.E("localStorage.setItem('lastro-camera-leve-2', '{}')"));
  assert.strictEqual(a.$('[data-a="modo-leve"]').getAttribute('aria-checked'), 'true');
  a.clicar('[data-a="modo-leve"]');
  await a.esperar();
  assert.ok(a.texto('body').includes('Desligado por você'));
  await abreCamera(a);
  a.E("ligaModoLeve(view.camera, 'memoria')");
  assert.strictEqual(a.vJ('ctx.cameraViva').leve, false, 'faltou memória, mas a escolha é dele');
  a.v('ctx.fechaCamera');
  a.E(`localStorage.setItem('lastro-camera-viva', JSON.stringify({ d: hojeISO(), pose: 'frente-relaxado', feitas: 0, em: Date.now(), fundo: false }))`);
  await a.E('conferirQuedaDaCamera()');
  assert.strictEqual(a.E("localStorage.getItem('lastro-camera-leve-2')"), null, 'a queda também não religa');
  a.v('ctx.ligaModoLeve');
  assert.deepStrictEqual(a.vJ('ctx.modoLeveV3'), { ligado: true, nunca: false });
  a.fechar();
});

test('a voz: as de efeito do iPhone ficam de fora, a melhorada vem primeiro, e a escolhida vale', async () => {
  const a = await novaSessao(function (a) {
    vozFalsa(a, false);
    a.E(`speechSynthesis.getVoices = function () { return [
      { name: 'Eddy (Português (Brasil))', lang: 'pt-BR', localService: true, voiceURI: 'eddy' },
      { name: 'Luciana', lang: 'pt-BR', localService: true, voiceURI: 'luciana' },
      { name: 'Luciana (Melhorada)', lang: 'pt-BR', localService: true, voiceURI: 'luciana-m' },
      { name: 'Felipe', lang: 'pt-BR', localService: true, voiceURI: 'felipe' },
      { name: 'Samantha', lang: 'en-US', localService: true, voiceURI: 'sam' } ]; };`);
  });
  const vs = a.vJ('ctx.vozesV3');
  assert.deepStrictEqual(vs.map(v => v.id), ['luciana-m', 'luciana', 'felipe'], 'sem a de efeito nem a inglesa');
  assert.ok(vs[0].on && vs[0].melhor);
  a.v('ctx.escolheVoz', 'felipe');
  assert.strictEqual(a.vJ('ctx.vozesV3').filter(v => v.on)[0].id, 'felipe');
  assert.ok(a.J('window.__falas').length > 0, 'escolher já fala para ouvir');
  a.fechar();
});
