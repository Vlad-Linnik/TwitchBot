// Helix Create Stream Marker: a point in the live broadcast that the streamer later finds in the
// VOD (Creator Dashboard -> Video Producer -> the VOD's highlighter, and the stream manager's
// marker list). Same shape as twitch/TwitchBanAPI.js: thin axios wrapper, the bot's user token.
//
// What Twitch requires, none of it visible from chat:
//   - A USER token whose user is the broadcaster or one of the broadcaster's EDITORS. A moderator
//     is not enough - a 403 means the bot account was never made an editor of that channel
//     (Creator Dashboard -> Community -> Roles). Locally the bot runs as the channel owner, so
//     this only shows up on prod.
//   - Scope `channel:manage:broadcast` (or `user:edit:broadcast`). A 401 means the bot's token
//     predates that scope and has to be re-authorized with it.
//   - A live stream with VODs switched on, not a rerun or a premiere, and not its first seconds.
//     Twitch answers 404 for "not live / no VOD / too early" and 400 for "rerun / premiere".
const axios = require("axios");
const botInitInfo = require("../botInitInfo.js");

const MARKERS_URL = "https://api.twitch.tv/helix/streams/markers";
// Twitch's own cap on description; a longer one is a 400.
const MAX_DESCRIPTION = 140;

// -> { id, createdAt, positionSeconds, description }. Throws the axios error on failure; the
// caller turns its status into a chat line.
async function createMarker(broadcasterId, description) {
  const body = { user_id: String(broadcasterId) };
  if (description) body.description = Array.from(description).slice(0, MAX_DESCRIPTION).join("");
  const res = await axios.post(MARKERS_URL, body, {
    headers: {
      Authorization: `Bearer ${botInitInfo.settings["password"]}`,
      "Client-Id": botInitInfo.settings["Client_Id"],
      "Content-Type": "application/json",
    },
  });
  const marker = res.data?.data?.[0] || {};
  return {
    id: marker.id,
    createdAt: marker.created_at,
    positionSeconds: Number(marker.position_seconds),
    description: marker.description || "",
  };
}

module.exports = { createMarker, MAX_DESCRIPTION };
