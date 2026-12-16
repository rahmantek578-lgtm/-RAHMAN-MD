'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createPairPanel } = require('../pair-panel');

function response() {
  return {
    statusCode: 0, headers: {}, body: '',
    writeHead(status, headers = {}) { this.statusCode = status; this.headers = headers; },
    end(body = '') { this.body = body; this.writableEnded = true; }
  };
}

test('serves the bilingual RAHMAN-ANTI pairing dashboard without caching', async () => {
  const handler = createPairPanel({ createSession: async () => ({}) });
  const res = response();
  await handler({ url: '/pair', method: 'GET' }, res);
  assert.equal(res.statusCode, 200);
  assert.match(res.body, /RAHMAN-ANTI/);
  assert.match(res.body, /fetch\('\/health'/);
  assert.match(res.body, /نشست‌های آنلاین/);
  assert.match(res.body, /Generate Pairing Code/);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('creates a session and returns its pairing code', async () => {
  let received;
  const handler = createPairPanel({
    createSession: async (phone, owner) => {
      received = { phone, owner };
      return {
        session: { id: 'session-id', phoneNumber: phone, status: 'pairing' },
        pairingCode: '12345678',
        message: 'Use WhatsApp Linked devices'
      };
    }
  });
  const req = new EventEmitter();
  req.url = '/pair/api/create';
  req.method = 'POST';
  req.socket = { remoteAddress: '192.0.2.51' };
  const res = response();
  await handler(req, res);
  req.emit('data', Buffer.from(JSON.stringify({ phoneNumber: '93700123456', ownerNumber: '93700987654' })));
  req.emit('end');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(res.statusCode, 201);
  assert.deepEqual(received, { phone: '93700123456', owner: '93700987654' });
  assert.equal(JSON.parse(res.body).pairingCode, '12345678');
});

test('rejects oversized pairing requests without creating a session or sending twice', async () => {
  let created = false;
  const handler = createPairPanel({
    createSession: async () => { created = true; return {}; }
  });
  const req = new EventEmitter();
  req.url = '/pair/api/create';
  req.method = 'POST';
  req.socket = { remoteAddress: '192.0.2.99' };
  req.destroy = () => { req.destroyed = true; };
  const res = response();
  await handler(req, res);
  req.emit('data', Buffer.from('x'.repeat(4097)));
  assert.equal(res.statusCode, 413);
  req.emit('end');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(created, false);
  assert.equal(res.statusCode, 413);
});
