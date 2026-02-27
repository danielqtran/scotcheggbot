/**
 * Discord → Google Calendar Integration
 * =====================================
 * Automatically syncs Discord scheduled events to a Google Calendar.
 *
 * SETUP:
 *  1. npm install discord.js googleapis dotenv
 *  2. Copy .env.example to .env and fill in your credentials
 *  3. Run: node index.js
 *
 * FEATURES:
 *  - Creates a Google Calendar event when a Discord scheduled event is created
 *  - Updates the GCal event when the Discord event is edited
 *  - Deletes the GCal event when the Discord event is deleted/cancelled
 *  - Stores a mapping of Discord event ID → GCal event ID in a local JSON file
 */

require("dotenv").config();
const { Client, GatewayIntentBits, Events } = require("discord.js");
const { google } = require("googleapis");
const fs = require("fs");

// ─── Config ──────────────────────────────────────────────────────────────────

const MAPPING_FILE = "./event-mapping.json"; // persists discordEventId → gcalEventId

// ─── Google Calendar Auth ─────────────────────────────────────────────────────

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  "urn:ietf:wg:oauth:2.0:oob" // for local / CLI use
);

oauth2Client.setCredentials({
  refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
});

const calendar = google.calendar({ version: "v3", auth: oauth2Client });
const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || "primary";

// ─── Mapping helpers ──────────────────────────────────────────────────────────

function loadMapping() {
  if (!fs.existsSync(MAPPING_FILE)) return {};
  return JSON.parse(fs.readFileSync(MAPPING_FILE, "utf8"));
}

function saveMapping(map) {
  fs.writeFileSync(MAPPING_FILE, JSON.stringify(map, null, 2));
}

// ─── Google Calendar helpers ──────────────────────────────────────────────────

/**
 * Convert a Discord GuildScheduledEvent into a Google Calendar event body.
 */
function toGCalEvent(discordEvent) {
  const start = discordEvent.scheduledStartAt;
  const end = discordEvent.scheduledEndAt ?? new Date(start.getTime() + 60 * 60 * 1000); // default +1h

  return {
    summary: discordEvent.name,
    description: [
      discordEvent.description ?? "",
      "",
      `📌 Discord Event: https://discord.com/events/${discordEvent.guildId}/${discordEvent.id}`,
    ].join("\n").trim(),
    location: discordEvent.entityMetadata?.location ?? "",
    start: { dateTime: start.toISOString() },
    end:   { dateTime: end.toISOString()   },
    source: {
      title: "Discord",
      url: `https://discord.com/events/${discordEvent.guildId}/${discordEvent.id}`,
    },
  };
}

async function createGCalEvent(discordEvent) {
  const res = await calendar.events.insert({
    calendarId: CALENDAR_ID,
    resource: toGCalEvent(discordEvent),
  });
  console.log(`[GCal] Created event: "${discordEvent.name}" → ${res.data.id}`);
  return res.data.id;
}

async function updateGCalEvent(gcalEventId, discordEvent) {
  await calendar.events.update({
    calendarId: CALENDAR_ID,
    eventId: gcalEventId,
    resource: toGCalEvent(discordEvent),
  });
  console.log(`[GCal] Updated event: "${discordEvent.name}"`);
}

async function deleteGCalEvent(gcalEventId, discordEventName) {
  await calendar.events.delete({
    calendarId: CALENDAR_ID,
    eventId: gcalEventId,
  });
  console.log(`[GCal] Deleted event: "${discordEventName}"`);
}

// ─── Discord Client ───────────────────────────────────────────────────────────

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildScheduledEvents,
  ],
});

client.once(Events.ClientReady, (c) => {
  console.log(`✅ Logged in as ${c.user.tag}`);
  console.log(`📅 Syncing Discord events → Google Calendar (${CALENDAR_ID})`);
});

// ── Event Created ─────────────────────────────────────────────────────────────
client.on(Events.GuildScheduledEventCreate, async (event) => {
  try {
    const map = loadMapping();
    const gcalId = await createGCalEvent(event);
    map[event.id] = gcalId;
    saveMapping(map);
  } catch (err) {
    console.error("[Error] Could not create GCal event:", err.message);
  }
});

// ── Event Updated ─────────────────────────────────────────────────────────────
client.on(Events.GuildScheduledEventUpdate, async (oldEvent, newEvent) => {
  try {
    const map = loadMapping();
    const gcalId = map[newEvent.id];

    if (!gcalId) {
      // event existed before the bot was running — create it now
      const newId = await createGCalEvent(newEvent);
      map[newEvent.id] = newId;
      saveMapping(map);
      return;
    }

    // If the event was cancelled, delete it from Google Calendar
    if (newEvent.status === "CANCELED" || newEvent.status === 4) {
      await deleteGCalEvent(gcalId, newEvent.name);
      delete map[newEvent.id];
    } else {
      await updateGCalEvent(gcalId, newEvent);
    }

    saveMapping(map);
  } catch (err) {
    console.error("[Error] Could not update GCal event:", err.message);
  }
});

// ── Event Deleted ─────────────────────────────────────────────────────────────
client.on(Events.GuildScheduledEventDelete, async (event) => {
  try {
    const map = loadMapping();
    const gcalId = map[event.id];
    if (!gcalId) return;

    await deleteGCalEvent(gcalId, event.name);
    delete map[event.id];
    saveMapping(map);
  } catch (err) {
    console.error("[Error] Could not delete GCal event:", err.message);
  }
});

// ─── Start ────────────────────────────────────────────────────────────────────
client.login(process.env.DISCORD_BOT_TOKEN);
