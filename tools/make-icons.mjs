// Renders the web app's FMI SmartSymbol SVGs (MIT, fmidev/opendata-resources) to PNGs for the widget:
// icons/light/<code>.png (for light backgrounds) and icons/white/<code>.png (white outlines, for dark
// backgrounds and the clock's night sector). The widget downloads them from this repo once and caches.
//
//   node tools/make-icons.mjs
import sharp from 'sharp';
import { readdirSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WEB } from '../build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
for (const [src, dst] of [['light', 'light'], ['dark', 'white']]) {
    const inDir = join(WEB, 'public/icons', src), outDir = join(here, '..', 'icons', dst);
    mkdirSync(outDir, { recursive: true });
    const files = readdirSync(inDir).filter((f) => f.endsWith('.svg'));
    for (const f of files) await sharp(join(inDir, f), { density: 300 }).resize(120, 120).png({ compressionLevel: 9 }).toFile(join(outDir, f.replace('.svg', '.png')));
    console.log(`${dst}: ${files.length} icons`);
}
copyFileSync(join(WEB, 'public/icons/LICENCE.md'), join(here, '..', 'icons', 'LICENCE.md'));
