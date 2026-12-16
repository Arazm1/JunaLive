# JunaLive

Live train departures and arrivals for Finnish stations. Shows platform, delays, cancellations, train number (runkolinja) and wagon numbers at a glance.

**Try it live:** [junalive.pages.dev](https://junalive.pages.dev).


![Station view](docs/img/v2/station_tikkurila.png)

## Features

- Search for any station by name or short code (e.g. `Helsinki`, `HKI`).
- Departures and arrivals view.
- Live delays and cancellations, refreshed every 30 seconds.
- Train number (runkolinja) and wagon numbers per train.
- Colored line badges for commuter trains (purple for HSL lines, green for VR commuter lines).
- Live train map of the Helsinki region rail network.


## Train map

The `/map` view shows every train in the Helsinki region on a schematic track map, updated live.

![Train map](docs/img/v2/train_mapv3.png)

- Schematic map with Helsinki's platforms, Pasila, the Ring Rail line (Kehärata) and the main lines out to Kerava, Riihimäki and Lahti.
- Train updates are pushed live from Digitraffic over MQTT, so the page doesn't have to keep polling.
- Positions come from the trains' GPS. When GPS is missing or out of date, they're estimated from the timetable.
- Tap a station to open its departures and arrivals.
- Pan and zoom with a mouse, touch or the on-screen buttons.


## Tech stack

- React
- Tailwind CSS
- React Router
- Data: [Digitraffic](https://www.digitraffic.fi/en/railway-traffic/) (Fintraffic open rail API)


## Project structure

```
client/src/
  api/
    digitraffic.js    # fetch helpers and station lookup
    mapTrains.js      # API response -> UI model, wagon number parsing   
  hooks/
    apiHooks.js       # useStations, useLiveTrains, useWagons
  map/
    networkLayout.js    # station and track layout of the schematic map
    trainPositions.js   # places trains on the map from GPS or timetable
    useLiveMapTrains.js # live trains over Digitraffic MQTT
    usePanZoom.js       # pan and zoom
  utils/
    fetchData.js
    trainColors.js    # HSL / VR line badge colors
  views/
    Home.jsx
    Station.jsx
     TrainMap.jsx
```