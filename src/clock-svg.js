// The 12-hour weather clock as SVG, for svg-render.js (Scriptable has no SVG of its own).
// Same design and numbers as the Android widget (fmi-weather-app android/ClockModel.kt +
// ClockRenderer.kt) and the approved preview (fmi-weather-app design/):
//  - each hour at its real clock position; the dial covers the first hour −30 min … +12 h
//  - outer ring: the hour's temperature (no °); inner ring: its weather symbol (drawn by the
//    caller as images, see `symbols` in the result: svg-render has no <image>)
//  - bars: change from the current temperature, graded from the "now" ring to the bar's end:
//    current temperature's colour → direction of change → the hour's colour (Scriptable has no
//    gradients, so a few concentric steps)
//  - night where the sun is below the horizon at this place (twilight 0…−6°), stars
//  - 12 o'clock: sun / sun under the horizon (polar night) / midnight sun / moon at its phase
//  - seam: narrow empty sector where +12 h meets now, with the end time
//  - wind (design/saakello-tuuli-preview.html, round 9): split arrow, shaft hidden under the centre
//    disc; head = where the 12-hour wind blows TO, tail = where it comes FROM, ending in a bubble with
//    the mean speed; vector-average direction, unsteady wind = fainter (colour mixed toward the disc
//    colour: svg-render fades elements one by one, not as a layer); under 2 m/s a calm ring
// svg-render understands: path (A arcs), circle, text (dy, anchor, weight, rotate transform),
// clip-path of convex shapes, fill-opacity. Text is centred with dy=".35em".

import { formatTemp, formatWeekday } from '@web/weather.js';
import { sunAltitude, nightness, moonPhase, HORIZON } from './astro.js';

const C = 150, R_FACE = 146, R_DAYMARK = 139, R_TEMP = 128, R_TEMP_12 = 119, R_SYM = 96, SYM_SIZE = 25;
const R_BASE = 62, REACH = 20, R_CENTER = 36, SEAM_HALF = 5.5, R_SEAM_TEXT = 114, BAR_HALF = 10, SUBARCS = 96;
const WIND_MIN = 2, R_WIND_HEAD = 61, R_BUBBLE = 64, R_CALM = 40;
/** The face is cropped to its rim (like the Android widget): viewBox radius 149.6. */
export const VIEWBOX = { x: 0.4, y: 0.4, size: 299.2 };

