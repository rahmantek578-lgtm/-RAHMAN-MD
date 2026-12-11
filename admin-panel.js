'use strict';

const crypto = require('node:crypto');

const PAGE = `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RAHMAN-MD Admin</title><style>
body{font-family:system-ui;background:#101827;color:#eef2ff;max-width:720px;margin:30px auto;padding:18px}main{background:#1c293b;padding:22px;border-radius:16px}input,button{font:inherit;padding:12px;border-radius:8px;border:0;margin:6px 0}input{width:95%;background:#eef2ff}button{cursor:pointer;background:#38bdf8;color:#082f49;font-weight:bold}.row{display:flex;gap:8px;flex-wrap:wrap}.card{background:#26364c;padding:14px;border-radius:10px;margin:12px 0}small{color:#b8c6d9}#status{white-space:pre-wrap}
</style><main><h1>RAHMAN-MD | پنل مدیریت</h1><p>این پنل فقط برای مالک است. رمز پنل را در اختیار دیگران نگذار.</p><input id="token" type="password" placeholder="رمز مدیریت (ADMIN_TOKEN)" autocomplete="current-password"><div class="row"><button onclick="loadStatus()">بررسی وضعیت</button><button onclick="mode('public')">حالت عمومی</button><button onclick="mode('private')">حالت خصوصی</button></div><div class="card" id="status">برای ورود، رمز مدیریت را وارد کن.</div><div class="card"><h3>اتصال‌های واتساپ</h3><button onclick="loadSessions()">به‌روزرسانی فهرست اتصال‌ها</button><div id="sessions">هنوز بارگذاری نشده است.</div></div><small>کدهای اتصال فقط هنگام ساخت نمایش داده می‌شوند؛ این پنل آن‌ها را ذخیره یا نمایش نمی‌دهد.</small></main><script>
const token=document.querySelector('#token'),statusBox=document.querySelector('#status');
async function call(path,body,method){const r=await fetch('/admin/api/'+path,{method:method||(body?'POST':'GET'),headers:{'authorization':'Bearer '+token.value,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({error:'پاسخ نامعتبر'}));if(!r.ok)throw Error(d.error||'خطا');return d}
async function loadStatus(){try{const d=await call('status');statusBox.textContent='وضعیت: '+d.status+'\nنام ربات: '+d.bot+'\nحالت: '+d.mode+'\nمالک: '+d.ownerConfigured+'\nAI پیش‌فرض: '+d.aiProvider}catch(e){statusBox.textContent=e.message}}
async function mode(value){try{const d=await call('mode',{mode:value});statusBox.textContent=d.message;await loadStatus()}catch(e){statusBox.textContent=e.message}}
async function loadSessions(){const box=document.querySelector('#sessions');try{const d=await call('sessions');box.replaceChildren();if(!d.sessions.length){box.textContent='هیچ اتصال اضافه‌ای وجود ندارد.';return}for(const s of d.sessions){const row=document.createElement('div');row.className='card';const info=document.createElement('div');info.textContent=s.phoneNumber+' | '+s.status+' | '+s.mode;const toggle=document.createElement('button');toggle.textContent=s.mode==='public'?'خصوصی کردن':'عمومی کردن';toggle.onclick=async()=>{try{await call('sessions/'+s.id+'/mode',{mode:s.mode==='public'?'private':'public'});await loadSessions()}catch(e){box.textContent=e.message}};const del=document.createElement('button');del.textContent='حذف اتصال';del.onclick=async()=>{if(!confirm('این نشست و فایل‌های ذخیره‌شده آن حذف شود؟'))return;try{await call('sessions/'+s.id,null,'DELETE');await loadSessions()}catch(e){box.textContent=e.message}};row.append(info,toggle,del);box.append(row)}}catch(e){box.textContent=e.message}}
</script></html>`;

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function createAdminPanel({ token, getStatus, setMode, getSessions = () => [], removeSession = async () => false, setSessionMode = async () => {} }) {
  const failedAttempts = new Map();
  const failureWindowMs = 10 * 60 * 1000;
  const maxFailures = 8;
  return async function handle(req, res) {
    let pathname;
    try { pathname = new URL(req.url || '/', 'http://localhost').pathname; }
    catch { pathname = ''; }
    if (pathname === '/admin' || pathname === '/admin/') {
      if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(PAGE);
    }
    if (!pathname.startsWith('/admin/api/')) return false;
    const clientIp = String(req.socket?.remoteAddress || 'unknown');
    const now = Date.now();
    const attempts = (failedAttempts.get(clientIp) || []).filter(time => now - time < failureWindowMs);
    if (attempts.length >= maxFailures) {
      res.writeHead(429, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '600' });
      res.end(JSON.stringify({ error: 'تلاش‌های ناموفق زیاد است؛ بعداً دوباره امتحان کن. / Too many failed attempts; try again later.' }));
      return true;
    }
    const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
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
    if (pathname === '/admin/api/status' && req.method === 'GET') {
      send(200, getStatus());
      return true;
    }
    if (pathname === '/admin/api/sessions' && req.method === 'GET') {
      send(200, { sessions: getSessions() });
      return true;
    }
    const sessionModeMatch = pathname.match(/^\/admin\/api\/sessions\/([a-f0-9-]{36})\/mode$/i);
    if (sessionModeMatch && req.method === 'POST') {
      let raw = '';
      let tooLarge = false;
      req.on('data', chunk => {
        if (tooLarge) return;
        raw += chunk;
        if (raw.length > 1024) {
          tooLarge = true;
          send(413, { error: 'درخواست بیش از حد بزرگ است. / Request too large.' });
        }
      });
      req.on('end', async () => {
        if (tooLarge) return;
        try {
          const data = JSON.parse(raw || '{}');
          if (!['public', 'private'].includes(data.mode)) return send(400, { error: 'حالت نامعتبر است.' });
          await setSessionMode(sessionModeMatch[1], data.mode);
          send(200, { message: 'حالت نشست تغییر کرد. / Session mode updated.' });
        } catch (error) {
          send(400, { error: error.message || 'درخواست نامعتبر است.' });
        }
      });
      return true;
    }
    const removeMatch = pathname.match(/^\/admin\/api\/sessions\/([a-f0-9-]{36})$/i);
    if (removeMatch && req.method === 'DELETE') {
      try {
        const removed = await removeSession(removeMatch[1]);
        send(removed ? 200 : 404, { message: removed ? 'نشست حذف شد. / Session removed.' : 'نشست پیدا نشد. / Session not found.' });
      } catch {
        send(500, { error: 'حذف نشست ناموفق بود. / Could not remove session.' });
      }
      return true;
    }
    if (pathname === '/admin/api/mode' && req.method === 'POST') {
      let raw = '';
      let tooLarge = false;
      req.on('data', chunk => {
        if (tooLarge) return;
        raw += chunk;
        if (raw.length > 2048) {
          tooLarge = true;
          send(413, { error: 'درخواست بیش از حد بزرگ است. / Request too large.' });
        }
      });
      req.on('end', async () => {
        if (tooLarge) return;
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
