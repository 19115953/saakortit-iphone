# Muutokset / Changelog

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
