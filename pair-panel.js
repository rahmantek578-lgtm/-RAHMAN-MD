'use strict';

const attempts = new Map();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 3;

const PAGE = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>RAHMAN-MD | اتصال واتساپ</title><style>
*{box-sizing:border-box}body{font-family:system-ui;background:#0b1220;color:#eef2ff;max-width:680px;margin:24px auto;padding:16px}main{background:#172337;border:1px solid #30445f;border-radius:18px;padding:22px}h1{margin-top:0;color:#7dd3fc}p,small{line-height:1.9;color:#cbd5e1}label{display:block;margin-top:14px}input{width:100%;padding:13px;margin-top:6px;border:1px solid #53657d;border-radius:9px;font:inherit;background:#f8fafc;color:#111827}button{width:100%;padding:14px;margin-top:18px;border:0;border-radius:9px;background:#38bdf8;color:#082f49;font:inherit;font-weight:700;cursor:pointer}button:disabled{opacity:.6}#result{display:none;background:#0b1728;border:1px solid #38516e;padding:16px;border-radius:12px;margin-top:18px;white-space:pre-wrap;line-height:2}.code{font-size:28px;letter-spacing:5px;font-weight:800;color:#86efac;direction:ltr;text-align:center}.warning{color:#fbbf24}footer{font-size:12px;color:#94a3b8;margin-top:18px}
</style></head><body><main><h1>RAHMAN-MD | پنل اتصال واتساپ</h1><p>شماره واتساپی را وارد کن که می‌خواهی به ربات وصل شود. کد اتصال فقط برای همان شماره ساخته می‌شود.</p>
<form id="form"><label>شماره واتساپ با کد کشور<input id="phone" inputmode="numeric" autocomplete="tel" placeholder="مثال: 937XXXXXXXX" required minlength="8" maxlength="15"></label><label>شماره مدیر ربات (اختیاری)<input id="owner" inputmode="numeric" autocomplete="tel" placeholder="شماره‌ای که اجازه کنترل ربات دارد"></label><small>شماره‌ها را فقط با رقم و کد کشور بنویس؛ علامت + و فاصله لازم نیست.</small><button id="submit" type="submit">ساخت کد اتصال</button></form>
<div id="result"></div><footer>کد را فقط داخل WhatsApp → Linked devices → Link with phone number وارد کن. هرگز کد اتصال یا فایل نشست را برای دیگران نفرست.</footer></main>
<script>
const form=document.querySelector('#form'),button=document.querySelector('#submit'),box=document.querySelector('#result');
form.addEventListener('submit',async e=>{e.preventDefault();button.disabled=true;button.textContent='در حال ساخت اتصال...';box.style.display='block';box.textContent='لطفاً صبر کن...';try{const r=await fetch('/pair/api/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({phoneNumber:document.querySelector('#phone').value,ownerNumber:document.querySelector('#owner').value})});const d=await r.json();if(!r.ok)throw new Error(d.error||'اتصال ساخته نشد');box.textContent=d.message+'\\n\\nشماره: '+d.session.phoneNumber+'\\nشناسه: '+d.session.id+'\\nوضعیت: '+d.session.status+(d.pairingCode?'\\n\\nکد اتصال:':'');if(d.pairingCode){const code=document.createElement('div');code.className='code';code.textContent=d.pairingCode;box.appendChild(code)} }catch(err){box.textContent='خطا: '+err.message}finally{button.disabled=false;button.textContent='ساخت کد اتصال'}});
</script></body></html>`;

function send(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(data));
}

function rateAllowed(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) return false;
  recent.push(now);
  attempts.set(ip, recent);
  if (attempts.size > 1500) {
    for (const [key, values] of attempts) if (!values.length || now - values[values.length - 1] > WINDOW_MS) attempts.delete(key);
  }
  return true;
}

function createPairPanel({ createSession }) {
  return async function handle(req, res) {
    let pathname;
    try { pathname = new URL(req.url || '/', 'http://localhost').pathname; }
    catch { pathname = ''; }
    if (pathname === '/pair' || pathname === '/pair/') {
      if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'" });
      res.end(PAGE);
      return true;
    }
    if (pathname !== '/pair/api/create') return false;
    if (req.method !== 'POST') { send(res, 405, { error: 'Method not allowed' }); return true; }
    const ip = String(req.socket?.remoteAddress || 'unknown');
    if (!rateAllowed(ip)) { send(res, 429, { error: 'از این اتصال درخواست زیادی فرستاده شده است. یک ساعت بعد دوباره تلاش کن. / Rate limit reached; try again later.' }); return true; }
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 4096) {
        send(res, 413, { error: 'درخواست بیش از حد بزرگ است. / Request too large.' });
        req.destroy();
      }
    });
    req.on('end', async () => {
      try {
        const data = JSON.parse(raw || '{}');
        const result = await createSession(data.phoneNumber, data.ownerNumber);
        send(res, 201, result);
      } catch (error) {
        send(res, 400, { error: error.message || 'درخواست نامعتبر است. / Invalid request.' });
      }
    });
    return true;
  };
}

module.exports = { createPairPanel };
