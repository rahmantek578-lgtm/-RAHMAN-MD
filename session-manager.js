'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const DATA_FILE = path.resolve(process.env.SESSIONS_FILE || 'data/sessions.json');
const ROOT = path.resolve(process.env.SESSIONS_DIR || 'sessions');
const configuredLimit = Number.parseInt(process.env.MAX_SESSIONS || '150', 10);
const MAX_SESSIONS = Number.isFinite(configuredLimit)
  ? Math.max(1, Math.min(500, configuredLimit))
  : 150;
const sessions = new Map();
let saveQueue = Promise.resolve();
let baileysPromise;

function cleanNumber(value) {
  return String(value || '').replace(/[^0-9]/g, '');
}

function publicSession(session) {
  return {
    id: session.id,
    phoneNumber: session.phoneNumber,
    status: session.status,
    mode: session.mode,
    createdAt: session.createdAt,
    connectedAt: session.connectedAt || null
  };
}

async function persist() {
  const rows = [...sessions.values()].map(s => ({
    id: s.id, phoneNumber: s.phoneNumber, ownerNumber: s.ownerNumber,
    mode: s.mode, createdAt: s.createdAt
  }));
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    const temp = DATA_FILE + '.tmp';
    await fs.writeFile(temp, JSON.stringify(rows, null, 2), { mode: 0o600 });
    await fs.rename(temp, DATA_FILE);
  });
  return saveQueue;
}

async function load(onMessage, onParticipants, logger) {
  await fs.mkdir(ROOT, { recursive: true, mode: 0o700 });
  let rows = [];
  try { rows = JSON.parse(await fs.readFile(DATA_FILE, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!Array.isArray(rows)) throw new Error('Invalid sessions registry file');
  for (const row of rows.slice(0, MAX_SESSIONS)) {
    if (!row || !/^[a-f0-9-]{36}$/i.test(row.id)) continue;
    const phoneNumber = cleanNumber(row.phoneNumber);
    if (!/^\d{8,15}$/.test(phoneNumber)) continue;
    const session = {
      id: row.id, phoneNumber, ownerNumber: cleanNumber(row.ownerNumber),
      mode: ['public', 'private'].includes(row.mode) ? row.mode : 'private',
      createdAt: row.createdAt || new Date().toISOString(),
      status: 'starting', socket: null, reconnectTimer: null,
      onMessage, onParticipants, logger
    };
    sessions.set(session.id, session);
    await connect(session);
  }
}

async function getBaileys() {
  if (!baileysPromise) baileysPromise = import('@whiskeysockets/baileys');
  return baileysPromise;
}

async function connect(session) {
  if (session.closing || session.socket) return;
  if (session.connecting) return session.connecting;
  const attempt = connectOnce(session);
  session.connecting = attempt;
  try {
    return await attempt;
  } finally {
    if (session.connecting === attempt) session.connecting = null;
  }
}

async function connectOnce(session) {
  if (session.closing || session.socket) return;
  const baileys = await getBaileys();
  if (session.closing) return;
  const makeWASocket = baileys.default;
  const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = baileys;
  const authDir = path.join(ROOT, session.id);
  await fs.mkdir(authDir, { recursive: true, mode: 0o700 });
  if (session.closing) return;
  const auth = await useMultiFileAuthState(authDir);
  if (session.closing) return;
  session.auth = auth;
  const versionInfo = await fetchLatestBaileysVersion();
  if (session.closing) return;
  const socket = makeWASocket({
    version: versionInfo.version, auth: auth.state,
    logger: session.logger.child({ level: 'silent', sessionId: session.id }),
    browser: ['RAHMAN-MD', 'Chrome', '1.0.0'],
    markOnlineOnConnect: false, syncFullHistory: false
  });
  session.socket = socket;
  session.status = auth.state.creds.registered ? 'connecting' : 'pairing';
  socket.ev.on('creds.update', auth.saveCreds);
  socket.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const message of messages) {
      try { await session.onMessage(message, session); }
      catch (error) { session.logger.error({ error, sessionId: session.id }, 'Multi-session message handler failed'); }
    }
  });
  socket.ev.on('group-participants.update', update => {
    Promise.resolve(session.onParticipants(socket, update, session))
      .catch(error => session.logger.error({ error, sessionId: session.id }, 'Multi-session participant handler failed'));
  });
  socket.ev.on('connection.update', update => {
    if (update.connection === 'open') {
      session.status = 'online';
      session.connectedAt = new Date().toISOString();
      session.logger.info({ sessionId: session.id }, 'Multi-session WhatsApp connected.');
      if (!session.activationNoticeSent && session.ownerNumber) {
        session.activationNoticeSent = true;
        const notice = [
          '✦ ʀᴀʜᴍᴀɴ-ᴍᴅ ᴄᴏɴɴᴇᴄᴛᴇᴅ ✅',
          '',
          '━━━〔 ✦ ᴀᴄᴛɪᴠᴇ ✦ 〕━━━',
          '',
          '│ ⚡ sᴛᴀᴛᴜs : *ᴀᴄᴛɪᴠᴀᴛᴇᴅ*',
          '│ 🤖 ʙᴏᴛ : *RAHMAN-MD*',
          '│ 📜 ᴛʏᴘᴇ .menu',
          '│ 🔢 ᴠᴇʀsɪᴏɴ : *v-7.1.0*',
          '───────────────',
          '',
          '> *ᴘᴏᴡᴇʀᴇᴅ ʙʏ ʀᴀɪs ʀᴀʜᴍᴀɴ*'
        ].join('\n');
        require('sharp')(require('node:fs').readFileSync(__dirname + '/assets/rahman-connected.svg'))
          .png()
          .toBuffer()
          .then(image => socket.sendMessage(session.ownerNumber + '@s.whatsapp.net', {
            image, mimetype: 'image/png', caption: notice
          }))
          .catch(error => session.logger.warn({ error, sessionId: session.id }, 'Could not send activation image and notice'));
      }
    }
    if (update.connection === 'close') {
      session.socket = null;
      const status = update.lastDisconnect?.error?.output?.statusCode;
      session.status = status === DisconnectReason.loggedOut ? 'loggedOut' : 'offline';
      if (status !== DisconnectReason.loggedOut && !session.closing && !session.reconnectTimer) {
        session.reconnectTimer = setTimeout(() => {
          session.reconnectTimer = null;
          connect(session).catch(error => session.logger.error({ error, sessionId: session.id }, 'Multi-session reconnect failed'));
        }, 4000);
      }
    }
  });
  return { auth, socket };
}

