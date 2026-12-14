/**
 * Schematic network layout for the train map (pure data, SVG user units).
 * Based on ideas/map_v2/rail-map.js.
 *
 * STATIONS  keyed by Digitraffic stationShortCode.
 *   on    corridors that have a platform at the station (drawn capsule)
 *   via   extra corridors that pass through / connect at the station (routing only)
 *   label 'r' | 'l' | 'up' | 'coast' : where the name is drawn
 * CORRIDORS centre line + number of tracks + running side relative to travel.
 */

export const VIEWBOX = { x: 0, y: 20, width: 2300, height: 2130 };
// Opening view: the HSL area
export const INITIAL_VIEW = { x: 0, y: 840, w: 1950, h: 1300 };
// Opening view on phones (portrait): Helsinki – Pasila – Huopalahti – Tikkurila
export const MOBILE_INITIAL_VIEW = { x: 1225, y: 1320, w: 610, h: 830 };

export const GAP = 10; // distance between the two tracks of a corridor

const Yp = 1900, STEP = 76, Y_OUTER = 54;
export const X = { cCity: 1580, cMain: 1608, depot: 1636, mLong: 1668, mCity: 1696 };
const CY = 1860, CX = 1540; // centre of the curve where the coastal tracks turn west
export const Y_CITY = CY - (X.cCity - CX);
export const Y_MAIN = CY - (X.cMain - CX);
const yi = (i) => Yp - (i - 1) * STEP; // main-line rows, Pasila = 1
const yKE = yi(14);
const yo = (i) => yKE - i * Y_OUTER; // rows north of Kerava
const yRing = yi(9) - 38;
const yRI = yo(6);
export const LX = 2190; // Lahti column
export const RING_X = 1340;

// ---------- stations ----------
export const STATIONS = {};
const add = (code, name, x, y, on, label, extra = {}) => {
    STATIONS[code] = { code, name, x, y, on, via: [], label, zone: "hsl", major: false, ...extra };
};

const COAST = ["cCity", "cMain"];
const ALL = ["cCity", "cMain", "mLong", "mCity"];
const MAIN = ["mLong", "mCity"];

add("HKI", "Helsinki", 1640, 2070, ALL, null, { major: true });
add("PSL", "Pasila", 1640, Yp, ALL, "r", { major: true });

[
    ["KÄP", "Käpylä"], ["OLK", "Oulunkylä"], ["PMK", "Pukinmäki"], ["ML", "Malmi"], ["TNA", "Tapanila"],
    ["PLA", "Puistola"], ["TKL", "Tikkurila"], ["HKH", "Hiekkaharju"], ["KVY", "Koivukylä"], ["RKL", "Rekola"],
    ["KRS", "Korso"], ["SAV", "Savio"], ["KE", "Kerava"],
].forEach(([c, n], k) => {
    const major = c === "TKL" || c === "KE";
    add(c, n, X.mCity, yi(k + 2), major ? MAIN : ["mCity"], "r", { major, via: major ? [] : ["mLong"] });
});
STATIONS.HKH.via.push("ring"); // ring rail joins the main line here
STATIONS.KE.via.push("lahti");

[
    ["ILA", "Ilmala", 1470, ["cCity"]], ["HPL", "Huopalahti", 1340, COAST], ["VMO", "Valimo", 1245, ["cCity"]],
    ["PJM", "Pitäjänmäki", 1170, ["cCity"]], ["MÄK", "Mäkkylä", 1095, ["cCity"]], ["LPV", "Leppävaara", 1020, COAST],
].forEach(([c, n, x, on]) => {
    add(c, n, x, on.includes("cMain") ? Y_MAIN : Y_CITY, on, "coast", {
        major: c === "HPL" || c === "LPV",
        via: on.includes("cMain") ? [] : ["cMain"],
    });
});
STATIONS.HPL.via.push("ring");

[
    ["KIL", "Kilo", 935], ["KEA", "Kera", 865], ["KNI", "Kauniainen", 795], ["KVH", "Koivuhovi", 720],
    ["TRL", "Tuomarila", 650], ["EPO", "Espoo", 580], ["KLH", "Kauklahti", 500], ["MAS", "Masala", 415],
    ["JRS", "Jorvas", 340], ["TOL", "Tolsa", 265], ["KKN", "Kirkkonummi", 190],
].forEach(([c, n, x]) => add(c, n, x, Y_MAIN, ["cMain"], "coast", { major: c === "EPO" || c === "KKN" }));
STATIONS.KKN.via.push("west");
add("STI", "Siuntio", 80, Y_MAIN, ["west"], "coast");

