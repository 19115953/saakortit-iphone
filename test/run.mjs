// Tests for the Scriptable widget, run in Node:
//  1. dist/saakortit.js end to end under a mocked Scriptable: every size in light and dark renders
//     an image; place from the parameter, the phone's location when empty; unknown place and
//     offline messages; FMI answers cached (no re-download within the TTL), stale cache used offline.
//  2. The clock alone (src/clock-svg.js) on simulated extremes: 12 hours, seam text, sun/moon marks
//     (polar night, midnight sun, noon passing), and svg-render vs librsvg (same SVG, per-pixel).
// PNGs of every render go to test/out/ for looking at.
//
//   npm run build && npm test

import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import sharp from 'sharp';
import { buildOptions } from '../build.mjs';
import { createScriptable } from './scriptable-mock.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'out');
mkdirSync(outDir, { recursive: true });
const fixture = (f) => JSON.parse(readFileSync(join(here, 'fixtures', f), 'utf8'));
const fixtures = {
    forecast: fixture('forecast-tampere.json'),
    observations: fixture('obs-tampere.json'),
    places: { tampere: [{ name: 'Tampere', region: 'Suomi', lat: 61.49911, lon: 23.78712 }], 'lehmo,kontiolahti': [{ name: 'Lehmo', region: 'Kontiolahti', lat: 62.66667, lon: 29.8 }] },
};
const code = readFileSync(join(here, '../dist/saakortit.js'), 'utf8').replace(/^\/\/.*\n/gm, '');
const iconsDir = join(here, '../icons');
// The fixtures: forecast from 2026-11-28 16:00, observations until ~15:40 (Helsinki time).
const nowIso = new Date((fixtures.forecast[0].epochtime - 900) * 1000).toISOString();

const png = async (svg, name, background) => {
    let img = sharp(Buffer.from(svg));
    if (background) img = img.flatten({ background });
    await img.png().toFile(join(outDir, `${name}.png`));
};

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };

// ------------------------------------------------------------ end to end ----

