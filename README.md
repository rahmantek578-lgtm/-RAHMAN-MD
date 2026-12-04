# RAHMAN-MD

**RAHMAN-MD** is an independent bilingual WhatsApp bot project (فارسی | English), created for the RAHMAN brand.

## Starter features
- WhatsApp multi-device login using a pairing code or QR.
- Bilingual command replies.
- .menu, .ping, .owner and owner-only .mode commands.
- Public/private command access.
- HTTP health endpoint at /health.

This is the first stable foundation. Advanced group tools, AI, media downloads, multi-user pairing and a web dashboard are not included yet.

## Setup
1. Install Node.js 20 or newer.
2. Run npm install.
3. Copy .env.example to .env and fill in your settings.
4. Run npm start.

For pairing-code login, set PHONE_NUMBER to the full international number using digits only, without +, spaces or dashes. Keep the generated pairing code private and enter it only in WhatsApp's linked-devices screen. Never publish session files or environment values.

## Environment
- OWNER_NUMBER: owner number, digits only.
- OWNER_NAME: owner display name (default RAHMAN).
- PHONE_NUMBER: number used for pairing-code login; leave empty for QR login.
- PREFIX: command prefix (default .).
- MODE: private or public (default private).
- PORT: health server port (default 3000).
- SESSION_DIR: session folder (default session).

## Hosting note
Session credentials are stored in SESSION_DIR. Temporary host storage may erase them after restart or redeploy; use a persistent private volume. Never commit .env or session data. WhatsApp automation relies on an unofficial client library and may be affected by platform changes or account restrictions. Use responsibly.

This repository is an independent implementation and does not include obfuscated source from other bots.