async function create(phoneValue, onMessage, onParticipants, logger) {
  const phoneNumber = cleanNumber(phoneValue);
  const ownerNumber = phoneNumber;
  if (!/^\d{8,15}$/.test(phoneNumber)) throw new Error('شماره واتساپ باید با کد کشور و ۸ تا ۱۵ رقم باشد. / Enter 8–15 digits including country code.');
  if (sessions.size >= MAX_SESSIONS) throw new Error('ظرفیت اتصال‌ها تکمیل است. / Session capacity reached.');
  if ([...sessions.values()].some(s => s.phoneNumber === phoneNumber)) throw new Error('این شماره قبلاً اضافه شده است. / This number is already registered.');
  const session = {
    id: randomUUID(), phoneNumber, ownerNumber,
    mode: 'private', createdAt: new Date().toISOString(),
    status: 'starting', socket: null, reconnectTimer: null,
    onMessage, onParticipants, logger
  };
  sessions.set(session.id, session);
  await persist();
  try {
    const result = await connect(session);
    if (!result?.socket || !result?.auth) {
      throw new Error('اتصال واتساپ ساخته نشد. دوباره تلاش کن. / WhatsApp socket was not created.');
    }

    // Wait for the underlying WebSocket to open instead of relying only on
    // a fixed delay, which can expire before slow hosting/network startup.
    await result.socket.waitForSocketOpen();
    await new Promise(resolve => setTimeout(resolve, 1500));

    if (session.closing || session.socket !== result.socket) {
      throw new Error('اتصال واتساپ پیش از ساخت کد قطع شد. دوباره درخواست بده. / WhatsApp connection closed before the pairing code was created.');
    }

    if (result.auth.state.creds.registered || result.socket.user) {
      return { session: publicSession(session), pairingCode: null, message: 'این شماره از قبل متصل است. / This number is already linked.' };
    }

    const pairingCode = await result.socket.requestPairingCode(phoneNumber);
    return { session: publicSession(session), pairingCode, message: 'کد را فقط در بخش Linked devices واتساپ وارد کن. / Enter the code only in WhatsApp Linked devices.' };
  } catch (error) {
    // Stop reconnect attempts and close any partially-created socket before
    // removing its persisted session data.
    session.closing = true;
    if (session.reconnectTimer) clearTimeout(session.reconnectTimer);
    try { session.socket?.end(error); } catch {}
    session.socket = null;
    sessions.delete(session.id);
    await fs.rm(path.join(ROOT, session.id), { recursive: true, force: true }).catch(() => {});
    await persist();
    throw error;
  }
}

async function remove(id) {
  const session = sessions.get(id);
  if (!session) return false;
  session.closing = true;
  if (session.reconnectTimer) clearTimeout(session.reconnectTimer);
  try { session.socket?.end(new Error('Session removed by owner')); } catch {}
  sessions.delete(id);
  await fs.rm(path.join(ROOT, id), { recursive: true, force: true });
  await persist();
  return true;
}

function list() { return [...sessions.values()].map(publicSession); }
function get(id) { const s = sessions.get(id); return s ? publicSession(s) : null; }
function getSession(id) { return sessions.get(id) || null; }
async function setMode(id, mode) {
  if (!['public', 'private'].includes(mode)) throw new Error('Invalid mode');
  const session = sessions.get(id);
  if (!session) throw new Error('Session not found');
  session.mode = mode;
  await persist();
  return mode;
}
function getMaxSessions() { return MAX_SESSIONS; }

async function closeAll() {
  for (const s of sessions.values()) {
    s.closing = true;
    if (s.reconnectTimer) clearTimeout(s.reconnectTimer);
    try { s.socket?.end(new Error('Server shutting down')); } catch {}
  }
}

module.exports = { load, create, remove, list, get, getSession, setMode, getMaxSessions, closeAll };
