'use strict';

const http = require('node:http');
const pino = require('pino');
const config = require('./config');
const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
let currentMode = config.mode;
let socket;

function normalizeJid(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}
function isOwner(jid) {
  return Boolean(config.ownerNumber) && normalizeJid(jid) === config.ownerNumber;
}
function startHealthServer() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: socket && socket.user ? 'online' : 'starting', bot: config.botName, mode: currentMode }));
  });
  server.listen(config.port, '0.0.0.0', () => logger.info({ port: config.port }, 'Health server ready'));
}
async function handleMessage(message) {
  if (!message.message || message.key.fromMe) return;
  const jid = message.key.remoteJid;
  if (!jid || jid === 'status@broadcast') return;
  const body = message.message.conversation || message.message.extendedTextMessage?.text || message.message.imageMessage?.caption || '';
  const input = body.trim();
  if (!input.startsWith(config.prefix)) return;
  const parts = input.slice(config.prefix.length).trim().split(/\\s+/);
  const command = (parts.shift() || '').toLowerCase();
  const args = parts;
  const owner = isOwner(message.key.participant || jid);
  if (currentMode === 'private' && !owner) {
    return socket.sendMessage(jid, { text: '🔒 ربات در حالت خصوصی است.\n🔒 Bot is in private mode.' }, { quoted: message });
  }
  if (command === 'ping') {
    return socket.sendMessage(jid, { text: '🏓 PONG! RAHMAN-MD is active.\n🏓 ربات رحمان فعال است.' }, { quoted: message });
  }
  if (command === 'menu' || command === 'help') {
    const menu = '╭━━━〔 RAHMAN-MD 〕━━━╮\n┃ .menu  — Show menu\n┃ .ping  — Check bot status\n┃ .owner — Owner information\n┃ .mode public/private — Owner only\n╰━━━━━━━━━━━━━━━━━━╯\n\n╭━━━〔 منوی رحمان 〕━━━╮\n┃ .menu  — نمایش منو\n┃ .ping  — بررسی فعال بودن\n┃ .owner — اطلاعات مالک\n┃ .mode public/private — فقط مالک\n╰━━━━━━━━━━━━━━━━━━╯\n\nMode / حالت: ' + currentMode + '\nPrefix / پیشوند: ' + config.prefix;
    return socket.sendMessage(jid, { text: menu }, { quoted: message });
  }
  if (command === 'owner') {
    return socket.sendMessage(jid, { text: '👑 ' + config.ownerName + '\n📞 ' + (config.ownerNumber || 'OWNER_NUMBER تنظیم نشده') }, { quoted: message });
  }
  if (command === 'mode') {
    if (!owner) return socket.sendMessage(jid, { text: '⛔ فقط مالک می‌تواند حالت ربات را تغییر دهد.\n⛔ Only the owner can change the bot mode.' }, { quoted: message });
    const requested = (args[0] || '').toLowerCase();
    if (!['public', 'private'].includes(requested)) return socket.sendMessage(jid, { text: 'Usage: .mode public OR .mode private\nروش استفاده: .mode public یا .mode private' }, { quoted: message });
    currentMode = requested;
    return socket.sendMessage(jid, { text: requested === 'public' ? '🌐 حالت عمومی فعال شد.\n🌐 Public mode enabled.' : '🔒 حالت خصوصی فعال شد.\n🔒 Private mode enabled.' }, { quoted: message });
  }
  return socket.sendMessage(jid, { text: '❔ دستور پیدا نشد: ' + config.prefix + command + '\nUnknown command. Use ' + config.prefix + 'menu' }, { quoted: message });
}
async function startBot() {
  const baileys = await import('@whiskeysockets/baileys');
  const makeWASocket = baileys.default;
  const useMultiFileAuthState = baileys.useMultiFileAuthState;
  const DisconnectReason = baileys.DisconnectReason;
  const fetchLatestBaileysVersion = baileys.fetchLatestBaileysVersion;
  const auth = await useMultiFileAuthState(config.sessionDir);
  const versionInfo = await fetchLatestBaileysVersion();
  socket = makeWASocket({ version: versionInfo.version, auth: auth.state, logger: logger.child({ level: 'silent' }), browser: ['RAHMAN-MD', 'Chrome', '1.0.0'], markOnlineOnConnect: false, syncFullHistory: false });
  socket.ev.on('creds.update', auth.saveCreds);
  socket.ev.on('connection.update', async (update) => {
    if (update.connection === 'open') logger.info('RAHMAN-MD connected successfully.');
    if (update.connection === 'close') {
      const status = update.lastDisconnect?.error?.output?.statusCode;
      const reconnect = status !== DisconnectReason.loggedOut;
      logger.warn({ status, reconnect }, 'WhatsApp connection closed');
      if (reconnect) setTimeout(() => startBot().catch(err => logger.error(err)), 3000);
    }
    if (update.qr && !config.phoneNumber) {
      const qrTerminal = await import('qrcode-terminal');
      qrTerminal.default.generate(update.qr, { small: true });
    }
  });
  socket.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const message of messages) {
      try { await handleMessage(message); } catch (error) { logger.error({ error }, 'Message handler failed'); }
    }
  });
  if (config.phoneNumber && !auth.state.creds.registered) {
    if (!/^\\d{8,15}$/.test(config.phoneNumber)) throw new Error('PHONE_NUMBER must contain 8-15 digits, country code included, without + or spaces.');
    const pairingCode = await socket.requestPairingCode(config.phoneNumber);
    logger.info('Pairing code generated. Keep it private and enter it only in WhatsApp Linked devices.');
    console.log('\nRAHMAN-MD PAIRING CODE: ' + pairingCode + '\n');
  }
}
startHealthServer();
startBot().catch(error => { logger.error({ error }, 'Bot startup failed'); process.exitCode = 1; });
process.on('unhandledRejection', error => logger.error({ error }, 'Unhandled rejection'));
process.on('uncaughtException', error => { logger.fatal({ error }, 'Uncaught exception'); process.exit(1); });
