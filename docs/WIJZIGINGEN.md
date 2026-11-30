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

## Update 30-11-2026 (2)

- Kop op de homepagina compacter (lagere hoogte, kleinere slogan en zoekbalk).
- Maar één logo meer: het grote zwevende logo in het grafische paneel is weg.
- Grafisch paneel verdwijnt volledig op schermen smaller dan 760 px (gsm).
- Bij het openen van de site staat de cursor meteen in het zoekveld (niet bij een voertuiglink, een andere pagina of een open venster).

## Update 30-11-2026 (3)

- Standaardthema sober grijs: grafiet als accentkleur (licht) en lichtgrijs (donker); zoekknop, iconen, grafisch paneel en welkomstscherm zonder paars. Het logo blijft de enige kleurrijke toets. Andere kleurthema's (blauw, groen, GTA VI …) zijn ongewijzigd.
- Logo bovenaan groter (pc ± 150–168 px, gsm 132 px breed).

## Update 30-11-2026 (4)

- "Probeer"-knoppen (4452, 689030, Live kaart) onder de zoekbalk verwijderd.
- Nieuwe favicon: vereenvoudigde, scherpe versie (witte B op het merkverloop), ook leesbaar op 16 px. GTA VI krijgt dezelfde favicon in Vice City-kleuren. Bestanden: favicon.svg, favicon.ico (16/32/48), favicon-16x16.png, favicon-32x32.png.

## Update 30-11-2026 (5)

