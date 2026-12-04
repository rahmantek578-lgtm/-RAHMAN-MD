'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const settings = new Map();
const recentMessages = new Map();
const settingsFile = path.resolve(process.env.SETTINGS_FILE || 'data/group-settings.json');
let saveQueue = Promise.resolve();

async function loadSettings() {
  try {
    const stored = JSON.parse(await fs.readFile(settingsFile, 'utf8'));
    for (const [jid, value] of Object.entries(stored)) {
      settings.set(jid, {
        antilink: Boolean(value.antilink),
        antispam: Boolean(value.antispam),
        welcome: Boolean(value.welcome),
        goodbye: Boolean(value.goodbye)
      });
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function getSettings(groupJid) {
  if (!settings.has(groupJid)) {
    settings.set(groupJid, { antilink: false, antispam: false, welcome: false, goodbye: false });
  }
  return settings.get(groupJid);
}

function saveSettings() {
  const snapshot = Object.fromEntries(settings);
  saveQueue = saveQueue.then(async () => {
    await fs.mkdir(path.dirname(settingsFile), { recursive: true });
    const tempFile = settingsFile + '.tmp';
    await fs.writeFile(tempFile, JSON.stringify(snapshot, null, 2), { mode: 0o600 });
    await fs.rename(tempFile, settingsFile);
  });
  return saveQueue;
}

async function setProtection(groupJid, name, enabled) {
  if (!['antilink', 'antispam', 'welcome', 'goodbye'].includes(name)) {
    throw new Error('Unknown group setting');
  }
  getSettings(groupJid)[name] = Boolean(enabled);
  await saveSettings();
}

function containsLink(text) {
  return /(?:https?:\/\/|www\.|chat\.whatsapp\.com\/|wa\.me\/|t\.me\/)[^\s]+/i.test(text);
}

async function removeMessage(socket, message) {
  try {
    await socket.sendMessage(message.key.remoteJid, { delete: message.key });
    return true;
  } catch {
    return false;
  }
}

async function inspect({ socket, message, body, isOwner }) {
  const groupJid = message.key.remoteJid;
  if (!groupJid || !groupJid.endsWith('@g.us')) return { blocked: false };
  const state = getSettings(groupJid);
  if (!state.antilink && !state.antispam) return { blocked: false };

  const senderJid = message.key.participant || groupJid;
  if (isOwner) return { blocked: false };

  let metadata;
  try {
    metadata = await socket.groupMetadata(groupJid);
  } catch {
    return { blocked: false };
  }
  const sender = metadata.participants.find(p => p.id === senderJid);
  if (sender?.admin) return { blocked: false };

  if (state.antilink && containsLink(body)) {
    if (await removeMessage(socket, message)) {
      await socket.sendMessage(groupJid, {
        text: '⚠️ هشدار امنیتی: ارسال لینک در این گروه مجاز نیست.\n⚠️ Security warning: links are not allowed in this group.'
      });
      return { blocked: true, reason: 'antilink' };
    }
  }

  if (state.antispam) {
    const now = Date.now();
    const key = groupJid + ':' + senderJid;
    const recent = (recentMessages.get(key) || []).filter(time => now - time < 10000);
    recent.push(now);
    recentMessages.set(key, recent);
    if (recent.length >= 7) {
      const deleted = await removeMessage(socket, message);
      recentMessages.set(key, []);
      if (deleted) {
        await socket.sendMessage(groupJid, {
          text: '⚠️ هشدار ضداسپم: لطفاً پیام‌های پیاپی نفرستید.\n⚠️ Anti-spam warning: please avoid rapid repeated messages.'
        });
        return { blocked: true, reason: 'antispam' };
      }
    }
    if (recentMessages.size > 5000) {
      for (const [entry, times] of recentMessages) {
        if (!times.length || now - times[times.length - 1] > 60000) recentMessages.delete(entry);
      }
    }
  }
  return { blocked: false };
}

async function handleParticipantsUpdate(socket, update) {
  const state = getSettings(update.id);
  const action = String(update.action || '').toLowerCase();
  if (action !== 'add' && action !== 'remove') return;
  const enabled = action === 'add' ? state.welcome : state.goodbye;
  if (!enabled) return;

  let metadata;
  try {
    metadata = await socket.groupMetadata(update.id);
  } catch {
    metadata = { subject: 'گروه / Group' };
  }

  for (const participant of update.participants || []) {
    const number = String(participant).split('@')[0];
    const text = action === 'add'
      ? '👋 خوش آمدی @' + number + ' به ' + metadata.subject + '\n👋 Welcome @' + number + ' to ' + metadata.subject
      : 'خداحافظ @' + number + '\nGoodbye @' + number;
    await socket.sendMessage(update.id, { text, mentions: [participant] });
  }
}

module.exports = { inspect, setProtection, loadSettings, handleParticipantsUpdate };
