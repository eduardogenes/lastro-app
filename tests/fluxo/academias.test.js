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

/** Uma academia de hoje com máquinas que servem o primeiro exercício do treino E. */
function comAcademia(a, duas) {
  a.v('go', 'E');
  a.E(`(function () {
    const key = logKey('E', 0);
    S.academias = escolheAcademia(null, { id: 'porao', n: 'Porão Iconiq' }, hojeISO(), Date.now());
    const m = function (id, ap) { return { id: id, academia: 'porao', modelo: null, equipamento: 'smith', apelido: ap, quantidade: 1, foto: null,
      barra: 20, passo: null, polia: null, peso_inicial: null, exercicios: [key], situacao: 'ativa', nova: false, unida_em: null }; };
    ACAD.maq.porao = ${duas ? "[m('smith-supino', 'Smith do supino'), m('smith-perna', 'Smith de perna')]" : "[m('smith-supino', 'Smith do supino')]"};
  })()`);
  a.v('render');
}

test('a série mostra a máquina da academia, guarda em qual foi feita e a carga passa a vir dela', async () => {
  const a = await app();
  comAcademia(a, false);
  a.v('toggle', 0);
  a.v('ctx.setFocoV3', 0, 0);
  const f = a.vJ('ctx.focoV3');
  assert.strictEqual(f.maquina.k, 'maquina');
  assert.strictEqual(f.maquina.n, 'Smith do supino');
  a.v('ctx.guardaAjustesDaMaquina', 'smith-supino', [['banco', '30°'], ['trava', '4'], ['', '']]);
  assert.deepStrictEqual(a.vJ('ctx.focoV3').maquina.ajustes, ['banco 30°', 'trava 4'], 'os ajustes dela, sem a linha vazia');
  a.v('ctx.fazSerieV3', 30, 8);
  const key = a.E("logKey('E', 0)");
  const log = a.S().logs[key];
  assert.strictEqual(log[log.length - 1].maq, 'smith-supino', 'a série guarda a máquina');
  a.fechar();
});

test('duas máquinas que servem: pergunta uma vez e lembra para aquela academia', async () => {
  const a = await app();
  comAcademia(a, true);
  a.v('toggle', 0);
  a.v('ctx.setFocoV3', 0, 0);
  const f = a.vJ('ctx.focoV3');
  assert.strictEqual(f.maquina.k, 'escolher');
  assert.strictEqual(f.maquina.opcoes.length, 2);
  a.v('ctx.escolheMaquinaDoEx', f.key, 'smith-perna');
  const g = a.vJ('ctx.focoV3');
  assert.ok(g.maquina.k === 'maquina' && g.maquina.id === 'smith-perna' && g.maquina.lembrada);
  assert.strictEqual(a.S().academias.escolhas.porao[f.key], 'smith-perna', 'fica no estado, e sincroniza');
  a.fechar();
});

test('cadastro rápido: a máquina vale na hora com id provisório, e a série a usa', async () => {
  const a = await app();
  a.v('go', 'E');
  a.E("S.academias = escolheAcademia(null, { id: 'porao', n: 'Porão Iconiq' }, hojeISO(), Date.now()); ACAD.maq.porao = []; ACAD.fila = [];");
  a.v('toggle', 0);
  a.v('ctx.setFocoV3', 0, 0);
  const f = a.vJ('ctx.focoV3');
  assert.strictEqual(f.maquina.k, 'naoTem', 'academia sem a máquina: oferece cadastrar');
  a.v('ctx.cadastraMaquinaRapida', f.key, 'smith', 'Smith do fundo');
  const g = a.vJ('ctx.focoV3');
  assert.ok(g.maquina.k === 'maquina' && g.maquina.n === 'Smith do fundo' && g.maquina.nova);
  assert.strictEqual(a.J('ACAD.fila').length, 1, 'na fila para subir');
  a.v('ctx.fazSerieV3', 20, 10);
  const log = a.S().logs[f.key];
  assert.ok(/^local-/.test(log[log.length - 1].maq), 'a série aponta para o id provisório');
  a.E("trocaIdDeMaquina(ACAD.fila[0].tmp, 'uuid-real')");
  const l2 = a.S().logs[f.key];
  assert.strictEqual(l2[l2.length - 1].maq, 'uuid-real', 'ao subir, o id vira o de verdade');
  assert.strictEqual(a.S().academias.escolhas.porao[f.key], 'uuid-real');
  a.fechar();
});

test('tipo de carga: o mesmo número lido de cada jeito, e trocar vale daqui em diante', async () => {
  const a = await app();
  a.v('go', 'E');
  const t = a.vJ('ctx.tiposDeCargaV3', 0, 32.5);
  assert.strictEqual(t.tipos.length, 7);
  const barra = t.tipos.filter(x => x.k === 'barra')[0];
  assert.strictEqual(barra.un, '= 85 kg', '32,5 por lado mais a barra de 20');
  const lado = t.tipos.filter(x => x.k === 'lado')[0];
  assert.strictEqual(lado.un, '= 65 em anilhas');
  await a.v('ctx.trocaTipoDeCargaV3', 0, 'barra');
  assert.strictEqual(a.vJ('ctx.tiposDeCargaV3', 0, 10).tipos.filter(x => x.on)[0].k, 'barra');
  a.fechar();
});

