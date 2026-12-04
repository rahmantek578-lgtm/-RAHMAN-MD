'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

async function ensureWritableDirectory(directory, label = 'Storage') {
  const absolute = path.resolve(directory);
  await fs.mkdir(absolute, { recursive: true, mode: 0o700 });
  const probe = path.join(absolute, '.rahman-write-check-' + randomUUID());
  try {
    await fs.writeFile(probe, 'ok', { flag: 'wx', mode: 0o600 });
  } finally {
    await fs.rm(probe, { force: true }).catch(() => {});
  }
  return { path: absolute, label, writable: true };
}

async function checkRuntimeStorage({ sessionDir, settingsFile, botSettingsFile, sessionsDir, sessionsFile }) {
  const targets = [
    [sessionDir, 'WhatsApp session'],
    [path.dirname(path.resolve(settingsFile)), 'Group settings'],
    [path.dirname(path.resolve(botSettingsFile)), 'Bot settings']
  ];
  if (sessionsDir) targets.push([sessionsDir, 'Multi-account sessions']);
  if (sessionsFile) targets.push([path.dirname(path.resolve(sessionsFile)), 'Session registry']);
  const checked = [];
  for (const [directory, label] of targets) {
    checked.push(await ensureWritableDirectory(directory, label));
  }
  return checked;
}

module.exports = { ensureWritableDirectory, checkRuntimeStorage };
