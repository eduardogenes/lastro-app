// Academias e máquinas (Fase E): qual máquina serve, de onde vem a carga, o passo.
import { test } from 'vitest';
import assert from 'node:assert';
import {
  academiaAqui, academiaDeHoje, academiasDoMapa, enderecoDoMapa, escolheAcademia, lugaresDaBusca, precisaoDita, trocaIdDaAcademia, cargaDaMaquina, distanciaDita, distanciaM, lerAcademia, lerMaquina, maquinasQueServem, referenciaDeCarga,
  resolveExercicio, resolveId, type Maquina, type Modelo
} from '../../src/dominio/academias';

const maq = (id: string, ex: string[], extra: Partial<Maquina> = {}): Maquina => ({
  id, academia: 'ac', modelo: null, equipamento: 'smith', apelido: id, quantidade: 1, foto: null, barra: null, passo: null,
  polia: null, peso_inicial: null, exercicios: ex, situacao: 'ativa', nova: false, unida_em: null, ...extra
});

test('distância: a mesma conta do banco, e dita em m ou km', () => {
  assert.strictEqual(distanciaM({ lat: -3.7261, lng: -38.4987 }, { lat: -3.73, lng: -38.5 }), 457);
  assert.strictEqual(distanciaDita(118), 'a 120 m');
  assert.strictEqual(distanciaDita(1437), 'a 1,4 km');
});

test('união: o id antigo resolve no novo, e um ciclo não trava', () => {
  const porId = { a: { id: 'a', unida_em: 'b' }, b: { id: 'b', unida_em: 'c' }, c: { id: 'c', unida_em: null } };
  assert.strictEqual(resolveId('a', porId), 'c');
  const ciclo = { x: { id: 'x', unida_em: 'y' }, y: { id: 'y', unida_em: 'x' } };
  assert.ok(['x', 'y'].indexOf(resolveId('x', ciclo)) >= 0);
});

test('uma máquina só entra direto; duas pedem escolha; a lembrada vence', () => {
  const lista = [maq('smith-supino', ['supino-smith']), maq('smith-perna', ['supino-smith', 'agacho-smith']), maq('velha', ['supino-smith'], { situacao: 'saiu' })];
  assert.deepStrictEqual(maquinasQueServem('supino-smith', lista).map(m => m.id), ['smith-supino', 'smith-perna'], 'a que saiu não conta');
  assert.strictEqual(resolveExercicio('agacho-smith', lista).k, 'maquina');
  const r = resolveExercicio('supino-smith', lista);
  assert.strictEqual(r.k, 'escolher');
  const l = resolveExercicio('supino-smith', lista, { lembrada: 'smith-perna' });
  assert.ok(l.k === 'maquina' && l.maquina.id === 'smith-perna' && l.lembrada);
  assert.strictEqual(resolveExercicio('supino-smith', lista, { lembrada: 'velha' }).k, 'escolher', 'a lembrada que saiu é ignorada');
});

test('sem máquina: equivalentes que existem ali; "não trocar" vira aviso; nada serve, "não tem"', () => {
  const lista = [maq('peck', ['crucifixo-maquina'])];
  const r = resolveExercicio('crucifixo-polia', lista, { equivalentes: ['crucifixo-maquina', 'crucifixo-halter'] });
  assert.ok(r.k === 'equivalentes' && r.opcoes.length === 1 && r.opcoes[0].ex === 'crucifixo-maquina');
  assert.strictEqual(resolveExercicio('crucifixo-polia', lista, { equivalentes: ['crucifixo-maquina'], naoTrocar: true }).k, 'naoTrocar');
  assert.strictEqual(resolveExercicio('stiff', lista, { equivalentes: [] }).k, 'naoTem');
});

test('a carga segue a máquina: nela, depois no mesmo modelo, depois em qualquer lugar com aviso', () => {
  const ent = [{ t: 1, maq: 'smith-outra-academia' }, { t: 2, maq: null }, { t: 3, maq: 'smith-supino' }];
  const smith = maq('smith-supino', [], { modelo: 'hammer' });
  const modeloDe = (id: string) => (id === 'smith-outra-academia' || id === 'smith-supino' ? 'hammer' : null);
  assert.deepStrictEqual(referenciaDeCarga(ent, smith, modeloDe).entradas.map(e => e.t), [3]);
  const nova = maq('smith-novo', [], { modelo: 'hammer' });
  const m = referenciaDeCarga(ent, nova, modeloDe);
  assert.strictEqual(m.origem, 'modelo');
  assert.deepStrictEqual(m.entradas.map(e => e.t), [1, 3]);
  const q = referenciaDeCarga(ent, maq('generica', []), modeloDe);
  assert.ok(q.origem === 'qualquer' && q.deOutra, 'referência de outro aparelho, avisada');
  assert.strictEqual(referenciaDeCarga(ent, null, modeloDe).origem, 'sempre', 'sem academia, como sempre');
});

test('o passo vem da máquina, depois do modelo, depois do exercício', () => {
  const modelo: Modelo = { id: 'm', marca: 'Hammer', modelo: 'X', equipamento: 'pino', passo: 5, peso_inicial: 10, polia: '2:1' };
  assert.strictEqual(cargaDaMaquina(maq('a', [], { passo: 7 }), modelo, { passo: 2.5 }).passo, 7);
  const c = cargaDaMaquina(maq('a', []), modelo, { passo: 2.5 });
  assert.ok(c.passo === 5 && c.de === 'modelo' && c.polia === '2:1' && c.pesoInicial === 10);
  assert.strictEqual(cargaDaMaquina(null, null, { passo: 2.5 }).de, 'exercicio');
});

