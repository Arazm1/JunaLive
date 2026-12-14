import { useEffect, useRef, useState } from "react";
import mqtt from "mqtt";
import { getTrainsAroundStation } from "../api/digitraffic";
import { STATIONS, FETCH_STATIONS } from "./networkLayout";

/**
 * Live trains for the map.
 *
 * 1. REST snapshot of trains around FETCH_STATIONS: on start, after every
 *    (re)connect, and every SNAPSHOT_MS as a safety net.
 * 2. MQTT over WebSocket, pushed by Digitraffic:
 *      trains/<date>/#           full train object whenever it changes
 *      train-locations/<date>/#  GPS position, about every 6 s per train
 *
 * Messages land in refs; React state is refreshed at most once per FLUSH_MS.
 */

const MQTT_URL = "wss://rata.digitraffic.fi:443/mqtt";
const WINDOW_MIN = 40;
const SNAPSHOT_MS = 5 * 60 * 1000;
const FLUSH_MS = 1000;
const PRUNE_MS = 60 * 1000;
const TRAIN_DONE_AFTER_MS = 30 * 60 * 1000; // drop trains this long after their last timetable row
const GPS_STALE_MS = 2 * 60 * 1000;

const idOf = (departureDate, trainNumber) => `${departureDate}-${trainNumber}`;

// Departure dates are in Finnish time; yesterday too, for trains running past midnight
const finnishDate = (offsetDays = 0) =>
    new Date(Date.now() + offsetDays * 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Helsinki" });
const activeDates = () => [finnishDate(-1), finnishDate(0)];

const touchesMap = (train) => train.timeTableRows?.some((r) => STATIONS[r.stationShortCode]);

const lastRowTime = (train) => {
    const r = train.timeTableRows?.[train.timeTableRows.length - 1];
    return r ? Date.parse(r.actualTime || r.liveEstimateTime || r.scheduledTime) : 0;
};

export function useLiveMapTrains() {
    const [trains, setTrains] = useState([]);
    const [gps, setGps] = useState(() => new Map());
    const [status, setStatus] = useState("connecting"); // connecting | live | offline
    const [error, setError] = useState(null);

    const trainsRef = useRef(new Map()); // id -> train
    const gpsRef = useRef(new Map());    // id -> { lat, lon, speed, time }
    const dirty = useRef(false);

    useEffect(() => {
        let cancelled = false;
        let snapshotInFlight = false;
        let subscribedDates = [];

        const upsertTrain = (t) => {
            const id = idOf(t.departureDate, t.trainNumber);
            // The REST snapshot can be older than what MQTT already delivered:
            // never replace a newer version of a train with an older one
            const existing = trainsRef.current.get(id);
            if (existing && (t.version ?? 0) < (existing.version ?? 0)) return;
            if (touchesMap(t)) trainsRef.current.set(id, t);
            else trainsRef.current.delete(id);
            dirty.current = true;
        };

        async function loadSnapshot() {
            if (snapshotInFlight) return; // never overlap requests
            snapshotInFlight = true;
            try {
                const results = await Promise.allSettled(FETCH_STATIONS.map((c) => getTrainsAroundStation(c, WINDOW_MIN)));
                if (cancelled) return;
                for (const r of results) if (r.status === "fulfilled") r.value.forEach(upsertTrain);
                const failed = results.filter((r) => r.status === "rejected");
                setError(failed.length === results.length ? failed[0].reason.message : null);
            } finally {
                snapshotInFlight = false;
            }
        }

        // ---------- MQTT ----------
        const client = mqtt.connect(MQTT_URL, { reconnectPeriod: 5000, connectTimeout: 15000, clean: true });

        const subscribeForToday = () => {
            const dates = activeDates();
            if (dates.join() === subscribedDates.join()) return;
            const stale = subscribedDates.filter((d) => !dates.includes(d));
            if (stale.length) client.unsubscribe(stale.flatMap((d) => [`trains/${d}/#`, `train-locations/${d}/#`]));
            client.subscribe(dates.flatMap((d) => [`trains/${d}/#`, `train-locations/${d}/#`]));
            subscribedDates = dates;
        };

        client.on("connect", () => {
            setStatus("live");
            subscribedDates = []; // clean session: subscribe again
            subscribeForToday();
            loadSnapshot(); // catch up on anything missed while disconnected
        });
        client.on("reconnect", () => setStatus("connecting"));
        client.on("offline", () => setStatus("offline"));
        client.on("error", (e) => console.warn("Digitraffic MQTT:", e.message));

        client.on("message", (topic, payload) => {
            let data;
            try {
                data = JSON.parse(payload.toString());
            } catch {
                return;
            }
            if (topic.startsWith("train-locations/")) {
                const [lon, lat] = data.location?.coordinates ?? [];
                if (lat == null || !data.departureDate) return;
                const id = idOf(data.departureDate, data.trainNumber);
                const time = Date.parse(data.timestamp);
                const prev = gpsRef.current.get(id);
                if (prev && time <= prev.time) return; // out-of-order or duplicate fix
                const receivedAt = Date.now();
                gpsRef.current.set(id, {
                    lat,
                    lon,
                    speed: data.speed ?? 0, // km/h
                    time,
                    receivedAt,
                    // Age is measured on this device's clock from receipt, so a wrong
                    // device clock can't make every fix look stale (or fresh).
                    // latency = how old the fix already was on arrival, capped
                    latency: Math.min(Math.max(receivedAt - time, 0), 10000),
                });
            } else if (topic.startsWith("trains/")) {
                upsertTrain(data);
            }
            dirty.current = true;
        });

        // ---------- timers ----------
        const flushId = setInterval(() => {
            if (!dirty.current) return;
            dirty.current = false;
            setTrains([...trainsRef.current.values()]);
            setGps(new Map(gpsRef.current));
        }, FLUSH_MS);

        const pruneId = setInterval(() => {
            const now = Date.now();
            for (const [id, t] of trainsRef.current) {
                if (now - lastRowTime(t) > TRAIN_DONE_AFTER_MS) trainsRef.current.delete(id);
            }
            for (const [id, g] of gpsRef.current) {
                if (now - g.receivedAt > GPS_STALE_MS) gpsRef.current.delete(id);
            }
            dirty.current = true;
        }, PRUNE_MS);

        const snapshotId = setInterval(() => {
            subscribeForToday(); // picks up the date change at midnight
            loadSnapshot();
        }, SNAPSHOT_MS);

        loadSnapshot(); // show something before the socket is up

        return () => {
            cancelled = true;
            clearInterval(flushId);
            clearInterval(pruneId);
            clearInterval(snapshotId);
            client.end(true);
        };
    }, []);

    return { trains, gps, status, error };
}
