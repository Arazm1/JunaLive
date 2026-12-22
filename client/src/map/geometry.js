// Polyline helpers for the schematic map. Points are [x, y] arrays.

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Cumulative length at each vertex. */
/*
export function lengths(pts) {
    const out = [0];
    for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + dist(pts[i - 1], pts[i]));
    return out;
}
*/

/** Shift every vertex sideways by `d`: positive = right of the point order, negative = left. */
/*
export function offsetPolyline(pts, d) {
    if (!d) return pts;
    return pts.map((p, i) => {
        const a = pts[Math.max(i - 1, 0)];
        const b = pts[Math.min(i + 1, pts.length - 1)];
        const l = dist(a, b) || 1;
        return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
    });
}
    */

/** Distance along the polyline of the point closest to (x, y). */
export function nearestS(pts, x, y) {
    const L = lengths(pts);
    let best = { gap: Infinity, s: 0 };
    for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1];
        const dx = pts[i][0] - ax, dy = pts[i][1] - ay;
        const len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
        const gap = Math.hypot(ax + t * dx - x, ay + t * dy - y);
        if (gap < best.gap) best = { gap, s: L[i - 1] + t * Math.sqrt(len2) };
    }
    return best.s;
}

/** Point at distance s along the polyline, with the local direction (dx, dy). */
export function pointAt(pts, s) {
    const L = lengths(pts);
    let i = 1;
    while (i < pts.length - 1 && L[i] < s) i++;
    const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1);
    const a = pts[i - 1], b = pts[i];
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: b[0] - a[0], dy: b[1] - a[1] };
}

/** Part of the polyline between distances s0 and s1 (s0 < s1). */
export function slicePolyline(pts, s0, s1) {
    const L = lengths(pts);
    const start = pointAt(pts, s0), end = pointAt(pts, s1);
    const inner = pts.filter((_, i) => L[i] > s0 && L[i] < s1);
    return [[start.x, start.y], ...inner, [end.x, end.y]];
}

/** Point at fraction t (0..1) of the polyline's total length. */
export function pointAlong(pts, t) {
    const L = lengths(pts);
    const p = pointAt(pts, Math.min(1, Math.max(0, t)) * L[L.length - 1]);
    return [p.x, p.y];
}

export const toPath = (pts) => "M" + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L");


/**
 * Cumulative length at each vertex.
 */
const lengths = (pts) => {
    const out = [0];
    for(let i = 1; i < pts.length; i++){
        out.push(out[i - 1] + dist(pts[i - 1], pts[i]));
    }
    return out;
}


/**
 * Shift every vertex sideways by 'd': 
 *      positive = right of the point order.
 *      negative = left.
 */
const offsetPolyline = (pts, d) => {
    if(!d){
        return pts;
    }
    return pts.map((p, i) => {
        const a = pts[Math.max(i - 1, 0)];
        const b = pts[Math.min(i + 1, pts.length - 1)];
        const l = dist(a, b) || 1;
        return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
    });
}


export {
    lengths,
    offsetPolyline,

};
