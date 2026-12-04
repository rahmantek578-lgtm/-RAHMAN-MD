'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const file = path.resolve(process.env.BOT_SETTINGS_FILE || 'data/bot-settings.json');
let state = { mode: String(process.env.MODE || 'private').toLowerCase() === 'public' ? 'public' : 'private' };
let queue = Promise.resolve();

async function load() {
  try {
    const saved = JSON.parse(await fs.readFile(file, 'utf8'));
    if (saved && ['public', 'private'].includes(saved.mode)) state.mode = saved.mode;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return { ...state };
}

async function setMode(mode) {
  if (!['public', 'private'].includes(mode)) throw new Error('Invalid bot mode');
  state.mode = mode;
  const snapshot = { ...state };
  queue = queue.then(async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temporary = file + '.tmp';
    await fs.writeFile(temporary, JSON.stringify(snapshot, null, 2), { mode: 0o600 });
    await fs.rename(temporary, file);
  });
  await queue;
  return state.mode;
}

function getMode() {
  return state.mode;
}

module.exports = { load, setMode, getMode };