test('inventário: lista as máquinas da academia e lembra o que ela marcou', async () => {
  const a = await app();
  a.E(`S.academias = escolheAcademia(null, { id: 'porao', n: 'Porão Iconiq' }, hojeISO(), Date.now());
    ACAD.maq.porao = [{ id: 'm1', academia: 'porao', modelo: null, equipamento: 'smith', apelido: 'Smith de perna', quantidade: 1, foto: null, barra: 20,
      passo: null, polia: null, peso_inicial: null, exercicios: [], situacao: 'ativa', nova: true, unida_em: null }];`);
  a.v('ctx.abreInventario');
  const i = a.vJ('ctx.inventarioV3');
  assert.strictEqual(i.maquinas.length, 1);
  assert.strictEqual(i.maquinas[0].eq, 'Smith');
  await a.v('ctx.marcaMaquina', 'm1', true);
  const j = a.vJ('ctx.inventarioV3');
  assert.strictEqual(j.maquinas[0].marca, 'tem');
  assert.strictEqual(j.confirmadas, 1);
  a.fechar();
});

test('chegando: a academia a poucos metros vem em destaque, e o voltar anda um passo', async () => {
  const a = await app();
  a.E("localStorage.setItem('lastro-local-explicado', '1')");
  a.v('ctx.abreAcademias');
  a.E(`view.academias.ponto = { lat: -3.7319, lng: -38.5 }; view.academias.precisao = 20;
    view.academias.perto = [
      { id: 'longe', nome: 'Porão Iconiq · Meireles', lat: -3.72, lng: -38.49, situacao: 'aberta', nova: false, distancia_m: 1800, maquinas: 51 },
      { id: 'aqui', nome: 'Porão Iconiq Aldeota', bairro: 'Aldeota', lat: -3.7320, lng: -38.5, situacao: 'aberta', nova: false, distancia_m: 30, maquinas: 23 }];`);
  const v = a.vJ('ctx.academiasV3');
  assert.strictEqual(v.aqui.id, 'aqui', 'a de 30 m é "você está aqui"');
  assert.deepStrictEqual(v.perto.map(x => x.id), ['longe'], 'as outras, sem repetir a de cima');
  a.v('ctx.comecaCriarAcademia');
  const c = a.vJ('ctx.academiasV3');
  assert.ok(c.criar.lat === -3.7319 && !c.criar.semPonto && c.distVoce === 0, 'o ponto é onde ela está');
  a.v('ctx.abreAjustePonto');
  assert.strictEqual(a.vJ('ctx.academiasV3').passo, 'ajustar');
  a.v('ctx.voltaNasAcademias');
  assert.strictEqual(a.vJ('ctx.academiasV3').passo, 'criar', 'do ajuste volta à criação');
  a.v('ctx.voltaNasAcademias');
  assert.strictEqual(a.vJ('ctx.academiasV3').passo, 'lista', 'da criação volta à lista');
  a.v('ctx.voltaNasAcademias');
  assert.strictEqual(a.J('view.academias'), null);
  a.fechar();
});

test('o mapa aberto sugere nome, ponto e bairro; usar a sugestão preenche', async () => {
  const a = await app();
  a.E("localStorage.setItem('lastro-local-explicado', '1')");
  a.v('ctx.abreAcademias');
  a.E("view.academias.ponto = { lat: -3.7319, lng: -38.5 }");
  a.v('ctx.comecaCriarAcademia');
  a.E("view.academias.doMapa = [{ nome: 'Porão Iconiq Aldeota', lat: -3.732, lng: -38.5001, rua: 'Avenida Dom Luís, 300', bairro: 'Aldeota', cidade: 'Fortaleza', distancia: 12 }]");
  assert.strictEqual(a.vJ('ctx.academiasV3').sugestao.nome, 'Porão Iconiq Aldeota');
  a.v('ctx.usaSugestaoDoMapa');
  const v = a.vJ('ctx.academiasV3');
  assert.ok(v.criar.nome === 'Porão Iconiq Aldeota' && v.criar.lat === -3.732 && v.criar.bairro === 'Aldeota' && v.criar.doMapa);
  assert.strictEqual(v.sugestao, null, 'usada, a sugestão sai');
  a.fechar();
});

test('sem internet: a academia nasce no aparelho, vale hoje e troca de id ao subir', async () => {
  const a = await app();
  a.E("localStorage.setItem('lastro-local-explicado', '1'); NUVEM.sessao = function () { return { u: 'x' }; }; Object.defineProperty(navigator, 'onLine', { configurable: true, get: function () { return false; } });");
  a.v('ctx.abreAcademias');
  a.E("view.academias.ponto = { lat: -3.7319, lng: -38.5 }");
  a.v('ctx.comecaCriarAcademia');
  a.v('ctx.campoDaAcademiaNova', 'nome', 'Porão Aldeota');
  await a.v('ctx.criaAcademia');
  const h = a.vJ('ctx.academiaDeHojeV3');
  assert.ok(h.k === 'academia' && /^local-/.test(h.id) && h.n === 'Porão Aldeota', 'já vale como a de hoje');
  assert.strictEqual(a.J('ACAD.acads').length, 1, 'na fila para subir');
  a.E(`ACAD.fila = [{ tmp: 'local-m', academia: '${h.id}', equipamento: 'smith', apelido: 'Smith', ex: 'x' }]`);
  a.E(`trocaIdDeAcademia('${h.id}', 'uuid-acad')`);
  assert.strictEqual(a.vJ('ctx.academiaDeHojeV3').id, 'uuid-acad');
  assert.strictEqual(a.J('ACAD.fila')[0].academia, 'uuid-acad', 'a máquina cadastrada nela segue junto');
  a.fechar();
});
