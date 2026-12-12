import { trainBadgeStyle } from "../utils/trainColors";

const ROW = 64;   // px between stations
const TOP = 24;
const RAIL_X = 48;

const LineMap = ({ stations, trains }) => {
    const height = (stations.length - 1) * ROW + TOP * 2;

    return (
        <div className="relative" style={{ height }}>
            {/* rail */}
            <div
                className="absolute w-0.5 bg-gray-300"
                style={{ left: RAIL_X, top: TOP, height: (stations.length - 1) * ROW }}
            />

            {/* stations */}
            {stations.map((s, i) => (
                <div key={s.code}>
                    <div
                        className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-gray-500 bg-white"
                        style={{ left: RAIL_X, top: TOP + i * ROW }}
                    />
                    <div
                        className="absolute -translate-y-1/2 text-sm text-gray-800"
                        style={{ left: RAIL_X + 28, top: TOP + i * ROW }}
                    >
                        {s.name}
                        <span className="ml-2 text-xs text-gray-400">{s.code}</span>
                    </div>
                </div>
            ))}

            {/* trains */}
            {trains.map((t) => (
                <div
                    key={t.key}
                    className="absolute -translate-x-1/2 -translate-y-1/2 transition-[top] duration-[10000ms] ease-linear"
                    style={{ left: RAIL_X, top: TOP + t.pos * ROW }}
                >
                    {t.dir !== 0 && (
                        <span className="absolute right-full top-1/2 mr-1.5 -translate-y-1/2 text-[10px] text-gray-500">
                            {t.dir < 0 ? "▲" : "▼"}
                        </span>
                    )}
                    <div
                        className={`flex h-7 min-w-7 items-center justify-center rounded-full border px-1 text-xs font-bold shadow ${trainBadgeStyle({ commuterLine: t.line })}`}
                        title={`${t.line ?? t.type} ${t.number}`}
                    >
                        {t.line ?? t.type ?? "•"}
                    </div>
                </div>
            ))}
        </div>
    );
};

export default LineMap;