'use strict';

const { URL } = require('node:url');

const MAX_DOWNLOAD_BYTES = 16 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav'
]);

function allowedHosts() {
  return String(process.env.MEDIA_ALLOWED_HOSTS || '')
    .split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
}

function validateDownloadUrl(value) {
  let url;
  try { url = new URL(String(value || '')); } catch { throw new Error('نشانی معتبر نیست / Invalid URL'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443') {
    throw new Error('فقط پیوند HTTPS عمومی مجاز است. / Only public HTTPS links are allowed.');
  }
  const host = url.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    throw new Error('این میزبان مجاز نیست. / This host is not allowed.');
  }
  const allowed = allowedHosts();
  if (!allowed.some(domain => host === domain || host.endsWith('.' + domain))) {
    throw new Error('دامنه در MEDIA_ALLOWED_HOSTS مجاز نشده است. / Add this trusted domain to MEDIA_ALLOWED_HOSTS.');
  }
  return url;
}

async function downloadDirect(urlText) {
  const url = validateDownloadUrl(urlText);
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('دریافت فایل ناموفق بود. / Download failed: HTTP ' + response.status);
  if (response.status >= 300 && response.status < 400) throw new Error('تغییر مسیر مجاز نیست. / Redirects are not allowed.');
  const type = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(type)) throw new Error('نوع فایل پشتیبانی نمی‌شود. / Unsupported media type.');
  const length = Number(response.headers.get('content-length') || 0);
  if (length > MAX_DOWNLOAD_BYTES) throw new Error('فایل بزرگ‌تر از ۱۶ مگابایت است. / File exceeds 16 MB.');
  const chunks = [];
  let total = 0;
  if (!response.body) throw new Error('محتوای فایل دریافت نشد. / Empty response body.');
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > MAX_DOWNLOAD_BYTES) {
      await response.body.cancel().catch(() => {});
      throw new Error('فایل بزرگ‌تر از ۱۶ مگابایت است. / File exceeds 16 MB.');
    }
    chunks.push(Buffer.from(chunk));
  }
  if (!total) throw new Error('فایل خالی است. / Empty file.');
  const buffer = Buffer.concat(chunks, total);
  return { buffer, mimetype: type, filename: (url.pathname.split('/').pop() || 'media').slice(0, 100) };
}

async function removeBackground(buffer, filename = 'image.png') {
  const apiKey = String(process.env.REMOVEBG_API_KEY || '').trim();
  if (!apiKey) throw new Error('کلید REMOVEBG_API_KEY تنظیم نشده است. / REMOVEBG_API_KEY is not configured.');
  if (!Buffer.isBuffer(buffer) || buffer.length > 12 * 1024 * 1024) throw new Error('عکس باید کمتر از ۱۲ مگابایت باشد. / Image must be under 12 MB.');
  const form = new FormData();
  form.append('image_file', new Blob([buffer]), filename || 'image.png');
  form.append('size', 'auto');
  const response = await fetch('https://api.remove.bg/v1.0/removebg', {
    method: 'POST',
    headers: { 'X-Api-Key': apiKey },
    body: form,
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) {
    const message = (await response.text()).slice(0, 300);
    throw new Error('سرویس حذف پس‌زمینه: ' + response.status + ' ' + message);
  }
  const result = Buffer.from(await response.arrayBuffer());
  if (!result.length || result.length > 20 * 1024 * 1024) throw new Error('خروجی تصویر معتبر نیست. / Invalid image result.');
  return result;
}

module.exports = { validateDownloadUrl, downloadDirect, removeBackground, MAX_DOWNLOAD_BYTES };
