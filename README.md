# RAHMAN-MD

**دستیار واتساپ دوزبانه فارسی و انگلیسی | Bilingual Persian-English WhatsApp assistant**

این پروژه پیاده‌سازی مستقل است. فقط قابلیت‌هایی که واقعاً در کد وجود دارند در فهرست زیر آمده‌اند.

## فرمان‌ها | Commands

### عمومی | General
- `.menu`, `.help` — راهنما / Help
- `.ping`, `.alive`, `.runtime`, `.owner`
- `.mode public|private` — فقط مالک / Owner only
- `.jid`, `.id`, `.repo`, `.support`
- `.time`, `.date`, `.calc <expression>`
- `.del` — حذف پیام پاسخ‌داده‌شده با رعایت دسترسی واتساپ

### هوش مصنوعی | AI
- `.ai`, `.gpt`, `.chatgpt`, `.gemini`, `.deepseek`, `.claude`, `.grok`
- هر سرویس به کلید API خودش نیاز دارد. Gemini و Claude از رابط بومی خودشان استفاده می‌کنند؛ OpenAI، DeepSeek و Grok از رابط سازگار با Chat Completions استفاده می‌کنند.

### گروه | Groups
- `.kick @user`, `.promote @user`, `.demote @user`
- `.mute`, `.unmute`, `.groupclose`, `.groupopen`
- `.tagall`, `.admins`, `.link`, `.revoke`, `.ginfo`
- `.setname <text>`, `.setdesc <text>`
- `.poll Question | Option 1 | Option 2`

### محافظت گروه | Group protection
- `.antilink on|off`
- `.antispam on|off`, `.antiflood on|off`
- `.badword on|off`, `.filterword add|remove|list <word>`
- `.antigif on|off`, `.antivideo on|off`
- `.protection` یا `.security` — نمایش وضعیت همه محافظت‌های فعال گروه / Show all group protection states\n- `.antistickerbroken on|off`
- `.welcome on|off`, `.goodbye on|off`

### رسانه | Media
- `.sticker` — ساخت استیکر از عکس یا ویدیوی کوتاه (حداکثر ۱۰ ثانیه)
- `.bgremove` — حذف پس‌زمینه عکس با سرویس Remove.bg و کلید API
- `.download <HTTPS URL>` — دریافت فایل مستقیم رسانه از دامنه‌هایی که مالک در `MEDIA_ALLOWED_HOSTS` مجاز کرده است. این فرمان دانلودکننده YouTube/Instagram/TikTok نیست و از محدودیت یا DRM عبور نمی‌کند.

## پنل مالک | Owner panel
- مسیر `/admin` با رمز `ADMIN_TOKEN` (حداقل ۳۲ نویسه تصادفی)
- نمایش وضعیت، تغییر حالت عمومی/خصوصی
- پنل کد اتصال یا فایل نشست را نمایش نمی‌دهد. از HTTPS استفاده کن و رمز را محرمانه نگه دار.

## تنظیمات هاست | Host environment
- `OWNER_NUMBER` — شماره مالک با کد کشور، فقط رقم
- `PHONE_NUMBER` — اختیاری؛ برای Pairing Code یا خالی برای QR
- `OWNER_NAME`, `PREFIX`, `MODE`
- `ADMIN_TOKEN`
- `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`
- `GEMINI_API_KEY`, `GEMINI_MODEL`
- `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`
- `CLAUDE_API_KEY`, `CLAUDE_MODEL`
- `GROK_API_KEY`, `GROK_MODEL`
- `REMOVEBG_API_KEY` — برای حذف پس‌زمینه
- `MEDIA_ALLOWED_HOSTS` — فهرست دامنه‌های قابل اعتماد، جداشده با کاما
- `PORT`, `SESSION_DIR`, `SETTINGS_FILE`, `BOT_SETTINGS_FILE`

کلیدها، کد Pairing و پوشه نشست را در گیت‌هاب قرار نده.

## اجرا و بررسی | Run and check
نیازمند Node.js 20.9 یا جدیدتر:
- `npm install`
- `npm run check`
- `npm start`

## ذخیره‌سازی پایدار | Persistent storage

پیش از اتصال واتساپ، برنامه دسترسی نوشتن به پوشه نشست و پوشه تنظیمات را بررسی می‌کند. این آزمایش فقط قابل‌نوشتن‌بودن را ثابت می‌کند؛ پایداری اطلاعات به تنظیمات هاست بستگی دارد.

در هاست ابری باید یک دیسک/Volume دائمی را به پوشه پروژه وصل کنی و این مسیرها را روی همان فضای دائمی نگه داری:
- `SESSION_DIR` — پیش‌فرض: `session`
- `SETTINGS_FILE` — پیش‌فرض: `data/group-settings.json`
- `BOT_SETTINGS_FILE` — پیش‌فرض: `data/bot-settings.json`

اگر هاست با هر راه‌اندازی مجدد فایل‌ها را پاک کند، نشست واتساپ و تنظیمات ممکن است از بین بروند و اتصال دوباره لازم شود. قبل از Deploy مطمئن شو سرویس واقعاً دیسک پایدار دارد؛ صرفاً سبزشدن Health Check به معنی ذخیره دائمی نیست.

پنل مدیریت در برابر تلاش‌های ناموفق ورود محدودیت موقت دارد. آن را فقط از طریق HTTPS باز کن و رمز طولانی و تصادفی را در متغیر محرمانه هاست قرار بده.

## محدودیت‌های مهم | Important limitations
- پنل فعلی فقط یک اتصال واتساپ را مدیریت می‌کند. پنل عمومی چندکاربره با کد اتصال و نشست مستقل برای هر کاربر هنوز پیاده‌سازی نشده است؛ برای فعال‌کردن آن باید معماری تک‌سوکت فعلی به چند نمونه مستقل بازطراحی و جداگانه آزمایش شود.
- دانلودکننده داخلی YouTube/Instagram/TikTok وجود ندارد؛ فرمان دانلود فقط پیوند مستقیم HTTPS از دامنه‌های مورد اعتماد را می‌پذیرد.
- حذف پس‌زمینه به کلید و احتمالاً اعتبار/هزینه سرویس Remove.bg نیاز دارد.
- فایل‌های تنظیمات و نشست روی دیسک محلی‌اند؛ هاست موقت ممکن است آن‌ها را پاک کند. دیسک پایدار لازم است.
- محافظ استیکر خراب، ساختار RIFF/WebP را بررسی می‌کند و decoder کامل تصویر نیست.
- رایگان‌بودن هاست به معنی تضمین آنلاین‌بودن ۲۴/۷ نیست.
- اتصال واقعی واتساپ و همه عملیات گروهی هنوز در محیط واقعی آزمایش نشده‌اند.
