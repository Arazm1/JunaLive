import {
    STATIONS, CORRIDORS, GAP, X,
    HKI_PLATFORMS, HKI_FAN_TOP, HKI_FAN_KNEE, platformX,
} from "./networkLayout";
import { nearestS, pointAt, slicePolyline, pointAlong } from "./geometry";

const MIN = 60 * 1000;
const SHOW_BEFORE_ORIGIN_DEPARTURE = 10 * MIN; // train waiting at its first station
const SHOW_AFTER_TERMINUS_ARRIVAL = 3 * MIN;   // train that just ended its run

// Commuter lines that use the city tracks where city and main tracks run side by side
const CITY_LINES = new Set(["A", "I", "P", "K", "L", "N"]);
const PREF = {
    city: ["cCity", "ring", "mCity", "cMain", "west", "mLong", "lahti", "rl"],
    main: ["cMain", "mLong", "lahti", "rl", "west", "cCity", "mCity", "ring"],
};

const routes = (code) => [...STATIONS[code].on, ...STATIONS[code].via];

// Distance of a station along a corridor (memoised: layout is static)
const sCache = new Map();
const sOn = (cid, code) => {
    const key = `${cid}|${code}`;
    if (!sCache.has(key)) {
        const s = STATIONS[code];
        sCache.set(key, nearestS(CORRIDORS[cid].pts, s.x, s.y));
    }
    return sCache.get(key);
};

/**
 * Corridor used between two stations. `towards` (optional) is the station
 * before/after the leg; it settles legs where several corridors run in
 * parallel (Helsinki–Pasila: is this train heading to the coast or the main line?).
 */
function pickCorridor(from, to, line, towards) {
    let shared = routes(from).filter((c) => routes(to).includes(c));
    if (shared.length > 1 && towards) {
        const narrowed = shared.filter((c) => routes(towards).includes(c));
        if (narrowed.length) shared = narrowed;
    }
    if (!shared.length) return null;
    const pref = PREF[CITY_LINES.has(line) ? "city" : "main"];
    return pref.find((c) => shared.includes(c)) ?? shared[0];
}

/** Point between two stations (t = 0..1) on the given corridor, on the correct track. */
function onCorridor(cid, from, to, t) {
    const c = CORRIDORS[cid];
    const a = sOn(cid, from), b = sOn(cid, to);
    const p = pointAt(c.pts, a + (b - a) * t);
    const dir = b >= a ? 1 : -1;
    // offset is relative to the travel direction; convert to the polyline's direction
    const side = c.tracks === 1 ? 0 : (c.side === "right" ? 1 : -1) * (GAP / 2);
    const d = side * dir;
    const l = Math.hypot(p.dx, p.dy) || 1;
    return { x: p.x - (p.dy / l) * d, y: p.y + (p.dx / l) * d };
}

/** Public helper (used for the direction arrows). */
export function positionBetween(from, to, t, line = "") {
    if (!STATIONS[from] || !STATIONS[to]) return null;
    const cid = pickCorridor(from, to, line);
    if (!cid) return straight(from, to, t);
    return onCorridor(cid, from, to, t);
}

const straight = (from, to, t) => {
    const a = STATIONS[from], b = STATIONS[to];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
};

const platformNumber = (track) => {
    const n = parseInt(track, 10);
    return n >= 1 && n <= HKI_PLATFORMS ? n : null;
};

// Path from a Helsinki platform buffer up the fan and along the corridor to `other`
function helsinkiPath(platform, cid, other) {
    const px = platformX(platform);
    const corridorPart = slicePolyline(CORRIDORS[cid].pts, 0, sOn(cid, other));
    return [[px, 2055], [px, HKI_FAN_KNEE], [X[cid], HKI_FAN_TOP], ...corridorPart.slice(1)];
}

// ---------- timetable -> visits ----------

const rowTime = (r) => (r ? new Date(r.actualTime || r.liveEstimateTime || r.scheduledTime) : null);

/**
 * Collapse timetable rows into station visits. Consecutive ARRIVAL + DEPARTURE
 * rows at the same station form one visit; stations not on the map are dropped.
 */