const TZ = 'Europe/Helsinki';
const hm = new Intl.DateTimeFormat('fi-FI', { timeZone: TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
const parts = (sec) => { const [h, m] = hm.format(new Date(sec * 1000)).split(/[.:]/).map(Number); return { h, m }; };
export const clockAngle = (sec) => { const { h, m } = parts(sec); return ((h % 12) + m / 60) * 30; };

const f1 = (n) => (Math.round(n * 10) / 10).toString();
const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
const wedge = (a0, a1, r0, r1) => {
    const [x0, y0] = pt(a0, r1), [x1, y1] = pt(a1, r1), [x2, y2] = pt(a1, r0), [x3, y3] = pt(a0, r0), big = a1 - a0 > 180 ? 1 : 0;
    return `M${f1(x0)} ${f1(y0)}A${r1} ${r1} 0 ${big} 1 ${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}A${r0} ${r0} 0 ${big} 0 ${f1(x3)} ${f1(y3)}Z`;
};
const plain = (t, d = 0) => formatTemp(t, d).replace('°', '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Colours: same values as the Android widget.
export const PALETTE = {
    light: { face: '#eef1f4', edge: '#d8dde3', night: '#333a4d', centre: '#ffffff', ink: '#13212e', muted: '#5b6b7a',
        seam: '#f7f9fb', seamText: '#4b5563', cold: '#1d5fb8', warm: '#c2410c', zero: '#13212e', bg: '#ffffff' },
    dark: { face: '#4a546b', edge: '#5c6680', night: '#191c26', centre: '#18222d', ink: '#e7edf3', muted: '#93a3b3',
        seam: '#2a3443', seamText: '#c9cdd4', cold: '#8ec0ff', warm: '#ffad6b', zero: '#e7edf3', bg: '#18222d' },
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, f) => { const A = hex(a), B = hex(b), t = Math.max(0, Math.min(1, f)); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
/** Absolute temperature (ClockModel.tempColor). */
export const tempColor = (t) => t <= -0.5 ? mix('#8db8f2', '#1f4fa3', (-t - 0.5) / 14) : t >= 0.5 ? mix('#f6c27a', '#d9480f', (t - 0.5) / 14) : '#aab4bf';
/** Direction of change (ClockModel.changeColor). */
export const changeColor = (d) => Math.abs(d) < 0.5 ? '#c3cbd4' : d > 0 ? mix('#f6a55a', '#d9480f', (d - 0.5) / 7.5) : mix('#6f9be0', '#1f4fa3', (-d - 0.5) / 7.5);
const tempClass = (t) => (t >= 0.5 ? 1 : t <= -0.5 ? -1 : 0);

/** Wind colour (ClockModel.windColor): ink under 8 m/s, teal 8–13, violet from 14. */
export const windColor = (ms, dark) => ms >= 14 ? (dark ? '#d8b4fe' : '#7e22ce') : ms >= 8 ? (dark ? '#5eead4' : '#0f766e') : (dark ? '#e7edf3' : '#13212e');

/**
 * 12-hour wind (ClockModel.windOf): vector average of the hourly winds for the direction, plain
 * average for the speed; null when fewer than 9 hours have wind. FMI winddirection = comes FROM.
 * @returns {{bearing: number, from: number, mean: number, steady: number, strength: number, calm: boolean, label: string}|null}
 */
export function windOf(rows) {
    const ok = rows.filter((r) => r.windspeedms != null && r.winddirection != null);
    if (ok.length < 9) return null;
    let u = 0, v = 0, sum = 0;
    for (const r of ok) { const b = (r.winddirection + 180) * Math.PI / 180; u += r.windspeedms * Math.sin(b); v += r.windspeedms * Math.cos(b); sum += r.windspeedms; }
    const mean = sum / ok.length, vec = Math.hypot(u, v) / ok.length, steady = mean > 0 ? vec / mean : 0;
    const bearing = ((Math.atan2(u, v) * 180 / Math.PI) + 360) % 360;
    return { bearing, from: (bearing + 180) % 360, mean, steady, strength: Math.max(0, Math.min(1, (steady - 0.3) / 0.6)), calm: mean < WIND_MIN, label: String(Math.round(mean)) };
}
const angleGap = (a, b) => { const d = Math.abs((((a - b) % 360) + 360) % 360); return Math.min(d, 360 - d); };

function windMarks(w, p, dark) {
    const ink = windColor(w.mean, dark);
    const line = (rot, r1, col, width) => `<path d="M${C} ${C - R_CENTER}L${C} ${C - r1}" transform="rotate(${f1(rot)} ${C} ${C})" stroke="${col}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`;
    if (w.calm) {
        return `<circle cx="${C}" cy="${C}" r="${R_CALM}" fill="none" stroke="${p.centre}" stroke-width="4.5"/>`
            + `<circle cx="${C}" cy="${C}" r="${R_CALM}" fill="none" stroke="${ink}" stroke-width="1.6"/>`;
    }
    const faded = mix(p.centre, ink, 0.5 + 0.5 * w.strength), bubbleInk = mix(p.centre, ink, Math.max(0.8, 0.5 + 0.5 * w.strength));
    const head = `M${C} ${C - R_WIND_HEAD}L${C + 9.5} ${C - 43}L${C - 9.5} ${C - 43}Z`;
    let s = line(w.bearing, 44, p.centre, 6.5)
        + `<path d="${head}" transform="rotate(${f1(w.bearing)} ${C} ${C})" fill="${p.centre}" stroke="${p.centre}" stroke-width="3.5" stroke-linejoin="round"/>`
        + line(w.bearing, 44, faded, 2.9)
        + `<path d="${head}" transform="rotate(${f1(w.bearing)} ${C} ${C})" fill="${faded}"/>`
        + line(w.from, 62, p.centre, 6.5) + line(w.from, 62, faded, 2.9);
    const [bx, by] = pt(w.from, R_BUBBLE), bw = w.label.length > 1 ? 32 : 24, bh = 24;
    s += `<rect x="${f1(bx - bw / 2)}" y="${f1(by - bh / 2)}" width="${bw}" height="${bh}" rx="${bh / 2}" fill="${p.centre}" stroke="${bubbleInk}" stroke-width="2"/>`
        + `<text x="${f1(bx)}" y="${f1(by + 0.5)}" dy=".35em" font-size="16" font-weight="700" text-anchor="middle" fill="${bubbleInk}">${esc(w.label)}</text>`;
    return s;
}

/**
 * The clock's 12 hours. The seam sits half an hour before the first one, so the first is the
 * latest hour whose seam (SEAM_HALF = 11 min wide each way) still ends at least 4 min before now:
 * the seam is always behind the now arrow, never after it. From hh:45 on that is the next hour,
 * before it the current one (FMI is asked for the current hour too, starttime -1h).
 * @param {object[]} forecast  FMI forecast steps, oldest first
 * @param {number} now         epoch seconds
 */
export function clockHours(forecast, now) {
    let i = -1;
    forecast.forEach((h, k) => { if (h.epochtime <= now + FIRST_HOUR_LEAD) i = k; });
    return (i < 0 ? forecast : forecast.slice(i)).slice(0, 12);
}

/** 30 min − 11 min (half the seam) − 4 min margin for the arrow. */
export const FIRST_HOUR_LEAD = 15 * 60;

/**
 * @param {object} o
 * @param {object[]} o.hours  the clock's 12 FMI forecast steps (clockHours)
 * @param {number} o.base     current temperature (the header's value; bars compare against it)
 * @param {number} o.now      epoch seconds
 * @param {number} o.lat
 * @param {number} o.lon
 * @param {boolean} o.dark
 * @param {number} [o.centreDecimals=1]  same precision as the header
 * @param {boolean} [o.offline=false]    FMI unreachable for 5 min or more: "?" in the centre, no wind
 * @returns {{svg: string, symbols: {code: number, white: boolean, x: number, y: number, size: number}[], seamText: string, mark: string, wind: object|null, seamR: number}|null}
 */
export function clockSvg({ hours, base, now, lat, lon, dark, centreDecimals = 1, offline = false }) {
    const rows = hours.slice(0, 12);
    if (rows.length < 12) return null;
    const p = dark ? PALETTE.dark : PALETTE.light;
    const a0 = clockAngle(rows[0].epochtime) - 15;
    const startMs = (rows[0].epochtime - 1800) * 1000;
    let s = `<circle cx="${C}" cy="${C}" r="${R_FACE}" fill="${p.face}" stroke="${p.edge}" stroke-width="2"/>`;

    // Night background: 96 sub-arcs, merged into runs.
    const night = [];
    for (let i = 0; i < SUBARCS; i++) night.push(nightness(sunAltitude(lat, lon, startMs + (i + 0.5) / SUBARCS * 12 * 3600e3)));
    const step = 360 / SUBARCS;
    for (let i = 0; i < SUBARCS;) {
        let j = i;
        const v = Math.round(night[i] * 20) / 20;
        while (j < SUBARCS && Math.round(night[j] * 20) / 20 === v) j++;
        if (v > 0.001) {
            if (j - i === SUBARCS) {
                s += `<circle cx="${C}" cy="${C}" r="${(R_CENTER + R_FACE) / 2}" fill="none" stroke="${p.night}" stroke-opacity="${v}" stroke-width="${R_FACE - R_CENTER}"/>`;
            } else {
                const mid = j - i > 48 ? i + Math.floor((j - i) / 2) : j;
                for (const [q0, q1] of mid === j ? [[i, j]] : [[i, mid], [mid, j]]) {
                    s += `<path d="${wedge(a0 + q0 * step, a0 + q1 * step + 0.15, R_CENTER, R_FACE)}" fill="${p.night}" fill-opacity="${v}"/>`;
                }
            }
        }
        i = j;
    }
    const nightAt = (deg) => night[Math.max(0, Math.min(SUBARCS - 1, Math.floor((((deg - a0) % 360) + 360) % 360 / step)))];

    rows.slice(0, 11).forEach((r, k) => {
        const a = clockAngle(r.epochtime) + 15;
        if (nightAt(a) > 0.7) { const [x, y] = pt(a, 132 - (k % 3) * 7); s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="1.3" fill="#ffffff" fill-opacity="0.75"/>`; }
    });

    // Bars: graded now → change → forecast, in 8 concentric steps.
    const temps = rows.map((r) => r.temperature ?? base);
    const span = Math.max(3, ...temps.map((t) => Math.abs(t - base)));
    rows.forEach((r, k) => {
        const t = temps[k], delta = t - base, a = clockAngle(r.epochtime);
        const d = Math.max(-1, Math.min(1, delta / span)) * REACH;
        if (Math.abs(d) <= 0.8) { s += `<path d="${wedge(a - BAR_HALF, a + BAR_HALF, R_BASE - 0.8, R_BASE + 0.8)}" fill="${changeColor(delta)}"/>`; return; }
        const from = tempColor(base), mid = changeColor(delta), to = tempColor(t);
        const N = 8;
        for (let q = 0; q < N; q++) {
            const u0 = q / N, u1 = (q + 1) / N, u = (u0 + u1) / 2;   // 0 at the "now" ring, 1 at the bar's end
            const col = u < 0.5 ? mix(from, mid, u / 0.5) : mix(mid, to, (u - 0.5) / 0.5);
            const r0 = R_BASE + d * u0, r1 = R_BASE + d * u1;
            s += `<path d="${wedge(a - BAR_HALF, a + BAR_HALF, Math.min(r0, r1) - 0.15, Math.max(r0, r1) + 0.15)}" fill="${col}"/>`;
        }
    });
    s += `<circle cx="${C}" cy="${C}" r="${R_BASE}" fill="none" stroke="${p.ink}" stroke-opacity="0.5" stroke-width="1.2"/>`;

    // Seam with the end time, written along the radius.
    const end = rows[11].epochtime + 1800, ep = parts(end);
    const seamText = `${formatWeekday(end)} ${ep.h}.${String(ep.m).padStart(2, '0')}`;
    // The wind's tail + bubble on the seam: the end time moves out a little and gets smaller.
    const wind = offline ? null : windOf(rows), tailOnSeam = !!wind && !wind.calm && angleGap(wind.from, a0) < 14;
    const seamR = tailOnSeam ? 118 : R_SEAM_TEXT;
    s += `<path d="${wedge(a0 - SEAM_HALF, a0 + SEAM_HALF, R_CENTER, R_FACE + 1)}" fill="${p.seam}"/>`;
    {
        const norm = ((a0 % 360) + 360) % 360, [x, y] = pt(a0, seamR);
        s += `<text x="${f1(x)}" y="${f1(y)}" dy=".35em" transform="rotate(${f1(norm > 180 ? a0 + 90 : a0 - 90)} ${f1(x)} ${f1(y)})" font-size="${tailOnSeam ? 12 : 13}" font-weight="700" text-anchor="middle" fill="${p.seamText}">${esc(seamText)}</text>`;
    }

    // Outer ring: temperatures; symbols are returned for the caller to draw.
    const symbols = [];
    rows.forEach((r, k) => {
        const a = clockAngle(r.epochtime), n = nightAt(a) > 0.5, t = temps[k];
        const { h, m } = parts(r.epochtime);
        const atTwelve = h % 12 === 0 && m === 0;
        const label = plain(t);
        const [tx, ty] = pt(a, atTwelve ? R_TEMP_12 : R_TEMP);
        const ink = n ? (tempClass(t) < 0 ? '#a9ccff' : tempClass(t) > 0 ? '#ffc58a' : '#ffffff')
            : (tempClass(t) < 0 ? p.cold : tempClass(t) > 0 ? p.warm : p.zero);
        s += `<text x="${f1(tx)}" y="${f1(ty)}" dy=".35em" font-size="${label.length >= 3 ? 18 : 20}" font-weight="700" text-anchor="middle" fill="${ink}">${esc(label)}</text>`;
        if (r.smartsymbol != null) {
            const [sx, sy] = pt(a, R_SYM);
            symbols.push({ code: Math.round(r.smartsymbol), white: n || dark, x: sx, y: sy, size: SYM_SIZE });
        }
    });

    // Sun or moon at 12 o'clock (noon or midnight ahead; the opposite one once it has passed).
    let twelve = rows.find((r) => { const { h, m } = parts(r.epochtime); return h % 12 === 0 && m === 0; }) || rows[0];
    let twelveT = twelve.epochtime;
    if (twelve === rows[0] && now >= twelve.epochtime) twelveT += 12 * 3600;   // only once it has passed
    const th = parts(twelveT).h, alt = sunAltitude(lat, lon, twelveT * 1000);
    const nowA = ((clockAngle(now) + 180) % 360) - 180;
    const markA = Math.abs(nowA) < 12 ? (nowA >= 0 ? nowA - 13 : nowA + 13) : 0;
    const [mx, my] = pt(markA, R_DAYMARK);
    const SUN = '#f5b301';
    let mark;
    const weekday = (dx) => `<text x="${f1(mx + dx)}" y="${f1(my)}" dy=".35em" font-size="10" font-weight="700" fill="${nightAt(markA) > 0.5 ? '#e7edf3' : p.ink}" fill-opacity="0.9">${esc(formatWeekday(twelveT))}</text>`;
    if (th === 0 && alt > HORIZON) {
        mark = 'midnight-sun';
        s += `<clipPath id="ms"><rect x="${f1(mx - 10)}" y="${f1(my - 10)}" width="20" height="12"/></clipPath>`
            + `<circle cx="${f1(mx)}" cy="${f1(my - 0.2)}" r="4.5" fill="${SUN}" clip-path="url(#ms)"/>`
            + `<path d="M${f1(mx - 6.5)} ${f1(my - 4.5)}L${f1(mx - 8.5)} ${f1(my - 6.5)}M${f1(mx)} ${f1(my - 7)}L${f1(mx)} ${f1(my - 9.5)}M${f1(mx + 6.5)} ${f1(my - 4.5)}L${f1(mx + 8.5)} ${f1(my - 6.5)}M${f1(mx - 8)} ${f1(my + 2)}L${f1(mx + 8)} ${f1(my + 2)}" stroke="${SUN}" stroke-width="1.6" stroke-linecap="round"/>`
            + weekday(11);
    } else if (th === 12 && alt > HORIZON) {
        mark = 'sun';
        let rays = '';
        for (let k = 0; k < 8; k++) {
            const a = k * Math.PI / 4;
            rays += `M${f1(mx + 5.8 * Math.cos(a))} ${f1(my + 5.8 * Math.sin(a))}L${f1(mx + 8.8 * Math.cos(a))} ${f1(my + 8.8 * Math.sin(a))}`;
        }
        s += `<circle cx="${f1(mx)}" cy="${f1(my)}" r="3.8" fill="${SUN}"/><path d="${rays}" stroke="${SUN}" stroke-width="1.8" stroke-linecap="round"/>`;
    } else if (th === 12) {
        mark = 'sun-below-horizon';
        s += `<clipPath id="hz"><rect x="${f1(mx - 10)}" y="${f1(my - 8)}" width="20" height="10"/></clipPath>`
            + `<circle cx="${f1(mx)}" cy="${f1(my + 2)}" r="4.5" fill="${SUN}" clip-path="url(#hz)"/>`
            + `<path d="M${f1(mx - 8)} ${f1(my + 2)}L${f1(mx + 8)} ${f1(my + 2)}" stroke="${SUN}" stroke-width="1.6" stroke-linecap="round"/>`;
    } else {
        mark = 'moon';
        const { fraction, waxing } = moonPhase(twelveT * 1000);
        const R = 6, a = R * (1 - 2 * fraction), tilt = waxing ? -18 : 18, limb = waxing ? 1 : 0, term = waxing ? (a >= 0 ? 0 : 1) : (a >= 0 ? 1 : 0);
        const lit = fraction >= 0.96 ? `<circle r="${R}" fill="#f1f3f6"/>` : fraction <= 0.04 ? ''
            : `<path d="M0 ${-R}A${R} ${R} 0 0 ${limb} 0 ${R}A${f1(Math.abs(a))} ${R} 0 0 ${term} 0 ${-R}Z" fill="#f1f3f6"/>`;
        s += `<g transform="translate(${f1(mx)} ${f1(my)}) rotate(${tilt})"><circle r="${R}" fill="#5d6680" stroke="#f1f3f6" stroke-opacity="0.5" stroke-width="0.8"/>${lit}</g>` + weekday(10);
    }

    // Wind under the centre disc (the disc hides the shaft), then the centre: the current temperature.
    if (wind) s += windMarks(wind, p, dark);
    s += `<circle cx="${C}" cy="${C}" r="${R_CENTER}" fill="${p.centre}"/>`;
    s += `<text x="${C}" y="${C - 3}" dy=".35em" font-size="19" font-weight="700" text-anchor="middle" fill="${p.ink}">${offline ? '?' : esc(plain(base, centreDecimals))}</text>`;
    s += `<text x="${C}" y="${C + 15}" dy=".35em" font-size="10" text-anchor="middle" fill="${p.muted}">nyt</text>`;
    const an = clockAngle(now), [px, py] = pt(an, 137), [lx, ly] = pt(an - 4.2, 148.5), [rx, ry] = pt(an + 4.2, 148.5);
    s += `<path d="M${f1(px)} ${f1(py)}L${f1(lx)} ${f1(ly)}L${f1(rx)} ${f1(ry)}Z" fill="${p.ink}" stroke="${p.bg}" stroke-width="2" stroke-linejoin="round"/>`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.size} ${VIEWBOX.size}">${s}</svg>`;
    return { svg, symbols, seamText, mark, wind, seamR };
}
