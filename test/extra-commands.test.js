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


test('tagadmin mentions only group administrators', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const socket = {
    groupMetadata: async () => ({ participants: [
      { id: '111@s.whatsapp.net', admin: 'admin' },
      { id: '222@s.whatsapp.net', admin: null },
      { id: '333@s.whatsapp.net', admin: 'superadmin' }
    ] }),
    sendMessage: async (...values) => sent.push(values)
  };
  const handled = await handle({
    command: 'tagadmin', args: [], message: { key: { id: 'm1' } },
    jid: 'group@g.us', senderJid: '111@s.whatsapp.net', socket,
    config: {}, isOwner: false, sendText: async (...values) => sent.push(values)
  });
  assert.equal(handled, true);
  assert.deepEqual(sent[0][1].mentions, ['111@s.whatsapp.net', '333@s.whatsapp.net']);
});

test('getpp sends the selected member profile image', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const socket = {
    profilePictureUrl: async jid => 'https://example.com/profile.jpg',
    sendMessage: async (...values) => sent.push(values)
  };
  const handled = await handle({
    command: 'getpp', args: [],
    message: { message: { extendedTextMessage: { contextInfo: { mentionedJid: ['222@s.whatsapp.net'] } } } },
    jid: 'group@g.us', senderJid: '111@s.whatsapp.net', socket,
    config: {}, isOwner: false, sendText: async (...values) => sent.push(values)
  });
  assert.equal(handled, true);
  assert.equal(sent[0][1].image.url, 'https://example.com/profile.jpg');
});


test('newgroup is restricted to the owner in private chat and creates a group', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  let createdWith;
  const socket = {
    groupCreate: async (subject, participants) => {
      createdWith = { subject, participants };
      return { id: 'new-group@g.us' };
    },
    groupInviteCode: async () => 'invite-code',
  };
  const handled = await handle({
    command: 'newgroup', args: ['Study', 'Group', '|', '989123456789,', '93712345678'],
    message: { key: { id: 'newgroup-1' } },
    jid: '989000000000@s.whatsapp.net',
    senderJid: '989000000000@s.whatsapp.net',
    socket, config: {}, isOwner: true,
    sendText: async (...values) => sent.push(values)
  });
  assert.equal(handled, true);
  assert.equal(createdWith.subject, 'Study Group');
  assert.deepEqual(createdWith.participants, ['989123456789@s.whatsapp.net', '93712345678@s.whatsapp.net']);
  assert.match(sent[0][1], /https:\/\/chat\.whatsapp\.com\/invite-code/);
});

test('newgroup refuses non-owners', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const handled = await handle({
    command: 'newgroup', args: ['Test', '|', '989123456789'],
    message: { key: { id: 'newgroup-2' } },
    jid: '989000000000@s.whatsapp.net',
    senderJid: '989000000000@s.whatsapp.net',
    socket: {}, config: {}, isOwner: false,
    sendText: async (...values) => sent.push(values)
  });
  assert.equal(handled, true);
  assert.match(sent[0][1], /Only the bot owner/);
});


test('requests lists pending group join requests for admins', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const socket = {
    user: { id: 'bot@s.whatsapp.net' },
    groupMetadata: async () => ({ participants: [
      { id: 'admin@s.whatsapp.net', admin: 'admin' },
      { id: 'bot@s.whatsapp.net', admin: 'admin' }
    ] }),
    groupRequestParticipantsList: async () => [{ jid: 'newmember@s.whatsapp.net' }],
    sendMessage: async (...args) => sent.push(args)
  };
  const handled = await handle({
    command: 'requests', args: [], message: { key: { id: 'req-1' } },
    jid: 'group@g.us', senderJid: 'admin@s.whatsapp.net', socket,
    config: {}, isOwner: false, sendText: async (...args) => sent.push(args)
  });
  assert.equal(handled, true);
  assert.deepEqual(sent[0][1].mentions, ['newmember@s.whatsapp.net']);
  assert.match(sent[0][1].text, /Pending join requests/);
});

