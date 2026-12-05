// Just enough of Scriptable's API to run dist/saakortit.js in Node (based on vartit-iphone's mock).
// DrawContext records what's drawn as SVG (paths, text, images) so a test can rasterize it with sharp.
// Requests are answered from fixtures by URL; icons from this repo's icons/ folder.

import vm from 'node:vm';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const fmt = (n) => +n.toFixed(3);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const createScriptable = ({ fixtures, iconsDir, family, nowIso, parameter = null, dark = false,
    screen = { width: 390, height: 844 }, scale = 3, files = new Map(), fetchFails = false, location = { latitude: 61.4978, longitude: 23.761 },
    runsInWidget = true }) => {
    const out = { widget: null, requests: [], logs: [] };

    class Point { constructor(x, y) { this.x = x; this.y = y; } }
    class Size { constructor(width, height) { this.width = width; this.height = height; } }
    class Rect { constructor(x, y, w, h) { this.x = x; this.y = y; this.width = w; this.height = h; } }
    class Color { constructor(hex, alpha = 1) { this.hex = hex.replace('#', ''); this.alpha = alpha; } }
    class Font {
        static systemFont(size) { return { weight: 400, size }; }
        static boldSystemFont(size) { return { weight: 700, size }; }
    }
    class Path {
        constructor() { this.d = []; }
        move(p) { this.d.push(`M${fmt(p.x)} ${fmt(p.y)}`); }
        addLine(p) { this.d.push(`L${fmt(p.x)} ${fmt(p.y)}`); }
        closeSubpath() { this.d.push('Z'); }
    }
    class DrawContext {
        constructor() { this.size = new Size(100, 100); this.els = []; this.align = 'start'; this.font = Font.systemFont(12); this.textColor = new Color('#000000'); }
        addPath(p) { this.path = p; }
        setFillColor(c) { this.fill = c; }
        setStrokeColor(c) { this.stroke = c; }
        setLineWidth(w) { this.lineWidth = w; }
        setFont(f) { this.font = f; }
        setTextColor(c) { this.textColor = c; }
        setTextAlignedLeft() { this.align = 'start'; }
        setTextAlignedCenter() { this.align = 'middle'; }
        setTextAlignedRight() { this.align = 'end'; }
        fillPath() { this.els.push(`<path d="${this.path.d.join('')}" fill="#${this.fill.hex}" fill-opacity="${this.fill.alpha}"/>`); }
        strokePath() { this.els.push(`<path d="${this.path.d.join('')}" fill="none" stroke="#${this.stroke.hex}" stroke-opacity="${this.stroke.alpha}" stroke-width="${fmt(this.lineWidth)}"/>`); }
        fillRect(r) { this.els.push(`<rect x="${fmt(r.x)}" y="${fmt(r.y)}" width="${fmt(r.width)}" height="${fmt(r.height)}" fill="#${this.fill.hex}"/>`); }
        drawTextInRect(str, r) {
            const x = this.align === 'middle' ? r.x + r.width / 2 : this.align === 'end' ? r.x + r.width : r.x;
            const y = r.y + this.font.size * 0.95;   // ≈ SF baseline in a rect starting at the text's top
            (out.texts ??= []).push(str);
            this.els.push(`<text x="${fmt(x)}" y="${fmt(y)}" font-family="DejaVu Sans, sans-serif" font-size="${this.font.size}" font-weight="${this.font.weight}" text-anchor="${this.align}" fill="#${this.textColor.hex}">${esc(str)}</text>`);
        }
        drawImageInRect(img, r) { this.els.push(`<image href="${img.dataUri}" x="${fmt(r.x)}" y="${fmt(r.y)}" width="${fmt(r.width)}" height="${fmt(r.height)}"/>`); }
        getImage() {
            const { width, height } = this.size;
            return { size: this.size, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">${this.els.join('')}</svg>` };
        }
    }
    class ListWidget {
        constructor() { this.items = []; }
        setPadding(...p) { this.padding = p; }
        addImage(image) { const item = { type: 'image', image, centerAlignImage() {} }; this.items.push(item); return item; }
        addText(text) { const item = { type: 'text', text, centerAlignText() {} }; this.items.push(item); return item; }
        addSpacer(n) { this.items.push({ type: 'spacer', n }); }
        async presentSmall() { out.presented = 'small'; }
        async presentMedium() { out.presented = 'medium'; }
        async presentLarge() { out.presented = 'large'; }
    }
    const answer = (url) => {
        if (url.includes('producer=opendata')) return fixtures.observations;
        if (url.includes('place=')) {
            const name = decodeURIComponent(url.match(/place=([^&]*)/)[1]);
            return fixtures.places[name.toLowerCase()] ?? { status: 400, body: `Unknown location: ${name}` };
        }
        if (url.includes('param=name%2Cregion&')) return [{ name: 'Tampereen keskusta', region: 'Tampere' }];
        return fixtures.forecast;
    };
    class Request {
        constructor(url) { this.url = url; this.headers = {}; }
        async loadString() {
            out.requests.push(this.url);
            if (fetchFails) throw new Error('The Internet connection appears to be offline.');
            const a = answer(this.url);
            if (a && a.status) { this.response = { statusCode: a.status }; return a.body; }
            this.response = { statusCode: 200 };
            return JSON.stringify(a);
        }
        async loadImage() {
            out.requests.push(this.url);
            if (fetchFails) throw new Error('offline');
            const rel = this.url.split('/icons/')[1];
            const p = join(iconsDir, rel);
            this.response = { statusCode: existsSync(p) ? 200 : 404 };
            return { dataUri: existsSync(p) ? `data:image/png;base64,${readFileSync(p).toString('base64')}` : '' };
        }
    }
    const fm = {
        cacheDirectory: () => '/cache',
        documentsDirectory: () => '/docs',
        joinPath: (a, b) => `${a}/${b}`,
        fileExists: (p) => files.has(p),
        isFileStoredIniCloud: () => false,
        readString: (p) => files.get(p).text,
        writeString: (p, text) => files.set(p, { text, mtime: Date.parse(nowIso) }),
        readImage: (p) => files.get(p).image,
        writeImage: (p, image) => files.set(p, { image, mtime: Date.parse(nowIso) }),
        modificationDate: (p) => new Date(files.get(p).mtime),
        remove: (p) => files.delete(p),
    };
    const FileManager = { local: () => fm, iCloud: () => fm };

    const RealDate = Date;
    const nowMs = RealDate.parse(nowIso);
    const FrozenDate = class extends RealDate {
        constructor(...a) { super(...(a.length ? a : [nowMs])); }
        static now() { return nowMs; }
    };

    const context = vm.createContext({
        Point, Size, Rect, Color, Font, Path, DrawContext, ListWidget, Request, FileManager, Intl,
        Alert: class { addAction() {} async present() { out.alert = { title: this.title, message: this.message }; } },
        module: { filename: '/docs/Asennus.js' },
        Device: { language: () => 'fi', screenSize: () => new Size(screen.width, screen.height), screenScale: () => scale, isUsingDarkAppearance: () => dark },
        Location: { setAccuracyToKilometer() {}, async current() { out.located = true; return location; } },
        config: { runsInWidget, runsInApp: !runsInWidget, widgetFamily: runsInWidget ? family : undefined },
        args: { widgetParameter: parameter },
        Script: { setWidget: (w) => { out.widget = w; }, complete: () => { out.completed = true; } },
        console: { log: (...a) => out.logs.push(a.join(' ')), error: (...a) => out.logs.push(a.join(' ')) },
        Date: FrozenDate,
    });
    return {
        out,
        files,
        run: async (code) => {
            await vm.runInContext(`(async () => {\n${code}\n})()`, context);
            return out;
        },
    };
};
