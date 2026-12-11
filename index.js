'use strict';

require('dotenv').config();

const http = require('node:http');
const { AsyncLocalStorage } = require('node:async_hooks');
const pino = require('pino');
const sharp = require('sharp');
const config = require('./config');
const ai = require('./ai');
const moderation = require('./moderation');
const botSettings = require('./bot-settings');
const extraCommands = require('./extra-commands');
const { createAdminPanel } = require('./admin-panel');
const mediaTools = require('./media-tools');
const storage = require('./storage');
const sessionManager = require('./session-manager');
const { createPairPanel } = require('./pair-panel');
const { handlePublicRoute } = require('./http-routes');
const sessionContext = new AsyncLocalStorage();


const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
const startedAt = Date.now();
let currentMode = config.mode;
let socket;
let pairingRequested = false;
let activationNoticeSent = false;
let reconnectTimer;
let reconnecting = false;
let shuttingDown = false;
let healthServer;
let downloadMediaMessageFn;

function normalizeJid(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}

function getContext() { return sessionContext.getStore() || null; }
function getCurrentSocket() { const context = getContext(); return context ? context.socket : socket; }
function getCurrentMode() { return getContext()?.mode || currentMode; }
async function setCurrentMode(mode) {
  const context = getContext();
  if (context) { context.mode = mode; await sessionManager.setMode(context.id, mode); return mode; }
  currentMode = await botSettings.setMode(mode);
  return currentMode;
}
function isOwner(jid) {
  const ownerNumber = getContext()?.ownerNumber || config.ownerNumber;
  return Boolean(ownerNumber) && normalizeJid(jid) === ownerNumber;
}

function startHealthServer() {
  const adminHandler = createAdminPanel({
    token: config.adminToken,
    getStatus: () => ({
      status: (socket && socket.user) || sessionManager.list().some(item => item.status === 'online') ? 'online' : 'waiting_for_pairing',
      bot: config.botName,
      mode: currentMode,
      ownerConfigured: Boolean(config.ownerNumber),
      aiProvider: ai.defaultProvider,
      additionalSessions: sessionManager.list().length,
      maxSessions: sessionManager.getMaxSessions()
    }),
    setMode: async mode => { currentMode = await botSettings.setMode(mode); },
    getSessions: () => sessionManager.list(),
    removeSession: id => sessionManager.remove(id),
    setSessionMode: (id, mode) => sessionManager.setMode(id, mode)
  });
  const pairHandler = createPairPanel({
    createSession: phone => sessionManager.create(
      phone,
      (message, session) => sessionContext.run(session, () => handleMessage(message)),
      (sessionSocket, update, session) => sessionContext.run(session, () => moderation.handleParticipantsUpdate(sessionSocket, update, session.id)),
      logger
    )
  });
  healthServer = http.createServer(async (req, res) => {
    try {
      if (await pairHandler(req, res)) return;
      if (await adminHandler(req, res)) return;
    } catch (error) {
      logger.error({ error }, 'Admin panel request failed');
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      if (!res.writableEnded) res.end(JSON.stringify({ error: 'Internal server error' }));
      return;
    }
    return handlePublicRoute(req, res, () => {
      const activeSessions = sessionManager.list().filter(item => item.status === 'online').length;
      const online = Boolean((socket && socket.user) || activeSessions > 0);
      return {
        status: online ? 'online' : 'waiting_for_pairing',
        bot: config.botName,
        mode: currentMode,
        activeSessions,
        maxSessions: sessionManager.getMaxSessions()
      };
    });
  });
  healthServer.listen(config.port, '0.0.0.0', () => logger.info({ port: config.port }, 'Health server ready'));
}

async function sendText(jid, text, quoted) {
  return getCurrentSocket().sendMessage(jid, { text }, quoted ? { quoted } : {});
}

function getTargetJid(message) {
  const context = message.message?.extendedTextMessage?.contextInfo;
  return context?.mentionedJid?.[0] || context?.participant || null;
}

