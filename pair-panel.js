'use strict';

const attempts = new Map();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 3;

const PAGE = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#100d1d">
<title>RAHMAN-MD | پنل اتصال</title>
<style>
:root{color-scheme:dark;--bg:#100d1d;--panel:rgba(28,25,47,.88);--line:rgba(164,151,255,.2);--muted:#aaa6bd;--text:#f6f3ff;--purple:#7664ed;--cyan:#26c6da;--green:#12c9a4}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;min-height:100vh;font-family:Tahoma,Arial,sans-serif;color:var(--text);background:radial-gradient(ellipse at 10% 15%,rgba(91,71,177,.28),transparent 42%),radial-gradient(ellipse at 90% 80%,rgba(125,40,119,.3),transparent 45%),linear-gradient(145deg,#100d1d,#171326 55%,#24162d);background-attachment:fixed}
button,input{font:inherit}
a{color:inherit;text-decoration:none}
.topbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;padding:14px max(18px,calc((100vw - 920px)/2));background:rgba(17,14,29,.82);border-bottom:1px solid var(--line);backdrop-filter:blur(18px)}
.brand{display:flex;align-items:center;gap:13px}.logo{width:54px;height:54px;border-radius:18px;display:grid;place-items:center;background:linear-gradient(135deg,#6478f4,#8a42b6);box-shadow:0 8px 28px #6553d855}.logo svg{width:29px;height:29px;fill:white}.brand strong{font-size:19px}.brand small{display:block;color:var(--muted);font-size:11px;margin-top:5px}
.actions{display:flex;gap:10px}.iconbtn{width:48px;height:48px;border:1px solid var(--line);border-radius:50%;background:#ffffff09;color:white;font-size:22px;cursor:pointer}
.wrap{width:min(920px,100%);margin:34px auto;padding:0 18px 40px}
.hero{text-align:center;padding:24px 10px 28px}.hero-mark{width:112px;height:112px;margin:0 auto 15px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(140deg,#6679f5,#8b45b7);box-shadow:0 0 0 7px #ffffff08,0 15px 45px #6e56db55}.hero-mark svg{width:52px;height:52px;fill:white}.hero h1{font-size:30px;margin:12px 0;color:#a69aff}.hero p{color:#c2bdd3;margin:0;font-size:15px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:26px;padding:25px;box-shadow:0 18px 60px #05030b55;backdrop-filter:blur(16px)}
.server{display:grid;grid-template-columns:1fr auto;gap:18px;align-items:center;margin:4px 0 22px;padding:20px;border:1px solid #7771d866;border-radius:22px;background:linear-gradient(120deg,#292445aa,#201d31aa)}
.server h2{font-size:17px;margin:0 0 9px}.server p{margin:0;color:var(--muted);font-size:13px;line-height:1.8}.server-badge{display:inline-flex;align-items:center;gap:8px;color:#c9c3e4;font-size:12px}.dot{width:9px;height:9px;background:var(--green);border-radius:50%;box-shadow:0 0 12px #12c9a4}
.select-label{border:1px solid var(--line);border-radius:14px;padding:12px 17px;background:#ffffff08;color:white;min-width:145px;text-align:center}
.info{padding:17px 18px;border:1px solid #12c9a455;border-radius:18px;background:#0dc5a30c;color:#d6d0e8;line-height:2;font-size:14px;margin-bottom:22px}.info b{color:var(--green)}
label{display:block;margin:15px 0 9px;font-weight:700}
.phone{width:100%;padding:19px 20px;border:1px solid #77718c;border-radius:17px;background:#f8f7fb;color:#171321;font-size:20px;outline:none;direction:ltr;text-align:left}.phone:focus{border-color:#8b7bff;box-shadow:0 0 0 4px #8170ff25}
.hint{color:var(--muted);font-size:12px;line-height:2;margin:9px 3px 0}
.primary{width:100%;margin-top:22px;padding:19px;border:0;border-radius:17px;color:white;font-size:18px;font-weight:800;background:linear-gradient(110deg,#6e70ee,#8544b7);box-shadow:0 10px 30px #704ad044;cursor:pointer;transition:transform .2s,opacity .2s}.primary:active{transform:scale(.99)}.primary:disabled{opacity:.55;cursor:wait}
.result{display:none;margin-top:20px;padding:18px;border-radius:18px;border:1px solid #12c9a455;background:#08081288;line-height:2;overflow-wrap:anywhere}.result-title{font-weight:bold;color:var(--green)}.code{direction:ltr;text-align:center;font-size:32px;letter-spacing:6px;color:#c5a7ff;font-weight:900;padding:12px 0;user-select:all}
.steps{margin-top:24px;padding:17px;border-radius:18px;background:#ffffff08;color:#bdb7d0;line-height:2;font-size:13px}
.section{margin-top:38px}.section h2{font-size:21px;margin:0 0 16px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:13px}.tile{padding:18px;border:1px solid var(--line);border-radius:18px;background:#ffffff08}.tile .emoji{font-size:24px}.tile h3{font-size:15px;margin:9px 0}.tile p{font-size:12px;color:var(--muted);line-height:1.8;margin:0}
.faq details{border:1px solid var(--line);border-radius:15px;padding:16px 18px;margin:10px 0;background:#ffffff07}.faq summary{cursor:pointer;font-weight:700}.faq details p{color:var(--muted);line-height:2;font-size:13px}
footer{text-align:center;color:#aaa3bb;border-top:1px solid var(--line);margin-top:42px;padding:24px 10px;font-size:12px;line-height:2}
.menu{display:none;position:fixed;inset:0;z-index:10;background:#070610dd;backdrop-filter:blur(8px)}.menu.open{display:block}.menu-panel{margin-right:auto;width:min(330px,85vw);height:100%;padding:25px;background:#171326;border-left:1px solid var(--line);overflow:auto}.menu-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:25px}.menu a{display:block;padding:16px 8px;border-bottom:1px solid #ffffff10;color:#e5e0f0}.close{background:none;border:0;color:#ff808d;font-size:27px}
@media(max-width:620px){.wrap{margin:18px auto;padding:0 13px 30px}.card{padding:18px;border-radius:22px}.hero-mark{width:90px;height:90px}.hero h1{font-size:25px}.grid{grid-template-columns:1fr}.server{grid-template-columns:1fr}.select-label{width:100%}.brand strong{font-size:16px}.topbar{padding:10px 14px}}
</style>
</head>
<body>
<header class="topbar">
 <div class="brand"><div class="logo"><svg viewBox="0 0 24 24"><path d="M13.2 1.5 4.8 13a1 1 0 0 0 .8 1.6h5.1l-.9 7.9a.6.6 0 0 0 1.1.4L19.2 11a1 1 0 0 0-.8-1.6h-5.1l1-7.2a.6.6 0 0 0-1.1-.7Z"/></svg></div><div><strong>RAHMAN-MD</strong><small>دستیار هوشمند واتساپ | WhatsApp Assistant</small></div></div>
 <div class="actions"><button class="iconbtn" id="menuOpen" aria-label="باز کردن منو">☰</button></div>
</header>
<div class="menu" id="menu"><nav class="menu-panel"><div class="menu-head"><b>منوی RAHMAN-MD</b><button class="close" id="menuClose" aria-label="بستن">×</button></div><a href="#pair">⚡ اتصال واتساپ</a><a href="#services">✦ خدمات</a><a href="#about">ⓘ درباره ما</a><a href="#faq">؟ سوالات متداول</a><a href="#support">✉ پشتیبانی</a></nav></div>
<main class="wrap">
 <section class="hero"><div class="hero-mark"><svg viewBox="0 0 24 24"><path d="M13.2 1.5 4.8 13a1 1 0 0 0 .8 1.6h5.1l-.9 7.9a.6.6 0 0 0 1.1.4L19.2 11a1 1 0 0 0-.8-1.6h-5.1l1-7.2a.6.6 0 0 0-1.1-.7Z"/></svg></div><h1>RAHMAN-MD</h1><p>پنل رسمی اتصال و مدیریت ربات واتساپ</p></section>
 <section class="card" id="pair">
  <div class="server"><div><h2>انتخاب سرور اتصال</h2><div class="server-badge"><span class="dot"></span> سرور خودکار پروژه</div><p>اتصال از طریق سرویس فعال پروژه انجام می‌شود؛ فهرست سرورهای ساختگی نمایش داده نمی‌شود.</p></div><div class="select-label">اتصال خودکار ✓</div></div>
  <div class="info"><b>ⓘ راهنما</b><br>شماره واتساپ خود را با کد کشور وارد کن. سپس کد جفت‌سازی برای همان شماره ساخته می‌شود. این کد را فقط در واتساپ خودت وارد کن.</div>
  <form id="form"><label for="phone">شماره واتساپ</label><input class="phone" id="phone" name="phone" inputmode="numeric" autocomplete="tel" placeholder="مثال: 937XXXXXXXX" required minlength="8" maxlength="15" pattern="[0-9]{8,15}"><p class="hint">شماره را فقط با رقم و کد کشور بنویس؛ بدون علامت +، فاصله یا خط تیره.</p><button class="primary" id="submit" type="submit">⚿ ایجاد کد جفت‌سازی</button></form>
  <div class="result" id="result" role="status" aria-live="polite"></div>
  <div class="steps">WhatsApp ← دستگاه‌های متصل (Linked devices) ← اتصال با شماره تلفن (Link with phone number). کد را فقط در واتساپ خودت وارد کن و آن را برای دیگران نفرست.</div>
 </section>
 <section class="section" id="services"><h2>خدمات ربات</h2><div class="grid"><article class="tile"><div class="emoji">🛡️</div><h3>امنیت گروه</h3><p>ابزارهای ضدلینک، ضداسپم و مدیریت گروه.</p></article><article class="tile"><div class="emoji">🤖</div><h3>دستیار هوشمند</h3><p>دستورهای هوش مصنوعی با سرویس‌های پیکربندی‌شده.</p></article><article class="tile"><div class="emoji">⚙️</div><h3>مدیریت ربات</h3><p>تنظیم حالت عمومی و خصوصی از پنل مالک.</p></article></div></section>
 <section class="section" id="about"><h2>درباره RAHMAN-MD</h2><div class="tile"><p>RAHMAN-MD یک ربات چنددستگاهی واتساپ با رابط فارسی و انگلیسی است که برای مدیریت گفتگوها و گروه‌ها طراحی شده است. سازنده: RAIS RAHMAN.</p></div></section>
 <section class="section faq" id="faq"><h2>سوالات متداول</h2><details><summary>چگونه کد جفت‌سازی بسازم؟</summary><p>شماره را همراه کد کشور وارد کن و دکمه ایجاد کد جفت‌سازی را بزن. سپس کد نمایش‌داده‌شده را در بخش دستگاه‌های متصل واتساپ وارد کن.</p></details><details><summary>آیا کد اتصال را با کسی به اشتراک بگذارم؟</summary><p>خیر. کد اتصال و فایل نشست خصوصی هستند. آن‌ها را برای هیچ‌کس نفرست.</p></details><details><summary>چرا کد ساخته نمی‌شود؟</summary><p>ممکن است تنظیم OWNER_NUMBER در تنظیمات سرور انجام نشده باشد، ظرفیت اتصال پر شده باشد یا سرویس واتساپ موقتاً پاسخ ندهد.</p></details></section>
 <section class="section" id="support"><h2>پشتیبانی</h2><div class="tile"><p>برای مدیریت و بررسی وضعیت فنی، از پنل مالک در مسیر <b dir="ltr">/admin</b> استفاده کن. دسترسی آن فقط با رمز محرمانه مالک امکان‌پذیر است.</p></div></section>
 <footer>© RAHMAN-MD — تمامی حقوق محفوظ است<br>Created by RAIS RAHMAN | Persian • English</footer>
</main>
<script>
const form=document.querySelector('#form');
const button=document.querySelector('#submit');
const box=document.querySelector('#result');
const phone=document.querySelector('#phone');
document.querySelector('#menuOpen').addEventListener('click',()=>document.querySelector('#menu').classList.add('open'));
document.querySelector('#menuClose').addEventListener('click',()=>document.querySelector('#menu').classList.remove('open'));
document.querySelectorAll('.menu a').forEach(a=>a.addEventListener('click',()=>document.querySelector('#menu').classList.remove('open')));
phone.addEventListener('input',()=>{phone.value=phone.value.replace(/[^0-9]/g,'').slice(0,15)});
form.addEventListener('submit',async event=>{
 event.preventDefault();
 const phoneNumber=phone.value.trim();
 if(!/^[0-9]{8,15}$/.test(phoneNumber)){box.style.display='block';box.textContent='شماره باید ۸ تا ۱۵ رقم و همراه کد کشور باشد.';return}
 button.disabled=true;button.textContent='در حال ایجاد کد...';
 box.style.display='block';box.textContent='درخواست در حال بررسی است؛ لطفاً صبر کن.';
 try{
  const response=await fetch('/pair/api/create',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({phoneNumber})});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||'ساخت کد ناموفق بود.');
  box.replaceChildren();
  const title=document.createElement('div');title.className='result-title';title.textContent=data.message||'درخواست انجام شد.';box.append(title);
  if(data.session){const details=document.createElement('div');details.textContent='شماره: '+data.session.phoneNumber+' | وضعیت: '+data.session.status;box.append(details)}
  if(data.pairingCode){const label=document.createElement('div');label.textContent='کد جفت‌سازی — فقط در واتساپ خودت وارد کن:';const code=document.createElement('div');code.className='code';code.textContent=data.pairingCode;box.append(label,code)}
  if(!data.pairingCode){const note=document.createElement('div');note.textContent='برای این شماره کد جدیدی دریافت نشد؛ وضعیت اتصال را بررسی کن.';box.append(note)}
 }catch(error){box.textContent='خطا: '+error.message}
 finally{button.disabled=false;button.textContent='⚿ ایجاد کد جفت‌سازی'}
});
</script>
</body></html>`;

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
