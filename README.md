# 𝗥𝗔𝗛𝗠𝗔𝗡-𝗠𝗗

<p align="center">
  <b>🤖 Bilingual Persian | English WhatsApp Bot</b><br>
  <i>دستیار هوشمند واتساپ با پشتیبانی فارسی و انگلیسی</i>
</p>

<p align="center">
  <a href="https://github.com/rahmantek578-lgtm/-rahman-md"><img src="https://img.shields.io/badge/GitHub-RAHMAN--MD-181717?style=for-the-badge&logo=github" alt="GitHub"></a>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js 20+">
  <img src="https://img.shields.io/badge/Language-Persian%20%7C%20English-blue?style=for-the-badge" alt="Persian and English">
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT License">
</p>

---

## 📊 RAHMAN-MD Analytics

<p align="center">
  <a href="https://github.com/rahmantek578-lgtm/-rahman-md">
    <img src="https://img.shields.io/github/stars/rahmantek578-lgtm/-rahman-md?style=social" alt="GitHub stars">
    <img src="https://img.shields.io/github/forks/rahmantek578-lgtm/-rahman-md?style=social" alt="GitHub forks">
  </a>
  <img src="https://img.shields.io/github/last-commit/rahmantek578-lgtm/-rahman-md" alt="Last commit">
</p>

## 🚀 Deploy RAHMAN-MD

**راه‌اندازی ربات | Deploy your own instance**