async function handleGroupCommand(command, message, jid, senderJid, args) {
  if (!jid.endsWith('@g.us')) {
    await sendText(jid, 'این دستور فقط در گروه کار می‌کند.\nThis command works in groups only.', message);
    return true;
  }

  const metadata = await getCurrentSocket().groupMetadata(jid);
  const sender = metadata.participants.find(p => p.id === senderJid);
  const bot = metadata.participants.find(p => p.id === getCurrentSocket().user.id);
  const senderIsAdmin = Boolean(sender?.admin);
  const botIsAdmin = Boolean(bot?.admin);

  if (!senderIsAdmin && !isOwner(senderJid)) {
    await sendText(jid, '⛔ فقط مدیر گروه می‌تواند این دستور را اجرا کند.\n⛔ Group admins only.', message);
    return true;
  }

  if (['kick', 'promote', 'demote'].includes(command)) {
    const target = getTargetJid(message);
    if (!target) {
      await sendText(jid, 'کاربر را با @ منشن کن.\nMention a member with @.', message);
      return true;
    }
    if (!botIsAdmin) {
      await sendText(jid, 'ابتدا ربات را مدیر گروه کن.\nMake the bot a group admin first.', message);
      return true;
    }
    const action = command === 'kick' ? 'remove' : command;
    await getCurrentSocket().groupParticipantsUpdate(jid, [target], action);
    const labels = {
      kick: 'عضو از گروه حذف شد. / Member removed.',
      promote: 'عضو مدیر شد. / Member promoted.',
      demote: 'مدیریت عضو حذف شد. / Admin role removed.'
    };
    await sendText(jid, labels[command], message);
    return true;
  }

  if (command === 'mute' || command === 'unmute') {
    if (!botIsAdmin) {
      await sendText(jid, 'ابتدا ربات را مدیر گروه کن.\nMake the bot a group admin first.', message);
      return true;
    }
    await getCurrentSocket().groupSettingUpdate(jid, command === 'mute' ? 'announcement' : 'not_announcement');
    await sendText(
      jid,
      command === 'mute'
        ? '🔇 ارسال پیام فقط برای مدیران فعال شد.\n🔇 Only admins can send messages.'
        : '🔊 ارسال پیام برای همه اعضا باز شد.\n🔊 All members can send messages.',
      message
    );
    return true;
  }

  if (command === 'tagall' || command === 'hidetag') {
    const mentions = metadata.participants.map(p => p.id);
    const label = args.join(' ').trim();
    if (command === 'hidetag') {
      // Keep the mention list attached while using an invisible body prefix.
      await getCurrentSocket().sendMessage(jid, {
        text: (label ? label + '\n' : '') + 'ㅤ',
        mentions
      });
    } else {
      await getCurrentSocket().sendMessage(jid, {
        text: '📢 ' + (label || 'همه اعضا / Everyone'),
        mentions
      });
    }
    return true;
  }

  if (command === 'link') {
    if (!botIsAdmin) {
      await sendText(jid, 'ربات باید مدیر گروه باشد.\nThe bot must be a group admin.', message);
      return true;
    }
    const code = await getCurrentSocket().groupInviteCode(jid);
    await sendText(jid, '🔗 لینک گروه / Group link:\nhttps://chat.whatsapp.com/' + code, message);
    return true;
  }

  if (command === 'ginfo') {
    await sendText(
      jid,
      '👥 ' + metadata.subject +
      '\n📝 ' + (metadata.desc || 'بدون توضیحات / No description') +
      '\n👤 اعضا / Members: ' + metadata.participants.length,
      message
    );
    return true;
  }

  return false;
}

