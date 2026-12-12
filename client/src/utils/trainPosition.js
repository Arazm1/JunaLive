// src/utils/trainPosition.js
// Returns a number from 0 to route.length - 1: the train's place along the strip.
export function trainPosition(route, now = Date.now()) {
    const events = [];
    route.forEach((s, i) => {
        if (s.arrival)   events.push({ t: new Date(s.arrival).getTime(),   pos: i, actual: s.arrivalActual,   kind: "arr" });
        if (s.departure) events.push({ t: new Date(s.departure).getTime(), pos: i, actual: s.departureActual, kind: "dep" });
    });
    if (events.length === 0) return 0;

    // 1. where the clock says the train should be
    let pos;
    const next = events.findIndex((e) => e.t > now);
    if (next === -1) pos = events[events.length - 1].pos;
    else if (next === 0) pos = events[0].pos;
    else {
        const a = events[next - 1];
        const b = events[next];
        pos = a.pos + (b.pos - a.pos) * ((now - a.t) / (b.t - a.t));
    }

    // 2. never run ahead of what has really happened
    const unconfirmed = events.find((e) => !e.actual);
    if (unconfirmed) {
        const cap = unconfirmed.kind === "arr" ? unconfirmed.pos - 0.05 : unconfirmed.pos;
        pos = Math.min(pos, cap);
    }
    return Math.max(0, pos);
}