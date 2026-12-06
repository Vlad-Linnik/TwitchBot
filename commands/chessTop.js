// The site's online chess rating table, kept in memory for the chat variables #chesstop,
// #chessname and #chessrating (CustomCommands.resolveBuiltin, which has to answer synchronously).
//
// The site writes the table into the shared collection ChessLeaderboard (TwitchBot-Web
// db/chessTopRepo.js: one document { _id: "chess", rows: [{ rank, displayName, rating }],
// updatedAt }) at boot, after every rated game and every few minutes. This module re-reads it
// every REFRESH_MS. No document, or a failed read, leaves the last table in place - an empty one
// until the first read lands - so a command never waits on the database.
const { connect } = require('../db/db.js');

const COLLECTION = 'ChessLeaderboard';
const DOC_ID = 'chess';
const REFRESH_MS = 30 * 1000;

let rows = [];
let timer = null;

async function refresh() {
    try {
        const db = await connect();
        const doc = await db.collection(COLLECTION).findOne({ _id: DOC_ID });
        if (doc && Array.isArray(doc.rows)) {
            rows = doc.rows
                .filter((r) => r && typeof r.displayName === 'string' && Number.isFinite(r.rating))
                .map((r, i) => ({ rank: i + 1, displayName: r.displayName, rating: Math.round(r.rating) }));
        }
    } catch (err) {
        console.error('[chessTop] Failed to read the chess top:', err.message);
    }
}

function start() {
    if (timer) return;
    refresh();
    timer = setInterval(refresh, REFRESH_MS);
    timer.unref();
}

// The first `count` places (all of them without one) as one line; an empty table reads as "".
function topLine(count) {
    return rows.slice(0, count || rows.length).map((r) => `${r.rank}. ${r.displayName} (${r.rating})`).join(', ');
}

function placeRow(place) {
    return rows[place - 1] || null;
}

module.exports = { start, refresh, topLine, placeRow };