async function handleMessage(message) {
  if (!message.message || message.key.fromMe) return;
  const jid = message.key.remoteJid;
  if (!jid || jid === 'status@broadcast') return;

  const body =
    message.message.conversation ||
    message.message.extendedTextMessage?.text ||
    message.message.imageMessage?.caption ||
    message.message.videoMessage?.caption ||
    '';
  const input = body.trim();
  // Group protection runs on ordinary messages too, not only commands.
  const senderJid = message.key.participant || jid;
  const owner = isOwner(senderJid);
  const moderationResult = await moderation.inspect({
    socket: getCurrentSocket(), message, body, isOwner: owner, downloadMediaMessage: downloadMediaMessageFn, scopeId: getContext()?.id || 'default'
  });
  if (moderationResult.blocked) return;

  if (!input.startsWith(config.prefix)) return;

  const parts = input.slice(config.prefix.length).trim().split(/\s+/);
  let command = (parts.shift() || '').toLowerCase();
  if (command === 'antifosh' || command === 'antiprofanity') command = 'badword';
  const args = parts;
  if (!command) return;

  // .m is an alias of .menu; both show commands and official channels.
  // This public help shortcut is available even in private mode.
  if (command === 'm') command = 'menu';
  if (command === 'groupinfo') command = 'ginfo';

  if (getCurrentMode() === 'private' && !owner && !['menu', 'help'].includes(command)) {
    return sendText(jid, '🔒 ربات در حالت خصوصی است.\n🔒 Bot is in private mode.', message);
  }

  const aiAliases = {
    ai: ai.defaultProvider, gpt: 'openai', chatgpt: 'openai',
    gemini: 'gemini', deepseek: 'deepseek', claude: 'claude', grok: 'grok'
  };
  if (Object.hasOwn(aiAliases, command)) {
    const prompt = args.join(' ').trim();
    if (!prompt) {
      return sendText(jid, 'پرسشت را بعد از دستور بنویس. مثال: .ai سلام\nWrite your question after the command. Example: .ai Hello', message);
    }
    const provider = aiAliases[command];
    const answer = await ai.askAI(prompt, provider);
    const model = ai.getModel(provider);
    return sendText(jid, answer + (model ? '\n\n— ' + provider + ' / ' + model : ''), message);
  }


  if (command === 'download' || command === 'dl') {
    const url = args[0];
    if (!url) return sendText(jid, 'روش: .download پیوند مستقیم فایل\nUsage: .download direct-file-URL', message);
    try {
      const file = await mediaTools.downloadDirect(url);
      await getCurrentSocket().sendMessage(jid, {
        document: file.buffer, mimetype: file.mimetype,
        fileName: file.filename || 'RAHMAN-MD-media'
      }, { quoted: message });
    } catch (error) {
      return sendText(jid, '❌ ' + error.message, message);
    }
    return;
  }

  if (command === 'bgremove' || command === 'nobg') {
    if (!downloadMediaMessageFn) return sendText(jid, 'ابزار رسانه آماده نیست. / Media module is not ready.', message);
    const context = message.message.extendedTextMessage?.contextInfo;
    const quoted = context?.quotedMessage ? {
      key: { remoteJid: jid, id: context.stanzaId, participant: context.participant },
      message: context.quotedMessage
    } : null;
    const mediaMessage = message.message.imageMessage ? message : quoted;
    if (!mediaMessage?.message?.imageMessage) {
      return sendText(jid, 'روی یک عکس پاسخ بده و .bgremove بفرست.\nReply to an image and send .bgremove.', message);
    }
    try {
      const imageBuffer = await downloadMediaMessageFn(mediaMessage, 'buffer', {}, { logger });
      const output = await mediaTools.removeBackground(imageBuffer, 'rahman-image.png');
      await getCurrentSocket().sendMessage(jid, { image: output, mimetype: 'image/png', caption: '✅ پس‌زمینه حذف شد / Background removed' }, { quoted: message });
    } catch (error) {
      return sendText(jid, '❌ ' + error.message, message);
    }
    return;
  }

  if (command === 'sticker' || command === 's') {
    if (!downloadMediaMessageFn) {
      return sendText(jid, 'ابزار رسانه هنوز آماده نیست. / Media module is not ready.', message);
    }
    const context = message.message.extendedTextMessage?.contextInfo;
    const quoted = context?.quotedMessage ? {
      key: {
        remoteJid: jid,
        id: context.stanzaId,
        participant: context.participant,
        fromMe: Boolean(context.participant && context.participant === getCurrentSocket().user.id)
      },
      message: context.quotedMessage
    } : null;
    const mediaMessage = message.message.imageMessage || message.message.videoMessage ? message : quoted;
    if (!mediaMessage || (!mediaMessage.message?.imageMessage && !mediaMessage.message?.videoMessage)) {
      return sendText(jid, 'روی عکس یا ویدیو پاسخ بده و .sticker بفرست.\nReply to an image or video and send .sticker.', message);
    }
    if (mediaMessage.message.videoMessage) {
      return sendText(jid, 'در این نسخه ساخت استیکر از عکس پشتیبانی می‌شود؛ لطفاً عکس بفرست.\nThis version creates stickers from images only; please send an image.', message);
    }
    const media = await downloadMediaMessageFn(mediaMessage, 'buffer', {}, { logger });
    const sticker = await sharp(media, { limitInputPixels: 16_000_000 })
      .rotate()
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, effort: 4 })
      .toBuffer();
    await getCurrentSocket().sendMessage(jid, { sticker }, { quoted: message });
    return;
  }

  if (command === 'runtime') {
    const seconds = Math.floor((Date.now() - startedAt) / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remaining = seconds % 60;
    return sendText(jid, '⏱ مدت فعالیت / Uptime: ' + hours + 'h ' + minutes + 'm ' + remaining + 's', message);
  }

  if (command === 'del' || command === 'delete' || command === 'پاکسازی') {
    const context = message.message.extendedTextMessage?.contextInfo;
    if (!context?.stanzaId) {
      return sendText(jid, 'روی پیامی پاسخ بده و سپس .del را بفرست.\nReply to a message, then send .del.', message);
    }
    if (jid.endsWith('@g.us')) {
      const metadata = await getCurrentSocket().groupMetadata(jid);
      const bot = metadata.participants.find(p => p.id === getCurrentSocket().user.id);
      const sender = metadata.participants.find(p => p.id === senderJid);
      if (!context.fromMe && !sender?.admin && !owner) {
        return sendText(jid, '⛔ فقط مدیر گروه می‌تواند پیام دیگران را حذف کند.\n⛔ Only group admins can delete other members’ messages.', message);
      }
      if (!bot?.admin && !context.fromMe) {
        return sendText(jid, 'برای حذف پیام دیگران، ربات باید مدیر گروه باشد.\nThe bot must be a group admin to delete other members’ messages.', message);
      }
    } else if (!context.fromMe) {
      return sendText(jid, 'در گفتگوی خصوصی فقط پیام خود ربات قابل حذف است.\nIn private chat, only the bot’s own message can be deleted.', message);
    }
    await getCurrentSocket().sendMessage(jid, { delete: {
      remoteJid: jid,
      id: context.stanzaId,
      participant: context.participant || undefined,
      fromMe: Boolean(context.fromMe)
    }});
    return;
  }

  if (command === 'ping') {
    return sendText(jid, '🏓 PONG! RAHMAN-MD is active.\n🏓 ربات رحمان فعال است.', message);
  }

  if (command === 'menu' || command === 'help') {
    const menu = [
      '╭━━〔 🤖 RAHMAN-MD 〕━━╮',
      '│ .menu — منو / Menu',
      '│ .ping — وضعیت / Status',
      '│ .m / .menu — فهرست دستورها و کانال‌ها / Commands & channels',
      '│ .runtime — زمان فعالیت / Uptime',
      '│ .sticker — ساخت استیکر / Create sticker',
      '│ .bgremove — حذف پس‌زمینه عکس / Remove image background',
      '│ .download — دریافت پیوند مستقیم رسانه / Download direct media link',
      '│ .del / .پاکسازی — حذف پیام پاسخ‌داده‌شده / Delete replied message',
      '│ .ai [text] — سرویس پیش‌فرض / Default AI',
      '│ .gpt [text] — OpenAI-compatible',
      '│ .gemini [text] — Gemini API',
      '│ .deepseek [text] — DeepSeek API',
      '│ .claude [text] — Claude-compatible API',
      '│ .grok [text] — xAI API',
      '│ .owner — مالک / Owner',
      '│ .mode public|private — حالت ربات / Bot mode',
      '├──〔 👥 مدیریت گروه / Group 〕',
      '│ .kick @user — حذف عضو / Remove member',
      '│ .promote @user — مدیر کردن / Promote',
      '│ .demote @user — حذف مدیریت / Demote',
      '│ .mute — فقط مدیران پیام بدهند / Admins only',
      '│ .unmute — بازکردن گروه / Open group',
      '│ .tagall — تگ همه / Mention all',
      '│ .hidetag — تگ مخفی همه / Hidden mention all',
      '│ .link — لینک گروه / Group link',
      '│ .ginfo — اطلاعات گروه / Group info',
      '│ .admins — فهرست مدیران / List admins',
      '│ .newgroup نام | شماره‌ها — ساخت گروه / Create a group (owner only)',
      '│ .requests — درخواست‌های عضویت / List join requests',
      '│ .approve @user — پذیرش درخواست / Approve request',
      '│ .reject @user — رد درخواست / Reject request',
      '│ .tagadmin — تگ مدیران گروه / Mention group admins',
      '│ .getpp @user — عکس پروفایل / Get profile picture',
      '│ .setname — تغییر نام گروه / Rename group',
      '│ .setdesc — تغییر توضیحات / Set description',
      '│ .revoke — باطل‌کردن لینک قبلی / Revoke invite link',
      '│ .groupopen / .groupclose — باز و بسته‌کردن گروه / Open or close group',
      '│ .poll — ساخت نظرسنجی / Create poll',
      '├──〔 🧰 ابزارها / Utilities 〕',
      '│ .calc — ماشین‌حساب / Calculator',
      '│ .time / .date — ساعت و تاریخ / Time and date',
      '│ .jid / .id — شناسه گفتگو / Chat ID',
      '│ .alive — وضعیت ربات / Bot status',
      '│ .repo — مخزن پروژه / Project repository',
      '│ .github نام یا مالک/مخزن — جست‌وجوی GitHub / GitHub lookup',
      '│ .base64 encode|decode متن — تبدیل Base64 / Base64 encode and decode',
      '│ .urlencode متن — کدگذاری پیوند / URL encode',
      '│ .urldecode متن — بازکردن کد پیوند / URL decode',
      '│ .antilink on|off — ضدلینک / Anti-link',
      '│ .antispam on|off — ضداسپم / Anti-spam',
      '│ .welcome on|off — خوش‌آمدگویی / Welcome',
      '│ .goodbye on|off — خداحافظی / Goodbye',
      '│ .antistickerbroken on|off — ضد استیکر خراب / Broken sticker guard',
      '│ .protection — وضعیت امنیت گروه / Group security status',
      '│ .antifosh on|off — ضد فحش فارسی و انگلیسی / Profanity filter',
      '│ .badword on|off — فیلتر کلمات / Custom word filter',
      '│ .filterword add|remove|list — مدیریت واژه‌ها / Manage words',
      '│ .antiflood on|off — ضدفلود / Anti-flood',
      '│ .antigif on|off — قفل GIF / GIF lock',
      '│ .antivideo on|off — قفل ویدیو / Video lock',
      '├──〔 📢 کانال‌های رسمی / Official Channels 〕',
      '│ کانال ضدلینک و امنیت / Anti-link & Security:',
      '│ https://whatsapp.com/channel/0029VbDJAKEA89MgRfGBVb3m',
      '│ کانال دستورها و آموزش / Commands & Tutorials:',
      '│ https://whatsapp.com/channel/0029Vb8rMeLIyPtOfckJw93J',
      '╰━━━━━━━━━━━━━━━━━━━━╯',
      'حالت / Mode: ' + getCurrentMode(),
      'پیشوند / Prefix: ' + config.prefix,
      '',
      'دستیار AI: ' + (ai.isConfigured() ? 'آماده / configured (' + ai.defaultProvider + ')' : 'تنظیم نشده / not configured'),
      'دانلود رسانه نیازمند دامنه مجاز و حذف پس‌زمینه نیازمند کلید سرویس است. / Media tools require trusted domains and an API key.'
    ].join('\n');
    return sendText(jid, menu, message);
  }

  if (command === 'owner') {
    return sendText(jid, '👑 ' + config.ownerName + '\n🤖 RAHMAN-MD owner / مالک ربات', message);
  }

  if (command === 'mode') {
    if (!owner) {
      return sendText(jid, '⛔ فقط مالک می‌تواند حالت را تغییر دهد.\n⛔ Only the owner can change the mode.', message);
    }
    const requested = (args[0] || '').toLowerCase();
    if (!['public', 'private'].includes(requested)) {
      return sendText(jid, 'روش استفاده: .mode public یا .mode private\nUsage: .mode public or .mode private', message);
    }
    await setCurrentMode(requested);
    return sendText(
      jid,
      requested === 'public'
        ? '🌐 حالت عمومی فعال شد.\n🌐 Public mode enabled.'
        : '🔒 حالت خصوصی فعال شد.\n🔒 Private mode enabled.',
      message
    );
  }

  if (command === 'protection' || command === 'security') {
    if (!jid.endsWith('@g.us')) {
      return sendText(jid, 'این دستور فقط در گروه کار می‌کند. / Groups only.', message);
    }
    const state = moderation.getProtectionStatus(jid, getContext()?.id || 'default');
    const labels = [
      ['antilink', 'ضدلینک / Anti-link'],
      ['antispam', 'ضداسپم / Anti-spam'],
      ['antiflood', 'ضدفلود / Anti-flood'],
      ['antistickerbroken', 'ضد استیکر خراب / Broken sticker guard'],
      ['badword', 'ضد فحش و فیلتر کلمات / Profanity & word filter'],
      ['antigif', 'قفل GIF / GIF lock'],
      ['antivideo', 'قفل ویدیو / Video lock'],
      ['welcome', 'خوش‌آمدگویی / Welcome'],
      ['goodbye', 'خداحافظی / Goodbye']
    ];
    const lines = labels.map(([key, label]) =>
      (state[key] ? '🟢 روشن / ON' : '⚪ خاموش / OFF') + ' — ' + label
    );
    lines.push('📚 واژه‌های فیلترشده / Filtered words: ' + state.blockedWords.length);
    return sendText(jid, '🛡️ وضعیت امنیت گروه / Group protection status\n' + lines.join('\n'), message);
  }

  if (['antilink', 'antispam', 'welcome', 'goodbye', 'antistickerbroken', 'badword', 'antiflood', 'antigif', 'antivideo'].includes(command)) {
    if (!jid.endsWith('@g.us')) {
      return sendText(jid, 'این دستور فقط در گروه کار می‌کند. / Groups only.', message);
    }
    const metadata = await getCurrentSocket().groupMetadata(jid);
    const sender = metadata.participants.find(p => p.id === senderJid);
    if (!sender?.admin && !owner) {
      return sendText(jid, '⛔ فقط مدیر گروه می‌تواند این تنظیم را تغییر دهد. / Group admins only.', message);
    }
    const setting = (args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(setting)) {
      return sendText(jid,
        'روش استفاده: .' + command + ' on یا .' + command + ' off\nUsage: .' + command + ' on or .' + command + ' off',
        message
      );
    }
    await moderation.setProtection(jid, command, setting === 'on', getContext()?.id || 'default');
    const labels = {
      antilink: 'ضدلینک / Anti-link', antispam: 'ضداسپم / Anti-spam',
      welcome: 'خوش‌آمدگویی / Welcome', goodbye: 'خداحافظی / Goodbye',
      antistickerbroken: 'ضد استیکر خراب / Broken-sticker protection',
      badword: 'ضد فحش و فیلتر کلمات / Profanity filter', antiflood: 'ضدفلود / Anti-flood',
      antigif: 'قفل GIF / GIF lock', antivideo: 'قفل ویدیو / Video lock'
    };
    const label = labels[command];
    return sendText(jid,
      (setting === 'on' ? '✅ فعال شد: ' : '❎ غیرفعال شد: ') + label,
      message
    );
  }

  if (command === 'filterword' || command === 'فیلترکلمه') {
    if (!jid.endsWith('@g.us')) return sendText(jid, 'این دستور فقط در گروه است. / Groups only.', message);
    const metadata = await getCurrentSocket().groupMetadata(jid);
    const sender = metadata.participants.find(p => p.id === senderJid);
    if (!sender?.admin && !owner) return sendText(jid, '⛔ فقط مدیر گروه مجاز است. / Group admins only.', message);
    const action = (args.shift() || '').toLowerCase();
    const word = args.join(' ').trim();
    if (!['add', 'remove', 'list'].includes(action)) {
      return sendText(jid, 'روش استفاده: .filterword add کلمه | remove کلمه | list\nUsage: .filterword add word | remove word | list', message);
    }
    if (action === 'list') {
      const words = moderation.getSettings(jid, getContext()?.id || 'default').blockedWords;
      return sendText(jid, words.length ? '📚 کلمات فیلترشده: ' + words.join('، ') : 'فهرست خالی است. / The filter list is empty.', message);
    }
    if (!word) return sendText(jid, 'یک کلمه بنویس. / Provide a word.', message);
    const words = await moderation.updateBlockedWord(jid, word, action, getContext()?.id || 'default');
    return sendText(jid, (action === 'add' ? '✅ به فیلتر اضافه شد. / Added to filter.' : '✅ از فیلتر حذف شد. / Removed from filter.') + '\nتعداد کلمات: ' + words.length, message);
  }

  const groupCommands = ['kick', 'promote', 'demote', 'mute', 'unmute', 'tagall', 'hidetag', 'link', 'ginfo', 'groupinfo'];
  if (groupCommands.includes(command)) {
    return handleGroupCommand(command, message, jid, senderJid, args);
  }

  const extraHandled = await extraCommands.handle({
    command, args, message, jid, senderJid, socket: getCurrentSocket(), config,
    isOwner: owner, sendText
  });
  if (extraHandled) return;

  return sendText(
    jid,
    '❔ دستور ناشناخته: ' + config.prefix + command +
    '\nUnknown command. Use ' + config.prefix + 'menu',
    message
  );
}

