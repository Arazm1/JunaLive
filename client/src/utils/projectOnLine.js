export const MAX_DIST = 0.02;   // degrees, about 2 km: farther from the line than this is "not on this line"

// coords: [{ lat, lon }, ...], one per station in order.
// Returns { pos, dist }: pos is a fractional station index (0 to n-1).
export function projectOnLine(coords, lat, lon) {
    const k = Math.cos((coords[0].lat * Math.PI) / 180);   // shrink longitude to match latitude
    const pts = coords.map((c) => ({ x: c.lon * k, y: c.lat }));
    const p = { x: lon * k, y: lat };

    let best = { pos: 0, dist: Infinity };
    for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;

        let t = len2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));

        const dist = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
        if (dist < best.dist) best = { pos: i + t, dist };
    }
    return best;
}