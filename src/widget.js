// Sääkortit for iPhone (Scriptable): one place per widget, shown as the 12-hour weather clock.
// The place comes from the widget's Parameter field (e.g. "Joensuu", "Levi,Kittilä"); empty = the
// default place (Lehmo, Kontiolahti); "sijainti" = the phone's location. Layouts per size:
//   small:  the clock only
//   medium: clock on the left; place, temperature, details and 3 days on the right
//   large:  header (place, symbol, temperature, details), the clock, and 4 days under it
// The whole widget is one DrawContext image: the clock through svg-render.js, text with Scriptable's
// own text drawing, weather symbols as PNGs (downloaded once from this repo and cached).
/* global config, args, Script, ListWidget, DrawContext, Path, Point, Size, Rect, Color, Font, Request, FileManager, Device, Location, VERSION */

import { latestObservation, currentForecast, dailySummary, formatTemp, formatNumber, compass, formatHM, formatWeekday, formatDayMonth } from '@web/weather.js';
import { renderSvg } from './svg-render.js';
import { clockSvg, clockHours, VIEWBOX } from './clock-svg.js';
import * as fmi from './fmi.js';

const ICON_BASE = 'https://raw.githubusercontent.com/19115953/saakortit-iphone/main/icons';
const SITE = 'https://saa.vartit.fi';
export const DEFAULT_PLACE = 'Lehmo,Kontiolahti';
const LOCATION_WORDS = new Set(['sijainti', 'oma sijainti', 'location']);
const ARROWS = ['↓', '↙', '←', '↖', '↑', '↗', '→', '↘'];   // where the wind blows TO
const sector = (deg) => Math.round((((deg % 360) + 360) % 360) / 45) % 8;

// ---------------------------------------------------------------- sizes ----

// Widget sizes in points by screen size (iOS doesn't tell a widget its size); same table as vartit-iphone.
const SIZES = {
    '440x956': { small: [170, 170], medium: [364, 170], large: [364, 382] },
    '430x932': { small: [170, 170], medium: [364, 170], large: [364, 382] },
    '428x926': { small: [170, 170], medium: [364, 170], large: [364, 382] },
    '414x896': { small: [169, 169], medium: [360, 169], large: [360, 379] },
    '414x736': { small: [159, 159], medium: [348, 157], large: [348, 357] },
    '402x874': { small: [162, 162], medium: [345, 162], large: [345, 363] },
    '393x852': { small: [158, 158], medium: [338, 158], large: [338, 354] },
    '390x844': { small: [158, 158], medium: [338, 158], large: [338, 354] },
    '375x812': { small: [155, 155], medium: [329, 155], large: [329, 345] },
    '375x667': { small: [148, 148], medium: [321, 148], large: [321, 324] },
    '360x780': { small: [155, 155], medium: [329, 155], large: [329, 345] },
    '320x568': { small: [141, 141], medium: [292, 141], large: [292, 311] },
};

export const widgetSize = (family, screen) => {
    const w = Math.round(Math.min(screen.width, screen.height));
    const h = Math.round(Math.max(screen.width, screen.height));
    let entry = SIZES[`${w}x${h}`];
    if (!entry) {
        const k = w / 390;
        entry = Object.fromEntries(Object.entries(SIZES['390x844']).map(([f, [a, b]]) => [f, [Math.round(a * k), Math.round(b * k)]]));
    }
    const [width, height] = entry[family] ?? entry.large;
    return { width, height };
};

// --------------------------------------------------------------- colours ----

const THEME = {
    light: { bg: '#ffffff', text: '#13212e', muted: '#5b6b7a', line: '#dde5ec', cold: '#1d5fb8', warm: '#c2410c' },
    dark: { bg: '#18222d', text: '#e7edf3', muted: '#93a3b3', line: '#2a3846', cold: '#8ec0ff', warm: '#ffad6b' },
};
const tempInk = (t, th) => (t == null ? th.text : t >= 0.5 ? th.warm : t <= -0.5 ? th.cold : th.text);

// ---------------------------------------------------------------- icons ----

/** SmartSymbol PNG (light set, or white outlines for dark backgrounds), cached on the phone. */
export async function loadIcon(code, white) {
    const name = `${white ? 'white' : 'light'}/${Math.round(code)}.png`;
    const f = FileManager.local();
    const path = f.joinPath(f.cacheDirectory(), `saakortit-icon-${name.replace('/', '-')}`);
    if (f.fileExists(path)) return f.readImage(path);
    try {
        const req = new Request(`${ICON_BASE}/${name}`);
        req.timeoutInterval = 15;
        const img = await req.loadImage();
        if (req.response?.statusCode === 200) f.writeImage(path, img);
        return img;
    } catch (e) {
        console.error(`saakortit: icon ${name}: ${e}`);
        return null;
    }
}

