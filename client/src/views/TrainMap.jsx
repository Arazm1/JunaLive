import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useMapTrains } from "../hooks/apiHooks";
import {
    STATIONS, CORRIDORS, CORRIDOR_ORDER, GAP, X, INITIAL_VIEW,
    HKI_PLATFORMS, HKI_FAN_TOP, HKI_FAN_KNEE, HKI_BUFFER_Y, platformX, platformCorridor,
    PLANNED, DEPOT, LINE_ENDS, ARROWS, PASILA_PLATFORMS, PASILA_Y, FETCH_STATIONS, stationShape,
} from "../map/networkLayout";
import { offsetPolyline, toPath } from "../map/geometry";
import { locateTrain, positionBetween } from "../map/trainPositions";
import { usePanZoom } from "../map/usePanZoom";
import { trainColorHex } from "../utils/trainColors";
import "../map/trainMap.css";

const TRAIN_R = 10;

const trainLabel = (t) => t.commuterLineID || t.trainType;
const trainTitle = (t) => (t.commuterLineID ? `${t.commuterLineID} (${t.trainNumber})` : `${t.trainType} ${t.trainNumber}`);
const nameOf = (code) => STATIONS[code]?.name ?? code;

// Re-render every second so trains glide between polls
const useNow = (ms = 1000) => {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), ms);
        return () => clearInterval(id);
    }, [ms]);
    return now;
};

// ---------- static map ----------

const Tracks = () => (
    <g>
        <path d={toPath(PLANNED.pts)} className="planned" />
        <text x={PLANNED.noteAt[0]} y={PLANNED.noteAt[1]} className="note" textAnchor="middle">{PLANNED.note}</text>

        {/* Helsinki platform fan */}
        {Array.from({ length: HKI_PLATFORMS }, (_, i) => {
            const n = i + 1, c = platformCorridor(n), px = platformX(n);
            return (
                <path
                    key={n}
                    d={toPath([[X[c], HKI_FAN_TOP - 5], [px, HKI_FAN_KNEE], [px, HKI_BUFFER_Y]])}
                    className={`track ${CORRIDORS[c].kind}`}
                />
            );
        })}

        {CORRIDOR_ORDER.map((id) => {
            const c = CORRIDORS[id];
            const offs = c.tracks === 1 ? [0] : [-GAP / 2, GAP / 2];
            return (
                <g key={id}>
                    {id === "ring" && <path d={toPath(c.pts)} className="casing" />}
                    {offs.map((d) => <path key={d} d={toPath(offsetPolyline(c.pts, d))} className={`track ${c.kind}`} />)}
                </g>
            );
        })}

        {/* Ilmala depot */}
        {DEPOT.sidings.map((dx) => (
            <path
                key={dx}
                d={toPath([[X.depot, DEPOT.top], [X.depot + dx / 2, DEPOT.top - 25], [X.depot + dx / 2, DEPOT.top - 63]])}
                className="track yard"
            />
        ))}
        <text x={DEPOT.label[0]} y={DEPOT.label[1]} className="note" textAnchor="end">Ilmala depot</text>

        {LINE_ENDS.map((e) => <text key={e.text} x={e.x} y={e.y} className="end" textAnchor={e.anchor}>{e.text}</text>)}

        {ARROWS.flatMap(([a, b, line]) =>
            [[a, b], [b, a]].map(([f, t]) => {
                const p = positionBetween(f, t, 0.34, line), q = positionBetween(f, t, 0.4, line);
                const ang = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
                return <path key={f + t} d="M-3.5 -3.5L3.5 0L-3.5 3.5Z" className="arrow" transform={`translate(${p.x} ${p.y}) rotate(${ang})`} />;
            })
        )}
    </g>
);

const Stations = () => (
    <g>
        {/* Helsinki terminus */}
        {Array.from({ length: HKI_PLATFORMS }, (_, i) => {
            const px = platformX(i + 1);
            return (
                <g key={i}>
                    <path d={`M${px - 4} ${HKI_BUFFER_Y + 1}h8`} className="buffer" />
                    <text x={px} y={HKI_BUFFER_Y + 15} className="plat" textAnchor="middle">{i + 1}</text>
                </g>
            );
        })}
        <Link to="/station/HKI" className="terminus-link">
            <rect x={1505} y={2095} width={271} height={38} rx={7} className="terminus" />
            <text x={1640} y={2120} className="terminus-name" textAnchor="middle">Helsinki</text>
        </Link>

        {Object.values(STATIONS)
            .filter((s) => s.code !== "HKI")
            .map((s) => {
                const { ends, label } = stationShape(s);
                return (
                    <Link key={s.code} to={`/station/${s.code}`}>
                        <g className={`station ${s.zone}${s.major ? " major" : ""}`}>
                            <title>{`${s.name} (${s.code})`}</title>
                            <path d={toPath(ends)} className="cap-out" />
                            <path d={toPath(ends)} className="cap-in" />
                            <text x={label.x} y={label.y} textAnchor={label.anchor} transform={label.transform}>{s.name}</text>
                        </g>
                    </Link>
                );
            })}

        {PASILA_PLATFORMS.map(([k, t]) => (
            <text key={k} x={X[k] + (k === "mLong" ? -4 : 0)} y={PASILA_Y + 20} className="plat halo" textAnchor="middle">{t}</text>
        ))}
    </g>
);

