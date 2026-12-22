//import fetchData from "../utils/fetchData";
//import { useUserContext } from "./contextHooks";
import { useEffect, useState, useMemo, useCallback } from "react";
import { getLiveTrains, getStations } from "../api/digitraffic";
import { mapTrain } from "../api/mapTrains";
import { getComposition, getTrain, getTrainLocation } from "../api/digitraffic";
import { wagonNumbers, unitTypes } from "../api/mapTrains";
import fetchData from "../utils/fetchData";


let BACKEND_URL = import.meta.env.VITE_BACKEND_URL;

const POLL_MS = 30000;
const cache = new Map(); // train id -> number[]

const useLiveTrains = (stationCode, type, namesByCode) =>{
    const [trains, setTrains] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!stationCode) return;
        let cancelled = false;

        setLoading(true);
        setTrains([]);

        async function load() {
            try {
                const raw = await getLiveTrains(stationCode, type);
                if (cancelled) return;
                const mapped = raw
                    .map((t) => mapTrain(t, stationCode, type, namesByCode))
                    .filter(Boolean)
                    .sort((a, b) => new Date(a.scheduledTime) - new Date(b.scheduledTime));
                setTrains(mapped);
                setError(null);
            } catch (e) {
                if (!cancelled) setError(e.message);
            } finally {
                if (!cancelled) setLoading(false); // only matters on first load
            }
        }

        load();
        const id = setInterval(load, POLL_MS);
        return () => {
            cancelled = true;
            clearInterval(id);
        };
    }, [stationCode, type, namesByCode]);

    return { trains, loading, error };
}



// Train map data: see useLiveMapTrains in src/map/useLiveMapTrains.js (REST snapshot + MQTT push)


const useStations = () =>{
    const [stations, setStations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        let cancelled = false;
        getStations()
            .then((data) => !cancelled && setStations(data))
            .catch((e) => !cancelled && setError(e.message))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, []);

    // stable object so downstream effects don't re-run
    const namesByCode = useMemo(
        () => Object.fromEntries(stations.map((s) => [s.stationShortCode, s.stationName])),
        [stations]
    );

    return { stations, namesByCode, loading, error };
}



const useWagons = (trains, limit = 18) =>{
    const [, setTick] = useState(0);

    useEffect(() => {
        let cancelled = false;

        const missing = trains.slice(0, limit).filter((t) => !cache.has(t.id));
        if (missing.length === 0) return;

        Promise.allSettled(
            missing.map(async (t) => {
                const comp = await getComposition(t.departureDate, t.trainNumber);
                cache.set(t.id, wagonNumbers(comp));
            })
        ).then(() => {
            if (!cancelled) setTick((n) => n + 1); // re-render to pick up cache
        });

        return () => {
            cancelled = true;
        };
    }, [trains, limit]);

    // failed fetches aren't cached, so they get retried on the next poll
    return (id) => cache.get(id) ?? [];
}



const TRAIN_POLL_MS = 15000;
const GPS_MAX_AGE_MS = 60000;

/**
 * One train for the train page, refreshed every 15 s.
 * Returns { train, location, loading, error, updatedAt }. Wagons and types: useComposition.
 * location is the latest GPS fix if it's under a minute old, else null.
 */
const useTrain = (date, number) => {
    const id = `${date}-${number}`;
    // results are stored with the id they belong to, so a new train shows "loading"
    // without resetting state inside the effect
    const [data, setData] = useState({ id: null });

    useEffect(() => {
        let cancelled = false;

        async function load() {
            try {
                const [train, fix] = await Promise.all([
                    getTrain(date, number),
                    getTrainLocation(number).catch(() => null), // GPS is optional
                ]);
                if (cancelled) return;
                const fresh =
                    fix &&
                    fix.departureDate === date &&
                    Date.now() - new Date(fix.timestamp) < GPS_MAX_AGE_MS;
                setData({
                    id,
                    train,
                    location: fresh ? fix : null,
                    error: train ? null : "Train not found",
                    updatedAt: new Date(),
                });
            } catch (e) {
                // keep the last good data, only show the error
                if (!cancelled) setData((d) => ({ ...d, id, error: e.message }));
            }
        }

        load();
        const timer = setInterval(load, TRAIN_POLL_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [id, date, number]);

    const current = data.id === id;
    return {
        train: current ? data.train ?? null : null,
        location: current ? data.location ?? null : null,
        loading: !current,
        error: current ? data.error : null,
        updatedAt: current ? data.updatedAt : null,
    };
};


const compositionCache = new Map(); // "date-number" -> { wagons, types }
const NO_COMPOSITION = { wagons: [], types: [] };

/**
 * Wagon numbers and rolling stock types (Sm5, Sr3…) of one train.
 * Fetched once per train and cached; pass null to fetch nothing (e.g. no train selected).
 * Returns { wagons: ["25", "26"], types: ["Sm5"] }.
 */
const useComposition = (date, number) => {
    const id = date && number ? `${date}-${number}` : null;
    const [, setTick] = useState(0);

    useEffect(() => {
        if (!id || compositionCache.has(id)) return;
        let cancelled = false;
        getComposition(date, number)
            .then((c) => compositionCache.set(id, { wagons: wagonNumbers(c), types: unitTypes(c) }))
            .then(() => !cancelled && setTick((n) => n + 1))
            // not published yet (often until shortly before departure): not cached, so it's tried again next time
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [id, date, number]);

    return (id && compositionCache.get(id)) || NO_COMPOSITION;
};


const useMandatoryCheckTrains = () => {
    const getMandatoryCheckTrains = useCallback(async () => {
        const token = localStorage.getItem('token');
        const fetchOptions = {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        };

        const result = await fetchData(
            BACKEND_URL + '/api/v1/my/check',
            fetchOptions
        );

        return result;
    }, []);

    return { getMandatoryCheckTrains }
};

/**
 * OLD useMandatoryCheckTrains
 * @returns 
 
const useMandatoryCheckTrains = () => {
    const getMandatoryCheckTrains = async () => {
        const token = localStorage.getItem("token");
        const fetchOptions = {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        };

        const result = await fetchData(
            BACKEND_URL + "/api/v1/my/check",
            fetchOptions
        );

        return result;
    };

    return { getMandatoryCheckTrains };
};
*/


const useShift = () => {

  const getShifts = async () => {

      const token = localStorage.getItem('token');
      const fetchOptions = {
          headers: {
              Authorization: `Bearer ${token}`,
          },
      };

      return await fetchData(
          BACKEND_URL + '/api/v1/shifts',
          fetchOptions
      );
  };


  const getShiftCandidates = async (shiftId) => {
    const token = localStorage.getItem('token');

    const fetchOptions = {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }

    const result = fetchData(
      `${BACKEND_URL}/api/v1/shifts/${shiftId}/candidates`,
      fetchOptions
    );

    return result;
  };


  const postShift = async (stationCode, from, to) => {
    
    const token = localStorage.getItem('token');
    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
          stationCode: stationCode.trim().toUpperCase(),
          windowStart: from,
          windowEnd: to,
      }),
    };

    const result = await fetchData(
      BACKEND_URL + '/api/v1/shifts',
      fetchOptions,
    );
    return result;
  };


  const markTrain = async (shiftId, train) => {
    const token = localStorage.getItem("token");
    const fetchOptions = {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
          departureDate: train.departureDate,
          trainCode: train.trainCode,
          trainLine: train.trainLine,
      }),
    };

    const result = await fetchData(
      `${BACKEND_URL}/api/v1/shifts/${shiftId}/trains`,
      fetchOptions
    );
    return result;
  };


  const unmarkTrain = async (shiftId, train) => {
    const token = localStorage.getItem('token');

    const fetchOptions = {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    };

    const result = await fetchData(
      `${BACKEND_URL}/api/v1/shifts/${shiftId}/trains/${train.departureDate}/${train.trainCode}`,
      fetchOptions
    );
    return result;

  }





  return { getShifts, getShiftCandidates, postShift, markTrain, unmarkTrain }
}



