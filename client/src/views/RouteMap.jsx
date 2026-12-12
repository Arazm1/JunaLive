import { useEffect, useMemo, useState } from "react";
import { trainBadgeStyle } from "../utils/trainColors";
import { useStations } from "../hooks/apiHooks";
import RouteStrip from "../components/RouteStrip";
import { trainPosition } from "../utils/trainPosition";

const fmt = (iso) =>
    new Date(iso).toLocaleTimeString("en-GB", {
        hour: "2-digit", minute: "2-digit", timeZone: "Europe/Helsinki",
    });

const RouteMap = () => {
    const [routes, setRoutes] = useState(null);
    const [error, setError] = useState(null);
    const [now, setNow] = useState(Date.now());
    const { namesByCode } = useStations();

    // data every 30 s
    // data every 30 s
    useEffect(() => {
        let cancelled = false;

        async function load() {
            try {
                const res = await fetch(
                    `${import.meta.env.VITE_BACKEND_URL}/api/v1/my/route-map`,
                    { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
                );
                if (res.status === 401) throw new Error("Please log in again");
                if (!res.ok) throw new Error(`Server error ${res.status}`);

                const data = await res.json();
                if (!cancelled) {
                    setRoutes(data);
                    setError(null);
                }
            } catch (e) {
                if (!cancelled) setError(e.message);
            }
        }

        load();
        const id = setInterval(load, 30000);
        return () => {
            cancelled = true;
            clearInterval(id);
        };
    }, []);

    // clock every 5 s, so the circles glide
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 5000);
        return () => clearInterval(id);
    }, []);

    const sorted = useMemo(
        () =>
            [...(routes ?? [])].sort((a, b) => {
                const at = (r) => (r.route.length ? r.route[r.route.length - 1].arrival : "9");
                return at(a).localeCompare(at(b));
            }),
        [routes]
    );

    return (
        <main className="px-4 py-8 sm:px-6 sm:py-12">
            <div className="mx-auto w-full max-w-2xl">
                <h2 className="text-3xl font-bold tracking-tight sm:text-5xl">Line map</h2>
                <p className="mt-2 text-gray-500">Where the mandatory trains are right now</p>

                {error && <p className="mt-6 text-red-600">{error}</p>}
                {!routes && !error && <p className="mt-6 text-gray-500">Loading…</p>}
                {routes && routes.length === 0 && (
                    <p className="mt-6 text-gray-500">No mandatory trains to show.</p>
                )}

                <div className="mt-6 space-y-3">
                    {sorted.map((r) => {
                        const last = r.route[r.route.length - 1];
                        const arrived = r.found && trainPosition(r.route, now) >= r.route.length - 1;

                        return (
                            <div
                                key={r.trainCode}
                                className={`rounded-xl border border-gray-200 bg-white ${arrived ? "opacity-50" : ""}`}
                            >
                                <div className="flex items-center gap-3 px-5 pt-4">
                                    <div className={`inline-block rounded-full border px-3 py-1 font-medium ${trainBadgeStyle({ commuterLine: r.trainLine })}`}>
                                        {r.trainLine || r.trainCode}
                                    </div>
                                    <div className="text-xs font-medium text-gray-500">{r.trainCode}</div>
                                    {last && (
                                        <div className="ml-auto text-lg font-semibold">{fmt(last.arrival)}</div>
                                    )}
                                </div>

                                {r.found ? (
                                    <RouteStrip route={r.route} line={r.trainLine} namesByCode={namesByCode} now={now} />
                                ) : (
                                    <p className="px-5 pb-4 pt-2 text-sm text-gray-400">No route data</p>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </main>
    );
};

export default RouteMap;