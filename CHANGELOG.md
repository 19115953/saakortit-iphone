# Muutokset / Changelog

## 0.5.0 – 2026-12-26

- **Lumensyvyys:** talvella näkyy lumen syvyys, esim. ”lumi 35 cm”: suuressa widgetissä
  tuulen perässä, keskikokoisessa sääkuvauksen perässä. Se tulee lähimmältä asemalta, joka
  mittaa lunta (kaikki eivät mittaa). Kun maassa ei ole lunta, sitä ei näytetä. Jos suuren
  widgetin rivi kasvaa liian pitkäksi, sääkuvaus jää pois (symboli näyttää sään).

*Snow depth: in winter "lumi 35 cm" is shown (large: after the wind; medium: after the weather
description), from the nearest station that measures snow. Not shown without snow on the
ground. When the large widget's line gets too long, the description is dropped.*

## 0.4.0 – 2026-12-05

- Kun Ilmatieteen laitokseen ei ole saatu yhteyttä 5 minuuttiin, lämpötilan paikalla on **?**,
  ja tuulinuoli sekä tuntuu-lämpötila jäävät pois. Kellon nuoli on edelleen oikeassa ajassa
  aina, kun iOS ajaa widgetin. Ilman yhteyttä widget pyytää iOS:ää ajamaan sen uudelleen jo
  5 minuutin päästä, ja tiedot haetaan heti, kun verkko palaa.

*After 5 minutes without a connection to FMI the temperature is shown as "?", and the wind arrow
and feels-like temperature are hidden. The now arrow is right whenever iOS runs the widget;
while offline the widget asks iOS for a rerun in 5 minutes, and data is fetched as soon as the
network is back.*

## 0.3.2 – 2026-12-04

- **Korjaus:** kellon sauma (kapea tyhjä sektori, jossa on 12 tunnin loppuaika) oli tasatunnin
  jälkeen nuolen *edellä*, esim. klo 18.10 kohdassa 6.30. FMI:n ennuste alkoi vasta seuraavasta
  tasatunnista. Nyt ennuste haetaan kuluvasta tunnista alkaen, ja sauma on aina nuolen takana.

*Fix: after the full hour the clock's seam (the narrow empty sector with the end time) sat ahead
of the now arrow, e.g. at 6.30 at 18.10, because FMI's forecast started from the next hour. The
forecast is now fetched from the current hour and the seam is always behind the arrow.*

## 0.3.1 – 2026-11-29

- **Korjaus:** juuri ennen keskipäivää (esim. su klo 11.36) kellon klo 12:n kohdalla näkyi
  seuraavan yön kuu ja huomisen päivän nimi. Nyt siinä on tämän päivän aurinko; kuu vaihtuu
  vasta, kun keskipäivä on ohitettu. Sama keskiyön kohdalla.

*Fix: just before noon the 12 o'clock mark showed the next midnight's moon and tomorrow's name;
it now shows today's sun and switches only once noon has passed (same for midnight).*

## 0.3.0 – 2026-11-28

- **Tuuli sääkelloon:** keskikiekon ympärillä tuulinuoli, jonka varsi kulkee kiekon alla. Kärki
  osoittaa, minne seuraavien 12 tunnin tuuli puhaltaa (tuntien vektorikeskiarvo), ja pyrstön
  päässä on kuplassa keskituuli m/s. Väri kertoo voimakkuuden (turkoosi 8–13, violetti 14+),
  kääntyvä tuuli piirretään haaleana ja tyynellä (alle 2 m/s) kiekon ympärillä on kaksoisrengas.
- Kun tuulen pyrstö osuu saumaan, sauman kellonaika siirtyy hieman ulommas.

*Wind on the weather clock: a split arrow (shaft hidden under the centre disc) shows where the
12-hour wind blows, with the mean speed in a bubble on the tail; colour = strength, a turning wind
is fainter, calm (< 2 m/s) = a double ring.*

## 0.2.0 – 2026-11-28

- **Oletuspaikka on Lehmo (Kontiolahti):** kun widgetin Parameter-kenttä on tyhjä, widget näyttää
  Lehmon sään. Puhelimen sijainnin saa kirjoittamalla Parameter-kenttään `sijainti`.

*Default place is Lehmo (Kontiolahti) when the Parameter field is empty; `sijainti` uses the phone's
location.*

## 0.1.1 – 2026-11-28

- Sivuston uusi osoite on **saa.vartit.fi**: widgetin napautus avaa sen.

*The web page moved to saa.vartit.fi; the widget's tap link uses it.*

## 0.1.0 – 2026-11-28

- Ensimmäinen versio: sääkello Scriptable-widgettinä (pieni, keskikokoinen, suuri), sama malli kuin
  Android-widgetin 0.4.1: lämpötilat kellon numeroina, symbolit sisäkehällä, palkkien liukuma
  nykyhetkestä ennusteeseen, paikan oma päivä ja yö, aurinko/kuu klo 12, sauma, seuraavat päivät
  kellon alla. Paikka Parameter-kentästä tai puhelimen sijainnista.

*First version: the weather clock as a Scriptable widget (small, medium, large), same design as the
Android widget 0.4.1.*
