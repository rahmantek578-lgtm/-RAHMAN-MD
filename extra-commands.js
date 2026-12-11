'use strict';

function safeCalculate(expression) {
  const input = String(expression || '').replace(/,/g, '').trim();
  if (!input || input.length > 100 || !/^[0-9+*/().%\s-]+$/.test(input)) {
    throw new Error('Only basic arithmetic is supported');
  }
  let index = 0;
  function spaces() { while (/\s/.test(input[index] || '')) index++; }
  function primary() {
    spaces();
    if (input[index] === '(') {
      index++;
      const value = addSub();
      spaces();
      if (input[index++] !== ')') throw new Error('Missing closing parenthesis');
      return value;
    }
    const start = index;
    while (/[0-9.]/.test(input[index] || '')) index++;
    if (start === index) throw new Error('Expected a number');
    const token = input.slice(start, index);
    if ((token.match(/\./g) || []).length > 1) throw new Error('Invalid number');
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error('Invalid number');
    return value;
  }
  function unary() {
    spaces();
    if (input[index] === '+') { index++; return unary(); }
    if (input[index] === '-') { index++; return -unary(); }
    return primary();
  }
  function mulDiv() {
    let value = unary();
    while (true) {
      spaces();
      const op = input[index];
      if (!['*', '/', '%'].includes(op)) return value;
      index++;
      const right = unary();
      if ((op === '/' || op === '%') && right === 0) throw new Error('Division by zero');
      value = op === '*' ? value * right : op === '/' ? value / right : value % right;
    }
  }
  function addSub() {
    let value = mulDiv();
    while (true) {
      spaces();
      const op = input[index];
      if (op !== '+' && op !== '-') return value;
      index++;
      const right = mulDiv();
      value = op === '+' ? value + right : value - right;
    }
  }
  const result = addSub();
  spaces();
  if (index !== input.length || !Number.isFinite(result)) throw new Error('Invalid expression');
  return Number(result.toPrecision(12));
}

