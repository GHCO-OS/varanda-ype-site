import test from 'node:test';
import assert from 'node:assert/strict';
import { getOpenStatus } from '../shared/hours.js';

// Datas locais fixas (mês 11 = dezembro). 2026-12-05 é sábado, 12-06 domingo,
// 12-07 segunda, 12-08 terça, 12-09 quarta.
const at = (year, month, day, hour, minute = 0) => new Date(year, month, day, hour, minute);

test('sábado ao meio-dia: aberto, fecha às 15h (almoço)', () => {
  const status = getOpenStatus(at(2026, 11, 5, 12));
  assert.equal(status.open, true);
  assert.equal(status.closesLabel, '15h');
  assert.equal(status.detail, 'Aberto agora · fecha às 15h');
  assert.deepEqual(status.services, ['Almoço presencial', 'Marmitaria', 'Delivery']);
});

test('sábado às 19h: aberto, fecha às 22h30 (jantar)', () => {
  const status = getOpenStatus(at(2026, 11, 5, 19));
  assert.equal(status.open, true);
  assert.equal(status.closesLabel, '22h30');
  assert.equal(status.detail, 'Aberto agora · fecha às 22h30');
});

test('terça às 20h: aberto só delivery, fecha às 22h', () => {
  const status = getOpenStatus(at(2026, 11, 8, 20));
  assert.equal(status.open, true);
  assert.equal(status.closesLabel, '22h');
  assert.deepEqual(status.services, ['Delivery']);
});

test('quarta ao meio-dia: aberto, marmitaria e delivery do almoço', () => {
  const status = getOpenStatus(at(2026, 11, 9, 12));
  assert.equal(status.open, true);
  assert.equal(status.closesLabel, '14h30');
});

test('segunda às 10h: fechado, abre hoje às 11h', () => {
  const status = getOpenStatus(at(2026, 11, 7, 10));
  assert.equal(status.open, false);
  assert.equal(status.detail, 'Fechado agora · abre hoje às 11h');
});

test('segunda às 14h15: fechado — marmitaria de segunda fecha às 14h', () => {
  const status = getOpenStatus(at(2026, 11, 7, 14, 15));
  assert.equal(status.open, false);
  assert.equal(status.detail, 'Fechado agora · abre amanhã às 11h');
});

test('segunda às 15h: fechado, abre amanhã às 11h', () => {
  const status = getOpenStatus(at(2026, 11, 7, 15));
  assert.equal(status.open, false);
  assert.equal(status.detail, 'Fechado agora · abre amanhã às 11h');
});

test('domingo às 16h: fechado, abre amanhã às 11h', () => {
  const status = getOpenStatus(at(2026, 11, 6, 16));
  assert.equal(status.open, false);
  assert.equal(status.detail, 'Fechado agora · abre amanhã às 11h');
});

test('quarta às 16h: fechado, abre hoje às 18h (jantar)', () => {
  const status = getOpenStatus(at(2026, 11, 9, 16));
  assert.equal(status.open, false);
  assert.equal(status.detail, 'Fechado agora · abre hoje às 18h');
});
