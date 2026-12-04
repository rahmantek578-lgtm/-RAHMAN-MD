# RAHMAN-MD

**Bilingual Persian | English WhatsApp assistant** built with Baileys.

> This repository is an independent implementation. It does not copy obfuscated third-party source code. Only commands that are implemented are listed as available.

## Current commands

### General
- `.menu`, `.help` — bilingual command list
- `.ping`, `.alive`, `.runtime`, `.owner`
- `.mode public|private` — owner only
- `.jid`, `.id`, `.repo`, `.support`
- `.time`, `.date`, `.calc <expression>`
- `.del` — delete a replied-to message where WhatsApp permissions allow

### AI
- `.ai`, `.gpt`, `.chatgpt`, `.gemini`, `.deepseek`, `.claude`, `.grok`
- Providers require their own API endpoint, key and model in host environment secrets. The current adapter uses OpenAI-compatible Chat Completions endpoints; native provider-specific APIs are not implemented.

### Groups
- `.kick @user`, `.promote @user`, `.demote @user`
- `.mute`, `.unmute`, `.groupclose`, `.groupopen`
- `.tagall`, `.admins`, `.link`, `.revoke`, `.ginfo`, `.jid`
- `.setname <text>`, `.setdesc <text>`
- `.poll Question | Option 1 | Option 2`

### Group protection (admins only)
- `.antilink on|off`
- `.antispam on|off`, `.antiflood on|off`
- `.badword on|off`, `.filterword add|remove|list <word>`
- `.antigif on|off`, `.antivideo on|off`
- `.antistickerbroken on|off`
- `.welcome on|off`, `.goodbye on|off`

### Media
- `.sticker` — reply to an image or a short video (up to 10 seconds)

## Owner web panel\n\nSet `ADMIN_TOKEN` to a random secret of at least 32 characters. Open `/admin` on the deployed service and enter that secret. The panel can show connection status and change public/private mode. Keep the token private; use HTTPS hosting. The admin panel does not expose WhatsApp session files or pairing codes.\n\n## Configuration

Set environment variables on the host. Never commit API keys, pairing codes, or session files.

- `OWNER_NUMBER` — owner number with country code, digits only
- `PHONE_NUMBER` — optional WhatsApp number for pairing flow
- `OWNER_NAME`, `PREFIX`, `MODE`
- `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`
- Provider-specific variables: `GEMINI_*`, `DEEPSEEK_*`, `CLAUDE_*`, `GROK_*`
- `PORT`, `SESSION_DIR`, `SETTINGS_FILE`, `BOT_SETTINGS_FILE`

## Run and check

- Node.js 20.9 or newer
- `npm install`
- `npm run check`
- `npm start`

The `/health` endpoint reports startup/connection status. WhatsApp connection has not been verified in this repository's automated tests.

## Important limitations

- The owner web panel supports one bot instance only. Multi-user pairing with isolated WhatsApp sessions is not implemented yet.
- No built-in YouTube/Instagram/TikTok downloader or background-removal service.
- Group settings and bot mode use local JSON files; ephemeral hosts may erase them on restart/redeploy unless persistent storage is configured.
- The broken-sticker guard checks WebP RIFF/chunk structure. It is not a full image decoder and cannot detect every visually damaged sticker.
- Free hosting does not guarantee uninterrupted 24/7 uptime.
