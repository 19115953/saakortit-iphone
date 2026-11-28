# Sääkortit – sääkello iPhonelle

Kotivalikon widget, joka näyttää yhden paikan sään seuraavat 12 tuntia **kellotauluna**: lämpötilat
kellon numeroina, sääsymbolit niiden sisäpuolella, yö ja päivä juuri tälle paikalle laskettuna ja
seuraavat päivät kellon alla. Sama sääkello kuin [Android-widgetissä](https://github.com/19115953/saakortit-android)
ja sivulla [saa.vartit.fi](https://saa.vartit.fi). Tiedot tulevat **Ilmatieteen laitoksen avoimesta
datasta** (CC BY 4.0).

Widget toimii ilmaisessa [Scriptable](https://apps.apple.com/app/scriptable/id1405459188)-sovelluksessa,
joten App Storea, Macia tai Applen kehittäjätiliä ei tarvita.

> **Testiversio.** Kuvat alla ovat testiympäristön piirtämiä (oikealla Ilmatieteen laitoksen
> ennusteella 28.11.2026), eivät iPhonen kuvakaappauksia. **Tämä ei ole Ilmatieteen laitoksen
> sovellus.** Palaute on tervetullutta.

## Pikaohje

1. Asenna ilmainen **[Scriptable](https://apps.apple.com/app/scriptable/id1405459188)** App Storesta.
2. Avaa Scriptable → **+** oikeassa yläkulmassa → liitä [alla oleva asennuskoodi](#asennus) → **▶**.
3. Kotivalikossa: paina pitkään → **Muokkaa** → **Lisää widget** → **Scriptable** → **suuri** koko.
4. Paina widgettiä pitkään → **Muokkaa widgetiä** → *Script*: **Sääkortit**. *Parameter* tyhjä =
   **Lehmo (Kontiolahti)**; muun paikan saa kirjoittamalla sen nimen, esim. `Joensuu`.

Valmis. Tarkemmat ohjeet ja kuvat alempana.

| Suuri | Keskikokoinen (tumma tila) | Pieni |
|---|---|---|
| <img src="screenshots/suuri.png" width="300" alt="Suuri widget: Tampere −0,3°, sääkello tuulinuolineen (6 m/s) ja kellon alla neljä seuraavaa päivää"> | <img src="screenshots/keskikokoinen-tumma.png" width="300" alt="Keskikokoinen widget tummassa tilassa: kello vasemmalla, oikealla paikka, lämpötila ja kolme päivää"> | <img src="screenshots/pieni.png" width="150" alt="Pieni widget: pelkkä sääkello"> |

<img src="screenshots/android-puhelimessa.png" width="260" alt="Sama sääkello oikeassa puhelimessa (Android-widget): Joensuu −2,9°, kello ja sen alla neljä päivää">

*Sama sääkello oikeassa puhelimessa ([Android-versio](https://github.com/19115953/saakortit-android),
läpinäkyvä tausta). iPhonessa tausta on aina vaalea tai tumma.*

## Sääkellon lukeminen

- Kello kattaa seuraavat 12 tuntia. **Nuolenkärki** reunalla on nyt, ja siitä edetään myötäpäivään.
  Kapea **sauma** juuri ennen nuolta kertoo, mihin asti kello ulottuu (esim. *su 3.30*).
- **Ulkokehän luvut** ovat kunkin tunnin lämpötilat kuin kellon numerot: sininen pakkasta, oranssi
  plussaa. **Sisäkehällä** on saman tunnin sääsymboli.
- **Palkit** keskellä: ulospäin = lämpimämpi kuin nyt, sisäänpäin = kylmempi. Väri liukuu
  keskirenkaalta päähän: nykyisen lämpötilan väri → muutoksen suunta (oranssi lämpenee, sininen
  kylmenee) → ennustetun tunnin lämpötilan väri. Keskellä on nykyinen lämpötila.
- **Tuulinuoli** keskikiekon ympärillä (0.3.0): kärki osoittaa, minne tuuli puhaltaa seuraavien 12 tunnin
  aikana, ja vastakkaisen puolen kuplassa on keskituuli (m/s). Väri: tavallinen alle 8 m/s, turkoosi
  8–13, violetti 14 tai yli. Kääntyvä tuuli piirretään haaleana. Alle 2 m/s kiekon ympärillä on
  kaksoisrengas (tyyntä).
- **Tumma tausta on yö** juuri tällä paikalla (auringon korkeudesta laskettuna), hämärä liukuu
  vaaleasta tummaan.
- **Klo 12:n kohdalla** on aurinko (keskipäivä) tai kuu oikeassa vaiheessaan (keskiyö, vieressä uuden
  päivän nimi). Kaamoksessa aurinko on horisontin alla, yöttömänä yönä horisontin yllä.
- **Kellon alla** (suuri ja keskikokoinen): seuraavat päivät ja kunkin päivän ylin lämpötila.

## Asennus

1. Asenna **Scriptable** App Storesta (ilmainen).
2. Avaa Scriptable, paina oikeasta yläkulmasta **+** ja liitä uuteen skriptiin tämä koodi (sama kuin
   tiedosto [install.js](install.js)):

   ```js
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
   ```

3. Paina alhaalta **▶** (Suorita). Scriptableen ilmestyy skripti **Sääkortit**. Sen voi avata
   Scriptablessa, niin näkee esikatselun.
4. Lisää widget: paina kotivalikkoa pitkään → **Muokkaa** → **Lisää widget** → **Scriptable** → valitse
   koko (suuri on lähimpänä Android-widgettiä) → **Lisää widget**.
5. Paina lisättyä widgetiä pitkään → **Muokkaa widgetiä**:
   - **Script:** valitse **Sääkortit**.
   - **Parameter:** jätä tyhjäksi, niin widget näyttää **Lehmon (Kontiolahti)** sään. Muun paikan saa
     kirjoittamalla sen nimen, esim. `Joensuu` tai `Levi,Kittilä`. `sijainti` = puhelimen sijainti
     (Scriptable kysyy luvan; sijainti pyöristetään noin 1 km:iin).

Samaa skriptiä voi käyttää useassa widgetissä eri paikoilla. Widgetin napauttaminen avaa saman
paikan sään selaimessa (saa.vartit.fi).

**Päivitys:** aja asennusskripti (vaihe 2) uudelleen. Se korvaa Sääkortit-skriptin uusimmalla
versiolla; widgetit jatkavat sellaisenaan.

## Hyvä tietää

- **iOS päättää, milloin widget päivittyy.** Widget pyytää päivitystä vartin välein, mutta iPhone
  päivittää kotivalikon widgettejä tyypillisesti noin 15–30 minuutin välein. Nuoli ja sauma
  piirretään päivityshetken mukaan. Widget päivittyy heti, kun Scriptablen avaa.
- **Tausta on aina peittävä** (vaalea tai tumma puhelimen teeman mukaan): iOS ei salli läpinäkyviä
  widgettejä. Teema luetaan piirtohetkellä, joten vaihdon jälkeen widget vaihtaa värinsä seuraavassa
  päivityksessä.
- Ennuste haetaan enintään puolen tunnin välein ja havainnot 10 minuutin välein; ilman verkkoa
  näytetään viimeisimmät tiedot.
- Sääsymbolit ladataan tästä reposta ensimmäisellä kerralla ja tallennetaan puhelimeen.

## Jos jokin ei toimi

- **Widget on tyhjä tai näyttää "Säätietoja ei saatu":** avaa Scriptable ja aja **Sääkortit**
  kerran (▶). Ensimmäisellä kerralla se lataa sääsymbolit, ja sen jälkeen widget päivittyy itsestään.
- **"Paikkaa ei löytynyt":** tarkista Parameter-kentän kirjoitusasu. Ääkköset toimivat
  (`Kilpisjärvi`). Saman nimisiä paikkoja voi tarkentaa kunnalla: `Levi,Kittilä`.
- **Sijainti ei toimi (Parameter `sijainti`):** salli Scriptablelle sijainti (*Asetukset → Scriptable →
  Sijainti → Kun appia käytetään* tai *Aina*). Ilman lupaa widget näyttää Lehmon.
- **Kellonaika näyttää vanhaa:** iPhone päivittää widgettejä omaan tahtiinsa. Scriptablen avaaminen
  päivittää heti.
- **Päivitys uuteen versioon:** aja asennuskoodi uudelleen (Scriptablessa skripti, johon liitit sen).

## Tietosuoja

- Widget hakee säätiedot vain Ilmatieteen laitoksen avoimesta rajapinnasta (`opendata.fmi.fi`) ja
  sääsymbolit tästä reposta (`raw.githubusercontent.com`). Kysely sisältää paikan koordinaatit, ei muuta.
- Sijaintia käytetään vain, jos Parameter-kentässä lukee `sijainti`.
- Ei mainoksia, ei analytiikkaa, ei kirjautumista.

## Lähteet ja lisenssit

- Sää- ja havaintotiedot: [Ilmatieteen laitos, avoin data](https://www.ilmatieteenlaitos.fi/avoin-data), CC BY 4.0.
- Sääsymbolit: Ilmatieteen laitos ([fmidev/opendata-resources](https://github.com/fmidev/opendata-resources)), MIT ([icons/LICENCE.md](icons/LICENCE.md)).
- Kellon numeroiden kirjainmuodot: Liberation Sans, SIL Open Font License 1.1 ([fonts/OFL.txt](fonts/OFL.txt)).
- SVG-piirtäjä: [vartit-iphone](https://github.com/19115953/vartit-iphone).

## Kehitys

Lähdekoodi on tässä repossa (`src/`); säälogiikka (`weather.js`) tulee web-sovelluksesta
`fmi-weather-app`, joka haetaan rinnakkaisesta kansiosta (`../fmi-weather-app` tai `$SAA_WEB`).

```
npm install
npm run icons    # sääsymbolit PNG:ksi (icons/), vain kun symbolit muuttuvat
npm run build    # dist/saakortit.js
npm test         # Scriptable-mock: kaikki koot vaaleana ja tummana, välimuisti, offline,
                 # kellon ääritilanteet; kuvat test/out/
```

---

## In English

A home-screen weather widget for iPhone: the next 12 hours for one place as a **clock face**
(temperatures as the hour values, weather symbols inside them, day and night computed for the place,
the 12-hour wind as an arrow with the mean speed in a bubble, the next days under the clock). The same weather clock as the [Android widget](https://github.com/19115953/saakortit-android).
Data: **Finnish Meteorological Institute open data** (CC BY 4.0). **Not an FMI app.**

- Runs in the free **Scriptable** app: create a new script, paste [install.js](install.js), run it,
  then add a Scriptable widget (large recommended) and pick the script **Sääkortit**.
- **Parameter:** a place name (e.g. `Joensuu`, `Levi,Kittilä`); empty = Lehmo (Kontiolahti);
  `sijainti` = the phone's location.
- iOS decides when widgets refresh (typically every 15–30 min). iOS widgets can't be transparent.
