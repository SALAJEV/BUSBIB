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