function toVisits(rows) {
    const visits = [];
    for (const r of rows) {
        const last = visits[visits.length - 1];
        if (r.type === "DEPARTURE" && last && last.code === r.stationShortCode && !last.depRow) last.depRow = r;
        else if (r.type === "ARRIVAL") visits.push({ code: r.stationShortCode, arrRow: r, depRow: null });
        else visits.push({ code: r.stationShortCode, arrRow: null, depRow: r });
    }
    return visits
        .filter((v) => STATIONS[v.code])
        .map((v) => ({
            code: v.code,
            arr: rowTime(v.arrRow),
            dep: rowTime(v.depRow),
            arrived: Boolean(v.arrRow?.actualTime),
            departed: Boolean(v.depRow?.actualTime),
            track: v.arrRow?.commercialTrack || v.depRow?.commercialTrack || "",
            delay: (v.depRow ?? v.arrRow)?.differenceInMinutes ?? 0,
        }));
}

/** Point on leg visits[i] -> visits[i+1] at fraction t. */
function legPosition(visits, i, t, line) {
    const a = visits[i], b = visits[i + 1];
    const towards = visits[i + 2]?.code ?? visits[i - 1]?.code;
    const cid = pickCorridor(a.code, b.code, line, towards);
    if (!cid) return straight(a.code, b.code, t);

    // Run Helsinki trains to/from their actual platform
    const hki = a.code === "HKI" ? a : b.code === "HKI" ? b : null;
    const platform = hki && platformNumber(hki.track);
    if (platform && X[cid] != null) {
        const other = hki === a ? b.code : a.code;
        const path = helsinkiPath(platform, cid, other);
        const [x, y] = pointAlong(hki === a ? path : [...path].reverse(), t);
        return { x, y };
    }
    return onCorridor(cid, a.code, b.code, t);
}

function standingPosition(visits, i, line) {
    const v = visits[i];
    const platform = v.code === "HKI" && platformNumber(v.track);
    if (platform) return { x: platformX(platform), y: 2045 };
    // Prefer the incoming leg, except the Helsinki fan path (it runs on the corridor centre)
    const prev = visits[i - 1], next = visits[i + 1];
    if (prev && !(prev.code === "HKI" && next)) return legPosition(visits, i - 1, 1, line);
    if (next) return legPosition(visits, i, 0, line);
    return { x: STATIONS[v.code].x, y: STATIONS[v.code].y };
}

// ---------- timetable state ----------

/**
 * Where the timetable says the train is: { standing: true, i } or { standing: false, i, t }
 * (leg visits[i] -> visits[i+1] at fraction t), or null if it's not on the map.
 */
function timetableState(visits, now) {
    // Start from the last station with a reported actual time. Some timing points
    // never get one; without this the train would "stand" at such a point forever.
    let start = 0;
    for (let k = visits.length - 1; k >= 0; k--) {
        if (visits[k].arrived || visits[k].departed) { start = k; break; }
    }

    for (let i = start; i < visits.length; i++) {
        const v = visits[i];
        const next = visits[i + 1];

        if (!v.departed) {
            const isOrigin = !v.arr && v.dep;
            const isTerminus = !v.dep;
            const standing =
                (isOrigin && v.dep - now < SHOW_BEFORE_ORIGIN_DEPARTURE) ||
                (v.arrived && !isTerminus) ||
                (v.arrived && isTerminus && now - v.arr < SHOW_AFTER_TERMINUS_ARRIVAL);
            return standing ? { standing: true, i } : null;
        }
        if (!next) return null;
        if (next.arrived) continue;

        const span = next.arr - v.dep;
        const t = span > 0 ? Math.min(1, Math.max(0, (now - v.dep) / span)) : 1;
        return { standing: false, i, t };
    }
    return null;
}

// ---------- GPS ----------

const GPS_MAX_AGE_MS = 30 * 1000;   // older fixes fall back to the timetable estimate
const EXTRAPOLATE_MAX_MS = 8 * 1000; // ~one GPS interval; longer overshoots when trains brake
const MAX_OFF_LINE_M = 1500;        // further than this from the A–B chord: not on this leg
const LEG_SLACK_M = 200;            // fix may be this far before/after the leg ends
const AT_STATION_M = 150;           // within this of a station counts as "at" it
const GPS_LOOKAHEAD_LEGS = 2;       // how far GPS may run ahead of the timetable data

/** Project a fix onto the straight line between two stations, in metres. */
function project(fix, A, B) {
    const kx = 111320 * Math.cos((A.lat * Math.PI) / 180), ky = 110540;
    const bx = (B.lon - A.lon) * kx, by = (B.lat - A.lat) * ky;
    const px = (fix.lon - A.lon) * kx, py = (fix.lat - A.lat) * ky;
    const len = Math.hypot(bx, by);
    if (!len) return null;
    return { along: (px * bx + py * by) / len, off: Math.abs(px * by - py * bx) / len, len };
}

