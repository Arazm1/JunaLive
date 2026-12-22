const LOOP_VIA = {
    I: 'LEN',
    P: 'LEN',
};

const pickOtherEnd = (rows, rowIndex, type, commuterLine) => {
    const via = LOOP_VIA[commuterLine];

    if(via){
        if(type == 'departures'){
            // Destination set to the Airport if the train hasn't passed it yet
            for(let i = rowIndex + 1; i < rows.length; i++){
                if(rows[i].stationShortCode === via){
                    return rows[i];
                }
            }
            return type === 'departures' ? rows[rows.length - 1] : rows[0];
        }
        else{
            for(let i = rowIndex - 1; i>= 0; i--){
                if(rows[i].stationShortCode === via){
                    return rows[i];
                }
            }
        }
    }
    return type === 'departures' ? rows[rows.length - 1] : rows[0];

}


export function mapTrain(train, stationCode, type, stationNames) {
    const rowType = type === "departures" ? "DEPARTURE" : "ARRIVAL";
    const rows = train.timeTableRows;

    // Ring trains (I, P) stop at Pasila twice: at the start of the loop and on the way back.
    // Use the first visit that hasn't happened yet, not simply the first one in the timetable.
    const matches = rows.filter(
        (r) => r.stationShortCode === stationCode && r.type === rowType && r.commercialStop
    );
    if (matches.length === 0) return null;
    const row = matches.find((r) => !r.actualTime) ?? matches[matches.length - 1];

    //const otherEnd = type === "departures" ? rows[rows.length - 1] : rows[0];
    const otherEnd = pickOtherEnd(rows, rows.indexOf(row), type, train.commuterLineID);
    const nameOf = (code) =>
        (stationNames[code] || code).replace(/ asema$/i, "");

    const iso = row.liveEstimateTime || row.scheduledTime;

    return {
        id: `${train.departureDate}-${train.trainNumber}`,
        departureDate: train.departureDate,
        trainNumber: train.trainNumber,
        time: new Date(iso).toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" }),
        scheduledTime: row.scheduledTime,
        delayMinutes: row.differenceInMinutes || 0,
        cancelled: train.cancelled || row.cancelled,
        // commuter trains: "P", "K"; others: "IC 25"
        train: train.commuterLineID || `${train.trainType} ${train.trainNumber}`,
        commuterLine: train.commuterLineID || null,
        destination: nameOf(otherEnd.stationShortCode), // origin for arrivals
        platform: row.commercialTrack || "",
        vaununumerot: [], // filled in after composition fetch
    };
}

// "94106004025-5" -> drop the check digit after the dash -> keep last 2 digits -> "25"
const shortWagonNumber = (n) => String(n).split("-")[0].slice(-2);

export function wagonNumbers(composition) {
    const sections = composition?.journeySections ?? [];
    return sections
        .flatMap((s) =>
            (s.wagons ?? []).map((w) => ({
                n: w.vehicleNumber ?? w.salesNumber,
                loc: w.location,
            }))
        )
        .sort((a, b) => a.loc - b.loc)
        .filter((w) => w.n)
        .map((w) => shortWagonNumber(w.n));
}



/**
 * Rolling stock types of a train, e.g. ["Sm5"], ["Sm2", "Sm4"] or ["Sr3"].
 * Locomotive types are used when there are any (an IC is "Sr3", not a list of coach types);
 * otherwise the car types. Each type is listed once, in train order.
 */
export function unitTypes(composition) {
    const sections = composition?.journeySections ?? [];
    const byLocation = (a, b) => (a.location ?? 0) - (b.location ?? 0);

    const locos = sections.flatMap((s) => [...(s.locomotives ?? [])].sort(byLocation).map((l) => l.locomotiveType));
    const cars = sections.flatMap((s) => [...(s.wagons ?? [])].sort(byLocation).map((w) => w.wagonType));

    const types = (locos.some(Boolean) ? locos : cars).filter(Boolean);
    return [...new Set(types)];
}


export function wagonCount(composition) {
    const section = composition?.journeySections?.[0];
    return section?.wagons?.length ?? 0;
}