test('approve processes only the mentioned pending requester', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  let update;
  const socket = {
    user: { id: 'bot@s.whatsapp.net' },
    groupMetadata: async () => ({ participants: [
      { id: 'admin@s.whatsapp.net', admin: 'admin' },
      { id: 'bot@s.whatsapp.net', admin: 'admin' }
    ] }),
    groupRequestParticipantsUpdate: async (...args) => { update = args; return [{ status: '200' }]; }
  };
  const handled = await handle({
    command: 'approve', args: [], message: { message: { extendedTextMessage: { contextInfo: { mentionedJid: ['member@s.whatsapp.net'] } } } },
    jid: 'group@g.us', senderJid: 'admin@s.whatsapp.net', socket,
    config: {}, isOwner: false, sendText: async (...args) => sent.push(args)
  });
  assert.equal(handled, true);
  assert.deepEqual(update, ['group@g.us', ['member@s.whatsapp.net'], 'approve']);
  assert.match(sent[0][1], /Join request approved/);
});


test('github command returns public repository details', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const originalFetch = global.fetch;
  global.fetch = async url => ({
    ok: true, status: 200,
    json: async () => ({ full_name: 'octo/demo', description: 'Demo', stargazers_count: 5, forks_count: 2, language: 'JavaScript', html_url: 'https://github.com/octo/demo' })
  });
  try {
    const handled = await handle({
      command: 'github', args: ['octo/demo'], message: { key: { id: 'gh-1' } },
      jid: '123@s.whatsapp.net', senderJid: '123@s.whatsapp.net', socket: {},
      config: {}, isOwner: false, sendText: async (...args) => sent.push(args)
    });
    assert.equal(handled, true);
    assert.match(sent[0][1], /octo\/demo/);
    assert.match(sent[0][1], /Stars: 5/);
  } finally { global.fetch = originalFetch; }
});

test('github command rejects malformed lookup input', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const handled = await handle({
    command: 'github', args: ['https://bad.example'], message: { key: { id: 'gh-2' } },
    jid: '123@s.whatsapp.net', senderJid: '123@s.whatsapp.net', socket: {},
    config: {}, isOwner: false, sendText: async (...args) => sent.push(args)
  });
  assert.equal(handled, true);
  assert.match(sent[0][1], /Usage: \.github/);
});


test('base64 command encodes and decodes UTF-8 text', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const run = async args => handle({
    command: 'base64', args, message: { key: { id: 'b64-test' } },
    jid: '123@s.whatsapp.net', senderJid: '123@s.whatsapp.net', socket: {},
    config: {}, isOwner: false, sendText: async (...values) => sent.push(values)
  });
  assert.equal(await run(['encode', 'سلام']), true);
  assert.match(sent[0][1], /2YXYsdit2KjYpw==/);
  assert.equal(await run(['decode', '2YXYsdit2KjYpw==']), true);
  assert.match(sent[1][1], /سلام/);
});

test('base64 command rejects malformed encoded input', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  await handle({
    command: 'base64', args: ['decode', '%%%'], message: { key: { id: 'b64-invalid' } },
    jid: '123@s.whatsapp.net', senderJid: '123@s.whatsapp.net', socket: {},
    config: {}, isOwner: false, sendText: async (...values) => sent.push(values)
  });
  assert.match(sent[0][1], /Invalid text/);
});

test('URL encode and decode commands transform text safely', async () => {
  const { handle } = require('../extra-commands');
  const sent = [];
  const common = {
    args: ['سلام دنیا'], message: { key: { id: 'url-test' } },
    jid: '123@s.whatsapp.net', senderJid: '123@s.whatsapp.net', socket: {},
    config: {}, isOwner: false, sendText: async (...values) => sent.push(values)
  };
  await handle({ ...common, command: 'urlencode' });
  assert.match(sent[0][1], /%D8%B3%D9%84%D8%A7%D9%85/);
  await handle({ ...common, command: 'urldecode', args: ['%D8%B3%D9%84%D8%A7%D9%85%20%D8%AF%D9%86%DB%8C%D8%A7'] });
  assert.match(sent[1][1], /سلام دنیا/);
});
