# Discord → Google Calendar Integration

> Automatically syncs Discord scheduled events to a Google Calendar — like Zapier, but self-hosted and free.

![CI](https://github.com/YOUR_USERNAME/YOUR_REPO_NAME/actions/workflows/ci.yml/badge.svg)

---

## What it does

| Discord Action | Google Calendar Action |
|---|---|
| Event **created** | Event **created** |
| Event **edited** (name, time, description) | Event **updated** |
| Event **cancelled** | Event **deleted** |
| Event **deleted** | Event **deleted** |

---

## Requirements

- [Node.js](https://nodejs.org/) v18 or higher
- A Discord server where you have admin permissions
- A Google account

---

## Setup

### 1. Clone the repo

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
cd YOUR_REPO_NAME
npm install
```

### 2. Create a Discord Bot

1. Go to [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application**
2. Go to **Bot** → click **Reset Token** → copy the token
3. Scroll down to **Privileged Gateway Intents** → enable **Guild Scheduled Events Intent**
4. Go to **OAuth2 → URL Generator**:
   - Scopes: `bot`
   - Bot Permissions: `View Channels`
5. Open the generated URL to invite the bot to your server

### 3. Set up Google Calendar API

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create a new project (or select an existing one)
3. Go to **APIs & Services → Library** → search for **Google Calendar API** → **Enable**
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**
5. Choose **Desktop App** as the application type
6. Download the JSON — you'll need the **Client ID** and **Client Secret**

### 4. Get your Google refresh token

```bash
cp .env.example .env
# Open .env and fill in GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, then:
npm run setup
```

Follow the prompts — it will open a browser URL, ask you to authorize, and print your refresh token. Paste it into your `.env` file.

### 5. Configure your .env

Fill in all four values:

```
DISCORD_BOT_TOKEN=...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REFRESH_TOKEN=...
GOOGLE_CALENDAR_ID=primary   # or a specific calendar ID
```

> ⚠️ **Never commit your `.env` file.** It's already in `.gitignore`, but double-check before pushing.

### 6. Run it

```bash
npm start
```

You should see:
```
✅ Logged in as YourBot#1234
📅 Syncing Discord events → Google Calendar (primary)
```

---

## Running on a Raspberry Pi (recommended for always-on hosting)

### Install Node.js on the Pi

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### Clone and configure

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
cd YOUR_REPO_NAME
npm install
cp .env.example .env
nano .env   # fill in your credentials
```

### Keep it running with PM2

```bash
npm install -g pm2
pm2 start index.js --name discord-gcal
pm2 save
pm2 startup   # follow the printed command to enable auto-start on reboot
```

Useful PM2 commands:

```bash
pm2 status              # check if it's running
pm2 logs discord-gcal   # view live logs
pm2 restart discord-gcal
pm2 stop discord-gcal
```

---

## Deploying to Railway

1. Push this repo to GitHub
2. Go to [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo**
3. Select this repo
4. Go to **Variables** and add all four values from your `.env`
5. Railway will auto-deploy — no Procfile or config needed

---

## File structure

```
.
├── index.js              # Main bot — listens for Discord events, syncs to GCal
├── get-refresh-token.js  # One-time helper to get your Google OAuth refresh token
├── package.json
├── .env.example          # Template — copy to .env and fill in your values
├── .gitignore
├── event-mapping.json    # Auto-created at runtime — maps Discord IDs to GCal IDs
└── .github/
    └── workflows/
        └── ci.yml        # GitHub Actions — checks dependencies install cleanly
```

---

## How it works

The bot uses `discord.js` to listen for three Discord gateway events:

- `GuildScheduledEventCreate` → calls `calendar.events.insert`
- `GuildScheduledEventUpdate` → calls `calendar.events.update` (or `delete` if cancelled)
- `GuildScheduledEventDelete` → calls `calendar.events.delete`

A local `event-mapping.json` file persists the mapping between Discord event IDs and Google Calendar event IDs so updates and deletes can find the right GCal event.

---

## Troubleshooting

**Bot connects but events aren't syncing**
- Make sure the **Guild Scheduled Events Intent** is enabled in the Discord developer portal
- Confirm the bot has been invited to the correct server

**Google Calendar errors**
- Re-run `npm run setup` to get a fresh refresh token
- Make sure the Google Calendar API is enabled in your Cloud project

**`event-mapping.json` is missing**
- It's created automatically on first event. If it gets deleted, the bot loses track of existing events but will correctly track new ones going forward.

---

## License

MIT