/**
 * Find the train with GPS, starting from the timetable's leg and looking a
 * couple of legs ahead (timetable "actual" times are reported late, GPS isn't).
 * Moves the fix on by speed × age so the train glides between updates.
 * Returns { i, t, nearStation } or null if there's no usable fix.
 */
function gpsState(fix, visits, fromLeg, coords, now) {
    if (!fix || !coords) return null;
    const age = now - fix.receivedAt + fix.latency;
    if (!(age < GPS_MAX_AGE_MS)) return null;
    const extra = Math.max(0, fix.speed / 3.6) * (Math.min(Math.max(age, 0), EXTRAPOLATE_MAX_MS) / 1000);

    const lastLeg = Math.min(fromLeg + GPS_LOOKAHEAD_LEGS, visits.length - 2);
    let best = null;
    for (let j = fromLeg; j <= lastLeg; j++) {
        const A = coords[visits[j].code], B = coords[visits[j + 1].code];
        if (!A || !B) continue;
        const p = project(fix, A, B);
        if (!p || p.off > MAX_OFF_LINE_M) continue;
        if (p.along < -LEG_SLACK_M || p.along > p.len + LEG_SLACK_M) continue;
        if (!best || p.off < best.off) best = { j, ...p };
    }
    if (!best) return null;

    const along = best.along + extra;
    const nearStation =
        best.along < AT_STATION_M ? best.j : best.along > best.len - AT_STATION_M ? best.j + 1 : null;
    return { i: best.j, t: Math.min(1, Math.max(0, along / best.len)), nearStation };
}

// ---------- no going backwards ----------

// Last shown progress per train (visit index + fraction). Small backward steps
// come from GPS/estimate jitter and are held; bigger ones are real corrections.
const progressMemory = new Map(); // id -> { p, seen }
const MAX_HELD_REGRESSION = 0.6;  // of a leg
const MEMORY_TTL_MS = 10 * 60 * 1000;
let lastMemorySweep = 0;

function holdProgress(id, p, nowMs) {
    const prev = progressMemory.get(id);
    const held = prev && p < prev.p && prev.p - p < MAX_HELD_REGRESSION ? prev.p : p;
    progressMemory.set(id, { p: held, seen: nowMs });

    if (nowMs - lastMemorySweep > MEMORY_TTL_MS) {
        lastMemorySweep = nowMs;
        for (const [k, v] of progressMemory) if (nowMs - v.seen > MEMORY_TTL_MS) progressMemory.delete(k);
    }
    return held;
}

/**
 * Where is this train on the map right now?
 * `fix` (optional) is its latest GPS position { lat, lon, speed, receivedAt, latency };
 * `coords` maps station code -> { lat, lon } (real-world station positions).
 * Returns null if it isn't on a drawn part of the network.
 */
export function locateTrain(train, now = new Date(), fix = null, coords = null) {
    if (train.cancelled) return null;
    const visits = toVisits(train.timeTableRows ?? []);
    const line = train.commuterLineID || "";
    const tt = timetableState(visits, now);
    if (!tt) return null;

    // GPS overrides the timetable estimate (and its late-reported actual times)
    const g = gpsState(fix, visits, tt.i, coords, now);
    const source = g ? "gps" : "timetable";
    let p = g ? g.i + g.t : tt.standing ? tt.i : tt.i + tt.t;
    let atIndex = g ? g.nearStation : tt.standing ? tt.i : null;

    const held = holdProgress(`${train.departureDate}-${train.trainNumber}`, p, now.getTime());
    if (held !== p) {
        p = held;
        atIndex = null;
    }

    let i = Math.floor(p), t = p - i;
    if (i >= visits.length - 1) { i = visits.length - 1; t = 0; } // at the last station

    const v = visits[i];
    const next = visits[i + 1];

    // Standing (or within a few metres of a station): put it on the platform track
    if (t === 0 && (atIndex === i || !next)) {
        return {
            ...standingPosition(visits, i, line),
            source,
            atStation: v.code,
            nextStation: next?.code ?? null,
            nextTrack: next?.track ?? "",
            track: v.track,
            delay: v.delay,
        };
    }

    return {
        ...legPosition(visits, i, t, line),
        source,
        atStation: atIndex != null ? visits[atIndex].code : null,
        prevStation: v.code,
        nextStation: next.code,
        nextTrack: next.track,
        track: atIndex != null ? visits[atIndex].track : "",
        delay: v.delay,
    };
}
