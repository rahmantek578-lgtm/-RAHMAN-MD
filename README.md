# RAHMAN-MD

**RAHMAN-MD** is an independent WhatsApp bot project with Persian and English replies (فارسی | English).

## Implemented features

- WhatsApp connection using a pairing code or QR code.
- Bilingual menu, ping, owner information, and public/private mode.
- Group information and invite link.
- Group admin actions: kick, promote, demote.
- Group message controls: mute (admins only) and unmute.
- Mention all group members with tagall.
- HTTP health endpoint at `/health`.

Commands use the dot prefix:

| Command | Description |
| --- | --- |
| `.menu` | Show the bilingual menu |
| `.ping` | Check bot response |
| `.runtime` | Show process uptime |
| `.sticker` | Create a sticker from a replied-to image or video |
| `.del` | Delete a replied-to message (subject to WhatsApp permissions) |
| `.antilink on/off` | Toggle link filtering |
| `.antispam on/off` | Toggle anti-spam |
| `.welcome on/off` | Toggle join greetings |
| `.goodbye on/off` | Toggle leave messages |
| `.owner` | Show configured owner |
| `.mode public` | Allow commands from everyone |
| `.mode private` | Restrict commands to the owner |
| `.kick @user` | Remove a mentioned group member |
| `.promote @user` | Promote a mentioned member |
| `.demote @user` | Remove a member's admin role |
| `.mute` | Restrict group messages to admins |
| `.unmute` | Allow all members to message |
| `.tagall` | Mention group members |
| `.link` | Show the group invite link |
| `.ginfo` | Show group information |

Group management commands require the sender to be a group admin (or the configured bot owner), and the bot must be a group admin for actions that change group settings or membership.

## AI and other features

AI chat commands are wired through one configurable OpenAI-compatible provider. Set AI_BASE_URL, AI_API_KEY and AI_MODEL in the host's private environment settings. The .ai, .gpt, .chatgpt, .gemini, .deepseek, .claude and .grok commands are aliases to that single configured model; they do not switch providers or guarantee access to those brands. Anti-link, anti-spam, welcome and goodbye protections are implemented and their group settings are saved to a local JSON file. Background removal, media downloads, multi-user pairing and a web dashboard are not implemented yet. Sticker creation is supported for replied-to images and videos up to 10 seconds; the Docker image installs ffmpeg for short-video conversion.

## Setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and fill in the values.
4. Run `npm start`.

For pairing-code login, set `PHONE_NUMBER` to the full international phone number using digits only, without `+`, spaces, or dashes. The generated code appears in the server logs. Keep it private and enter it only in the account owner's WhatsApp Linked devices screen. Never publish session files or environment values.

Run `npm run check` to perform JavaScript syntax checks.

## Environment

- `OWNER_NUMBER`: owner number, digits only.
- `OWNER_NAME`: owner display name (default: RAHMAN).
- `PHONE_NUMBER`: number used for pairing-code login; leave empty for QR login.
- `PREFIX`: command prefix (default: `.`).
- `MODE`: `private` or `public` (default: `private`).
- `PORT`: health server port (default: `3000`).
- `SESSION_DIR`: private session folder (default: `session`).

## Hosting and security

Session credentials are stored in `SESSION_DIR`. A temporary host may erase them after restart or redeploy; use private persistent storage. Never commit `.env` or session data. Do not expose pairing codes or session files to other people.

This project uses an unofficial WhatsApp client library. Platform changes may interrupt connections or cause account restrictions. Use only with an account you own or are authorized to connect. This project is an independent implementation and does not contain another bot's private or obfuscated source.


## Group protection / محافظت گروه

The bot includes opt-in anti-link and anti-spam protections:

- `.antilink on` — delete ordinary members' messages containing common links.
- `.antilink off` — disable anti-link protection.
- `.antispam on` — detect rapid repeated messages (7 messages within 10 seconds) and delete the triggering message.
- `.antispam off` — disable anti-spam protection.

Only group admins or the configured owner can change these settings. The bot must be a group admin to delete other members' messages. Admins and the configured owner are exempt. These settings are stored in `data/group-settings.json`. The host must provide persistent writable storage if settings should survive redeploys.


### More group settings / تنظیمات بیشتر گروه

- `.welcome on|off` — turn bilingual join greetings on or off.
- `.goodbye on|off` — turn bilingual leave messages on or off.
- `.antilink on|off` — enable or disable link filtering.
- `.antispam on|off` — enable or disable rapid-message filtering.

These settings are stored in `data/group-settings.json`. The host must provide persistent writable storage if settings should survive redeploys.

Bot public/private mode is stored in `data/bot-settings.json` and restored at startup when the host has persistent storage.


## AI provider configuration / تنظیم هوش مصنوعی

Commands: `.ai`, `.gpt`, `.gemini`, `.deepseek`, `.claude`, `.grok`. Each provider command uses its own host environment variables. Set `AI_PROVIDER` for `.ai`; set the matching `*_BASE_URL`, `*_API_KEY`, and `*_MODEL` values for each service. Never commit API keys to GitHub. Gemini and Claude endpoints must support the OpenAI-compatible `/chat/completions` interface in this build.

دستورهای هوش مصنوعی از تنظیمات جداگانه هر سرویس استفاده می‌کنند. کلیدهای API را فقط در بخش متغیرهای محرمانه هاست وارد کنید، نه در گیت‌هاب. در این نسخه، نشانی Gemini و Claude باید رابط سازگار با OpenAI داشته باشد.


## Extended group protections / محافظت پیشرفته گروه

The group protection module also supports:

- `.antistickerbroken on|off` — inspect incoming sticker media and remove stickers whose downloaded file is not a valid WebP image. A temporary media-download failure is not treated as proof of corruption.
- `.antiflood on|off` — stricter rapid-message protection (5 messages in 10 seconds).
- `.badword on|off` — enable the group's custom word filter.
- `.filterword add <word>`, `.filterword remove <word>`, `.filterword list` — manage the group's blocked words.
- `.antigif on|off` — block GIF-style video messages.
- `.antivideo on|off` — block regular video messages.
- `.پاکسازی` — delete a replied-to message, subject to WhatsApp permissions (same action as `.del`).

Persian and English command aliases are available for the word-filter command. Group admins (or the configured owner) control protection settings. The bot generally needs group-admin permissions to delete other members' messages. All new protections are opt-in and off by default. Settings are stored in the same group settings JSON file.

Important: a bot cannot reliably repair every damaged sticker format. This protection checks whether the received sticker can be downloaded and whether its bytes have a valid WebP container; it does not guarantee detection of every visual or decoder-specific defect. It does not block normal stickers.