test('as linhas do banco viram objetos (numeric chega como texto)', () => {
  const m = lerMaquina({ id: '1', academia: 'a', equipamento: 'smith', apelido: 'Smith', quantidade: 1, barra: '20.0', exercicios: ['x', 3], situacao: 'ativa', nova: false });
  assert.ok(m && m.barra === 20 && m.exercicios.length === 1 && m.passo === null);
  const a = lerAcademia({ id: 'a', nome: 'Porão', lat: '-3.7261', lng: '-38.4987', situacao: 'fechou' });
  assert.ok(a && a.lat === -3.7261 && a.situacao === 'fechou' && a.nova);
  assert.strictEqual(lerMaquina({}), null);
});

test('a academia de hoje: a escolhida hoje, senão a última sugerida; "em casa" vale só no dia', () => {
  assert.strictEqual(academiaDeHoje(null, '2026-12-02'), null, 'sem academia, como sempre');
  let p = escolheAcademia(null, { id: 'porao', n: 'Porão Iconiq' }, '2026-12-01', 1000);
  p = escolheAcademia(p, { id: 'iron', n: 'Ironberg' }, '2026-12-01', 2000);
  p = escolheAcademia(p, { id: 'porao', n: 'Porão Iconiq' }, '2026-12-01', 3000);
  assert.strictEqual(p.minhas!.porao.vezes, 2);
  assert.deepStrictEqual(academiaDeHoje(p, '2026-12-01'), { id: 'porao', n: 'Porão Iconiq', escolhida: true });
  assert.deepStrictEqual(academiaDeHoje(p, '2026-12-02'), { id: 'porao', n: 'Porão Iconiq', escolhida: false }, 'no dia seguinte, a última vem sugerida');
  const casa = escolheAcademia(p, 'casa', '2026-12-02', 4000);
  assert.deepStrictEqual(academiaDeHoje(casa, '2026-12-02'), { casa: true, escolhida: true });
  assert.strictEqual((academiaDeHoje(casa, '2026-12-03') as { id: string }).id, 'porao');
  const deNovo = escolheAcademia(p, { id: 'porao', n: 'Porão Iconiq' }, '2026-12-01', 3500);
  assert.strictEqual(deNovo.minhas!.porao.vezes, 2, 'escolher de novo no mesmo dia não conta outra visita');
});

test('"você está aqui?": a mais perto até ~80 m; GPS ruim alarga até 150 m; a que fechou não vem', () => {
  const perto = [{ id: 'b', distancia_m: 60 }, { id: 'a', distancia_m: 30 }, { id: 'c', distancia_m: 120 }];
  assert.strictEqual(academiaAqui(perto, 20)!.id, 'a');
  assert.strictEqual(academiaAqui([{ id: 'c', distancia_m: 120 }], 20), null, 'longe demais com GPS bom');
  assert.strictEqual(academiaAqui([{ id: 'c', distancia_m: 120 }], 180)!.id, 'c', 'GPS ruim: raio maior');
  assert.strictEqual(academiaAqui([{ id: 'x', distancia_m: 10, situacao: 'fechou' }], 20), null);
  assert.strictEqual(precisaoDita(23), '±25 m');
  assert.strictEqual(precisaoDita(1840), '±1,8 km');
});

test('o mapa aberto: academias com nome e perto, o endereço e a busca', () => {
  const ponto = { lat: -3.7319, lng: -38.5000 };
  const resp = { elements: [
    { type: 'node', lat: -3.7320, lon: -38.5001, tags: { name: 'Porão Iconiq Aldeota', 'addr:street': 'Avenida Dom Luís', 'addr:housenumber': '300' } },
    { type: 'way', center: { lat: -3.7330, lon: -38.5000 }, tags: { name: 'Smart Fit' } },
    { type: 'node', lat: -3.7319, lon: -38.5000, tags: {} },
    { type: 'node', lat: -3.7500, lon: -38.5000, tags: { name: 'Longe' } }
  ] };
  const l = academiasDoMapa(resp, ponto);
  assert.deepStrictEqual(l.map(x => x.nome), ['Porão Iconiq Aldeota', 'Smart Fit'], 'sem nome e longe ficam de fora; a mais perto primeiro');
  assert.strictEqual(l[0].rua, 'Avenida Dom Luís, 300');
  assert.deepStrictEqual(academiasDoMapa(null, ponto), []);
  assert.deepStrictEqual(enderecoDoMapa({ address: { road: 'Avenida Dom Luís', house_number: '300', suburb: 'Aldeota', city: 'Fortaleza' } }),
    { rua: 'Avenida Dom Luís, 300', bairro: 'Aldeota', cidade: 'Fortaleza' });
  assert.deepStrictEqual(enderecoDoMapa({}), { rua: null, bairro: null, cidade: null });
  const b = lugaresDaBusca([{ display_name: 'Avenida Dom Luís, Aldeota, Fortaleza, Ceará, Brasil', lat: '-3.73201', lon: '-38.49999' }, { display_name: 'x' }]);
  assert.deepStrictEqual(b, [{ n: 'Avenida Dom Luís, Aldeota, Fortaleza', lat: -3.732, lng: -38.5 }]);
});

test('academia criada sem internet: o id provisório vira o do banco na parte pessoal', () => {
  let p = escolheAcademia(null, { id: 'local-a1', n: 'Porão Aldeota' }, '2026-12-02', 1000);
  p.escolhas = { 'local-a1': { supino: 'local-m1' } };
  p = trocaIdDaAcademia(p, 'local-a1', 'uuid-a');
  assert.ok(p.minhas!['uuid-a'] && !p.minhas!['local-a1']);
  assert.strictEqual(p.hoje!.id, 'uuid-a');
  assert.strictEqual(p.escolhas!['uuid-a'].supino, 'local-m1');
});
