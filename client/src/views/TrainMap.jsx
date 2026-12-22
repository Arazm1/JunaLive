import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useComposition, useStations } from "../hooks/apiHooks";
import { useLiveMapTrains } from "../map/useLiveMapTrains";
import {
    STATIONS, CORRIDORS, CORRIDOR_ORDER, GAP, X, INITIAL_VIEW, MOBILE_INITIAL_VIEW,
    HKI_PLATFORMS, HKI_FAN_TOP, HKI_FAN_KNEE, HKI_BUFFER_Y, platformX, platformCorridor,
    PLANNED, DEPOT, LINE_ENDS, ARROWS, PASILA_PLATFORMS, PASILA_Y, stationShape,
} from "../map/networkLayout";
import { offsetPolyline, toPath } from "../map/geometry";
import { locateTrain, positionBetween } from "../map/trainPositions";
import { usePanZoom } from "../map/usePanZoom";
import { trainColorHex } from "../utils/trainColors";
import "../map/trainMap.css";

const TRAIN_R = 10;          // train radius in map units at normal zoom
const MIN_TRAIN_PX = 16;     // trains never get smaller than this on screen (diameter)
const MIN_HIT_PX = 24;       // minimum tap target for stations (diameter)
const MOBILE_QUERY = "(max-width: 639px)";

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

const Stations = ({ hitR }) => (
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
                const cx = (ends[0][0] + ends[1][0]) / 2, cy = (ends[0][1] + ends[1][1]) / 2;
                return (
                    <Link key={s.code} to={`/station/${s.code}`}>
                        <g className={`station ${s.zone}${s.major ? " major" : ""}`}>
                            <title>{`${s.name} (${s.code})`}</title>
                            {/* invisible, larger tap target */}
                            <circle cx={cx} cy={cy} r={hitR} fill="transparent" />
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

// Only the tap-target size changes (in steps), so skip re-rendering on every tick / pan
const StaticMap = memo(function StaticMap({ hitR }) {
    return <><Tracks /><Stations hitR={hitR} /></>;
});

// ---------- page ----------

const TrainMap = () => {
    const svgRef = useRef(null);
    const { trains, gps, status, error } = useLiveMapTrains();
    const { stations } = useStations();
    const now = useNow();

    // Real-world station positions, for turning GPS fixes into progress along a leg
    const coords = useMemo(
        () => Object.fromEntries(stations.map((s) => [s.stationShortCode, { lat: s.latitude, lon: s.longitude }])),
        [stations]
    );
    // /map?train=2026-12-19-9123 opens with that train selected (link from the train page)
    const [searchParams] = useSearchParams();
    const [selectedId, setSelectedId] = useState(() => searchParams.get("train"));
    const [initialView] = useState(() =>
        window.matchMedia(MOBILE_QUERY).matches ? MOBILE_INITIAL_VIEW : INITIAL_VIEW
    );
    const { viewBox, unitsPerPx, dragging, handlers, zoomIn, zoomOut, reset } = usePanZoom(svgRef, initialView);

    // Keep trains and station tap targets a minimum size on screen when zoomed out
    const trainScale = Math.max(1, ((MIN_TRAIN_PX / 2) * unitsPerPx) / TRAIN_R);
    const hitR = Math.max(12, Math.ceil(((MIN_HIT_PX / 2) * unitsPerPx) / 4) * 4);

    const positioned = useMemo(
        () =>
            trains
                .map((t) => {
                    const id = `${t.departureDate}-${t.trainNumber}`;
                    return { train: t, id, pos: locateTrain(t, now, gps.get(id), coords) };
                })
                .filter((p) => p.pos),
        [trains, gps, coords, now]
    );

    const selected = positioned.find((p) => p.id === selectedId);
    const { types: selectedTypes } = useComposition(selected?.train.departureDate, selected?.train.trainNumber);

    return (
        <div className="mx-auto max-w-7xl sm:px-4 sm:py-6">
            {/* On phones this row doubles as a handle for scrolling the page past the map */}
            <div className="flex h-12 items-center justify-between px-3 sm:mb-3 sm:h-auto sm:items-baseline sm:px-0">
                <h2 className="text-lg font-semibold sm:text-2xl">Train map</h2>
                <span className="flex items-center gap-2 text-xs text-gray-500 sm:text-sm">
                    <span
                        className={`h-2 w-2 rounded-full ${status === "live" ? "bg-green-500" : status === "connecting" ? "bg-amber-400" : "bg-gray-400"}`}
                        aria-hidden="true"
                    />
                    {status === "live" ? "Live" : status === "connecting" ? "Connecting…" : "Offline"}
                    {" · "}
                    {positioned.length} trains
                </span>
            </div>

            {error && <p className="mx-3 mb-3 rounded bg-red-50 p-2 text-sm text-red-700 sm:mx-0">{error}</p>}

            {/* Phones: fill the screen below the header (4rem) and title row (3rem) */}
            <div className="relative h-[calc(100dvh-7rem)] overflow-hidden border-y border-gray-200 sm:h-[75vh] sm:rounded-lg sm:border">
                <svg
                    ref={svgRef}
                    viewBox={viewBox}
                    className={`rm h-full w-full select-none${dragging ? " dragging" : ""}`}
                    role="img"
                    aria-label="Schematic track map of the Helsinki region rail network with live trains"
                    onClick={() => setSelectedId(null)}
                    {...handlers}
                >
                    <StaticMap hitR={hitR} />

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
                                    {/* scale lives on an inner group so zooming isn't animated */}
                                    <g transform={`scale(${trainScale})`}>
                                        <circle r={id === selectedId ? TRAIN_R + 3 : TRAIN_R} fill={trainColorHex(train.commuterLineID)} />
                                        <text fontSize={label.length > 1 ? 7 : 11}>{label}</text>
                                    </g>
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
                            aria-label={title}
                            className="h-10 w-10 rounded border border-gray-300 bg-white text-xl leading-none shadow-sm hover:bg-gray-50 sm:h-8 sm:w-8 sm:text-lg"
                        >
                            {txt}
                        </button>
                    ))}
                </div>

                {selected && (
                    <div className="absolute inset-x-3 bottom-3 rounded-lg border border-gray-200 bg-white p-4 shadow sm:right-auto sm:w-72">
                        <div className="flex items-center justify-between">
                            <h3 className="flex items-center gap-2 text-lg font-semibold">
                                {trainTitle(selected.train)}
                                {selectedTypes.length > 0 && (
                                    <span className="rounded-md bg-gray-800 px-2 py-0.5 text-xs font-semibold text-white">
                                        {selectedTypes.join(" + ")}
                                    </span>
                                )}
                            </h3>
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
                        <p className="mt-1 text-xs text-gray-400">
                            {selected.pos.source === "gps" ? "Position from GPS" : "Position estimated from timetable"}
                        </p>
                        <Link
                            to={`/train/${selected.train.departureDate}/${selected.train.trainNumber}`}
                            className="mt-2 inline-block text-sm font-medium text-gray-700 underline hover:text-gray-900"
                        >
                            Train details
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
};

export default TrainMap;
