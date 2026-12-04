// FMI open data timeseries API (https://opendata.fmi.fi/timeseries): JSON, no key. Data © Ilmatieteen
// laitos, CC BY 4.0. Same queries as the web app (public/js/fmi.js) and the Android widget (Fmi.kt),
// through Scriptable's Request, with a small file cache so a widget that can't reach FMI still shows
// its last data.
/* global Request, FileManager, VERSION */

const BASE = 'https://opendata.fmi.fi/timeseries';
const FORECAST_PARAMS = 'epochtime,temperature,feelslike,smartsymbol,smartsymboltext,windspeedms,winddirection,hourlymaximumgust,precipitation1h,pop';
const OBS_PARAMS = 'fmisid,stationname,distance,epochtime,t2m,ws_10min,wd_10min,wg_10min,r_1h';
export const FORECAST_TTL_MS = 30 * 60 * 1000;
export const OBS_TTL_MS = 10 * 60 * 1000;
export const PLACE_TTL_MS = 7 * 24 * 3600 * 1000;

export const ll = (lat, lon) => `${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`;

const query = (params) => Object.entries({ format: 'json', lang: 'fi', ...params })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

class FmiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

async function getJson(params) {
    const req = new Request(`${BASE}?${query(params)}`);
    req.timeoutInterval = 15;
    req.headers = { 'User-Agent': `saakortit-iphone/${VERSION} (claude_koodari@pm.me)` };
    const body = await req.loadString();
    const status = req.response?.statusCode ?? 0;
    if (status < 200 || status > 299) throw new FmiError(status, body.trim().slice(0, 200) || `FMI HTTP ${status}`);
    return JSON.parse(body);
}

// ---------------------------------------------------------------- cache ----

const fm = () => FileManager.local();
const cachePath = (key) => fm().joinPath(fm().cacheDirectory(), `saakortit-${key.replace(/[^\w.,-]/g, '_')}.json`);

/** Cached JSON younger than ttl, else fetch; on failure the stale copy (or throw if none). */
export async function cached(key, ttlMs, nowMs, load) {
    const path = cachePath(key);
    const f = fm();
    const have = f.fileExists(path);
    if (have && nowMs - f.modificationDate(path).getTime() < ttlMs) return { value: JSON.parse(f.readString(path)), stale: false };
    try {
        const value = await load();
        f.writeString(path, JSON.stringify(value));
        return { value, stale: false };
    } catch (e) {
        console.error(`saakortit: ${key}: ${e}`);
        if (have) return { value: JSON.parse(f.readString(path)), stale: true };
        throw e;
    }
}

// ---------------------------------------------------------------- calls ----

export const forecast = (lat, lon, nowMs) => cached(`fc-${ll(lat, lon)}`, FORECAST_TTL_MS, nowMs, () =>
    getJson({ latlon: ll(lat, lon), param: FORECAST_PARAMS, timestep: '60', starttime: '-1h', endtime: 'data', precision: 'double' }));

/** Observations near the point; [] when no station is near (FMI answers 400 then). */
export const observations = (lat, lon, nowMs) => cached(`obs-${ll(lat, lon)}`, OBS_TTL_MS, nowMs, async () => {
    try {
        return await getJson({ producer: 'opendata', latlon: ll(lat, lon), param: OBS_PARAMS, precision: 'double',
            numberofstations: '6', maxdistance: '50000', starttime: '-90m', timestep: '10' });
    } catch (e) {
        if (e.status === 400) return [];
        throw e;
    }
});

/** FMI's own geocoder: "Kilpisjärvi", "Levi,Kittilä". null if unknown. */
export const findPlace = (name, nowMs) => cached(`place-${name.toLowerCase()}`, PLACE_TTL_MS, nowMs, async () => {
    try {
        const rows = await getJson({ place: name.trim(), param: 'name,region,lat,lon', timesteps: '1' });
        return rows[0] ?? null;
    } catch (e) {
        if (e.status === 400) return null;
        throw e;
    }
}).then((r) => r.value);

/** Coordinates → nearest named place (for "current location"). */
export const placeName = (lat, lon, nowMs) => cached(`name-${ll(lat, lon)}`, PLACE_TTL_MS, nowMs, async () => {
    const rows = await getJson({ latlon: ll(lat, lon), param: 'name,region', timesteps: '1' });
    return { name: rows[0]?.name ?? ll(lat, lon), region: rows[0]?.region ?? '', lat, lon };
}).then((r) => r.value);
