'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { isValidWebp, isDecodableWebp, containsLink, getProtectionStatus, containsProfanity, reject, getSettings } = require('../moderation');

function makeWebp() {
  const chunkData = Buffer.alloc(10, 0);
  const chunkHeader = Buffer.alloc(8);
  chunkHeader.write('VP8 ', 0, 'ascii');
  chunkHeader.writeUInt32LE(chunkData.length, 4);
  const body = Buffer.concat([Buffer.from('WEBP'), chunkHeader, chunkData]);
  const header = Buffer.alloc(8);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

test('accepts a structurally valid WebP RIFF container', () => {
  assert.equal(isValidWebp(makeWebp()), true);
});

test('rejects a truncated WebP file', () => {
  assert.equal(isValidWebp(makeWebp().subarray(0, 20)), false);
});

test('rejects an incorrect RIFF length', () => {
  const file = makeWebp();
  file.writeUInt32LE(file.length, 4);
  assert.equal(isValidWebp(file), false);
});

test('rejects a chunk that extends beyond the file', () => {
  const file = makeWebp();
  file.writeUInt32LE(500, 16);
  assert.equal(isValidWebp(file), false);
});

test('detects common WhatsApp, web and Telegram links', () => {
  assert.equal(containsLink('visit https://example.com'), true);
  assert.equal(containsLink('chat.whatsapp.com/abcdefgh'), true);
  assert.equal(containsLink('t.me/example'), true);
});

test('does not flag ordinary text as a link', () => {
  assert.equal(containsLink('سلام، حالت چطور است؟'), false);
});

test('returns a safe default protection status for a new group', () => {
  const status = getProtectionStatus('test-group-status@g.us');
  for (const key of ['antilink', 'antispam', 'antiflood', 'antistickerbroken', 'badword', 'antigif', 'antivideo', 'welcome', 'goodbye']) {
    assert.equal(status[key], false);
  }
  assert.deepEqual(status.blockedWords, []);
});

test('rejects a structurally valid WebP container with invalid image payload', async () => {
  assert.equal(isValidWebp(makeWebp()), true);
  assert.equal(await isDecodableWebp(makeWebp()), false);
});

test('decodes a genuine WebP image successfully', async () => {
  const image = await sharp({
    create: { width: 2, height: 2, channels: 3, background: { r: 10, g: 20, b: 30 } }
  }).webp().toBuffer();
  assert.equal(isValidWebp(image), true);
  assert.equal(await isDecodableWebp(image), true);
});

test('rejects oversized sticker buffers before decoding', async () => {
  assert.equal(await isDecodableWebp(Buffer.alloc(2 * 1024 * 1024 + 1)), false);
});

test('detects common Persian and English profanity as whole words', () => {
  assert.equal(containsProfanity('این یک آدم احمق است'), true);
  assert.equal(containsProfanity('YOU ARE STUPID!'), true);
  assert.equal(containsProfanity('یک پیام کاملاً معمولی'), false);
});

test('normalizes Arabic letter variants and zero-width characters', () => {
  assert.equal(containsProfanity('بی‌ شُعور'), true);
  assert.equal(containsProfanity('متن عادی'), false);
});

test('supports custom multi-word blocked phrases without partial-word matches', () => {
  assert.equal(containsProfanity('این عبارت بد است', ['عبارت بد']), true);
  assert.equal(containsProfanity('احمقانه نیست', ['احمق']), false);
});


test('keeps a rejected message blocked when WhatsApp refuses deletion', async () => {
  const sent = [];
  const socket = {
    sendMessage: async (jid, payload) => {
      if (payload.delete) throw new Error('not an admin');
      sent.push({ jid, payload });
    }
  };
  const message = { key: { remoteJid: 'group@g.us', id: 'message-id' } };
  const result = await reject(socket, message, 'Blocked', 'antilink');
  assert.equal(result.blocked, true);
  assert.equal(result.reason, 'antilink-delete-failed');
  assert.match(sent[0].payload.text, /check its group-admin permissions/);
});

test('keeps a rejected message blocked even if the warning cannot be sent', async () => {
  const socket = { sendMessage: async () => { throw new Error('network unavailable'); } };
  const message = { key: { remoteJid: 'group@g.us', id: 'message-id' } };
  const result = await reject(socket, message, 'Blocked', 'badword');
  assert.equal(result.blocked, true);
  assert.equal(result.reason, 'badword-delete-failed');
});


test('keeps group protection settings separate for different WhatsApp sessions', () => {
  const first = getProtectionStatus('shared-group@g.us', 'account-one');
  const second = getProtectionStatus('shared-group@g.us', 'account-two');
  assert.equal(first.antilink, false);
  assert.equal(second.antilink, false);
  getSettings('shared-group@g.us', 'account-one').antilink = true;
  assert.equal(getProtectionStatus('shared-group@g.us', 'account-one').antilink, true);
  assert.equal(getProtectionStatus('shared-group@g.us', 'account-two').antilink, false);
});
