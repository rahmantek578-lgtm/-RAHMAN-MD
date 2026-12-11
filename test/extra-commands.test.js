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


test('jid and id commands work in private chats', async () => {
  const { handle } = require('../extra-commands');
  for (const command of ['jid', 'id']) {
    const sent = [];
    const handled = await handle({
      command,
      args: [],
      message: { key: { id: 'message-1' } },
      jid: '12345@s.whatsapp.net',
      senderJid: '12345@s.whatsapp.net',
      socket: {},
      config: {},
      isOwner: false,
      sendText: async (...values) => sent.push(values)
    });
    assert.equal(handled, true);
    assert.match(sent[0][1], /Chat ID: 12345@s\.whatsapp\.net/);
    assert.match(sent[0][1], /Sender ID: 12345@s\.whatsapp\.net/);
  }
});

test('group administration commands remain unavailable in private chats', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const handled = await handle({
    command: 'admins',
    args: [],
    message: { key: { id: 'message-2' } },
    jid: '12345@s.whatsapp.net',
    senderJid: '12345@s.whatsapp.net',
    socket: {},
    config: {},
    isOwner: false,
    sendText: async (...values) => sent.push(values)
  });
  assert.equal(handled, true);
  assert.match(sent[0][1], /This command works in groups only/);
});
