// Sun altitude and moon phase: the compact low-precision series used by SunCalc (Vladimir Agafonkin,
// BSD-2-Clause), after Montenbruck & Pfleger, as in vartit's moonPhase.js and the Android widget's
// Astro.kt. Good to a fraction of a degree: plenty for shading day and night on the clock.

const rad = Math.PI / 180, J1970 = 2440588, J2000 = 2451545, OBL = rad * 23.4397, SUN_DIST_KM = 149598000;
export const HORIZON = -0.833;
export const CIVIL = -6;

const toDays = (ms) => ms / 86400000 - 0.5 + J1970 - J2000;
const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(OBL) - Math.tan(b) * Math.sin(OBL), Math.cos(l));
const dec = (l, b) => Math.asin(Math.sin(b) * Math.cos(OBL) + Math.cos(b) * Math.sin(OBL) * Math.sin(l));
const sunCoords = (d) => {
    const M = rad * (357.5291 + 0.98560028 * d);
    const L = M + rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + rad * 102.9372 + Math.PI;
    return { ra: ra(L, 0), dec: dec(L, 0) };
};
const moonCoords = (d) => {
    const L = rad * (218.316 + 13.176396 * d), M = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.229350 * d);
    const l = L + rad * 6.289 * Math.sin(M), b = rad * 5.128 * Math.sin(F);
    return { ra: ra(l, b), dec: dec(l, b), dist: 385001 - 20905 * Math.cos(M) };
};

/** Sun's altitude in degrees at lat/lon at epoch ms. */
export const sunAltitude = (lat, lon, ms) => {
    const d = toDays(ms), s = sunCoords(d), phi = rad * lat;
    const H = rad * (280.16 + 360.9856235 * d) + rad * lon - s.ra;
    return Math.asin(Math.sin(phi) * Math.sin(s.dec) + Math.cos(phi) * Math.cos(s.dec) * Math.cos(H)) / rad;
};

/** 0 = day, 1 = night (below civil twilight), linear across the twilight. */
export const nightness = (alt) => (alt >= HORIZON ? 0 : alt <= CIVIL ? 1 : (HORIZON - alt) / (HORIZON - CIVIL));

export const moonPhase = (ms) => {
    const d = toDays(ms), s = sunCoords(d), m = moonCoords(d);
    const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
    const inc = Math.atan2(SUN_DIST_KM * Math.sin(phi), m.dist - SUN_DIST_KM * Math.cos(phi));
    const angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
    return { fraction: (1 + Math.cos(inc)) / 2, waxing: 0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / Math.PI < 0.5 };
};
