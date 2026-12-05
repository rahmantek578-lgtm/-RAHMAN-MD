'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { handlePublicRoute } = require('../http-routes');

function response() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    writes: 0,
    writeHead(status, headers = {}) {
      this.writes++;
      this.statusCode = status;
      this.headers = headers;
    },
    end(body = '') {
      this.body = body;
      this.writableEnded = true;
    }
  };
}

test('home route redirects once to the WhatsApp pairing page', () => {
  const res = response();
  const handled = handlePublicRoute({ method: 'GET', url: '/' }, res, () => ({}));
  assert.equal(handled, true);
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.location, '/pair');
  assert.equal(res.writes, 1);
  assert.equal(res.body, '');
});

test('index path with query strings also redirects to pairing', () => {
  const res = response();
  handlePublicRoute({ method: 'GET', url: '/index.html?source=test' }, res, () => ({}));
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.location, '/pair');
  assert.equal(res.writes, 1);
});

test('health route returns current health data', () => {
  const res = response();
  handlePublicRoute({ method: 'GET', url: '/health?check=1' }, res, () => ({ status: 'waiting_for_pairing' }));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { status: 'waiting_for_pairing' });
});

test('unknown routes return JSON 404', () => {
  const res = response();
  handlePublicRoute({ method: 'GET', url: '/missing' }, res, () => ({}));
  assert.equal(res.statusCode, 404);
  assert.deepEqual(JSON.parse(res.body), { error: 'Not found' });
});
