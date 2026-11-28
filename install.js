// Sääkortit – asennus ja päivitys Scriptableen.
// Lataa uusimman Sääkortit-skriptin GitHubista ja tallentaa sen Scriptableen
// nimellä "Sääkortit". Aja uudelleen, kun haluat päivittää.
const URL = 'https://raw.githubusercontent.com/19115953/saakortit-iphone/main/dist/saakortit.js';
const req = new Request(URL);
const code = await req.loadString();
if (req.response.statusCode !== 200 || !code.includes('saakortit.main()')) {
  throw new Error(`Lataus epäonnistui (HTTP ${req.response.statusCode})`);
}
let fm = FileManager.local();
try {
  if (FileManager.iCloud().isFileStoredIniCloud(module.filename)) fm = FileManager.iCloud();
} catch (e) {}
fm.writeString(fm.joinPath(fm.documentsDirectory(), 'Sääkortit.js'), code);
const version = (code.match(/saakortit (\d+\.\d+\.\d+)/) || [])[1] || '?';
const a = new Alert();
a.title = `Sääkortit ${version} asennettu`;
a.message = 'Lisää nyt widget: paina kotivalikkoa pitkään → Muokkaa → Lisää widget → Scriptable (keskikokoinen tai suuri). Paina sitten widgetiä pitkään → Muokkaa widgetiä → Script: Sääkortit, ja kirjoita halutessasi Parameter-kenttään paikka (esim. Joensuu). Tyhjä = Lehmo (Kontiolahti), sijainti = puhelimen sijainti.';
a.addAction('OK');
await a.present();