// ---------------------------------------------------------------- model ----

/** Everything the widget shows, from the FMI answers (pure; tested). */
export function widgetModel({ place, forecast, observations, nowSec, offline = false, offlineSince = 0 }) {
    const step = currentForecast(forecast, nowSec);
    // offline = FMI unreachable for 5 min or more: no current temperature, feels-like or wind
    // (they'd be old); the clock's bars compare against the forecast for now instead.
    const obs = offline ? null : latestObservation(observations, nowSec);
    const fromObs = obs?.temperature != null;
    const temp = obs?.temperature ?? step?.temperature;
    const ws = offline ? null : obs?.windSpeed ?? step?.windspeedms;
    const wd = obs?.windSpeed != null ? obs.windDirection : step?.winddirection;
    const gust = obs?.windSpeed != null ? obs.windGust : step?.hourlymaximumgust;
    const details = [
        !offline && step?.feelslike != null ? `tuntuu ${formatTemp(step.feelslike)}` : '',
        ws != null ? `${wd != null ? ARROWS[sector(wd)] + ' ' : ''}${formatNumber(ws)} m/s${wd != null ? ' ' + compass(wd) : ''}${gust != null && gust >= ws + 2 ? `, puuskat ${formatNumber(gust)}` : ''}` : '',
        // Snow depth: nearest station measuring it, only when there is snow (weather.js).
        obs?.snowDepth ? `lumi ${obs.snowDepth} cm` : '',
    ].filter(Boolean).join('  ');
    return {
        name: place.name,
        region: place.region && place.region !== place.name && place.region !== 'Suomi' ? place.region : '',
        lat: place.lat,
        lon: place.lon,
        temp,
        offline,
        decimals: fromObs ? 1 : 0,
        symbol: step?.smartsymbol,
        description: step?.smartsymboltext ?? '',
        snow: obs?.snowDepth ?? null,
        details,
        source: offline ? `Ei yhteyttä klo ${formatHM(Math.floor(offlineSince / 1000))} alkaen` : fromObs ? `Havainto ${formatHM(obs.time)} · ${obs.station}` : 'Ennuste',
        hours: clockHours(forecast, nowSec),
        days: dailySummary(forecast, nowSec, 6).filter((d) => !d.isToday),
    };
}

// --------------------------------------------------------------- layout ----

const PAD = 12;

/** Where each part goes, in points. */
export function layoutFor(family, { width, height }) {
    if (family === 'small') {
        const s = Math.min(width, height) - 6;
        return { clock: { x: (width - s) / 2, y: (height - s) / 2, size: s } };
    }
    if (family === 'medium') {
        const s = height - 8;
        const x = s + 10;
        return {
            clock: { x: 4, y: 4, size: s },
            header: { x, y: PAD - 2, width: width - x - PAD, compact: true },
            days: { x, y: height - PAD - 44, width: width - x - PAD, count: 3, height: 44, short: true },
        };
    }
    const headerH = 64, daysH = 50, footH = 12;
    const s = Math.min(width - 4, height - headerH - daysH - footH - PAD);
    return {
        header: { x: PAD, y: PAD - 2, width: width - 2 * PAD },
        clock: { x: (width - s) / 2, y: headerH, size: s },
        days: { x: PAD, y: headerH + s + 2, width: width - 2 * PAD, count: 4, height: daysH },
        footer: { y: height - footH - 4 },
    };
}

// -------------------------------------------------------------- drawing ----

const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
const toColor = (c) => new Color(`#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`, c.a);

/** svg-render backend on a Scriptable DrawContext (as in vartit-iphone). */
const backendFor = (ctx) => ({
    fill(rings, color) {
        const path = new Path();
        for (const ring of rings) {
            path.move(new Point(ring[0][0], ring[0][1]));
            for (let i = 1; i < ring.length; i++) path.addLine(new Point(ring[i][0], ring[i][1]));
            path.closeSubpath();
        }
        ctx.addPath(path);
        ctx.setFillColor(toColor(color));
        ctx.fillPath();
    },
    stroke(lines, width, color) {
        const path = new Path();
        for (const l of lines) {
            path.move(new Point(l.pts[0][0], l.pts[0][1]));
            for (let i = 1; i < l.pts.length; i++) path.addLine(new Point(l.pts[i][0], l.pts[i][1]));
            if (l.closed) path.closeSubpath();
        }
        ctx.addPath(path);
        ctx.setStrokeColor(toColor(color));
        ctx.setLineWidth(width);
        ctx.strokePath();
    },
});