const ringStep = (Y_CITY - 66 - yRing - 50) / 6;
[
    ["POH", "Pohjois-Haaga"], ["KAN", "Kannelmäki"], ["MLO", "Malminkartano"], ["MYR", "Myyrmäki"],
    ["LOH", "Louhela"], ["MRL", "Martinlaakso"], ["VKS", "Vantaankoski"],
].forEach(([c, n], k) => add(c, n, RING_X, Y_CITY - 66 - k * ringStep, ["ring"], "l"));
[
    ["VEH", "Vehkala", 1385], ["KTÖ", "Kivistö", 1438], ["AVP", "Aviapolis", 1492],
    ["LEN", "Lentoasema", 1550], ["LNÄ", "Leinelä", 1612],
].forEach(([c, n, x]) => add(c, n, x, yRing, ["ring"], "up", { major: c === "LEN" }));

[
    ["AIN", "Ainola"], ["JP", "Järvenpää"], ["SAU", "Saunakallio"], ["JK", "Jokela"], ["HY", "Hyvinkää"],
    ["RI", "Riihimäki"], ["RY", "Ryttylä"], ["TU", "Turenki"], ["HL", "Hämeenlinna"], ["PRL", "Parola"],
    ["ITA", "Iittala"], ["TL", "Toijala"], ["VIA", "Viiala"], ["LPÄ", "Lempäälä"], ["TPE", "Tampere"],
].forEach(([c, n], k) =>
    add(c, n, X.mLong, yo(k + 1), ["mLong"], "l", { zone: "vr", major: ["RI", "HL", "TPE"].includes(c) })
);
STATIONS.RI.via.push("rl");

add("HAA", "Haarajoki", 1800, 843, ["lahti"], "r", { zone: "vr" });
add("MLÄ", "Mäntsälä", 1930, 793, ["lahti"], "r", { zone: "vr" });
add("HNN", "Henna", 2060, 743, ["lahti"], "r", { zone: "vr" });
add("LH", "Lahti", LX, yRI, ["lahti", "rl"], "r", { zone: "vr", major: true });
[["HK", "Hikiä"], ["OI", "Oitti"], ["MLA", "Mommila"], ["LAA", "Lappila"], ["JR", "Järvelä"], ["HR", "Herrala"]]
    .forEach(([c, n], k) => add(c, n, X.mLong + ((k + 1) * (LX - X.mLong)) / 7, yRI, ["rl"], "up", { zone: "vr" }));