async function startBot() {
  if (reconnecting || shuttingDown) return;
  reconnecting = true;

  try {
    const baileys = await import('@whiskeysockets/baileys');
    const makeWASocket = baileys.default;
    const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, downloadMediaMessage } = baileys;
    downloadMediaMessageFn = downloadMediaMessage;
    const auth = await useMultiFileAuthState(config.sessionDir);
    const versionInfo = await fetchLatestBaileysVersion();

    socket = makeWASocket({
      version: versionInfo.version,
      auth: auth.state,
      logger: logger.child({ level: 'silent' }),
      browser: ['RAHMAN-MD', 'Chrome', '1.0.0'],
      markOnlineOnConnect: false,
      syncFullHistory: false
    });

    socket.ev.on('creds.update', auth.saveCreds);
    socket.ev.on('group-participants.update', async update => {
      try {
        await moderation.handleParticipantsUpdate(socket, update);
      } catch (error) {
        logger.error({ error }, 'Group participant event failed');
      }
    });

    socket.ev.on('connection.update', async update => {
      if (update.connection === 'open') {
        logger.info('RAHMAN-MD connected successfully.');
        pairingRequested = false;
        if (!activationNoticeSent && config.ownerNumber) {
          activationNoticeSent = true;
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
          sharp(require('node:fs').readFileSync(__dirname + '/assets/rahman-connected.svg'))
            .png()
            .toBuffer()
            .then(image => getCurrentSocket().sendMessage(config.ownerNumber + '@s.whatsapp.net', {
              image, mimetype: 'image/png', caption: notice
            }))
            .catch(error => logger.warn({ error }, 'Could not send activation image and notice'));
        }
      }

      if (
        update.connection === 'connecting' &&
        config.phoneNumber &&
        !auth.state.creds.registered &&
        !pairingRequested
      ) {
        pairingRequested = true;
        setTimeout(async () => {
          try {
            if (!socket || socket.user || auth.state.creds.registered) return;
            if (!/^\d{8,15}$/.test(config.phoneNumber)) {
              throw new Error('PHONE_NUMBER must contain 8-15 digits, including country code, without + or spaces.');
            }
            const pairingCode = await socket.requestPairingCode(config.phoneNumber);
            logger.info('Pairing code generated. Enter it only in WhatsApp Linked devices.');
            console.log('\nRAHMAN-MD PAIRING CODE: ' + pairingCode + '\n');
          } catch (error) {
            pairingRequested = false;
            logger.error({ error }, 'Could not generate pairing code');
          }
        }, 1500);
      }

      if (update.connection === 'close') {
        const status = update.lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = status !== DisconnectReason.loggedOut && !shuttingDown;
        logger.warn({ status, shouldReconnect }, 'WhatsApp connection closed');
        reconnecting = false;
        if (shouldReconnect && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            startBot().catch(error => logger.error({ error }, 'Reconnect failed'));
          }, 3000);
        }
      }

      if (update.qr && !config.phoneNumber) {
        const qrTerminal = await import('qrcode-terminal');
        qrTerminal.default.generate(update.qr, { small: true });
      }
    });

    socket.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const message of messages) {
        try {
          await handleMessage(message);
        } catch (error) {
          logger.error({ error }, 'Message handler failed');
        }
      }
    });
  } catch (error) {
    reconnecting = false;
    throw error;
  }
}

