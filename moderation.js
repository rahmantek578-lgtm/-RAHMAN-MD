'use strict';

// Per-process group protection settings. Both protections are opt-in.
const settings = new Map();
const recentMessages = new Map();

function getSettings(groupJid) {
  if (!settings.has(groupJid)) {
    settings.set(groupJid, { antilink: false, antispam: false });
  }
  return settings.get(groupJid);
}

function setProtection(groupJid, name, enabled) {
  if (!['antilink', 'antispam'].includes(name)) {
    throw new Error('Unknown protection setting');
  }
  getSettings(groupJid)[name] = Boolean(enabled);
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
    const deleted = await removeMessage(socket, message);
    if (deleted) {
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

module.exports = { inspect, setProtection };