function text(ctx, str, x, y, w, h, { size = 13, bold = false, color, align = 'left' }) {
    ctx.setFont(bold ? Font.boldSystemFont(size) : Font.systemFont(size));
    ctx.setTextColor(new Color(color));
    if (align === 'right') ctx.setTextAlignedRight(); else if (align === 'center') ctx.setTextAlignedCenter(); else ctx.setTextAlignedLeft();
    ctx.drawTextInRect(str, new Rect(x, y, w, h));
}

/** Draws the widget image. `icons(code, white)` returns a loaded Image or null. */
export async function drawWidget(m, family, size, { dark, nowSec, scale = 3, icons }) {
    const th = dark ? THEME.dark : THEME.light;
    const ctx = new DrawContext();
    ctx.size = new Size(size.width, size.height);
    ctx.opaque = false;
    ctx.respectScreenScale = true;
    const L = layoutFor(family, size);

    // Clock.
    const clock = clockSvg({ hours: m.hours, base: m.temp ?? m.hours[0]?.temperature ?? 0, now: nowSec, lat: m.lat, lon: m.lon, dark, centreDecimals: m.decimals, offline: m.offline });
    if (clock) {
        const r = L.clock;
        renderSvg(clock.svg, backendFor(ctx), { x: r.x, y: r.y, width: r.size, height: r.size }, { tolerance: 0.3 / scale });
        const k = r.size / VIEWBOX.size;
        for (const s of clock.symbols) {
            const img = await icons(s.code, s.white);
            const d = s.size * k;
            if (img) ctx.drawImageInRect(img, new Rect(r.x + (s.x - VIEWBOX.x) * k - d / 2, r.y + (s.y - VIEWBOX.y) * k - d / 2, d, d));
        }
    }

    // Header: place, symbol + temperature, details.
    if (L.header) {
        const h = L.header;
        const tempStr = m.offline ? '?' : formatTemp(m.temp, m.decimals);
        if (h.compact) {
            text(ctx, m.name, h.x, h.y, h.width, 22, { size: 17, bold: true, color: th.text });
            const img = m.symbol != null ? await icons(m.symbol, dark) : null;
            if (img) ctx.drawImageInRect(img, new Rect(h.x - 4, h.y + 22, 40, 40));
            text(ctx, tempStr, h.x + 38, h.y + 24, h.width - 38, 36, { size: 30, bold: true, color: th.text });
            // Compact header (medium): no room for the details, but snow depth fits after the description.
            text(ctx, m.snow ? `${m.description} · lumi ${m.snow} cm` : m.description, h.x, h.y + 62, h.width, 16, { size: 12, color: th.muted });
        } else {
            text(ctx, m.name, h.x, h.y + 6, h.width * 0.55, 24, { size: 19, bold: true, color: th.text });
            text(ctx, tempStr, h.x, h.y, h.width, 38, { size: 32, bold: true, color: th.text, align: 'right' });
            const img = m.symbol != null ? await icons(m.symbol, dark) : null;
            const tw = tempStr.length * 18 + 12;   // ≈ width of the temperature at 32 pt bold, plus a gap
            if (img) ctx.drawImageInRect(img, new Rect(h.x + h.width - tw - 40, h.y + 1, 38, 38));
            // One line (~55 characters at 12 pt): when wind, gusts and snow make it longer, the
            // description goes first (the symbol shows the weather), so the values stay whole.
            const line = `${m.description}   ${m.details}`;
            text(ctx, line.length > 52 && m.details ? m.details : line, h.x, h.y + 38, h.width, 16, { size: 12, color: th.muted });
        }
    }

    // Next days: name, symbol, highest temperature.
    if (L.days) {
        const d = L.days;
        const days = m.days.slice(0, d.count);
        const cw = d.width / Math.max(1, d.count);
        ctx.setFillColor(new Color(th.line));
        ctx.fillRect(new Rect(d.x, d.y, d.width, 0.7));
        for (const [i, day] of days.entries()) {
            const x = d.x + i * cw;
            const wd = formatWeekday(day.epochtime).replace(/^./, (c) => c.toUpperCase());
            const label = d.short ? wd : `${wd} ${formatDayMonth(day.epochtime)}`;   // medium: narrow columns, weekday only
            text(ctx, label, x, d.y + 3, cw, 15, { size: 11.5, bold: true, color: th.text, align: 'center' });
            const img = day.symbol != null ? await icons(day.symbol, dark) : null;
            if (img) ctx.drawImageInRect(img, new Rect(x + cw / 2 - 30, d.y + 18, 28, 28));
            text(ctx, formatTemp(day.max), x + cw / 2, d.y + 21, cw / 2, 22, { size: 16, bold: true, color: tempInk(day.max, th) });
        }
    }

    // Credit.
    if (L.footer) {
        text(ctx, 'Ilmatieteen laitos · CC BY 4.0', 0, L.footer.y, size.width - PAD, 12, { size: 9, color: th.muted, align: 'right' });
    }
    return ctx.getImage();
}