async function handle({ command, args, message, jid, senderJid, socket, config, isOwner, sendText }) {
  const groupOnly = ['admins', 'tagadmin', 'getpp', 'setname', 'setdesc', 'revoke', 'poll', 'groupopen', 'groupclose', 'requests', 'approve', 'reject'];
  if (!groupOnly.includes(command) && !['jid', 'id', 'calc', 'time', 'date', 'alive', 'repo', 'support', 'newgroup', 'github', 'base64', 'urlencode', 'urldecode'].includes(command)) return false;
  const isGroup = jid.endsWith('@g.us');
  const requireGroup = async () => {
    if (isGroup) return true;
    await sendText(jid, 'این دستور فقط در گروه کار می‌کند.\nThis command works in groups only.', message);
    return false;
  };
  const requireAdmin = async () => {
    if (!await requireGroup()) return false;
    const metadata = await socket.groupMetadata(jid);
    const sender = metadata.participants.find(p => p.id === senderJid);
    const bot = metadata.participants.find(p => p.id === socket.user.id);
    if (!sender?.admin && !isOwner) {
      await sendText(jid, '⛔ فقط مدیر گروه مجاز است.\n⛔ Group admins only.', message);
      return false;
    }
    if (!bot?.admin && ['setname', 'setdesc', 'revoke', 'groupopen', 'groupclose', 'approve', 'reject'].includes(command)) {
      await sendText(jid, 'ربات باید مدیر گروه باشد.\nThe bot must be a group admin.', message);
      return false;
    }
    return true;
  };

  if (command === 'calc') {
    try {
      const result = safeCalculate(args.join(' '));
      await sendText(jid, '🧮 نتیجه: ' + result + '\n🧮 Result: ' + result, message);
      return true;
    } catch {
      await sendText(jid, 'فرمول معتبر نیست. نمونه: .calc (12+8)*3\nInvalid expression. Example: .calc (12+8)*3', message);
      return true;
    }
  }
  if (command === 'time' || command === 'date') {
    const now = new Date();
    const value = command === 'time'
      ? now.toLocaleTimeString('en-GB', { timeZone: process.env.TIME_ZONE || 'UTC' })
      : now.toLocaleDateString('en-CA', { timeZone: process.env.TIME_ZONE || 'UTC' });
    await sendText(jid, (command === 'time' ? '🕒 ساعت / Time: ' : '📅 تاریخ / Date: ') + value, message);
    return true;
  }
  if (command === 'newgroup') {
    if (isGroup) {
      await sendText(jid, 'این دستور را در گفت‌وگوی خصوصی با ربات اجرا کن. / Use this command in a private chat with the bot.', message);
      return true;
    }
    if (!isOwner) {
      await sendText(jid, '⛔ فقط مالک ربات می‌تواند گروه بسازد. / Only the bot owner can create groups.', message);
      return true;
    }
    const raw = args.join(' ').split('|');
    const subject = (raw.shift() || '').trim();
    const numbers = (raw.join('|').match(/[0-9]{8,15}/g) || []);
    if (!subject || subject.length > 100 || !numbers.length || numbers.length > 10) {
      await sendText(jid, 'روش: .newgroup نام گروه | شماره۱, شماره۲\nشماره‌ها با کد کشور و بدون + وارد شوند؛ حداکثر ۱۰ عضو.\nUsage: .newgroup Group name | 123456789, 987654321\nUse country-code numbers without +; maximum 10 members.', message);
      return true;
    }
    const participants = [...new Set(numbers)].map(number => number + '@s.whatsapp.net');
    try {
      const created = await socket.groupCreate(subject, participants);
      const code = await socket.groupInviteCode(created.id);
      await sendText(jid, '✅ گروه ساخته شد. / Group created.\n👥 ' + subject + '\n🔗 https://chat.whatsapp.com/' + code, message);
    } catch (error) {
      await sendText(jid, 'ساخت گروه ناموفق بود؛ شماره‌ها و دسترسی واتساپ را بررسی کن. / Could not create the group; check the numbers and WhatsApp permissions.', message);
    }
    return true;
  }
  if (['base64', 'urlencode', 'urldecode'].includes(command)) {
    const mode = command === 'base64'
      ? (args.shift() || '').toLowerCase()
      : (command === 'urlencode' ? 'encode' : 'decode');
    const value = args.join(' ');
    if (!['encode', 'decode'].includes(mode) || !value || value.length > 2000) {
      await sendText(jid,
        'روش: .base64 encode|decode متن | .urlencode متن | .urldecode متن\\nUsage: .base64 encode|decode text | .urlencode text | .urldecode text',
        message
      );
      return true;
    }
    try {
      let result;
      if (command === 'base64') {
        if (mode === 'encode') result = Buffer.from(value, 'utf8').toString('base64');
        else {
          if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
            throw new Error('Invalid Base64');
          }
          const decoded = Buffer.from(value, 'base64');
          result = decoded.toString('utf8');
          if (Buffer.from(result, 'utf8').toString('base64') !== value) throw new Error('Invalid UTF-8 Base64');
        }
      } else if (command === 'urlencode') {
        result = encodeURIComponent(value);
      } else {
        result = decodeURIComponent(value);
      }
      if (!result || result.length > 6000) throw new Error('Output too long');
      await sendText(jid, '🔄 نتیجه / Result:\\n' + result, message);
    } catch {
      await sendText(jid, 'متن یا کد واردشده معتبر نیست. / Invalid text or encoded value.', message);
    }
    return true;
  }
  if (command === 'github') {
    const query = args.join(' ').trim();
    if (!query || query.length > 100 || !/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?$/.test(query)) {
      await sendText(jid, 'روش: .github نام‌کاربری یا مالک/مخزن\nUsage: .github username or owner/repository', message);
      return true;
    }
    try {
      const isRepo = query.includes('/');
      const endpoint = isRepo
        ? 'https://api.github.com/repos/' + query
        : 'https://api.github.com/users/' + query;
      const response = await fetch(endpoint, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'RAHMAN-MD' },
        signal: AbortSignal.timeout(8000)
      });
      if (response.status === 404) {
        await sendText(jid, 'چیزی پیدا نشد. / No GitHub account or repository found.', message);
        return true;
      }
      if (!response.ok) throw new Error('GitHub request failed');
      const data = await response.json();
      const text = isRepo
        ? '🐙 GitHub repository\n📦 ' + data.full_name +
          '\n📝 ' + (data.description || 'بدون توضیحات / No description') +
          '\n⭐ Stars: ' + data.stargazers_count +
          '\n🍴 Forks: ' + data.forks_count +
          '\n🧩 Language: ' + (data.language || 'Unknown') +
          '\n🔗 ' + data.html_url
        : '🐙 GitHub user\n👤 ' + data.login +
          '\n📝 ' + (data.bio || 'بدون توضیحات / No bio') +
          '\n📁 Public repos: ' + data.public_repos +
          '\n👥 Followers: ' + data.followers +
          '\n🔗 ' + data.html_url;
      await sendText(jid, text, message);
    } catch {
      await sendText(jid, 'دریافت اطلاعات GitHub ناموفق بود؛ کمی بعد دوباره تلاش کن. / Could not fetch GitHub data; try again later.', message);
    }
    return true;
  }
  if (command === 'alive') {
    await sendText(jid, '✅ RAHMAN-MD فعال است.\n✅ RAHMAN-MD is running.', message);
    return true;
  }
  if (command === 'repo') {
    await sendText(jid, '📦 RAHMAN-MD GitHub:\nhttps://github.com/rahmantek578-lgtm/-RAHMAN-MD', message);
    return true;
  }
  if (command === 'support') {
    await sendText(jid, 'برای راهنمایی از دستور .menu استفاده کن.\nUse .menu to view available commands.', message);
    return true;
  }
  if (command === 'jid' || command === 'id') {
    await sendText(jid, '🆔 Chat ID: ' + jid + '\n👤 Sender ID: ' + senderJid, message);
    return true;
  }
  if (command === 'tagadmin') {
    if (!await requireGroup()) return true;
    const metadata = await socket.groupMetadata(jid);
    const admins = metadata.participants.filter(p => p.admin);
    if (!admins.length) {
      await sendText(jid, 'مدیری برای تگ‌کردن پیدا نشد. / No group admins found.', message);
      return true;
    }
    const mentions = admins.map(p => p.id);
    await socket.sendMessage(jid, {
      text: '👮 مدیران گروه / Group admins:\n' + admins.map(p => '• @' + p.id.split('@')[0]).join('\n'),
      mentions
    }, { quoted: message });
    return true;
  }
  if (command === 'getpp') {
    const context = message.message?.extendedTextMessage?.contextInfo;
    const target = context?.mentionedJid?.[0] || context?.participant || senderJid;
    try {
      const imageUrl = await socket.profilePictureUrl(target, 'image');
      await socket.sendMessage(jid, {
        image: { url: imageUrl },
        caption: '🖼️ عکس پروفایل / Profile picture'
      }, { quoted: message });
    } catch {
      await sendText(jid, 'عکس پروفایل در دسترس نیست یا کاربر آن را محدود کرده است. / Profile picture unavailable or private.', message);
    }
    return true;
  }
  if (command === 'admins') {
    if (!await requireGroup()) return true;
    const metadata = await socket.groupMetadata(jid);
    const admins = metadata.participants.filter(p => p.admin);
    const mentions = admins.map(p => p.id);
    await socket.sendMessage(jid, {
      text: '👮 مدیران گروه / Group admins:\n' + admins.map(p => '• @' + p.id.split('@')[0]).join('\n'),
      mentions
    }, { quoted: message });
    return true;
  }
  if (command === 'setname' || command === 'setdesc' || command === 'revoke' || command === 'groupopen' || command === 'groupclose') {
    if (!await requireAdmin()) return true;
    if (command === 'setname') {
      const value = args.join(' ').trim().slice(0, 100);
      if (!value) { await sendText(jid, 'نام جدید را بنویس.\nProvide a new group name.', message); return true; }
      await socket.groupUpdateSubject(jid, value);
      await sendText(jid, '✅ نام گروه تغییر کرد.\n✅ Group name updated.', message);
    } else if (command === 'setdesc') {
      const value = args.join(' ').trim().slice(0, 500);
      if (!value) { await sendText(jid, 'توضیحات جدید را بنویس.\nProvide a group description.', message); return true; }
      await socket.groupUpdateDescription(jid, value);
      await sendText(jid, '✅ توضیحات گروه تغییر کرد.\n✅ Group description updated.', message);
    } else if (command === 'revoke') {
      const code = await socket.groupRevokeInvite(jid);
      await sendText(jid, '🔒 لینک قبلی باطل شد.\n🔒 Previous invite link revoked.\nhttps://chat.whatsapp.com/' + code, message);
    } else {
      await socket.groupSettingUpdate(jid, command === 'groupclose' ? 'announcement' : 'not_announcement');
      await sendText(jid, command === 'groupclose'
        ? '🔒 گروه بسته شد؛ فقط مدیران پیام می‌دهند.\n🔒 Group closed; only admins can message.'
        : '🔓 گروه باز شد.\n🔓 Group opened.', message);
    }
    return true;
  }
  if (command === 'requests') {
    if (!await requireAdmin()) return true;
    try {
      const requests = await socket.groupRequestParticipantsList(jid);
      if (!requests.length) {
        await sendText(jid, '📭 درخواست عضویت تازه‌ای نیست. / No pending join requests.', message);
        return true;
      }
      const limited = requests.slice(0, 30);
      const mentions = limited.map(item => item.jid);
      const lines = limited.map((item, index) => (index + 1) + '. @' + item.jid.split('@')[0]);
      await socket.sendMessage(jid, {
        text: '📨 درخواست‌های عضویت / Pending join requests:\n' + lines.join('\n') +
          (requests.length > limited.length ? '\n... و ' + (requests.length - limited.length) + ' درخواست دیگر / more requests' : '') +
          '\nبرای پذیرش: .approve @user | برای رد: .reject @user',
        mentions
      }, { quoted: message });
    } catch {
      await sendText(jid, 'خواندن درخواست‌ها ناموفق بود؛ مطمئن شو ربات دسترسی مدیر دارد. / Could not read requests; check bot admin permissions.', message);
    }
    return true;
  }
  if (command === 'approve' || command === 'reject') {
    if (!await requireAdmin()) return true;
    const target = message.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] ||
      message.message?.extendedTextMessage?.contextInfo?.participant;
    if (!target) {
      await sendText(jid, 'یک درخواست را با @ منشن کن. / Mention a pending requester with @.', message);
      return true;
    }
    try {
      const result = await socket.groupRequestParticipantsUpdate(jid, [target], command === 'approve' ? 'approve' : 'reject');
      const item = Array.isArray(result) ? result[0] : null;
      const ok = !item || item.status === '200' || item.status === 200 || item.status === 'success';
      await sendText(jid, ok
        ? (command === 'approve' ? '✅ درخواست عضویت پذیرفته شد. / Join request approved.' : '✅ درخواست عضویت رد شد. / Join request rejected.')
        : 'عملیات انجام نشد؛ وضعیت درخواست را بررسی کن. / Action was not completed; check the request status.', message);
    } catch {
      await sendText(jid, 'مدیریت درخواست ناموفق بود؛ ممکن است درخواست منقضی شده یا دسترسی مدیر لازم باشد. / Could not process request; it may have expired or admin permission may be required.', message);
    }
    return true;
  }
  if (command === 'poll') {
    if (!await requireAdmin()) return true;
    const raw = args.join(' ').split('|').map(x => x.trim()).filter(Boolean);
    if (raw.length < 3) {
      await sendText(jid, 'روش: .poll پرسش | گزینه اول | گزینه دوم\nUsage: .poll Question | Option 1 | Option 2', message);
      return true;
    }
    const [name, ...values] = raw;
    if (values.length > 12 || name.length > 200 || values.some(v => v.length > 100)) {
      await sendText(jid, 'تعداد یا طول گزینه‌ها بیش از حد است.\nToo many or too-long poll options.', message);
      return true;
    }
    await socket.sendMessage(jid, { poll: { name, values, selectableCount: 1 } }, { quoted: message });
    return true;
  }
  return false;
}

module.exports = { handle, safeCalculate };