//DEPRECATED
const useClosingList = (date) =>{
  const [trains, setTrains] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);


  useEffect(() => {
        let cancelled = false;
        setLoading(true);

        fetch(`${import.meta.env.VITE_BACKEND_URL}/api/closing-trains?date=${date}`)
            .then((res) => {
                if (!res.ok) throw new Error(`Server error ${res.status}`);
                return res.json();
            })
            .then((data) => {
                if (cancelled) return;
                setTrains(data);
                setError(null);
            })
            .catch((e) => !cancelled && setError(e.message))
            .finally(() => !cancelled && setLoading(false));

        return () => {
            cancelled = true;
        };
    }, [date]);

    return { trains, loading, error };

}

//DEPRECATED
function useClosingRange(from, to) {
    const [trains, setTrains] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);

        async function load() {
            try {
                const res = await fetch(
                    `${import.meta.env.VITE_BACKEND_URL}/api/closing-trains/range/status?from=${from}&to=${to}`
                );
                if (!res.ok) throw new Error(`Server error ${res.status}`);
                const data = await res.json();
                if (!cancelled) { setTrains(data); setError(null); }
            } catch (e) {
                if (!cancelled) setError(e.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        load();
        const id = setInterval(load, 60000);
        return () => { cancelled = true; clearInterval(id); };
    }, [from, to]);

    return { trains, loading, error };
}



/**
 * Custom hook for authentication-related API requests.
 * @returns {Object} Functions for interacting with the authentication related requests.
 *  - postLogin - Post login with inputs and returns token.
 */
const useAuthentication = () => {
  //Login
  const postLogin = async (inputs) => {
    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(inputs),
    };

    const result = await fetchData(
      BACKEND_URL + '/api/v1/auth/login',
      fetchOptions,
    );
    return result;
  }

  return {postLogin}
}


/**
 * Admin user management. The backend endpoints are not built yet:
 *   GET    /api/v1/admin/users        -> [{ id, username, email, role, stationCode }]
 *   POST   /api/v1/admin/users        body { username, email, password, role, stationCode }
 *   PUT    /api/v1/admin/users/{id}   same body, empty password = keep the old one
 *   DELETE /api/v1/admin/users/{id}
 */
const useAdminUsers = () => {
  const options = (method, body) => ({
    method,
    headers: {
      Authorization: `Bearer ${localStorage.getItem('token')}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const url = `${BACKEND_URL}/api/v1/admin/users`;

  const getUsers = () => fetchData(url, options('GET'));
  const createUser = (user) => fetchData(url, options('POST', user));
  const updateUser = (id, user) => fetchData(`${url}/${id}`, options('PUT', user));
  const deleteUser = (id) => fetchData(`${url}/${id}`, options('DELETE'));

  return { getUsers, createUser, updateUser, deleteUser };
};


const useUser = () => {
  const getUserByToken = async (token) => {
    const fetchOptions = {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer ' + token,
      },
    };

    const result = await fetchData(BACKEND_URL + '/api/v1/users/me', fetchOptions);
    return { user: result };
  };
  return { getUserByToken }
};


export {
  useLiveTrains,
  useStations,
  useWagons,
  useTrain,
  useComposition,
  useMandatoryCheckTrains,
  useShift,
  useClosingList,
  useClosingRange,
  useAuthentication,
  useUser,
  useAdminUsers
};