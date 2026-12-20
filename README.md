# ReelRelay Bot 1

A private Telegram control bot for managing multiple independent live-stream destinations. The bot is the control panel; FFmpeg workers run on an always-on host.

## Current status

This is the initial application foundation: owner-locked Telegram bot, channel setup wizard, encrypted destination secrets, SQLite persistence, bulk URL parsing, and channel controls. The broadcast worker is a guarded integration point and must be completed and tested against your actual source URLs and RTMP destinations before production use.

**No free-hosting or 24/7 uptime guarantee:** continuous FFmpeg streaming requires an always-on machine/container with sufficient CPU, network bandwidth, and permission to run FFmpeg. Telegram itself does not stream the video.

## Features in this starter

- Create multiple channel configurations dynamically.
- YouTube RTMPS or custom RTMP destination.
- Bulk video URLs, one per line; HTTP(S) only, duplicates removed.
- Random or sequential playback preference.
- Logo upload storage.
- Start, stop, restart, list, and status commands.
- Owner-only access; secrets encrypted at rest and never printed in status output.

## Setup (Android-friendly)

1. Create a Telegram bot with [@BotFather](https://t.me/BotFather).
2. Copy `.env.example` to `.env` and fill in `BOT_TOKEN`, your numeric `OWNER_TELEGRAM_ID`, and a 32-byte base64 `ENCRYPTION_KEY`.
3. On an always-on Node.js 20+ host with FFmpeg installed:
   ```sh
   npm install
   npm run build
   npm start
   ```
4. Message your bot privately with `/start`.

Generate an encryption key with:
```sh
openssl rand -base64 32
```

## Bot workflow

Use `/addchannel` and follow the prompts: name → destination → publishing URL/key → logo → playlist → playback mode → save. Use `/channels` to view channel IDs, then `/startstream ID`, `/stopstream ID`, `/restartstream ID`, and `/status ID`.

For YouTube, supply the RTMPS ingest URL (normally `rtmps://a.rtmps.youtube.com:443/live2`) and the stream key separately. For custom RTMP, supply the full publishing URL and optional stream key if the provider gives them separately.

## Security

- Keep `.env` private. Never commit bot tokens, stream keys, or encryption keys.
- Telegram is not a secrets vault. Use this bot only in a private chat, enable owner ID restriction, and avoid sharing the bot.
- Destination secrets are encrypted with AES-256-GCM in SQLite. Replacing/revoking keys is recommended if they were exposed.
- Uploaded logos and database files live under `DATA_DIR`; back them up securely.

## Important streaming note

The current worker interface deliberately refuses to claim a stream is live until a real FFmpeg process is integrated and monitored. A stable continuous broadcast needs playlist transitions without disconnecting the RTMP output, URL probing, reconnect logic, process supervision, and testing with your media sources. This starter does not yet implement those production-grade worker guarantees.
