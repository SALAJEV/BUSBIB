# BUSBIB – opbouw van de website

```
index.html              Pagina (één HTML-bestand, met het logo als inline SVG)
sw.js                   Service worker (moet in de hoofdmap staan)
manifest.json           PWA-instellingen (manifest-windows.json: transparante iconen voor Windows)
_redirects              Cloudflare Pages: /line, /stop en /menu naar index.html

css/busbib.css          Alle stijlen in één bestand (basis → vormen → huisstijl → thema's → navigatie → voettekst → homepagina)
js/config.js            Beheerinstellingen (onderhoud, meldingen, Turnstile-sleutel)
js/boot.js              Opstart: onderhoud/browsercontrole, laadt vertalingen en app
js/translations.js      Alle teksten in NL, FR, EN, DE, PL, ES, RU
js/app.js               De app

media/brand/            Logo (beeldmerk SVG), deelafbeelding, iconen, Vice Neon (GTA VI)
media/icons/            Kaarticonen en PWA-snelkoppelingen (shortcuts/)
functions/              Cloudflare-functies (API, foto-upload)
tools/                  Python-hulpscripts (fotoindex bijwerken)
tests/                  Automatische tests (node --test tests/*.mjs)
docs/                   Deze documentatie, wijzigingen en uitleg foto-upload
```

## Kleurthema's en logo
Elk thema zet in `css/busbib.css` (deel 4) zijn accentkleur, merkverloop en de
`--logo-*`-kleuren. Het logo op de site (`#bb-mark` in index.html) en de
favicon volgen automatisch. De PWA-iconen blijven vast.

## Opslag op het toestel
- De service worker bewaart enkel de vaste app-bestanden en hoogstens 10 foto's (elk max. 1 MB).
- Gegevens (voertuigen, lijnen, haltes, realtime) gaan via het netwerk en de gewone browsercache.
- In localStorage staan enkel instellingen, favorieten en een kleine realtime-momentopname (max. ± 250 kB).
