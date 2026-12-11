// !marker [описание] - a moderator puts a stream marker at the current moment of the live stream,
// so the streamer finds the moment in the VOD afterwards. The Helix call and everything Twitch
// demands for it (editor role, scope, live stream with VODs) is in twitch/streamMarkers.js.
//
// Decisions:
//   - Moderators and the broadcaster by default (`access: "mods"`); the channel may open it to
//     everyone (`"all"`). A marker is invisible to viewers but lands in the streamer's own VOD
//     tools, so whether viewers may fill that list is the streamer's call.
//   - The description carries who placed it, "(login)" at the end: Twitch records the marker as
//     the bot's, so without it the streamer cannot tell whose marker it was. Twitch never shows
//     the description to viewers, so a viewer's text needs no chat sanitizing here. The text is cut to
//     Twitch's 140 characters with the login kept whole.
//   - The per-channel cooldown is short and exists for one case: two moderators reacting to the
//     same moment would otherwise leave two markers seconds apart.
//   - The description is not repeated in chat - only the stream time - so a moderator's text never
//     reaches chat under the bot's name.
const channelSettings = require("../config/channelSettings.js");
const botInitInfo = require("../botInitInfo.js");
const { isMod } = require("../shared/isMod.js");
const { isTimerReady } = require("../shared/timer.js");
const describeError = require("../shared/describeError.js");
const { createMarker, MAX_DESCRIPTION } = require("../twitch/streamMarkers.js");

const lastUse = new Map();

function formatPosition(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

// The text sent to Twitch: the moderator's words plus "(login)", within MAX_DESCRIPTION code points.
function buildDescription(text, login) {
  const suffix = login ? ` (${login})` : "";
  const room = MAX_DESCRIPTION - Array.from(suffix).length;
  const body = Array.from(String(text || "").replace(/\s+/g, " ").trim()).slice(0, Math.max(0, room)).join("").trim();
  return (body + suffix).trim();
}

// An axios error -> the chat line. Statuses as Twitch documents them for this endpoint.
function describeFailure(err) {
  switch (err?.response?.status) {
    case 404:
      return "Метку не поставить: стрим не идёт, у канала выключены записи (VOD) или стрим только начался";
    case 400:
      return "Метку не поставить: во время повтора или премьеры Twitch их не принимает";
    case 401:
      return "Метку не поставить: у токена бота нет права channel:manage:broadcast";
    case 403:
      return "Метку не поставить: бот не редактор канала (Панель автора → Сообщество → Роли)";
    default:
      return "Метку не поставить: Twitch не ответил, попробуйте ещё раз";
  }
}

async function streamMarker(client, channel, userState, message) {
  const conf = channelSettings.getSettings(channel).commands.marker;
  if (!conf || !conf.enabled) return 0;
  const lower = message.toLocaleLowerCase();
  if (!lower.match(channelSettings.getCommandSignatureRegex(channel, "marker"))) return 0;
  if (conf.access !== "all" && !isMod(userState)) return 0;

  const channelId = botInitInfo.channels[channelSettings.normalizeChannel(channel)]?.id;
  if (!channelId) return 1;

  if (!isTimerReady(lastUse.get(channel) || 0, conf.cooldownMs || 0)) return 1;
  lastUse.set(channel, Date.now());

  const text = message.trim().slice(conf.signature.length);
  const description = buildDescription(text, userState["display-name"] || userState["username"]);

  try {
    const marker = await createMarker(channelId, description);
    const at = formatPosition(marker.positionSeconds);
    client.say(channel, at ? `📍 Метка поставлена на ${at}` : "📍 Метка поставлена", userState["id"]);
  } catch (err) {
    // A failed call must not hold the cooldown: the moderator retries at once.
    lastUse.delete(channel);
    console.error("[streamMarker] create failed:", describeError(err));
    client.say(channel, describeFailure(err), userState["id"]);
  }
  return 1;
}

module.exports = { streamMarker, buildDescription, formatPosition, describeFailure };
