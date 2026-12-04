'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateDownloadUrl } = require('../media-tools');

test('direct download accepts only HTTPS hosts explicitly allowlisted', () => {
  process.env.MEDIA_ALLOWED_HOSTS = 'example.com,cdn.example.net';
  assert.equal(validateDownloadUrl('https://cdn.example.net/media/file.mp4').hostname, 'cdn.example.net');
  assert.throws(() => validateDownloadUrl('http://cdn.example.net/file.mp4'));
  assert.throws(() => validateDownloadUrl('https://notexample.com/file.mp4'));
  assert.throws(() => validateDownloadUrl('https://127.0.0.1/private'));
  assert.throws(() => validateDownloadUrl('https://user:pass@example.com/file.mp4'));
});

test('direct download rejects local and unapproved hostnames', () => {
  process.env.MEDIA_ALLOWED_HOSTS = 'example.com';
  assert.throws(() => validateDownloadUrl('https://localhost/admin'));
  assert.throws(() => validateDownloadUrl('https://router.local/admin'));
  assert.throws(() => validateDownloadUrl('https://example.org/file.mp4'));
});
