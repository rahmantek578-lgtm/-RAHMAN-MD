'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAdminPanel } = require('../admin-panel');

function makeRequest(token, ip = '127.0.0.1') {
  const headers = token ? { authorization: 'Bearer ' + token } : {};
  return {
    url: '/admin/api/status',
    method: 'GET',
    headers,
    socket: { remoteAddress: ip }
  };
}

function makeResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    writeHead(code, headers = {}) { this.statusCode = code; this.headers = headers; },
    end(body = '') { this.body = body; this.writableEnded = true; }
  };
}

test('rate-limits repeated failed admin authentication attempts by IP', async () => {
  const handler = createAdminPanel({
    token: 'x'.repeat(40),
    getStatus: () => ({ status: 'online' }),
    setMode: async () => {}
  });
  for (let i = 0; i < 8; i++) {
    const res = makeResponse();
    await handler(makeRequest('wrong-token'), res);
    assert.equal(res.statusCode, 401);
  }
  const limited = makeResponse();
  await handler(makeRequest('wrong-token'), limited);
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.headers['retry-after'], '600');
});

test('allows a valid admin token and returns status', async () => {
  const token = 'a'.repeat(40);
  const handler = createAdminPanel({
    token,
    getStatus: () => ({ status: 'online' }),
    setMode: async () => {}
  });
  const res = makeResponse();
  await handler(makeRequest(token), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { status: 'online' });
});