// ----------------------------------------------------------------- main ----

/** Place from the widget parameter; empty = DEFAULT_PLACE; "sijainti" = the phone's location (~1 km). */
async function resolvePlace(parameter, nowMs) {
    const p = (parameter ?? '').trim();
    if (!p) return fmi.findPlace(DEFAULT_PLACE, nowMs);
    if (!LOCATION_WORDS.has(p.toLowerCase())) return fmi.findPlace(p, nowMs);
    try {
        Location.setAccuracyToKilometer();
        const loc = await Location.current();
        return fmi.placeName(Math.round(loc.latitude * 100) / 100, Math.round(loc.longitude * 100) / 100, nowMs);
    } catch (e) {
        console.error(`saakortit: location: ${e}`);
        return fmi.findPlace(DEFAULT_PLACE, nowMs);
    }
}

function message(widget, title, sub, dark) {
    const th = dark ? THEME.dark : THEME.light;
    widget.addSpacer();
    const t = widget.addText(title);
    t.font = Font.boldSystemFont(15);
    t.textColor = new Color(th.text);
    t.centerAlignText();
    if (sub) {
        const s = widget.addText(sub);
        s.font = Font.systemFont(12);
        s.textColor = new Color(th.muted);
        s.centerAlignText();
    }
    widget.addSpacer();
}

export async function main() {
    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const family = config.widgetFamily ?? 'large';
    const dark = Device.isUsingDarkAppearance();
    const widget = new ListWidget();
    widget.backgroundColor = new Color(dark ? THEME.dark.bg : THEME.light.bg);
    widget.setPadding(0, 0, 0, 0);
    widget.refreshAfterDate = new Date(nowMs + 15 * 60000);   // iOS decides; typically 15–30 min

    try {
        const place = await resolvePlace(args.widgetParameter, nowMs);
        if (!place) {
            message(widget, `Paikkaa ”${(args.widgetParameter ?? '').trim()}” ei löytynyt`, 'Muuta widgetin Parameter-kenttää.', dark);
        } else {
            widget.url = `${SITE}/?w=@${place.lat.toFixed(2)},${place.lon.toFixed(2)}:hourly-p`;
            const [fc, obs] = await Promise.all([fmi.forecast(place.lat, place.lon, nowMs), fmi.observations(place.lat, place.lon, nowMs).catch(() => ({ value: [] }))]);
            const offline = fmi.isOffline(nowMs);
            const m = widgetModel({ place, forecast: fc.value, observations: obs.value, nowSec, offline, offlineSince: fmi.offlineSince() });
            // Unreachable: ask iOS to run again sooner, so "?" shows (and goes) without a long wait.
            if (fmi.offlineSince()) widget.refreshAfterDate = new Date(nowMs + 5 * 60000);
            const size = widgetSize(family, Device.screenSize());
            const image = await drawWidget(m, family, size, { dark, nowSec, scale: Device.screenScale(), icons: loadIcon });
            const img = widget.addImage(image);
            img.imageSize = new Size(size.width, size.height);
            img.centerAlignImage();
        }
    } catch (e) {
        console.error(`saakortit: ${e}`);
        message(widget, 'Säätietoja ei saatu', 'Yritetään pian uudelleen', dark);
        widget.refreshAfterDate = new Date(nowMs + 10 * 60000);
    }

    if (config.runsInWidget) Script.setWidget(widget);
    else if (family === 'small') await widget.presentSmall();
    else if (family === 'medium') await widget.presentMedium();
    else await widget.presentLarge();
    Script.complete();
}
