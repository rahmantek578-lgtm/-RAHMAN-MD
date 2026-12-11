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


test('lists and removes multi-account sessions through the authenticated panel', async () => {
  const token = 'b'.repeat(40);
  let removed = '';
  const handler = createAdminPanel({
    token,
    getStatus: () => ({ status: 'online' }),
    setMode: async () => {},
    getSessions: () => [{ id: '12345678-1234-1234-1234-123456789abc', phoneNumber: '93700123456', status: 'online' }],
    removeSession: async id => { removed = id; return true; }
  });
  const listRes = makeResponse();
  const listReq = makeRequest(token);
  listReq.url = '/admin/api/sessions';
  await handler(listReq, listRes);
  assert.equal(listRes.statusCode, 200);
  assert.equal(JSON.parse(listRes.body).sessions.length, 1);

  const deleteRes = makeResponse();
  const deleteReq = makeRequest(token);
  deleteReq.url = '/admin/api/sessions/12345678-1234-1234-1234-123456789abc';
  deleteReq.method = 'DELETE';
  await handler(deleteReq, deleteRes);
  assert.equal(deleteRes.statusCode, 200);
  assert.equal(removed, '12345678-1234-1234-1234-123456789abc');
});


test('updates a single account mode without changing other sessions', async () => {
  const token = 'c'.repeat(40);
  let changed;
  const handler = createAdminPanel({
    token,
    getStatus: () => ({}),
    setMode: async () => {},
    setSessionMode: async (id, mode) => { changed = { id, mode }; }
  });
  const req = makeRequest(token);
  req.url = '/admin/api/sessions/12345678-1234-1234-1234-123456789abc/mode';
  req.method = 'POST';
  const res = makeResponse();
  const { EventEmitter } = require('node:events');
  const eventReq = Object.assign(new EventEmitter(), req);
  await handler(eventReq, res);
  eventReq.emit('data', Buffer.from(JSON.stringify({ mode: 'public' })));
  eventReq.emit('end');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(changed, { id: '12345678-1234-1234-1234-123456789abc', mode: 'public' });
});


test('rejects oversized admin mode requests without applying changes or double responses', async () => {
  const { EventEmitter } = require('node:events');
  const token = 'd'.repeat(40);
  let changes = 0;
  const handler = createAdminPanel({
    token,
    getStatus: () => ({}),
    setMode: async () => { changes++; },
    setSessionMode: async () => { changes++; }
  });
  const cases = [
    ['/admin/api/mode', 2048],
    ['/admin/api/sessions/12345678-1234-1234-1234-123456789abc/mode', 1024]
  ];
  for (const [url, limit] of cases) {
    const req = Object.assign(new EventEmitter(), makeRequest(token));
    req.url = url;
    req.method = 'POST';
    const res = makeResponse();
    await handler(req, res);
    req.emit('data', Buffer.from('x'.repeat(limit + 1)));
    assert.equal(res.statusCode, 413);
    req.emit('end');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(res.statusCode, 413);
  }
  assert.equal(changes, 0);
});
