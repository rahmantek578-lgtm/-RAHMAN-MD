'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ensureWritableDirectory, checkRuntimeStorage } = require('../storage');

test('creates a writable storage directory', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rahman-storage-'));
  try {
    const result = await ensureWritableDirectory(path.join(root, 'session'), 'session');
    assert.equal(result.writable, true);
    assert.equal(result.label, 'session');
    await fs.access(result.path);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('preflights session and settings storage locations', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rahman-runtime-'));
  try {
    const checked = await checkRuntimeStorage({
      sessionDir: path.join(root, 'session'),
      settingsFile: path.join(root, 'data', 'groups.json'),
      botSettingsFile: path.join(root, 'data', 'bot.json')
    });
    assert.equal(checked.length, 3);
    assert.ok(checked.every(item => item.writable));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
