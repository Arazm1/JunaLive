// src/components/RouteStrip.jsx
import { trainPosition } from "../utils/trainPosition";
import { trainBadgeStyle } from "../utils/trainColors";

const RouteStrip = ({ route, line, namesByCode, now }) => {
    const n = route?.length ?? 0;
    if (n < 2) return null;

    const pos = trainPosition(route, now);
    const pct = (p) => `${(p / (n - 1)) * 100}%`;
    const name = (c) => (namesByCode[c] ?? c).replace(/ asema$/i, "");
    const arrived = pos >= n - 1;

    return (
        <div className="px-8 pb-5 pt-2">
            {/* track, stops and train */}
            <div className="relative h-8">
                <div className="absolute left-0 right-0 top-1/2 h-0.5 -translate-y-1/2 bg-gray-300" />
                <div
                    className="absolute left-0 top-1/2 h-0.5 -translate-y-1/2 bg-gray-700 transition-[width] duration-[5000ms] ease-linear"
                    style={{ width: pct(pos) }}
                />

                {route.map((s, i) => (
                    <div
                        key={i}
                        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                        style={{ left: pct(i) }}
                    >
                        <div
                            className={`h-3 w-3 rounded-full border-2 ${
                                i === n - 1
                                    ? "border-amber-500 bg-amber-500"
                                    : "border-gray-400 bg-white"
                            }`}
                        />
                    </div>
                ))}

                <div
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-[5000ms] ease-linear"
                    style={{ left: pct(pos) }}
                >
                    <div
                        className={`flex h-7 min-w-7 items-center justify-center rounded-full border px-1 text-xs font-bold shadow ${trainBadgeStyle({ commuterLine: line })}`}
                    >
                        {line || "•"}
                    </div>
                </div>
            </div>

            {/* labels */}
            <div className="relative h-5">
                {route.map((s, i) => (
                    <div
                        key={i}
                        className={`absolute top-0 w-16 -translate-x-1/2 truncate text-center text-[10px] ${
                            i === n - 1 ? "font-semibold text-gray-900" : "text-gray-500"
                        }`}
                        style={{ left: pct(i) }}
                    >
                        {name(s.stationCode)}
                    </div>
                ))}
            </div>

            {arrived && <p className="mt-1 text-center text-xs text-green-700">Arrived</p>}
        </div>
    );
};

export default RouteStrip;