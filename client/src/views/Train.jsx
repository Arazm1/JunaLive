import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useComposition, useStations, useTrain } from "../hooks/apiHooks";
import { trainBadgeStyle, trainColorHex } from "../utils/trainColors";
import { prettyDay } from "../utils/dates";
import { STATIONS } from "../map/networkLayout";
import {
    toStops, trainProgress, currentDelay, commercialBefore, commercialAfter,
    hhmm, minutesOff, effectiveTime,
} from "../utils/trainJourney";

const card = "rounded-xl border border-gray-200 bg-white";

/** Scheduled time, plus the actual/estimated time when it differs by a minute or more. */
const StopTime = ({ row, muted }) => {
    if (!row) return null;
    const off = minutesOff(row);
    return (
        <span className="inline-flex flex-col leading-tight">
            <span className={`font-semibold ${muted ? "text-gray-400" : ""}`}>{hhmm(row.scheduledTime)}</span>
            {off !== 0 && (
                <span className={`text-xs font-medium ${off > 0 ? "text-red-600" : "text-green-700"}`}>
                    {hhmm(effectiveTime(row))}
                </span>
            )}
        </span>
    );
};

const Train = () => {
    const { date, number } = useParams();
    const { namesByCode } = useStations();
    const { train, location, loading, error, updatedAt } = useTrain(date, number);
    const { wagons, types } = useComposition(date, number);
    const [showPassing, setShowPassing] = useState(false);

    const nameOf = (code) => (namesByCode[code] ?? code).replace(/ asema$/i, "");

    const stops = useMemo(() => (train ? toStops(train.timeTableRows) : []), [train]);
    const progress = useMemo(() => trainProgress(stops), [stops]);
    const delay = useMemo(() => (train ? currentDelay(train.timeTableRows) : 0), [train]);

    if (loading) {
        return <p className="mx-auto max-w-2xl px-6 py-12 text-gray-500">Loading…</p>;
    }
    if (!train) {
        return (
            <div className="mx-auto max-w-2xl px-6 py-12">
                <p className="text-red-600">{error ?? "Train not found"}</p>
                <Link to="/" className="mt-4 inline-block text-sm text-gray-600 underline">Back to search</Link>
            </div>
        );
    }

    const badgeTrain = { commuterLine: train.commuterLineID || null };
    const label = train.commuterLineID || `${train.trainType} ${train.trainNumber}`;
    const color = trainColorHex(train.commuterLineID);
    const first = stops[0];
    const last = stops[stops.length - 1];

    // ----- status lines -----
    let position = null;
    let next = null;
    if (progress.state === "at") {
        const here = stops[progress.at];
        if (here.commercial) {
            position = `At ${nameOf(here.code)}${here.track ? `, platform ${here.track}` : ""}`;
            next = commercialAfter(stops, progress.at + 1);
        } else {
            // a technical stop: describe it by the passenger stations around it
            position = `Between ${nameOf(commercialBefore(stops, progress.at)?.code)} and ${nameOf(commercialAfter(stops, progress.at)?.code)}`;
            next = commercialAfter(stops, progress.at);
        }
    } else if (progress.state === "moving") {
        const from = commercialBefore(stops, progress.prev);
        next = commercialAfter(stops, progress.next);
        position = `Between ${nameOf(from?.code)} and ${nameOf(next?.code)}`;
    } else if (progress.state === "waiting") {
        position = `Departs ${nameOf(first.code)} at ${hhmm(effectiveTime(first.dep))}`;
    } else {
        position = `Arrived at ${nameOf(last.code)} at ${hhmm(effectiveTime(last.arr))}`;
    }

    const running = progress.state === "at" || progress.state === "moving";
    const status = train.cancelled
        ? { text: "Cancelled", cls: "text-red-600" }
        : progress.state === "finished"
          ? { text: delay > 0 ? `Arrived ${delay} min late` : "Arrived on time", cls: delay > 0 ? "text-red-600" : "text-green-700" }
          : delay > 0
            ? { text: `${delay} min late`, cls: "text-red-600" }
            : delay < 0
              ? { text: `${-delay} min early`, cls: "text-green-700" }
              : { text: "On time", cls: "text-green-700" };

    const onMap = running && stops.some((s) => STATIONS[s.code]);

    // ----- timetable -----
    // the passenger stop the train is at ("Now") or heading to ("Next"), for highlighting
    const standing = progress.state === "at" && stops[progress.at].commercial;
    const currentIndex = !running ? -1 : standing ? progress.at : next?.index ?? -1;
    const visible = stops.filter((s) => showPassing || s.commercial || s.index === 0 || s === last);

    return (
        <main className="px-4 py-8 sm:px-6 sm:py-12">
            <div className="mx-auto w-full max-w-2xl">
                {/* Title */}
                <div className="flex items-center gap-3">
                    <span
                        className={`inline-flex items-center justify-center rounded-full border text-lg font-semibold ${
                            train.commuterLineID ? "h-12 w-12" : "px-4 py-2"
                        } ${trainBadgeStyle(badgeTrain)}`}
                    >
                        {label}
                    </span>
                    <div className="min-w-0">
                        <h2 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">
                            {nameOf(first.code)} → {nameOf(last.code)}
                        </h2>
                        <p className="text-sm text-gray-500">
                            {prettyDay(train.departureDate)} · train {train.trainNumber}
                        </p>
                    </div>
                </div>

                {/* Status */}
                <div className={`${card} mt-6 p-4 sm:p-5`}>
                    <p className={`text-lg font-semibold ${status.cls}`}>{status.text}</p>
                    {!train.cancelled && (
                        <>
                            <p className="mt-1 text-gray-700">
                                {position}
                                {running && location?.speed > 0 && (
                                    <span className="text-gray-500"> · {location.speed} km/h</span>
                                )}
                            </p>
                            {running && next && (
                                <p className="text-gray-700">
                                    Next: {nameOf(next.code)} {hhmm(effectiveTime(next.arr ?? next.dep))}
                                    {next.track ? `, platform ${next.track}` : ""}
                                </p>
                            )}
                        </>
                    )}

                    {(types.length > 0 || wagons.length > 0) && (
                        <div className="mt-3 flex flex-wrap items-center gap-1">
                            {types.length > 0 && (
                                <span className="mr-2 rounded-md bg-gray-800 px-2 py-1 text-xs font-semibold text-white">
                                    {types.join(" + ")}
                                </span>
                            )}
                            {wagons.map((n, i) => (
                                <span
                                    key={`${n}-${i}`}
                                    className="rounded-t-md rounded-b-sm border border-gray-400 px-2 py-1 text-xs font-semibold"
                                >
                                    {n}
                                </span>
                            ))}
                        </div>
                    )}

                    {onMap && (
                        <Link
                            to={`/map?train=${train.departureDate}-${train.trainNumber}`}
                            className="mt-4 inline-block text-sm font-medium text-gray-700 underline hover:text-gray-900"
                        >
                            Show on map
                        </Link>
                    )}
                </div>

                {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

                {/* Timetable */}
                <div className="mt-6 flex items-center justify-between">
                    <h3 className="text-xl font-semibold">Stops</h3>
                    <label className="flex items-center gap-2 text-sm text-gray-600">
                        <input type="checkbox" checked={showPassing} onChange={(e) => setShowPassing(e.target.checked)} />
                        Show passing points
                    </label>
                </div>

                <ol className={`${card} mt-3 overflow-hidden`}>
                    {visible.map((s, i) => {
                        const isFirst = i === 0;
                        const isLast = i === visible.length - 1;
                        const done = s.passed && s.index !== currentIndex;
                        const current = s.index === currentIndex;
                        const passing = !s.commercial && s.index !== 0 && s !== last;
                        const muted = done || s.cancelled;

                        // the line above a stop is "travelled" once the train has reached the stop
                        const lineAbove = s.passed ? color : "#e5e7eb";
                        const lineBelow = s.passed && s.dep?.actualTime ? color : "#e5e7eb";

                        return (
                            <li
                                key={s.key}
                                className={`flex items-stretch gap-3 px-4 sm:px-5 ${current ? "bg-gray-50" : ""}`}
                            >
                                {/* time */}
                                <div className={`w-14 shrink-0 py-3 text-right ${passing ? "text-xs text-gray-400" : ""}`}>
                                    {passing ? hhmm(effectiveTime(s.main)) : <StopTime row={s.dep ?? s.arr} muted={muted} />}
                                </div>

                                {/* line + dot */}
                                <div className="relative w-4 shrink-0">
                                    {!isFirst && <div className="absolute left-1/2 top-0 h-1/2 w-1 -translate-x-1/2" style={{ background: lineAbove }} />}
                                    {!isLast && <div className="absolute bottom-0 left-1/2 h-1/2 w-1 -translate-x-1/2" style={{ background: lineBelow }} />}
                                    <div
                                        className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${
                                            passing ? "h-2 w-2" : current ? "h-4 w-4" : "h-3 w-3"
                                        }`}
                                        style={{
                                            borderColor: passing ? "#d1d5db" : color,
                                            background: s.passed || current ? color : "white",
                                        }}
                                    />
                                </div>

                                {/* station */}
                                <div className="min-w-0 flex-1 py-3">
                                    {passing ? (
                                        <span className="text-sm italic text-gray-400">{nameOf(s.code)}</span>
                                    ) : (
                                        <Link
                                            to={`/station/${s.code}`}
                                            className={`hover:underline ${current ? "font-semibold" : ""} ${muted ? "text-gray-400" : "text-gray-900"} ${s.cancelled ? "line-through" : ""}`}
                                        >
                                            {nameOf(s.code)}
                                        </Link>
                                    )}
                                    {current && (
                                        <span className="ml-2 rounded-full bg-gray-800 px-2 py-0.5 text-xs font-medium text-white">
                                            {standing ? "Now" : "Next"}
                                        </span>
                                    )}
                                    {s.cancelled && <span className="ml-2 text-xs font-medium text-red-600">Cancelled</span>}
                                    {/* long stops (long-distance trains): show the arrival separately */}
                                    {!passing && s.arr && s.dep && minutesBetween(s.arr, s.dep) >= 2 && (
                                        <div className="text-xs text-gray-500">arr {hhmm(effectiveTime(s.arr))}</div>
                                    )}
                                </div>

                                {/* platform */}
                                <div className={`w-8 shrink-0 py-3 text-right text-lg font-bold ${muted ? "text-gray-400" : ""}`}>
                                    {!passing && (s.track || "—")}
                                </div>
                            </li>
                        );
                    })}
                </ol>

                {updatedAt && (
                    <p className="mt-3 text-xs text-gray-400">
                        Updated {updatedAt.toLocaleTimeString("fi-FI")} · refreshes every 15 s
                    </p>
                )}
            </div>
        </main>
    );
};

const minutesBetween = (a, b) => (new Date(b.scheduledTime) - new Date(a.scheduledTime)) / 60000;

export default Train;
