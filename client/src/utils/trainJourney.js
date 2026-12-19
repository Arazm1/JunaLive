// Helpers for the train page: turn Digitraffic timeTableRows into stops and work out
// where the train is.

/** Best known time of a row: actual, then live estimate, then scheduled. */
export const effectiveTime = (row) => row?.actualTime ?? row?.liveEstimateTime ?? row?.scheduledTime;

/** "12.05" in Finnish time, or "" */
export const hhmm = (iso) =>
    iso
        ? new Date(iso).toLocaleTimeString("fi-FI", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Europe/Helsinki",
          })
        : "";

/** Whole minutes between the best known time and the scheduled time (+ = late). */
export const minutesOff = (row) =>
    row ? Math.round((new Date(effectiveTime(row)) - new Date(row.scheduledTime)) / 60000) : 0;

/**
 * Collapse rows into stops: an ARRIVAL followed by a DEPARTURE at the same place is one stop.
 * Ring trains visit Pasila twice, so this pairs only neighbouring rows, never by station code.
 */
export function toStops(rows) {
    const stops = [];
    for (const r of rows) {
        const last = stops[stops.length - 1];
        if (r.type === "DEPARTURE" && last && last.code === r.stationShortCode && last.arr && !last.dep) {
            last.dep = r;
        } else {
            stops.push({
                code: r.stationShortCode,
                arr: r.type === "ARRIVAL" ? r : null,
                dep: r.type === "DEPARTURE" ? r : null,
            });
        }
    }

    return stops.map((s, i) => {
        const any = s.dep ?? s.arr;
        const present = [s.arr, s.dep].filter(Boolean);
        return {
            ...s,
            key: `${i}-${s.code}`,
            index: i,
            commercial: present.some((r) => r.commercialStop),
            track: s.dep?.commercialTrack || s.arr?.commercialTrack || "",
            cancelled: present.every((r) => r.cancelled),
            // the time shown for the stop: departure, or arrival at the last stop
            main: any,
            passed: present.some((r) => r.actualTime),
        };
    });
}

/**
 * Where the train is now, from the actual times reported so far.
 * Uses the last stop with any actual time, so a timing point that never got one can't
 * keep the train "stuck" there.
 *   { state: "waiting" }                      not departed yet
 *   { state: "at", at }                       standing at stop index `at`
 *   { state: "moving", prev, next }           between stop indexes
 *   { state: "finished" }                     arrived at the last stop
 */
export function trainProgress(stops) {
    let last = -1;
    stops.forEach((s, i) => {
        if (s.passed) last = i;
    });

    if (last === -1) return { state: "waiting" };

    const s = stops[last];
    if (last === stops.length - 1) return { state: "finished" };
    if (s.dep?.actualTime) return { state: "moving", prev: last, next: last + 1 };
    return { state: "at", at: last };
}

/** Delay in minutes: from the latest actual time, else the next estimate. */
export function currentDelay(rows) {
    for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].actualTime) return rows[i].differenceInMinutes ?? 0;
    }
    const next = rows.find((r) => r.liveEstimateTime);
    return next?.differenceInMinutes ?? 0;
}

/** Nearest commercial stop at or before / after an index, for naming positions. */
export const commercialBefore = (stops, i) => {
    for (let j = i; j >= 0; j--) if (stops[j].commercial) return stops[j];
    return null;
};
export const commercialAfter = (stops, i) => {
    for (let j = i; j < stops.length; j++) if (stops[j].commercial) return stops[j];
    return null;
};