- Favicon = het huisstijl-beeldmerk zonder achtergrond (GTA VI: Vice Neon-beeldmerk zonder achtergrond). Het iOS-icoon houdt wel zijn volledige achtergrond.
- Welkomstvenster bij het eerste bezoek volledig herschreven en opnieuw ontworpen, nu in twee schermen:
  1. Welkom: merkpaneel met logo en slogan, korte uitleg, drie functies (zoeken, live kaart, foto's en geschiedenis) en taalkeuze met knoppen. Knoppen: "Meteen starten" of "Instellen".
  2. Maak BUSBIB van jou: thema (automatisch/licht/donker), kleurthema met kleurbolletjes, tekengrootte en drie schakelaars (live kaart, minder beweging, hoog contrast). Alles wordt meteen live getoond.
- Op gsm schuift het venster van onderen op, met een smalle merkband bovenaan.
- Update-interval en tijdnotatie zitten niet meer in het welkomstvenster (standaardwaarden; aan te passen in het menu).

## Update 30-11-2026 (6) – opgeruimde structuur en afwerking

- **Structuur:** `css/busbib.css` (was style.css + redesign.css + busbib-huisstijl.css, ongebruikte regels verwijderd), `js/` (app, vertalingen, config, opstart), `docs/`, `tools/` (was python/). Ongebruikte afbeeldingen en iconen verwijderd. Zie `docs/STRUCTUUR.md`.
- **Standaardthema:** rustig leiblauw. **Logo-kleuren volgen nu elk kleurthema** (ook de favicon); PWA-iconen blijven vast.
- **Homepagina:** compacte, afgewerkte kop; nieuw blok "Meer ontdekken" (lijn, halte, foto insturen); kaart met live-bolletje.
- **Gsm:** vaste navigatiebalk onderaan (Home, Lijn, Halte, Menu); geen dubbele menu- en sluitknoppen meer.
- **Voettekst opnieuw:** logo, slogan, sociale media, links (Ontdekken / Meedoen), © Busspotter 95, knop "Steun BUSBIB". "Contact opnemen" verwijderd.
- **Scrollen:** geen globale touch- en scrollwiel-luisteraars meer (zorgden voor haperend/vastlopend scrollen); achtergrond scrolt niet meer mee achter vensters.
- **Touch en muis:** hover-effecten enkel met muis, grotere tikzones op touchscreens.
- **Vertalingen:** ontbrekende en nog Nederlandse teksten vertaald in alle 7 talen, Engels eenvormig (Amerikaans), "…" overal correct.
- **Opslag:** service worker bewaart enkel app-bestanden en max. 10 foto's (≤ 1 MB); datasets niet meer in de cache; oude cachebestanden worden opgeruimd; realtime-momentopname begrensd.
- **PWA-snelkoppelingen:** nog vier (Voertuig zoeken, Live kaart, Lijn zoeken, Halte zoeken) met nieuwe iconen in Windows 11-stijl: blauw, zonder achtergrond, goed leesbaar in lichte én donkere modus. "Foto insturen" en "Menu en instellingen" verwijderd.
- **Voertuigfoto:** op pc staat de foto links en rechts een paneel met "Over deze foto" (fotograaf, datum, plaats) en acties (volledig scherm, delen, op startpagina, downloaden als het mag), met "Foto insturen" onderaan. Op gsm: foto, miniaturen, info als blokjes, vier actieknoppen in een raster en een brede knop "Foto insturen". Geen knoppen meer óp de foto.
- **Lijn zoeken en Halte zoeken herschreven:** kop met icoon, zoekveld met vergrootglas en vaste knop, secties met icoon, nette lege toestand met uitleg ("Tik op de ster…"), "Haltes in de buurt" als kaart met locatie-icoon.
- **Live kaart op volledig scherm:** meer ruimte rond de kaart, compacte kop, filters in één balk direct boven de kaart, afgeronde kaart.
- Deellinks gebruiken nu https://busbib.be/?vehicle=…
- **Aparte pagina's:** Homepagina (/), Lijn zoeken (/line), Halte zoeken (/stop), Menu (/menu), Instellingen (/settings, nieuw) en voertuig (/?vehicle=…). Elke pagina heeft een eigen tabbladnaam, bv. "Lijn zoeken – BUSBIB" of "Voertuig 4452 · VDL-Jonckheere Transit 2000 G – BUSBIB".
- **Zelfde stijl overal:** Menu, Instellingen, Lijn, Halte en vensters (zoals Site-info) hebben dezelfde kop met icoon, dezelfde lijsten en knoppen.
- **Site-info herschreven:** gegroepeerde rijen met iconen (versie, voertuigen, realtime, GitHub, steun), geen externe afbeelding meer.
- **Alle toestellen:** geen inzoomen op iPhone bij invullen, dunne schuifbalken, duidelijke toetsenbordfocus, aangepaste tablet- en liggende gsm-weergave, sneller tekenen van onderdelen buiten beeld, één rustig animatieritme.
- Alle links naar voertuigen en het Python-script verwijzen nu naar https://busbib.be (geen busbibliotheek95.pages.dev meer).
- **Kop overal even groot:** op elke pagina (home, lijn, halte, menu, instellingen, voertuig) dezelfde kop, zodat niets verspringt. Onder 980 px (tablet/gsm) zonder grafisch paneel, compact en rustig. Zoekpagina's netjes uitgelijnd.
- **Logo recht:** het beeldmerk (kop, welkomstscherm, welkomstvenster, voettekst) stond verschoven/scheef door een verkeerde SVG-uitsnede; nu identiek aan het origineel in alle kleurthema's.
- **Instellingen herschreven:** alle keuzes zoals in het welkomstvenster: thema met icoonknoppen, kleurthema met kleurbolletjes, tekengrootte met "Aa"-knoppen, intervallen en tijdnotatie als knoppen, taal als chips. Werkt met muis, touch en pijltjestoetsen.
- **Menu herschreven:** "Snel naar"-tegels (Lijn, Halte, Foto insturen, Instellingen), favoriete voertuigen met uitleg als de lijst leeg is, en een lijst "Meer" (Site-info, Feedback, Gebruiksvoorwaarden, Steun BUSBIB).
- **Iconen in Fluent/iOS-stijl:** alle iconen op de site hebben dezelfde dunne lijn (1,6), afgeronde uiteinden en een zachte duotoon-vulling; icoonvlakken zijn zacht afgerond met een lichte verloopkleur in de themakleur.
- **Kop opnieuw:** logo recht en mooi uitgelijnd; rechts een rustig live-overzicht (aantal voertuigen nu onderweg, bussen en trams met balkjes) in de themakleur, in plaats van de lijnentekening.
- Lijn zoeken en Halte zoeken: minder lege ruimte bovenaan, nu dezelfde opbouw en afstanden als Menu en Instellingen.
- **Minder dubbel:** blok 'Meer ontdekken' op de homepagina weg (zit al in de navigatie); Menu enkel nog Foto insturen en Instellingen + favorieten; voettekst zonder 'Ontdekken'-kolom en zonder 'Foto insturen'; 'Reset website' alleen nog in Instellingen (niet meer in Site-info).
- 20261130-19: realtimekaart toont altijd knoppen naar officiële tracker (vehicletracking.delijn.be) en rittenhistoriek (businfo.be); rittenhistoriek ook op voertuigkaart op de kaart; weer-modal herschreven. Alle 7 talen.
- 20261130-20: voertuigkaart en realtimekaart herschreven (hero met nummer en favorietknop, infovakjes, knoppen met iconen, lijnkop met vertragingslabel).
- 20261130-21: voertuig- en realtimegegevens als lijst onder elkaar (geen blokjes), links onderaan de realtimekaart, kaart opgeschoond (vaste hoogte, nette knoppen, kleinere bronvermelding).
- 20261130-22: restcode van menutegels Lijn/Halte zoeken verwijderd.
- 20261130-23: lijntraject met alle haltes op lijnkaart + haltelijst per richting; 'In de buurt' op realtime kaart (voertuigen binnen 1,5 km); meldknop 'Gegevens kloppen niet?' op voertuigfiche. Alle 7 talen.
- 20261130-24: website afgestemd op huisstijl 2.0: app-iconen en favicon in Standaard (grijsblauw), nieuwe deelafbeelding, theme-color, thema Paars = originele merkkleuren (#7C3AED).
- 20261130-25: PWA klaar voor Microsoft Store: transparante Windows-iconen (16–512) en favicon.ico, uitgebreide manifests (screenshots, share target, web+busbib-links, side panel, handle_links), privacybeleid op /privacy (+ link in footer, 7 talen), Store-teksten en -afbeeldingen in docs/microsoft-store.
- 20261130-26: grafische fixes (gsm-header compacter, kortere zoektekst, paginakoppen, menutegels onder elkaar, geen lege fotokolom, minder witruimte), Windows-tegels (browserconfig + live tegels met wisselende slogans), nieuwe Store-screenshots met echte gegevens (3103, lijn 59).
- 20261130-27: Windows 11-widget 'BUSBIB Live' (Adaptive Card + /api/widget + service worker widget-events, 7 talen, ververst elke 10 min).
- 20261130-28: dubbele uitlegzin in header weg; live kaart: nieuwe werkbalk (één lijn, gelijke hoogte, filter-icoon), kaart met vaste hoogte en afgeronde rand, nette kaartknoppen voor alle kaarten, clusters in themakleur met gloed, geen vlagje in bronvermelding, korte zoektekst op gsm.
- 20261130-29: 'Voertuigen in beeld' herschreven: foto-kaarten met tekst op de foto, veegbaar op gsm, nieuw keuzevenster (zoeken, foto wisselen, volgorde, verwijderen) i.p.v. trage keuzelijsten in instellingen (die liepen vast), instellingen tonen één rij met preview.
- 20261130-30: live-kaart in header herontworpen: pulserend live-bolletje, tijd, groot aantal met optel-animatie, gestapelde balk en tegels voor bussen, trams en overige voertuigen (aantallen kloppen nu samen met het totaal).
- 20261130-31: live-kaart in lichte modus licht en fris.
- 20261130-32: 'Overig' uit de live-kaart gehaald.
- 20261130-33: onbekende voertuigen tellen overal als bus (alle trams staan in de tramlijst); header vernieuwd (groter logo, grote slogan, zoekbalk met knop erin, zachte merkgloed); layout-fixes (segmentknoppen breken niet meer midden in een woord, realtimekaart niet meer onnodig hoog).
- 20261201-01: hoog contrast werkt nu echt (wit/zwart, donkere tekst, dikke randen, onderstreepte links, duidelijke focus) in alle thema's, licht en donker.
- 20261201-02: voertuigkaartje op de kaart past nu volledig (geen afgesneden knoppen/tekst, geen dubbel icoon); moderne zwevende kaartknoppen op alle kaarten; op volledig scherm één vinger om de kaart te verslepen; knop 'Centreer op voertuig' op de voertuigkaart; nieuwe zoektekst bij Lijn zoeken.
- 20261201-03: opgeruimd (17 KB ongebruikte CSS weg), minder cache (max 6 foto's van max 700 KB), één sobere knopstijl overal, minder schaduw/animatie; app heet overal gewoon BUSBIB; nieuwe app-functies: badge met meldingen van favoriete lijnen (ook op de achtergrond), scherm blijft aan bij voertuig volgen, sneltoets '/' voor zoeken, opslaggebruik in Instellingen.
- 20261201-04: aparte pagina Live kaart (/map), op de startpagina een eenvoudige kaartwidget; dobbelsteenknop naast zoeken voor een willekeurig voertuig; vindbare voertuigpagina's /bus/ID en /tram/ID met titel, beschrijving en gestructureerde gegevens voor Google en Gemini, plus sitemap.xml en robots.txt; blok 'Wat is BUSBIB?' met cijfers en weetjes op de startpagina; korte labels in de onderste balk op gsm; ontbrekende vertalingen aangevuld; foto insturen zet grote foto's en iPhone-foto's (HEIC) automatisch om naar JPEG en /photo-upload toont welke Cloudflare-instellingen ontbreken; sobere live-kaart in de kop.
- 20261201-05: nieuwe weerkaart bij het voertuig (weer per uur om aan te tikken, regenkans, vooruitzicht, bewegende lucht per weertype, uurlijst in het weervenster); grote tikkende klok met datum in de live-kaart bovenaan; op gsm verdwijnt de kop op alle pagina's behalve de startpagina; 'Regen' toonde soms 'Neerslag'.
- 20261201-05 (bis): privacypagina in de stijl van de site, licht thema standaard en volgt het gekozen thema (licht/donker/automatisch); knop terug naar BUSBIB; cachetekst klopt weer (6 foto's).
