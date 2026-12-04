'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { safeCalculate } = require('../extra-commands');

test('calculator respects arithmetic precedence and parentheses', () => {
  assert.equal(safeCalculate('(12 + 8) * 3'), 60);
  assert.equal(safeCalculate('2 + 3 * 4'), 14);
  assert.equal(safeCalculate('-5 + 2.5'), -2.5);
  assert.equal(safeCalculate('10 % 4'), 2);
});

test('calculator rejects code, invalid syntax and division by zero', () => {
  assert.throws(() => safeCalculate('process.exit()'));
  assert.throws(() => safeCalculate('1 / 0'));
  assert.throws(() => safeCalculate('2 +'));
  assert.throws(() => safeCalculate('1;2'));
});
