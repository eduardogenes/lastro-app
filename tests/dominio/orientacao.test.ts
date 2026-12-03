// De que lado o corpo está na foto: frente, costas, perfil — ou nada, na dúvida.
import { test } from 'vitest';
import assert from 'node:assert';
import { orientacaoDoCorpo, orientacaoDaPose, type Ponto } from '../../src/dominio/deteccao';

/** 33 pontos: ombros em y .25, quadril em y .55; `lado` = x do ombro esquerdo menos o direito; `rosto` = visibilidade do rosto. */
function corpo(lado: number, rosto: number): Ponto[] {
  const p: Ponto[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  [0, 2, 5].forEach(i => { p[i] = { x: 0.5, y: 0.12, visibility: rosto }; });
  p[11] = { x: 0.5 + lado / 2, y: 0.25, visibility: 0.95 };
  p[12] = { x: 0.5 - lado / 2, y: 0.25, visibility: 0.95 };
  p[23] = { x: 0.55, y: 0.55, visibility: 0.9 };
  p[24] = { x: 0.45, y: 0.55, visibility: 0.9 };
  return p;
}

test('frente, costas e perfil pelos ombros e pelo rosto', () => {
  assert.strictEqual(orientacaoDoCorpo(corpo(0.34, 0.98)), 'frente');
  assert.strictEqual(orientacaoDoCorpo(corpo(-0.34, 0.05)), 'costas');
  assert.strictEqual(orientacaoDoCorpo(corpo(0.08, 0.7)), 'perfil', 'ombros estreitos');
});

test('na dúvida, nada: sinais que discordam, ombros a meio caminho, pontos não vistos', () => {
  assert.strictEqual(orientacaoDoCorpo(corpo(-0.34, 0.5)), null, 'lado diz costas, rosto não decide');
  assert.strictEqual(orientacaoDoCorpo(corpo(0.2, 0.9)), null, 'nem perfil nem frente');
  const p = corpo(0.34, 0.98); p[11].visibility = 0.1;
  assert.strictEqual(orientacaoDoCorpo(p), null);
  assert.strictEqual(orientacaoDoCorpo(null), null);
  assert.strictEqual(orientacaoDoCorpo(corpo(-0.34, 0.95)), 'frente', 'rosto muito claro vence o lado');
});

test('a orientação que a pose pede', () => {
  assert.strictEqual(orientacaoDaPose(0), 'frente');
  assert.strictEqual(orientacaoDaPose(180), 'costas');
  assert.strictEqual(orientacaoDaPose(90), 'perfil');
  assert.strictEqual(orientacaoDaPose(270), 'perfil');
});