// Never changes, so skip re-rendering it on every tick / pan
const StaticMap = memo(function StaticMap() {
    return <><Tracks /><Stations /></>;
});

// ---------- page ----------

const TrainMap = () => {
    const svgRef = useRef(null);
    const { trains, error } = useMapTrains(FETCH_STATIONS);
    const now = useNow();
    const [selectedId, setSelectedId] = useState(null);
    const { viewBox, dragging, handlers, zoomIn, zoomOut, reset } = usePanZoom(svgRef, INITIAL_VIEW);

    const positioned = useMemo(
        () =>
            trains
                .map((t) => ({ train: t, id: `${t.departureDate}-${t.trainNumber}`, pos: locateTrain(t, now) }))
                .filter((p) => p.pos),
        [trains, now]
    );

    const selected = positioned.find((p) => p.id === selectedId);

    return (
        <div className="mx-auto max-w-7xl px-4 py-6">
            <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-2xl font-semibold">Train map</h2>
                <span className="text-sm text-gray-500">{positioned.length} trains on map · updates every 30 s</span>
            </div>

            {error && <p className="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

            <div className="relative h-[75vh] overflow-hidden rounded-lg border border-gray-200">
                <svg
                    ref={svgRef}
                    viewBox={viewBox}
                    className={`rm h-full w-full select-none${dragging ? " dragging" : ""}`}
                    role="img"
                    aria-label="Schematic track map of the Helsinki region rail network with live trains"
                    onClick={() => setSelectedId(null)}
                    {...handlers}
                >
                    <StaticMap />

                    <g>
                        {positioned.map(({ train, id, pos }) => {
                            const label = trainLabel(train);
                            return (
                                <g
                                    key={id}
                                    className={`train${id === selectedId ? " selected" : ""}`}
                                    style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedId(id);
                                    }}
                                >
                                    <title>{trainTitle(train)}</title>
                                    <circle r={id === selectedId ? TRAIN_R + 3 : TRAIN_R} fill={trainColorHex(train.commuterLineID)} />
                                    <text fontSize={label.length > 1 ? 7 : 11}>{label}</text>
                                </g>
                            );
                        })}
                    </g>
                </svg>

                <div className="absolute right-3 top-3 flex flex-col gap-1">
                    {[["+", zoomIn, "Zoom in"], ["−", zoomOut, "Zoom out"], ["⟲", reset, "Reset view"]].map(([txt, fn, title]) => (
                        <button
                            key={title}
                            title={title}
                            onClick={fn}
                            className="h-8 w-8 rounded border border-gray-300 bg-white text-lg leading-none shadow-sm hover:bg-gray-50"
                        >
                            {txt}
                        </button>
                    ))}
                </div>

                {selected && (
                    <div className="absolute bottom-3 left-3 w-72 rounded-lg border border-gray-200 bg-white p-4 shadow">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold">{trainTitle(selected.train)}</h3>
                            <button className="text-gray-400 hover:text-gray-700" onClick={() => setSelectedId(null)}>✕</button>
                        </div>
                        <p className="mt-1 text-sm text-gray-700">
                            {selected.pos.atStation
                                ? `At ${nameOf(selected.pos.atStation)}${selected.pos.track ? `, platform ${selected.pos.track}` : ""}`
                                : `${nameOf(selected.pos.prevStation)} → ${nameOf(selected.pos.nextStation)}`}
                        </p>
                        {selected.pos.nextStation && (
                            <p className="text-sm text-gray-700">
                                Next: {nameOf(selected.pos.nextStation)}
                                {selected.pos.nextTrack ? `, platform ${selected.pos.nextTrack}` : ""}
                            </p>
                        )}
                        <p className={`mt-1 text-sm ${selected.pos.delay > 0 ? "text-red-600" : "text-green-700"}`}>
                            {selected.pos.delay > 0 ? `${selected.pos.delay} min late` : "On time"}
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default TrainMap;