- 📦 [مشاهده مخزن و دریافت کد | Repository](https://github.com/rahmantek578-lgtm/-rahman-md)
- ⚙️ [مشاهده فایل‌های استقرار | Deployment files](https://github.com/rahmantek578-lgtm/-rahman-md/tree/main)
- 🛰️ [ورود به پنل Enzonic](https://deploy.enzonic.com)

### 🧭 Deployment Steps | مراحل راه‌اندازی

1. مخزن را در حساب GitHub خود Fork یا Clone کن.
2. پروژه را به یک میزبان Node.js 20.9 یا جدیدتر متصل کن (Node.js 22 پیشنهاد می‌شود).
3. فرمان `npm install` را اجرا کن.
4. متغیرهای محرمانه `OWNER_NUMBER` و `ADMIN_TOKEN` را در تنظیمات میزبان قرار بده.
5. برنامه را با `npm start` اجرا کن.
6. برای اتصال شماره واتساپ، صفحه `/pair` را باز کن؛ برای مدیریت نشست‌ها، `/admin` را باز کن.
7. وضعیت سرویس را از مسیر `/health` بررسی کن.

> ⚠️ رایگان‌بودن یک میزبان، آنلاین‌بودن دائمی را تضمین نمی‌کند. پیش از استفاده، محدودیت خواب سرویس، فضای ذخیره‌سازی دائمی و پشتیبانی از اتصال‌های طولانی را بررسی کن. این مخزن در حال حاضر دکمه استقرار یک‌کلیکی VPS یا Heroku تأییدشده ندارد.

## 🔗 Pairing Dashboard | پنل اتصال واتساپ

از پنل اتصال برای ساخت نشست جداگانه استفاده کن. آدرس پیش‌فرض در استقرار فعلی Enzonic:

**[بازکردن پنل اتصال RAHMAN-MD](https://rahman-md-578.enzonic.dev/pair)**

- شماره واتساپ را همراه کد کشور وارد کن.
- کد اتصال را فقط در دستگاه و حساب خودت استفاده کن.
- کد اتصال و اطلاعات نشست را برای دیگران ارسال نکن.
- پنل را فقط از طریق HTTPS معتبر باز کن.

> اگر پنل در دسترس نبود، ممکن است سرویس میزبان متوقف یا در حال راه‌اندازی مجدد باشد. آدرس بالا فقط زمانی کار می‌کند که استقرار مربوطه فعال باشد.

## ✨ RAHMAN-MD Features | امکانات

### 🤖 WhatsApp
- پشتیبانی از WhatsApp Multi-Device از طریق Baileys
- حالت عمومی و خصوصی
- پیشوند فرمان قابل تنظیم (پیش‌فرض: نقطه `.`)
- پنل وب اتصال چندحسابی

### 🛡️ Group Protection | محافظت گروه
- ضد لینک | Anti-link
- ضد هرزنامه و پیام‌های تکراری | Anti-spam / Anti-flood
- فیلتر واژه‌ها | Bad-word filter
- کنترل GIF و ویدیو
- پیام خوش‌آمدگویی و خداحافظی
- بررسی وضعیت محافظت‌های گروه

### 👮 Group Management | مدیریت گروه
- حذف، ارتقا و تنزل اعضا
- بستن و بازکردن گروه
- نمایش مدیران و اطلاعات گروه
- تگ‌کردن اعضا
- تنظیم نام و توضیحات گروه
- ساخت نظرسنجی

### 🧠 AI | هوش مصنوعی
- فرمان‌های AI و GPT
- اتصال به Gemini، DeepSeek، Claude و Grok با کلید API مربوطه

### 🎨 Media | رسانه
- ساخت استیکر از عکس یا ویدیوی کوتاه
- حذف پس‌زمینه با سرویس Remove.bg و کلید API
- دریافت فایل مستقیم از دامنه‌های HTTPS مجازشده

> قابلیت‌ها به کد فعلی، تنظیمات میزبان و کلیدهای API وابسته‌اند. اتصال واقعی واتساپ و تمام قابلیت‌ها باید در محیط خودت آزمایش شوند. دانلودکننده داخلی YouTube، Instagram یا TikTok در نسخه فعلی معرفی نشده است.

## 📢 OFFICIAL SUPPORT CHANNELS | کانال‌های اطلاع‌رسانی

- [کانال امنیت و ضدلینک RAHMAN-MD](https://whatsapp.com/channel/0029VbDJAKEA89MgRfGBVb3m)
- [کانال فرمان‌ها و آموزش RAHMAN-MD](https://whatsapp.com/channel/0029Vb8rMeLIyPtOfckJw93J)

## ⚙️ Environment Variables | تنظیمات میزبان

مهم‌ترین متغیرها:

| Variable | توضیح |
| --- | --- |
| `OWNER_NUMBER` | شماره مالک همراه کد کشور، فقط رقم |
| `OWNER_NAME` | نام مالک |
| `PREFIX` | پیشوند فرمان؛ پیش‌فرض نقطه |
| `MODE` | حالت عمومی یا خصوصی |
| `ADMIN_TOKEN` | رمز محرمانه پنل مدیریت؛ حداقل ۳۲ نویسه تصادفی |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | تنظیم سرویس هوش مصنوعی |
| `GEMINI_API_KEY` | کلید Gemini |
| `DEEPSEEK_API_KEY` | کلید DeepSeek |
| `CLAUDE_API_KEY` | کلید Claude |
| `GROK_API_KEY` | کلید Grok |
| `REMOVEBG_API_KEY` | کلید حذف پس‌زمینه |
| `PORT` | پورت برنامه |

🔐 کلیدهای API، رمز پنل و اطلاعات نشست را در فایل‌های عمومی GitHub قرار نده.

## 🧰 Run Locally | اجرای محلی

نیازمند Node.js نسخه 20.9 یا جدیدتر:

```bash
git clone https://github.com/rahmantek578-lgtm/-rahman-md.git
cd -rahman-md
npm install
npm run check
npm test
npm start
```

## 🔐 Admin Panel | پنل مدیریت

مسیر پنل مدیریت: `/admin`  
برای ورود، مقدار محرمانه `ADMIN_TOKEN` لازم است. این مقدار باید حداقل ۳۲ نویسه تصادفی داشته باشد. از رمز کوتاه یا قابل حدس استفاده نکن و آن را در GitHub منتشر نکن.

## 💾 Persistent Sessions | ذخیره نشست‌ها

برای حفظ اتصال واتساپ پس از راه‌اندازی مجدد، میزبان باید فضای ذخیره‌سازی دائمی داشته باشد. مسیرهای نشست و تنظیمات را روی Volume دائمی تنظیم کن. در هاست موقت ممکن است نشست‌ها و تنظیمات پس از Restart پاک شوند و اتصال دوباره لازم شود.

## 📈 Project Status | وضعیت پروژه

این پروژه در حال توسعه است. موفقیت فرایند Build یا Health Check به‌تنهایی تضمین‌کننده اتصال واقعی واتساپ، عملکرد همه فرمان‌ها یا پایداری ۲۴/۷ نیست.

## 👨‍💻 Developer | سازنده

**RAIS RAHMAN**  
Project: **RAHMAN-MD**

## 📜 License | مجوز

این مخزن تحت مجوز **MIT** منتشر شده است. برای استفاده، تغییر و توزیع، شرایط فایل [LICENSE](https://github.com/rahmantek578-lgtm/-rahman-md/blob/main/LICENSE) را رعایت کن. اگر از کد پروژه‌های دیگر استفاده می‌کنی، مجوز و اعتبار سازندگان اصلی همان کدها را نیز حفظ کن.

## ⚠️ Disclaimer | سلب مسئولیت

این پروژه وابسته یا مورد تأیید WhatsApp/Meta نیست. استفاده از ربات بر عهده کاربر است و باید قوانین و شرایط استفاده واتساپ رعایت شود. هیچ تضمینی درباره جلوگیری از محدودیت یا مسدودشدن حساب وجود ندارد.

---

<p align="center">
  <b>✨ RAHMAN-MD — Smart • Fast • Bilingual ✨</b><br>
  ساخته‌شده با ❤️ توسط RAIS RAHMAN
</p>