// ---------- corridors ----------
const arc = (cx, cy, r, a0, a1) =>
    Array.from({ length: 13 }, (_, i) => {
        const a = ((a0 + ((a1 - a0) * i) / 12) * Math.PI) / 180;
        return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
const turnWest = (x) => arc(CX, CY, x - CX, 0, -90);

export const CORRIDORS = {
    mCity: { tracks: 2, side: "left", kind: "city", pts: [[X.mCity, 1975], [X.mCity, yKE]] },
    mLong: { tracks: 2, side: "right", kind: "main", pts: [[X.mLong, 1975], [X.mLong, yo(15) - 34]] },
    cCity: { tracks: 2, side: "left", kind: "city", pts: [[X.cCity, 1975], ...turnWest(X.cCity), [1020, Y_CITY], [975, Y_MAIN]] },
    cMain: { tracks: 2, side: "right", kind: "main", pts: [[X.cMain, 1975], ...turnWest(X.cMain), [190, Y_MAIN]] },
    west: { tracks: 1, side: "right", kind: "main", pts: [[190, Y_MAIN], [30, Y_MAIN]] },
    ring: {
        tracks: 2, side: "left", kind: "city", pts: [
            [RING_X, Y_CITY], [RING_X, yRing + 34], ...arc(RING_X + 34, yRing + 34, 34, 180, 270),
            [X.mCity - 30, yRing], ...arc(X.mCity - 30, yRing + 30, 30, 270, 360), [X.mCity, yi(9)],
        ],
    },
    lahti: { tracks: 2, side: "right", kind: "main", pts: [[X.mLong, yKE - 18], [1735, 868], [LX - 30, 693], [LX, 660], [LX, yRI - 40]] },
    rl: { tracks: 1, side: "right", kind: "main", pts: [[X.mLong, yRI], [LX, yRI]] },
    depot: { tracks: 2, side: "right", kind: "yard", pts: [[X.depot, 1975], [X.depot, 1735]] },
};
// Draw order (ring last-but-few so its casing reads as a flyover)
export const CORRIDOR_ORDER = ["depot", "ring", "lahti", "rl", "west", "cMain", "mLong", "mCity", "cCity"];

// ---------- Helsinki platforms ----------
export const HKI_PLATFORMS = 19;
// Platforms are numbered 19 → 1 from left (west) to right (east)
const platformSlot = (n) => HKI_PLATFORMS + 1 - n; // 1 = leftmost
export const platformX = (n) => 1519 + (platformSlot(n) - 1) * 13.5;
// Which corridor each platform fans out to, by position: left platforms join the
// coastal tracks, right ones the main line (not verified against reality)
export const platformCorridor = (n) => {
    const slot = platformSlot(n);
    return slot <= 4 ? "cCity" : slot <= 10 ? "cMain" : slot <= 15 ? "mLong" : "mCity";
};
export const HKI_FAN_TOP = 1975;
export const HKI_FAN_KNEE = 2012;
export const HKI_BUFFER_Y = 2072;

// ---------- decorations ----------
export const PLANNED = { pts: [[975, Y_CITY], [500, Y_CITY]], note: "+2 tracks under construction (Leppävaara–Kauklahti)", noteAt: [735, Y_CITY - 6] };
export const DEPOT = { sidings: [-30, -10, 10, 30], top: 1735, label: [X.depot - 26, 1690] };
export const LINE_ENDS = [
    { x: 30, y: Y_MAIN - 14, anchor: "start", text: "← Karjaa · Hanko · Turku" },
    { x: X.mLong, y: yo(15) - 46, anchor: "middle", text: "↑ Seinäjoki · Oulu · Pori" },
    { x: LX, y: yRI - 50, anchor: "middle", text: "↑ Kouvola · East Finland" },
];
// Pairs of stations between which running-direction arrows are drawn: [from, to, line]
export const ARROWS = [["ILA", "HPL", "A"], ["KÄP", "OLK", "K"], ["TKL", "KE", "R"], ["EPO", "KLH", "U"], ["MYR", "LOH", "P"], ["HAA", "MLÄ", "Z"]];
export const PASILA_PLATFORMS = [["cCity", "10–11"], ["cMain", "8–9"], ["mLong", "3–6"], ["mCity", "1–2"]];
export const PASILA_Y = Yp;

// Stations whose ±window departures/arrivals together cover every train on the map
export const FETCH_STATIONS = ["PSL", "LPV", "EPO", "KKN", "MYR", "LEN", "TKL", "KE", "HY", "RI", "HL", "TL", "TPE", "MLÄ", "LH"];

/**
 * Station capsule end points and label placement.
 * The capsule covers only the tracks that have a platform.
 */
export function stationShape(s) {
    const half = (id) => (CORRIDORS[id].tracks === 1 ? 4 : GAP / 2 + 4);
    let ends;
    if (s.on[0] === "ring" && s.label === "up") ends = [[s.x, s.y - 9], [s.x, s.y + 9]];
    else if (s.label === "coast") {
        const ys = s.on.map((k) => (k === "cCity" ? Y_CITY : Y_MAIN));
        ends = [[s.x, Math.min(...ys) - 9], [s.x, Math.max(...ys) + 9]];
    } else if (s.code === "LH") ends = [[LX - 10, s.y], [LX + 10, s.y]];
    else if (s.on[0] === "lahti") ends = [[s.x - 3.6, s.y - 9.3], [s.x + 3.6, s.y + 9.3]];
    else if (s.on[0] === "rl") ends = [[s.x, s.y - 6], [s.x, s.y + 6]];
    else {
        const xs = s.on.map((k) => (k === "ring" ? RING_X : X[k]));
        ends = [[Math.min(...xs) - half(s.on[0]), s.y], [Math.max(...xs) + half(s.on[0]), s.y]];
    }

    const xs = ends.map((e) => e[0]);
    const top = Math.min(...ends.map((e) => e[1]));
    let label;
    if (s.label === "r") label = { x: Math.max(...xs) + 11, y: s.y + 5, anchor: "start" };
    if (s.label === "l") label = { x: Math.min(...xs) - 11, y: s.y + 5, anchor: "end" };
    if (s.label === "up") label = { x: 0, y: 0, anchor: "start", transform: `translate(${s.x + 2} ${top - 10}) rotate(-45)` };
    if (s.label === "coast") label = { x: 0, y: 0, anchor: "end", transform: `translate(${s.x + 4} ${Y_CITY + 24}) rotate(-45)` };
    return { ends, label };
}
