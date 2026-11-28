// Builds dist/saakortit.js: one Scriptable script = this repo's src/ + the web app's weather logic
// (public/js/weather.js from the fmi-weather-app repo, ../fmi-weather-app by default or $SAA_WEB).
//
//   node build.mjs
import { build } from 'esbuild';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const WEB = resolve(process.env.SAA_WEB ?? join(here, '../fmi-weather-app'));
const outFile = join(here, 'dist/saakortit.js');
const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));

// Scriptable reads these first lines for the script's icon in its list.
const SCRIPTABLE_HEADER =
    '// Variables used by Scriptable.\n' +
    '// These must be at the very top of the file. Do not edit.\n' +
    '// icon-color: blue; icon-glyph: cloud-sun;\n';

export const webVersion = () => JSON.parse(readFileSync(join(WEB, 'package.json'), 'utf8')).version;

/** esbuild options shared by the real build and the tests. */
export const buildOptions = () => {
    if (!existsSync(join(WEB, 'public/js/weather.js'))) throw new Error(`fmi-weather-app not found at ${WEB} (set SAA_WEB)`);
    return {
        bundle: true,
        target: 'es2020',
        alias: { '@web': join(WEB, 'public/js') },
        define: { VERSION: JSON.stringify(pkg.version) },
        legalComments: 'none',
    };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    mkdirSync(dirname(outFile), { recursive: true });
    await build({
        ...buildOptions(),
        entryPoints: [join(here, 'src/widget.js')],
        format: 'iife',
        globalName: 'saakortit',
        outfile: outFile,
        banner: {
            js: SCRIPTABLE_HEADER +
                `// saakortit ${pkg.version}: sääkello (saa.hittoon.fi) iPhonen widgetinä. Data: Ilmatieteen laitos, CC BY 4.0.\n` +
                `// Built from fmi-weather-app ${webVersion()}. https://github.com/19115953/saakortit-iphone\n` +
                '// SVG renderer and glyph outlines from vartit-iphone; Liberation Sans, SIL Open Font License 1.1 (fonts/OFL.txt).\n',
        },
        footer: { js: 'await saakortit.main();' },   // Scriptable runs scripts with top-level await
        logLevel: 'info',
    });
    console.log(`saakortit ${pkg.version}, web ${webVersion()}`);
}
