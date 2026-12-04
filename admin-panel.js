'use strict';

const crypto = require('node:crypto');

const PAGE = `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RAHMAN-MD Admin</title><style>
body{font-family:system-ui;background:#101827;color:#eef2ff;max-width:720px;margin:30px auto;padding:18px}main{background:#1c293b;padding:22px;border-radius:16px}input,button{font:inherit;padding:12px;border-radius:8px;border:0;margin:6px 0}input{width:95%;background:#eef2ff}button{cursor:pointer;background:#38bdf8;color:#082f49;font-weight:bold}.row{display:flex;gap:8px;flex-wrap:wrap}.card{background:#26364c;padding:14px;border-radius:10px;margin:12px 0}small{color:#b8c6d9}#status{white-space:pre-wrap}
</style><main><h1>RAHMAN-MD | پنل مدیریت</h1><p>این پنل فقط برای مالک است. رمز پنل را در اختیار دیگران نگذار.</p><input id="token" type="password" placeholder="رمز مدیریت (ADMIN_TOKEN)" autocomplete="current-password"><div class="row"><button onclick="loadStatus()">بررسی وضعیت</button><button onclick="mode('public')">حالت عمومی</button><button onclick="mode('private')">حالت خصوصی</button></div><div class="card" id="status">برای ورود، رمز مدیریت را وارد کن.</div><small>این پنل نشست واتساپ یا کد اتصال را نمایش نمی‌دهد.</small></main><script>
const token=document.querySelector('#token'),statusBox=document.querySelector('#status');
async function call(path,body){const r=await fetch('/admin/api/'+path,{method:body?'POST':'GET',headers:{'authorization':'Bearer '+token.value,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({error:'پاسخ نامعتبر'}));if(!r.ok)throw Error(d.error||'خطا');return d}
async function loadStatus(){try{const d=await call('status');statusBox.textContent='وضعیت: '+d.status+'\nنام ربات: '+d.bot+'\nحالت: '+d.mode+'\nمالک: '+d.ownerConfigured+'\nAI پیش‌فرض: '+d.aiProvider}catch(e){statusBox.textContent=e.message}}
async function mode(value){try{const d=await call('mode',{mode:value});statusBox.textContent=d.message;await loadStatus()}catch(e){statusBox.textContent=e.message}}
</script></html>`;

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function createAdminPanel({ token, getStatus, setMode }) {
  const failedAttempts = new Map();
  const failureWindowMs = 10 * 60 * 1000;
  const maxFailures = 8;
  return async function handle(req, res) {
    if (req.url === '/admin' || req.url === '/admin/') {
      if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(PAGE);
    }
    if (!req.url.startsWith('/admin/api/')) return false;
    const clientIp = String(req.socket?.remoteAddress || 'unknown');
    const now = Date.now();
    const attempts = (failedAttempts.get(clientIp) || []).filter(time => now - time < failureWindowMs);
    if (attempts.length >= maxFailures) {
      res.writeHead(429, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '600' });
      res.end(JSON.stringify({ error: 'تلاش‌های ناموفق زیاد است؛ بعداً دوباره امتحان کن. / Too many failed attempts; try again later.' }));
      return true;
    }
    const supplied = String(req.headers.authorization || '').replace(/^Bearer\\s+/i, '');
    if (!token || token.length < 32 || !safeEqual(supplied, token)) {
      attempts.push(now);
      failedAttempts.set(clientIp, attempts);
      if (failedAttempts.size > 2000) {
        for (const [ip, times] of failedAttempts) {
          if (!times.length || now - times[times.length - 1] > failureWindowMs) failedAttempts.delete(ip);
        }
      }
      res.writeHead(401, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ error: 'دسترسی غیرمجاز / Unauthorized' }));
      return true;
    }
    failedAttempts.delete(clientIp);
    const send = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    if (req.url === '/admin/api/status' && req.method === 'GET') {
      send(200, getStatus());
      return true;
    }
    if (req.url === '/admin/api/mode' && req.method === 'POST') {
      let raw = '';
      req.on('data', chunk => { raw += chunk; if (raw.length > 2048) req.destroy(); });
      req.on('end', async () => {
        try {
          const data = JSON.parse(raw || '{}');
          if (!['public', 'private'].includes(data.mode)) return send(400, { error: 'حالت نامعتبر است.' });
          await setMode(data.mode);
          send(200, { message: 'حالت ربات تغییر کرد. / Bot mode updated.' });
        } catch {
          send(400, { error: 'درخواست نامعتبر است.' });
        }
      });
      return true;
    }
    send(404, { error: 'Not found' });
    return true;
  };
}

module.exports = { createAdminPanel };