for (const family of ['small', 'medium', 'large']) {
    for (const dark of [false, true]) {
        await test(`${family} ${dark ? 'dark' : 'light'} widget renders`, async () => {
            const sc = createScriptable({ fixtures, iconsDir, family, nowIso, parameter: 'Tampere', dark });
            const out = await sc.run(code);
            assert.ok(out.completed);
            const item = out.widget.items.find((i) => i.type === 'image');
            assert.ok(item, `no image: ${JSON.stringify(out.widget.items)} ${out.logs.join(' | ')}`);
            assert.match(item.image.svg, /<image href="data:image\/png;base64,/);   // symbols drawn
            if (family !== 'small') assert.ok(out.texts.includes('Tampere'));
            if (family === 'large') assert.ok(out.texts.some((t) => /^\p{Lu}\p{Ll} \d+\.\d+\.$/u.test(t)), 'day strip labels');
            assert.match(out.widget.url, /^https:\/\/saa\.vartit\.fi\/\?w=@61\.50,23\.79:hourly-p$/);
            await png(item.image.svg, `widget-${family}-${dark ? 'dark' : 'light'}`, dark ? '#18222d' : '#ffffff');
        });
    }
}

await test('empty parameter shows the default place (Lehmo, Kontiolahti)', async () => {
    const sc = createScriptable({ fixtures, iconsDir, family: 'large', nowIso, parameter: '' });
    const out = await sc.run(code);
    assert.ok(!out.located);
    assert.ok(out.requests.some((u) => u.includes('place=Lehmo%2CKontiolahti')));
    assert.ok(out.texts.includes('Lehmo'));
});

await test('"sijainti" uses the phone location', async () => {
    const sc = createScriptable({ fixtures, iconsDir, family: 'large', nowIso, parameter: 'sijainti' });
    const out = await sc.run(code);
    assert.ok(out.located);
    assert.ok(out.texts.includes('Tampereen keskusta'));
});

await test('unknown place shows a message', async () => {
    const sc = createScriptable({ fixtures, iconsDir, family: 'large', nowIso, parameter: 'Eiolemassa' });
    const out = await sc.run(code);
    assert.match(out.widget.items.find((i) => i.type === 'text').text, /Paikkaa ”Eiolemassa” ei löytynyt/);
});

await test('FMI answers are cached; stale cache is used offline; no cache offline = message', async () => {
    const files = new Map();
    const first = await createScriptable({ fixtures, iconsDir, family: 'large', nowIso, parameter: 'Tampere', files }).run(code);
    const fmiCalls = (o) => o.requests.filter((u) => u.includes('opendata.fmi.fi')).length;
    assert.equal(fmiCalls(first), 3);   // place, forecast, observations
    const second = await createScriptable({ fixtures, iconsDir, family: 'large', nowIso, parameter: 'Tampere', files }).run(code);
    assert.equal(second.requests.length, 0, 'everything (incl. icons) from the cache');
    const later = new Date(Date.parse(nowIso) + 3600e3).toISOString();
    const offline = await createScriptable({ fixtures, iconsDir, family: 'large', nowIso: later, parameter: 'Tampere', files, fetchFails: true }).run(code);
    assert.ok(offline.widget.items.some((i) => i.type === 'image'), 'stale data still drawn');
    const empty = await createScriptable({ fixtures, iconsDir, family: 'large', nowIso, parameter: 'Tampere', fetchFails: true }).run(code);
    assert.match(empty.widget.items.find((i) => i.type === 'text').text, /Säätietoja ei saatu/);
});

await test('FMI unreachable 5 min or more: temperature "?", no feels-like or wind; back online clears it', async () => {
    const files = new Map();
    const at = (min) => new Date(Date.parse(nowIso) + min * 60e3).toISOString();
    const run = (min, fetchFails = false) => createScriptable({ fixtures, iconsDir, family: 'large', nowIso: at(min), parameter: 'Tampere', files, fetchFails }).run(code);
    const ok = await run(0);
    assert.ok(!ok.texts.includes('?') && ok.texts.some((t) => /m\/s/.test(t)));
    const lost = await run(60, true);            // first failure: marked, but not yet 5 min
    assert.ok(!lost.texts.includes('?'));
    assert.ok(files.has('/cache/saakortit-net.json'));
    const still = await run(64, true);
    assert.ok(!still.texts.includes('?'), '4 min is not yet offline');
    const off = await run(66, true);
    assert.ok(off.texts.includes('?'), 'header temperature is "?"');
    assert.ok(!off.texts.some((t) => /m\/s|tuntuu/.test(t)), 'no wind or feels-like in the header');
    assert.ok(off.widget.items.some((i) => i.type === 'image'), 'the clock is still drawn');
    assert.ok(off.widget.refreshAfterDate - Date.parse(at(66)) <= 5 * 60e3);
    const back = await run(70);                  // cache is fresh, but the mark makes it fetch
    assert.ok(back.requests.some((u) => u.includes('opendata.fmi.fi')));
    assert.ok(!back.texts.includes('?') && !files.has('/cache/saakortit-net.json'));
});

await test('snow depth: large header details and medium description line; none without snow', async () => {
    // The fixture's farthest station measures snow, the others don't.
    const far = Math.max(...fixtures.observations.map((r) => r.distance));
    const snowy = { ...fixtures, observations: fixtures.observations.map((r) => ({ ...r, snow_aws: r.distance === far ? 22.6 : null })) };
    const large = await createScriptable({ fixtures: snowy, iconsDir, family: 'large', nowIso, parameter: 'Tampere' }).run(code);
    assert.ok(large.texts.some((t) => t.endsWith('lumi 23 cm')), large.texts.join(' | '));
    const medium = await createScriptable({ fixtures: snowy, iconsDir, family: 'medium', nowIso, parameter: 'Tampere' }).run(code);
    assert.ok(medium.texts.some((t) => / · lumi 23 cm$/.test(t)), medium.texts.join(' | '));
    const bare = await createScriptable({ fixtures, iconsDir, family: 'large', nowIso, parameter: 'Tampere' }).run(code);
    assert.ok(!bare.texts.some((t) => /lumi/.test(t)));
});

// --------------------------------------------------------- clock alone ----

const bundle = await build({ ...buildOptions(), entryPoints: [join(here, '../src/clock-svg.js')], format: 'esm', write: false });
const modPath = join(outDir, 'clock-svg.mjs');
(await import('node:fs')).writeFileSync(modPath, bundle.outputFiles[0].text);
const { clockSvg, clockHours, windOf } = await import(pathToFileURL(modPath).href);
const rendererBundle = await build({ ...buildOptions(), entryPoints: [join(here, '../src/svg-render.js')], format: 'esm', write: false });
const rPath = join(outDir, 'svg-render.mjs');
(await import('node:fs')).writeFileSync(rPath, rendererBundle.outputFiles[0].text);
const { renderSvg } = await import(pathToFileURL(rPath).href);

const steps = (startIso, temps, sym = 7) => {
    const t0 = Date.parse(startIso) / 1000;
    return temps.map((t, i) => ({ epochtime: t0 + i * 3600, temperature: t, smartsymbol: sym }));
};
const SCENARIOS = [
    { name: 'warm-front', iso: '2027-01-15T06:00:00+02:00', temps: [-35, -34.5, -33, -30, -26, -21, -16, -12, -9, -7, -6, -5.5, -5], lat: 67.42, lon: 26.58, mark: 'sun' },
    { name: 'freeze', iso: '2027-02-02T15:00:00+02:00', temps: [-3, -4, -6, -9, -13, -17, -20, -23, -25, -27, -29, -30, -31], lat: 67.65, lon: 24.91, mark: 'moon' },
    { name: 'midnight-sun', iso: '2027-06-21T18:00:00+03:00', temps: [16, 15, 14, 12, 11, 10, 9, 9, 10, 12, 14, 16, 17], lat: 69.91, lon: 27.03, mark: 'midnight-sun', sym: 1 },
    { name: 'polar-night', iso: '2026-11-29T07:00:00+02:00', temps: Array(13).fill(-5), lat: 69.91, lon: 27.03, mark: 'sun-below-horizon' },
    { name: 'noon-passing', iso: '2026-11-10T12:00:00+02:00', temps: [3, 2.6, 2.2, 1.6, 1.1, 0.6, 0.1, -0.4, -1, -1.8, -2.6, -3.3, -4], lat: 62.89, lon: 27.68, mark: 'moon', nowAtStart: true },
];
for (const s of SCENARIOS) {
    await test(`clock: ${s.name}`, async () => {
        const hours = steps(s.iso, s.temps, s.sym);
        const now = hours[0].epochtime - (s.nowAtStart ? 0 : 900);
        for (const dark of [false, true]) {
            const c = clockSvg({ hours, base: s.temps[0], now, lat: s.lat, lon: s.lon, dark });
            assert.equal(c.symbols.length, 12);
            assert.equal(c.mark, s.mark);
            assert.match(c.seamText, /^(ma|ti|ke|to|pe|la|su) \d{1,2}\.\d{2}$/);
            assert.doesNotMatch(c.svg, /°/);   // no degree signs on the face
            await png(c.svg, `clock-${s.name}-${dark ? 'dark' : 'light'}`);
        }
    });
}

const windy = (startIso, temps, ws, wd) => steps(startIso, temps).map((r, i) => ({ ...r, windspeedms: ws[i], winddirection: wd[i] }));

await test('wind: vector average across north, turning wind fades, calm, missing data', async () => {
    const north = windOf(windy('2027-03-12T09:00:00+02:00', Array(12).fill(1), Array(12).fill(6), Array.from({ length: 12 }, (_, i) => (i % 2 ? 10 : 350))));
    assert.ok(Math.abs(north.bearing - 180) < 0.5 && north.steady > 0.98 && north.label === '6');
    const breeze = windOf(windy('2027-03-12T09:00:00+02:00', Array(12).fill(1), Array(12).fill(4), Array.from({ length: 12 }, (_, i) => (i < 6 ? 0 : 180))));
    assert.ok(breeze.steady < 0.05 && breeze.strength === 0);
    assert.ok(windOf(windy('2027-03-12T09:00:00+02:00', Array(12).fill(1), Array(12).fill(1), Array.from({ length: 12 }, (_, i) => i * 30))).calm);
    assert.equal(windOf(steps('2027-03-12T09:00:00+02:00', Array(12).fill(1))), null);
});

await test('wind on the clock: storm bubble, tail on the seam, calm ring', async () => {
    const iso = '2026-10-20T08:00:00+03:00';
    const storm = windy(iso, [10, 10.5, 11, 11, 11.5, 11, 10.5, 10, 9.5, 9, 8.5, 8, 7.5], [12, 14, 16, 18, 20, 21, 20, 19, 17, 15, 13, 12, 11], [200, 205, 210, 215, 220, 225, 225, 230, 235, 240, 245, 250, 255]);
    for (const dark of [false, true]) {
        const c = clockSvg({ hours: storm, base: 10, now: storm[0].epochtime - 900, lat: 59.82, lon: 22.97, dark });
        assert.match(c.svg, /<rect [^>]*rx="12"/);
        assert.match(c.svg, />16<\/text>/);
        assert.match(c.svg, dark ? /#d8b4fe/ : /#7e22ce/);
        await png(c.svg, `clock-wind-storm-${dark ? 'dark' : 'light'}`);
    }
    // Seam at 9.00 − 15° = 255°: wind from 255° puts the tail on it.
    const seamRows = windy('2027-03-12T09:00:00+02:00', Array(12).fill(1), Array(12).fill(6), Array(12).fill(255));
    const onSeam = clockSvg({ hours: seamRows, base: 1, now: seamRows[0].epochtime - 900, lat: 61.5, lon: 23.76, dark: false });
    assert.equal(onSeam.seamR, 118);
    await png(onSeam.svg, 'clock-wind-seam');
    const calmRows = windy('2027-01-20T18:00:00+02:00', Array(12).fill(-20), Array(12).fill(1), Array.from({ length: 12 }, (_, i) => i * 70 % 360));
    const calm = clockSvg({ hours: calmRows, base: -20, now: calmRows[0].epochtime - 900, lat: 62.89, lon: 27.68, dark: false });
    assert.ok(calm.wind.calm);
    assert.match(calm.svg, /r="40" fill="none"/);
    assert.doesNotMatch(calm.svg, /<rect [^>]*rx="12"/);
    await png(calm.svg, 'clock-wind-calm');
});

await test('noon ahead shows the sun, not tomorrow\'s moon (Sunday 11.36)', async () => {
    const rows = steps('2026-11-29T12:00:00+02:00', Array(12).fill(1));
    const before = clockSvg({ hours: rows, base: 1, now: Date.parse('2026-11-29T11:36:00+02:00') / 1000, lat: 62.67, lon: 29.8, dark: false });
    assert.match(before.mark, /^sun/);
    const after = clockSvg({ hours: rows, base: 1, now: Date.parse('2026-11-29T12:10:00+02:00') / 1000, lat: 62.67, lon: 29.8, dark: false });
    assert.equal(after.mark, 'moon');
});

await test('svg-render draws the clock like librsvg', async () => {
    const hours = steps(SCENARIOS[0].iso, SCENARIOS[0].temps);
    const { svg } = clockSvg({ hours, base: -35, now: hours[0].epochtime - 900, lat: 67.42, lon: 26.58, dark: false });
    const W = 300;
    const els = [];
    const hex = (n) => Math.round(n).toString(16).padStart(2, '0');
    renderSvg(svg, {
        fill: (rings, c) => els.push(`<path d="${rings.map((r) => `M${r.map((p) => p.join(' ')).join('L')}Z`).join('')}" fill="#${hex(c.r)}${hex(c.g)}${hex(c.b)}" fill-opacity="${c.a}"/>`),
        stroke: (lines, w, c) => els.push(`<path d="${lines.map((l) => `M${l.pts.map((p) => p.join(' ')).join('L')}${l.closed ? 'Z' : ''}`).join('')}" fill="none" stroke="#${hex(c.r)}${hex(c.g)}${hex(c.b)}" stroke-opacity="${c.a}" stroke-width="${w}"/>`),
    }, { x: 0, y: 0, width: W, height: W }, { tolerance: 0.1 });
    const ours = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">${els.join('')}</svg>`;
    const raw = async (s) => sharp(Buffer.from(s)).resize(W, W).flatten({ background: '#ffffff' }).raw().toBuffer();
    const [a, b] = await Promise.all([raw(ours), raw(svg)]);
    let differ = 0;
    for (let i = 0; i < a.length; i += 3) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 90) differ++;
    const pct = (differ / (W * W)) * 100;
    await png(ours, 'renderer-ours', '#ffffff');
    await png(svg, 'renderer-librsvg', '#ffffff');
    assert.ok(pct < 2, `${pct.toFixed(2)} % of pixels differ`);   // glyph outlines vs librsvg's own font
});

await test('seam is always behind the now arrow (every minute over two hours)', async () => {
    // FMI from the current hour on (starttime -1h). The seam sits 30 min before the first hour and
    // reaches 11 min (5.5°) each way: its end must be 4…64 min before now.
    const fc = steps('2026-12-04T17:00:00+02:00', Array(30).fill(1));
    const t0 = Date.parse('2026-12-04T18:00:00+02:00') / 1000;
    for (let min = 0; min < 120; min++) {
        const now = t0 + min * 60;
        const rows = clockHours(fc, now);
        assert.equal(rows.length, 12);
        const behind = (now - (rows[0].epochtime - 1800 + 660)) / 60;
        assert.ok(behind >= 4 && behind < 64, `min ${min}: seam end ${behind} min behind`);
        assert.ok(clockSvg({ hours: rows, base: 1, now, lat: 60.17, lon: 24.94, dark: false }));
    }
});

await test('clock offline: "?" in the centre, no wind arrow', async () => {
    const rows = windy('2027-03-12T09:00:00+02:00', Array(12).fill(1), Array(12).fill(9), Array(12).fill(200));
    const now = rows[0].epochtime - 900;
    const on = clockSvg({ hours: rows, base: 1, now, lat: 61.5, lon: 23.76, dark: false });
    const off = clockSvg({ hours: rows, base: 1, now, lat: 61.5, lon: 23.76, dark: false, offline: true });
    assert.ok(on.wind && off.wind === null);
    assert.match(off.svg, />\?<\/text>/);
    assert.doesNotMatch(off.svg, /<rect [^>]*rx="12"/);   // no speed bubble
    for (const dark of [false, true]) await png(clockSvg({ hours: rows, base: 1, now, lat: 61.5, lon: 23.76, dark, offline: true }).svg, `clock-offline-${dark ? 'dark' : 'light'}`);
});

console.log(`\n${passed} tests passed`);
