# BUSBIB – wijzigingen huisstijl en functies (29-11-2026)

## 1. Sobere huisstijl
- `busbib-huisstijl.css` (nieuw): rustige kleuren (paars accent, nachtzwart), Inter, vlakke kaarten,
  overal dezelfde velden, keuzelijsten, schakelaars en knoppen. Thema **Standaard** = huisstijl;
  andere kleurthema's blijven werken.
- Opstartscherm toont het 3D-beeldmerk (`media/brand/`).

## 2. Instellingen (volledig herschreven)
- Overzichtelijke lijst per groep: Weergave, Realtime, Widgets, Toegankelijkheid, Taal, Over en gegevens.
- Elke instelling heeft een korte uitleg (7 talen).
- Nieuw: knop **Reset website** rechtstreeks in de instellingen (`#settingsResetBtn`).
- Fotokeuze voor de widget verschijnt alleen als de fotowidget aan staat.
- Alle bestaande ID's zijn behouden, de app-logica werkt ongewijzigd.

## 3. Foto insturen (nieuw formulier)
- Vanaf een voertuigpagina: voertuignummer staat **vast** (niet aanpasbaar) met de knop
  "Foto van een ander voertuig insturen?" → algemeen formulier. Daarna kan je terug naar het voertuig.
- Algemeen formulier ook via **Menu › Extra functies › Foto insturen** en de **footer**.
- Foto kiezen of slepen, voorbeeld met bestandsnaam en grootte, controle op type en 8 MB.
- Duidelijke foutmeldingen per veld, laadindicator, bevestiging met "Nog een foto insturen".
- Naam van de fotograaf wordt onthouden op het toestel.
- Server (`functions/photo-upload.js`) is **niet** aangepast: zelfde velden en controles.

## 4. Fotowidget "Voertuigen in beeld"
- Drie vaste plekken: foto's als kaarten, lege plekken als "Voertuig toevoegen".
- Knop **Aanpassen** opent de instellingen op de juiste plek.
- In de instellingen per plek: voorbeeld, voertuig, foto en **Verwijderen** (plekken schuiven op).
- Widget vol vanaf een voertuigfoto → vraag om in de instellingen een plek vrij te maken.

## 5. Gebruiksvoorwaarden
- Volledig herschreven in 8 genummerde onderdelen: over BUSBIB, juistheid, toegelaten gebruik,
  foto's insturen, privacy, externe diensten, aansprakelijkheid, wijzigingen en contact.
- Contact: flandribus@gmail.com. Datum "laatst bijgewerkt" in `TERMS_LAST_UPDATED` (app.js).
- Vertaald in NL, EN, FR, DE (PL, ES, RU tonen de Engelse tekst).

## 6. Realtime kaart
- Nieuwe voertuigkaart: soort + model, lijn en richting, halte, eigenaar, laatste update ("14 s geleden").
- Acties: **Voertuigfiche**, **Volgen** (kaart blijft op het voertuig gericht, ook na verversen),
  **Favoriet** (ster) en **Delen** (deelmenu of link kopiëren).
- Werkbalk: filter **Alles / Bussen / Trams** met aantallen, modelfilter, **zoeken op de kaart**.
- Balk "Je volgt voertuig …" met knop Stoppen; stopt automatisch als het voertuig verdwijnt.

## Overige bestanden
- `index.html`, `app.js`, `translations.js`, `style.css`/`redesign.css` (lettertype Inter),
  `sw.js` en manifests: versies → `20261129-3`.
- Tests: `tests/service-worker.test.mjs` (versie) en `tests/pwa-zoom.test.mjs` (stubs voor de
  nieuwe kaartfuncties). Alle tests slagen.

## Update 30-11-2026

- **Links**: voertuiglinks gebruiken nu `?vehicle=` (bv. `https://busbib.be/?vehicle=4689`). Oude links met `?bus=` blijven werken en worden automatisch omgezet.
- **Logo's en iconen**: alles lokaal in `media/brand/` (geen R2-links meer). Favicon (SVG/PNG/ICO), volledige iOS-icoon (`apple-touch-icon`), transparante iconen voor Windows (`manifest-windows.json`), Android "any" + "maskable", deelafbeelding 1200×630.
- **PWA-snelkoppelingen**: zes nieuwe iconen in huisstijl (zoeken, kaart, lijn, halte, foto insturen, menu). `?action=search` focust de zoekbalk, `?action=upload` opent het fotoformulier.
- **Welkomstscherm**: ± 1 seconde met geanimeerd beeldmerk, glans, "Welkom bij BUSBIB", slogan en laadbalk. Bij "minder beweging" korter en zonder animatie.
- **Homepagina**: nieuwe kop met slogan "Elk voertuig. Elk verhaal.", snelle voorbeelden (4452, 689030), knop naar de live kaart en een grafisch paneel met bewegende lijnen, zwevend logo en live tellers (voertuigen, bussen, trams).
- **Kleurthema's**: alle thema's hebben neutrale achtergronden (geen groene waas meer); enkel de accentkleur verschilt. Donkere modus is bijna zwart met weinig paars; grote knoppen zijn daar neutraal.
- **GTA VI-thema**: Vice City-kleuren (zonsondergang, neonroze, paars, cyaan) en overal het Vice Neon-logo: kop, welkomstscherm, favicon en iOS-icoon.
- **Instellingen**: elke groep en elke instelling heeft een icoon. Menu-acties ook.
- **Voertuigfoto's**: nieuwe weergave over de volle breedte (vaste 3:2-lijst met wazige achtergrond), miniaturen, vegen op gsm, pijltjestoetsen, gegevens als nette rij.
- **Animaties**: één ritme voor de hele site (knoppen 140 ms, vensters 220 ms, blokken 480 ms).
- **Vertalingen**: alle nieuwe teksten in NL, FR, EN, DE, PL, ES en RU.
- **Sneller**: logo vooraf geladen, externe donatie-afbeelding vervangen door eigen knop, ongebruikte GIF's verwijderd, service worker bewaart de merkbestanden.
- **Credits**: "© BUSBIB · Anzor Salajev" in plaats van Busspotter 95.