if (config.adminToken.length < 32) logger.warn('ADMIN_TOKEN is missing or shorter than 32 characters; admin API is disabled.');
startHealthServer();
storage.checkRuntimeStorage({
  sessionDir: config.sessionDir,
  settingsFile: process.env.SETTINGS_FILE || 'data/group-settings.json',
  botSettingsFile: process.env.BOT_SETTINGS_FILE || 'data/bot-settings.json',
  sessionsDir: process.env.SESSIONS_DIR || 'sessions',
  sessionsFile: process.env.SESSIONS_FILE || 'data/sessions.json'
}).then(async checked => {
  logger.info({ storage: checked.map(item => ({ path: item.path, writable: item.writable })) }, 'Runtime storage preflight passed.');
  const baileysRuntime = await import('@whiskeysockets/baileys');
  downloadMediaMessageFn = baileysRuntime.downloadMediaMessage;
  const [, savedBotSettings] = await Promise.all([moderation.loadSettings(), botSettings.load()]);
  await sessionManager.load(
    (message, session) => sessionContext.run(session, () => handleMessage(message)),
    (sessionSocket, update, session) => sessionContext.run(session, () => moderation.handleParticipantsUpdate(sessionSocket, update, session.id)),
    logger
  );
  currentMode = savedBotSettings.mode;
  logger.info({ mode: currentMode }, 'Saved bot settings loaded.');
  if (config.phoneNumber || process.env.LEGACY_SESSION_ENABLED === 'true') return startBot();
  logger.info('Multi-account pairing portal ready; legacy single-session mode is disabled.');
}).catch(error => {
  logger.error({ error }, 'Bot startup failed');
  process.exitCode = 1;
});

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown started.');
  if (reconnectTimer) clearTimeout(reconnectTimer);
  try {
    if (socket) socket.end(new Error('Process is shutting down.'));
    await sessionManager.closeAll();
  } catch (error) {
    logger.warn({ error }, 'Could not close WhatsApp socket cleanly.');
  }
  if (healthServer?.listening) {
    await new Promise(resolve => {
      const timeout = setTimeout(resolve, 5000);
      timeout.unref();
      healthServer.close(() => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', error => logger.error({ error }, 'Unhandled rejection'));
process.on('uncaughtException', error => {
  logger.fatal({ error }, 'Uncaught exception');
  process.exit(1);
});
