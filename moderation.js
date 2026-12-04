'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const settings = new Map();
const recentMessages = new Map();
const settingsFile = path.resolve(process.env.SETTINGS_FILE || 'data/group-settings.json');
let saveQueue = Promise.resolve();

const BUILTIN_PROFANITY = [
  'احمق', 'بی شعور', 'بیشعور', 'عوضی', 'نفهم', 'خرفت', 'آشغال',
  'idiot', 'stupid', 'moron', 'asshole', 'bastard', 'fuck', 'shit', 'bitch'
];

function normalizeWords(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function containsProfanity(text, customWords = []) {
  const normalized = ' ' + normalizeWords(text) + ' ';
  const tokens = new Set(normalized.trim().split(' ').filter(Boolean));
  const builtInMatch = BUILTIN_PROFANITY.some(word => {
    const normalizedWord = normalizeWords(word);
    return normalizedWord.includes(' ')
      ? normalized.includes(' ' + normalizedWord + ' ')
      : tokens.has(normalizedWord);
  });
  if (builtInMatch) return true;
  return customWords.some(word => {
    const normalizedWord = normalizeWords(word);
    return normalizedWord && normalized.includes(' ' + normalizedWord + ' ');
  });
}

const DEFAULTS = {
  antilink: false, antispam: false, welcome: false, goodbye: false,
  antistickerbroken: false, badword: false, antiflood: false,
  antigif: false, antivideo: false, blockedWords: []
};

async function loadSettings() {
  try {
    const stored = JSON.parse(await fs.readFile(settingsFile, 'utf8'));
    for (const [jid, value] of Object.entries(stored)) {
      settings.set(jid, { ...DEFAULTS, ...value,
        blockedWords: Array.isArray(value.blockedWords) ? value.blockedWords : [] });
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

function settingsKey(groupJid, scopeId = 'default') {
  return scopeId && scopeId !== 'default' ? String(scopeId) + '::' + groupJid : groupJid;
}

function getSettings(groupJid, scopeId = 'default') {
  const key = settingsKey(groupJid, scopeId);
  if (!settings.has(key)) settings.set(key, { ...DEFAULTS, blockedWords: [] });
  return settings.get(key);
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

async function setProtection(groupJid, name, enabled, scopeId = 'default') {
  if (!Object.hasOwn(DEFAULTS, name) || name === 'blockedWords') throw new Error('Unknown group setting');
  getSettings(groupJid, scopeId)[name] = Boolean(enabled);
  await saveSettings();
}

async function updateBlockedWord(groupJid, word, action = 'add', scopeId = 'default') {
  const clean = String(word || '').trim().toLocaleLowerCase().slice(0, 60);
  if (!clean || clean.length < 2) throw new Error('Word must contain at least 2 characters');
  const list = getSettings(groupJid, scopeId).blockedWords;
  if (action === 'add') {
    if (!list.includes(clean)) list.push(clean);
  } else if (action === 'remove') {
    const index = list.indexOf(clean);
    if (index >= 0) list.splice(index, 1);
  } else throw new Error('Unknown word action');
  await saveSettings();
  return list;
}

function getProtectionStatus(groupJid, scopeId = 'default') {
  const state = getSettings(groupJid, scopeId);
  return {
    antilink: Boolean(state.antilink),
    antispam: Boolean(state.antispam),
    antiflood: Boolean(state.antiflood),
    antistickerbroken: Boolean(state.antistickerbroken),
    badword: Boolean(state.badword),
    antigif: Boolean(state.antigif),
    antivideo: Boolean(state.antivideo),
    welcome: Boolean(state.welcome),
    goodbye: Boolean(state.goodbye),
    blockedWords: [...state.blockedWords]
  };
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

async function reject(socket, message, text, reason) {
  // A failed delete must never allow a blocked message to continue into command handling.
  // Report the moderation decision even when WhatsApp permissions prevent deletion.
  const deleted = await removeMessage(socket, message);
  const notice = deleted
    ? text
    : text + '\n⚠️ ربات نتوانست پیام را حذف کند؛ دسترسی مدیر گروه را بررسی کنید.\n⚠️ The bot could not delete the message; check its group-admin permissions.';
  try {
    await socket.sendMessage(message.key.remoteJid, { text: notice });
  } catch {
    // Keep the message blocked in the handler even if the notice cannot be sent.
  }
  return { blocked: true, reason: deleted ? reason : reason + '-delete-failed' };
}

function isValidWebp(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 30) return false;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' ||
      buffer.toString('ascii', 8, 12) !== 'WEBP') return false;

  // RIFF stores the file size minus the first 8 bytes.
  const declaredSize = buffer.readUInt32LE(4);
  if (declaredSize !== buffer.length - 8) return false;

  // Validate the complete WebP chunk table, including padding bytes.
  let offset = 12;
  let hasImagePayload = false;
  while (offset < buffer.length) {
    if (offset + 8 > buffer.length) return false;
    const chunkType = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkSize;
    const paddedEnd = dataEnd + (chunkSize % 2);
    if (dataEnd > buffer.length || paddedEnd > buffer.length) return false;
    if (['VP8 ', 'VP8L', 'VP8X', 'ANMF'].includes(chunkType) && chunkSize > 0) {
      hasImagePayload = true;
    }
    offset = paddedEnd;
  }
  return offset === buffer.length && hasImagePayload;
}

async function isDecodableWebp(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > 2 * 1024 * 1024) return false;
  try {
    const decoded = await sharp(buffer, {
      failOn: 'error',
      limitInputPixels: 16_000_000,
      sequentialRead: true
    }).rotate().raw().toBuffer({ resolveWithObject: true });
    return decoded.info.format === 'raw' &&
      decoded.info.width > 0 &&
      decoded.info.height > 0 &&
      decoded.info.channels >= 1 &&
      decoded.data.length > 0;
  } catch {
    return false;
  }
}

async function inspect({ socket, message, body, isOwner, downloadMediaMessage, scopeId = 'default' }) {
  const groupJid = message.key.remoteJid;
  if (!groupJid || !groupJid.endsWith('@g.us')) return { blocked: false };
  const state = getSettings(groupJid, scopeId);
  const active = Object.keys(DEFAULTS).some(key => key !== 'blockedWords' && state[key]) ||
    state.blockedWords.length > 0;
  if (!active || isOwner) return { blocked: false };

  const senderJid = message.key.participant || groupJid;
  let metadata;
  try { metadata = await socket.groupMetadata(groupJid); } catch { return { blocked: false }; }
  const sender = metadata.participants.find(p => p.id === senderJid);
  if (sender?.admin) return { blocked: false };

  if (state.antilink && containsLink(body)) {
    return reject(socket, message,
      '⚠️ هشدار امنیتی: ارسال لینک در این گروه مجاز نیست.\n⚠️ Security warning: links are not allowed here.',
      'antilink');
  }

  const lowerBody = String(body || '').toLocaleLowerCase();
  if (state.badword && containsProfanity(lowerBody, state.blockedWords)) {
    return reject(socket, message,
      '🚫 پیام به دلیل وجود واژه فیلترشده حذف شد.\n🚫 Message removed: it contains a filtered word.',
      'badword');
  }

  const msg = message.message || {};
  if (state.antigif && msg.videoMessage?.gifPlayback) {
    return reject(socket, message, '🚫 ارسال GIF در این گروه بسته است.\n🚫 GIFs are disabled in this group.', 'antigif');
  }
  if (state.antivideo && msg.videoMessage && !msg.videoMessage.gifPlayback) {
    return reject(socket, message, '🚫 ارسال ویدیو در این گروه بسته است.\n🚫 Videos are disabled in this group.', 'antivideo');
  }

  if (state.antistickerbroken && msg.stickerMessage) {
    if (!downloadMediaMessage) return { blocked: false };
    try {
      const media = await downloadMediaMessage(message, 'buffer', {});
      if (!isValidWebp(media) || !await isDecodableWebp(media)) {
        return reject(socket, message,
          '🧩 استیکر خراب یا نامعتبر شناسایی و حذف شد.\n🧩 A broken or invalid sticker was detected and removed.',
          'antistickerbroken');
      }
    } catch (error) {
      // A temporary download failure is not proof that the sticker is corrupt.
      return { blocked: false, reason: 'sticker-check-unavailable' };
    }
  }

  if (state.antispam || state.antiflood) {
    const now = Date.now();
    const key = scopeId + ':' + groupJid + ':' + senderJid;
    const recent = (recentMessages.get(key) || []).filter(time => now - time < 10000);
    recent.push(now);
    recentMessages.set(key, recent);
    const limit = state.antiflood ? 5 : 7;
    if (recent.length >= limit) {
      const deleted = await removeMessage(socket, message);
      recentMessages.set(key, []);
      try {
        await socket.sendMessage(groupJid, {
          text: (state.antiflood
            ? '🌊 هشدار ضدفلود: ارسال سریع پیام متوقف شد.\n🌊 Anti-flood: rapid messages are blocked.'
            : '⚠️ هشدار ضداسپم: لطفاً پیام‌های پیاپی نفرستید.\n⚠️ Anti-spam: please avoid rapid repeated messages.') +
            (deleted ? '' : '\n⚠️ حذف پیام ممکن نشد؛ دسترسی مدیر گروه را بررسی کنید. / Could not delete the message; check bot admin permissions.')
        });
      } catch {
        // The moderation decision still blocks this message.
      }
      return { blocked: true, reason: (state.antiflood ? 'antiflood' : 'antispam') + (deleted ? '' : '-delete-failed') };
    }
    if (recentMessages.size > 5000) {
      for (const [entry, times] of recentMessages) {
        if (!times.length || now - times[times.length - 1] > 60000) recentMessages.delete(entry);
      }
    }
  }
  return { blocked: false };
}

async function handleParticipantsUpdate(socket, update, scopeId = 'default') {
  const state = getSettings(update.id, scopeId);
  const action = String(update.action || '').toLowerCase();
  if (action !== 'add' && action !== 'remove') return;
  const enabled = action === 'add' ? state.welcome : state.goodbye;
  if (!enabled) return;
  let metadata;
  try { metadata = await socket.groupMetadata(update.id); }
  catch { metadata = { subject: 'گروه / Group' }; }
  for (const participant of update.participants || []) {
    const number = String(participant).split('@')[0];
    const text = action === 'add'
      ? '👋 خوش آمدی @' + number + ' به ' + metadata.subject + '\n👋 Welcome @' + number + ' to ' + metadata.subject
      : 'خداحافظ @' + number + '\nGoodbye @' + number;
    await socket.sendMessage(update.id, { text, mentions: [participant] });
  }
}

module.exports = { inspect, reject, setProtection, updateBlockedWord, getSettings, getProtectionStatus, loadSettings, handleParticipantsUpdate, isValidWebp, isDecodableWebp, containsLink, containsProfanity, BUILTIN_PROFANITY };
