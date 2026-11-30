# BUSBIB in de Microsoft Store

Alles wat je nodig hebt om BUSBIB als app in de Microsoft Store te zetten: stappen, teksten (NL, EN, FR), afbeeldingen en screenshots.

## Stappen

1. **Upload eerst de nieuwe website** naar busbib.be (Cloudflare Pages). De Store-app laadt de live website, dus manifest, iconen en service worker moeten online staan.
2. **Controleer de app op [pwabuilder.com](https://www.pwabuilder.com):** vul `https://busbib.be` in. Manifest, service worker en beveiliging moeten groen zijn.
3. **Maak een ontwikkelaarsaccount** in [Partner Center](https://partner.microsoft.com/dashboard) en kies *Apps en games > Nieuw product > MSIX- of PWA-app*.
4. **Reserveer de naam** `BUSBIB`.
5. **Kopieer de identiteitsgegevens:** ga in Partner Center naar *Productidentiteit* en kopieer *Package/Identity/Name*, *Publisher* en *Publisher display name*.
6. **Maak het Store-pakket in PWABuilder:**
   - kies *Package for stores > Windows*;
   - vul de 3 gegevens uit stap 5 in, met als versie `1.0.0.0`;
   - download het pakket (`.msixbundle` en `.classic.appxbundle`).
7. **Upload het pakket** in Partner Center bij *Pakketten*.
8. **Vul de Store-vermelding in met de teksten hieronder.**
   - Screenshots staan in `screenshots/`; gebruik de `wide-…`-bestanden van 1920 × 1080.
   - Logo's staan in `afbeeldingen/`.
9. **Vul de leeftijdsclassificatie in.** Dat is de IARC-vragenlijst; zie de antwoorden hieronder.
10. **Dien de app in.** De controle duurt meestal 1 tot 3 werkdagen.

Je app updaten is daarna meestal niet nodig: wijzigingen aan de website verschijnen automatisch in de app. Een nieuw pakket is alleen nodig als je de naam, de iconen of de manifest-ID verandert.

## Vaste gegevens

| Veld | Waarde |
|---|---|
| Productnaam | BUSBIB |
| Categorie | Navigatie en kaarten (secundair: Reizen) |
| Website | https://busbib.be |
| Privacybeleid | https://busbib.be/privacy |
| Ondersteuning / contact | flandribus@gmail.com |
| Copyright | © Busspotter 95 |
| Prijs | Gratis |
| Talen van de app | Nederlands, Frans, Engels, Duits, Pools, Spaans, Russisch |

## Nederlands

**Korte beschrijving**

Elk voertuig. Elk verhaal. Zoek elke bus of tram in België op nummer of nummerplaat, volg voertuigen live op de kaart en bekijk vertrekken, trajecten, foto's en geschiedenis.

**Beschrijving**

BUSBIB is de databank van het openbaar vervoer in België. Typ een voertuignummer, nummerplaat of intern nummer en je ziet meteen alles over die bus of tram: type, bouwjaar, in dienst sinds, eigenaar, foto's en de rit die hij nu rijdt.

Volg alle voertuigen live op de kaart en zie waar jouw bus of tram nu is, met de vertraging, de huidige halte en zelfs het weer op die plek. Zoek een lijn en bekijk het volledige traject met alle haltes, of zoek een halte en zie welke voertuigen er binnenkort vertrekken.

Benieuwd wat er in je buurt rijdt? Met "In de buurt" zie je in één tik welke voertuigen dicht bij je zijn. Bewaar je favoriete voertuigen, lijnen en haltes, vergelijk twee voertuigen naast elkaar en stuur zelf foto's in om de databank aan te vullen.

BUSBIB is gemaakt voor iedereen met interesse in openbaar vervoer: reizigers, busspotters, verzamelaars en vervoerders. De app is snel, werkt ook op een tragere verbinding, past zich aan aan licht en donker en heeft 8 kleurthema's.

BUSBIB is een onafhankelijk project en is niet verbonden aan De Lijn, MIVB/STIB of TEC.

**Functies** (max. 20, elk max. 200 tekens)

1. Zoek elk voertuig op voertuignummer, nummerplaat of intern nummer
2. Voertuigfiche met type, bouwjaar, in dienst sinds, eigenaar, VIN en foto's
3. Live kaart met alle bussen en trams in realtime
4. Realtime rit: lijn, bestemming, vertraging, huidige halte en weer op locatie
5. Volledig traject van een lijn met alle haltes op de kaart
6. Vertrekken per halte
7. In de buurt: voertuigen die nu dicht bij jou rijden
8. Favorieten voor voertuigen, lijnen en haltes
9. Twee voertuigen vergelijken
10. Foto's insturen voor de databank
11. Link naar de officiële De Lijn-tracker en de rittenhistoriek
12. Fouten in een voertuigfiche melden
13. Licht, donker of automatisch, met 8 kleurthema's
14. In 7 talen: Nederlands, Frans, Engels, Duits, Pools, Spaans en Russisch
15. Snelkoppelingen naar zoeken, kaart, lijn en halte
16. Voertuiglinks delen naar de app opent meteen de juiste fiche
17. Snel en licht, zonder account en zonder advertenties
18. Windows 11-widget BUSBIB Live: voertuigen die nu rijden, stiptheid en een wisselende slogan

**Zoektermen** (max. 7)

bus, tram, De Lijn, openbaar vervoer, busspotter, realtime, voertuig

**Wat is er nieuw**

Eerste versie van BUSBIB in de Microsoft Store: live kaart, volledig lijntraject, In de buurt, favorieten en 8 kleurthema's.

## English

**Short description**

Every vehicle. Every story. Look up any bus or tram in Belgium by fleet number or license plate, follow vehicles live on the map and see departures, routes, photos and history.

**Description**

BUSBIB is the public transport database for Belgium. Type a fleet number, license plate or internal number and instantly see everything about that bus or tram: model, year, in service since, operator, photos and the trip it is running right now.

Follow all vehicles live on the map and see where your bus or tram is, with its delay, current stop and even the weather at that spot. Search for a line to see the full route with every stop, or search for a stop to see which vehicles depart soon.

Curious what is running near you? "Nearby" shows the vehicles closest to you in one tap. Save your favorite vehicles, lines and stops, compare two vehicles side by side and submit your own photos to grow the database.

BUSBIB is made for everyone who loves public transport: travelers, bus spotters, collectors and operators. It is fast, works on slower connections, adapts to light and dark mode and comes with 8 color themes.

BUSBIB is an independent project and is not affiliated with De Lijn, STIB/MIVB or TEC.

**Features**

1. Look up any vehicle by fleet number, license plate or internal number
2. Vehicle profile with model, year, in service since, operator, VIN and photos
3. Live map with every bus and tram in real time
4. Live trip: line, destination, delay, current stop and local weather
5. Full line route with every stop on the map
6. Departures per stop
7. Nearby: vehicles running close to you right now
8. Favorites for vehicles, lines and stops
9. Compare two vehicles
10. Submit photos to the database
11. Links to the official De Lijn tracker and trip history
12. Report incorrect vehicle data
13. Light, dark or automatic, with 8 color themes
14. Available in 7 languages
15. Shortcuts to search, map, line and stop
16. Sharing a vehicle link to the app opens the right profile
17. Fast and light, no account and no ads
18. Windows 11 widget BUSBIB Live: vehicles on the road, punctuality and a rotating slogan

**Search terms**

bus, tram, public transport, De Lijn, bus spotting, real time, Belgium

## Français

**Description courte**

Chaque véhicule. Chaque histoire. Recherchez n'importe quel bus ou tram en Belgique par numéro ou plaque, suivez les véhicules en direct sur la carte et consultez départs, parcours, photos et historique.

**Description**

BUSBIB est la base de données des transports publics en Belgique. Saisissez un numéro de véhicule, une plaque ou un numéro interne et découvrez tout sur ce bus ou tram : modèle, année, mise en service, exploitant, photos et le trajet qu'il effectue en ce moment.

Suivez tous les véhicules en direct sur la carte, avec le retard, l'arrêt actuel et même la météo sur place. Recherchez une ligne pour voir son parcours complet avec tous les arrêts, ou un arrêt pour voir les prochains départs. « À proximité » affiche en un geste les véhicules les plus proches de vous.

Enregistrez vos véhicules, lignes et arrêts favoris, comparez deux véhicules et envoyez vos propres photos. Rapide, sans compte et sans publicité, en mode clair ou sombre avec 8 thèmes de couleur.

BUSBIB est un projet indépendant, sans lien avec De Lijn, la STIB/MIVB ou le TEC.

**Termes de recherche**

bus, tram, transport public, De Lijn, temps réel, véhicule, Belgique

## Windows 11-widget

BUSBIB heeft een eigen widget, **BUSBIB Live**. Die toont:

- hoeveel voertuigen nu rijden, met het aantal bussen en trams;
- hoeveel procent op tijd is;
- een slogan die elke 10 minuten wisselt;
- knoppen om BUSBIB te openen of een voertuig te zoeken.

Zo voeg je hem toe:

1. Installeer de app via de Store of via Edge.
2. Open het widgetbord met Windows + W.
3. Klik op **+** en kies **BUSBIB Live**.

De widget ververst zichzelf ongeveer elke 10 minuten. Voorbeeld: `widgets/voorbeeld-medium.png`.

## Leeftijdsclassificatie (IARC)

Beantwoord de vragenlijst zo:

- Geweld, seks, grof taalgebruik, drugs en gokken: nee.
- Gebruikers kunnen met elkaar communiceren: nee.
- Gebruikers kunnen inhoud delen: ja, foto's insturen. Elke foto wordt eerst nagekeken voor hij online komt.
- De app deelt de locatie van de gebruiker met anderen: nee.
- Digitale aankopen: nee.

Verwachte classificatie: 3+ (PEGI 3).

## Afbeeldingen

| Bestand | Waar in Partner Center |
|---|---|
| `afbeeldingen/app-logo-300x300-transparant.png` | Store-logo 1:1 (300 × 300) |
| `afbeeldingen/box-art-1080x1080.png` / `box-art-2160x2160.png` | Box art 1:1 |
| `afbeeldingen/poster-720x1080.png` | Poster art 2:3 |
| `afbeeldingen/hero-3840x2160.png` | Hero-afbeelding 16:9 (aanbevolen voor uitgelichte plaatsing) |
| `screenshots/wide-*.png` | Screenshots voor pc (1920 × 1080, donker en licht) |
| `screenshots/narrow-*.png` | Screenshots voor gsm (1080 × 1920) |

De screenshots zijn gemaakt zonder livekaart. Voor de mooiste Store-pagina kun je op busbib.be zelf 1 of 2 screenshots met de livekaart erbij maken (1920 × 1080, met Windows + Shift + S).
