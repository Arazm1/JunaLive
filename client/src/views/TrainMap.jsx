import { useEffect, useMemo, useState } from "react";
import { useStations } from "../hooks/apiHooks";
import LineMap from "../components/LineMap";
import { MAX_DIST, projectOnLine } from "../utils/projectOnLine";
import { MAP_LINES } from "../utils/mapLines";

const QUERY = `{ currentlyRunningTrains { trainNumber departureDate trainType commuterLineid
  trainLocations(orderBy: {timestamp: DESCENDING}, take: 1) { speed timestamp location } } }`;

// The only place that knows the shape of Digitraffic's location: [lon, lat] or GeoJSON
function toLatLon(loc) {
    const c = Array.isArray(loc) ? loc : loc?.coordinates;
    return c && c.length >= 2 ? { lon: c[0], lat: c[1] } : null;
}

const TrainMap = () => {
    const { stations } = useStations();
    const [lineId, setLineId] = useState(MAP_LINES[0].id);
    const [trains, setTrains] = useState([]);
    const [error, setError] = useState(null);
    const [updatedAt, setUpdatedAt] = useState(null);

    const line = MAP_LINES.find((l) => l.id === lineId);

    // station names and coordinates for the selected line
    const lineStations = useMemo(() => {
        if (!stations.length) return null;
        const byCode = Object.fromEntries(stations.map((s) => [s.stationShortCode, s]));
        const missing = line.stations.filter((c) => !byCode[c]);
        if (missing.length) {
            console.warn("Unknown station codes in mapLines.js:", missing);
            return null;
        }
        return line.stations.map((code) => ({
            code,
            name: byCode[code].stationName.replace(/ asema$/i, ""),
            lat: byCode[code].latitude,
            lon: byCode[code].longitude,
        }));
    }, [stations, line]);

    // train positions every 10 s
    useEffect(() => {
        if (!lineStations) return;
        let cancelled = false;
        const last = new Map();   // key -> { pos, dir }, kept between polls to work out direction

        async function load() {
            try {
                const res = await fetch("https://rata.digitraffic.fi/api/v2/graphql/graphql", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ query: QUERY }),
                });
                if (!res.ok) throw new Error(`Digitraffic ${res.status}`);
                const json = await res.json();

                const found = [];
                for (const t of json.data.currentlyRunningTrains) {
                    const ll = toLatLon(t.trainLocations?.[0]?.location);
                    if (!ll) continue;

                    const { pos, dist } = projectOnLine(lineStations, ll.lat, ll.lon);
                    if (dist > MAX_DIST) continue;

                    const key = `${t.departureDate}-${t.trainNumber}`;
                    const before = last.get(key);
                    let dir = before?.dir ?? 0;
                    if (before && Math.abs(pos - before.pos) > 0.01) dir = pos > before.pos ? 1 : -1;
                    last.set(key, { pos, dir });

                    found.push({ key, number: t.trainNumber, line: t.commuterLineid, type: t.trainType, pos, dir });
                }

                if (!cancelled) {
                    setTrains(found);
                    setError(null);
                    setUpdatedAt(new Date());
                }
            } catch (e) {
                if (!cancelled) setError(e.message);
            }
        }

        load();
        const id = setInterval(load, 10000);
        return () => {
            cancelled = true;
            clearInterval(id);
        };
    }, [lineStations]);

    return (
        <main className="px-4 py-8 sm:px-6 sm:py-12">
            <div className="mx-auto w-full max-w-2xl">
                <h2 className="text-3xl font-bold tracking-tight sm:text-5xl">Line map</h2>
                <p className="mt-2 text-gray-500">{line.name} · {trains.length} trains on the line</p>
                {updatedAt && (
                    <p className="text-xs text-gray-400">
                        Updated {updatedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Helsinki" })}
                    </p>
                )}

                {MAP_LINES.length > 1 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                        {MAP_LINES.map((l) => (
                            <button
                                key={l.id}
                                onClick={() => setLineId(l.id)}
                                className={`h-10 rounded-full border px-4 font-medium ${
                                    l.id === lineId
                                        ? "border-gray-700 bg-gray-700 text-white"
                                        : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
                                }`}
                            >
                                {l.name}
                            </button>
                        ))}
                    </div>
                )}

                {error && <p className="mt-6 text-red-600">{error}</p>}

                <div className="mt-8 rounded-xl border border-gray-200 bg-white p-4">
                    {lineStations ? (
                        <LineMap stations={lineStations} trains={trains} />
                    ) : (
                        <p className="text-gray-500">Loading stations…</p>
                    )}
                </div>
            </div>
        </main>
    );
};

export default TrainMap;