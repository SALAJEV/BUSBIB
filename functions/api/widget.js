// BUSBIB Live – gegevens voor de Windows 11-widget (Adaptive Card data).
// Telt de voertuigen die nu live rijden (bus/tram), de stiptheid en kiest een wisselende slogan.
const CACHE_SECONDS = 60;
const TEXT = {
  nl: { live: "Nu live", onderweg: "voertuigen onderweg", bussen: "Bussen", trams: "Trams", optijd: "Op tijd", open: "Open BUSBIB", zoek: "Zoek voertuig", update: "Bijgewerkt", offline: "Live data even niet beschikbaar",
        slogans: ["Elk voertuig. Elk verhaal.", "Zoek. Vind. Vergelijk.", "Volgende halte: BUSBIB.", "Bus, tram en meer – in één databank.", "Elk voertuig, één zoekbalk.", "Van halte tot archief."] },
  fr: { live: "En direct", onderweg: "véhicules en route", bussen: "Bus", trams: "Trams", optijd: "À l'heure", open: "Ouvrir BUSBIB", zoek: "Chercher", update: "Mis à jour", offline: "Données en direct indisponibles",
        slogans: ["Chaque véhicule. Chaque histoire.", "Chercher. Trouver. Comparer.", "Prochain arrêt : BUSBIB.", "Bus, tram et plus – une seule base de données."] },
  en: { live: "Live now", onderweg: "vehicles on the road", bussen: "Buses", trams: "Trams", optijd: "On time", open: "Open BUSBIB", zoek: "Find vehicle", update: "Updated", offline: "Live data unavailable",
        slogans: ["Every vehicle. Every story.", "Search. Find. Compare.", "Next stop: BUSBIB.", "Bus, tram and more – in one database."] },
  de: { live: "Jetzt live", onderweg: "Fahrzeuge unterwegs", bussen: "Busse", trams: "Trams", optijd: "Pünktlich", open: "BUSBIB öffnen", zoek: "Fahrzeug suchen", update: "Aktualisiert", offline: "Live-Daten nicht verfügbar",
        slogans: ["Jedes Fahrzeug. Jede Geschichte.", "Suchen. Finden. Vergleichen.", "Nächster Halt: BUSBIB."] },
  pl: { live: "Na żywo", onderweg: "pojazdów w trasie", bussen: "Autobusy", trams: "Tramwaje", optijd: "Punktualnie", open: "Otwórz BUSBIB", zoek: "Szukaj pojazdu", update: "Aktualizacja", offline: "Dane na żywo niedostępne",
        slogans: ["Każdy pojazd. Każda historia.", "Szukaj. Znajdź. Porównaj."] },
  es: { live: "En directo", onderweg: "vehículos en ruta", bussen: "Autobuses", trams: "Tranvías", optijd: "Puntual", open: "Abrir BUSBIB", zoek: "Buscar vehículo", update: "Actualizado", offline: "Datos en directo no disponibles",
        slogans: ["Cada vehículo. Cada historia.", "Busca. Encuentra. Compara."] },
  ru: { live: "Сейчас", onderweg: "транспорта в пути", bussen: "Автобусы", trams: "Трамваи", optijd: "Вовремя", open: "Открыть BUSBIB", zoek: "Найти", update: "Обновлено", offline: "Нет данных онлайн",
        slogans: ["Каждый транспорт. Каждая история.", "Ищи. Находи. Сравнивай."] }
};

const TIPS = {"nl": ["Typ een nummerplaat om een voertuig te vinden.", "Tik op een voertuig op de kaart voor zijn hele verhaal.", "Bewaar je favoriete lijnen in het menu.", "Druk op de dobbelsteen voor een willekeurig voertuig."], "fr": ["Tapez une plaque pour trouver un véhicule.", "Touchez un véhicule sur la carte pour son histoire.", "Enregistrez vos lignes favorites dans le menu."], "en": ["Type a licence plate to find a vehicle.", "Tap a vehicle on the map for its full story.", "Save your favourite lines in the menu."], "de": ["Gib ein Kennzeichen ein, um ein Fahrzeug zu finden.", "Tippe auf ein Fahrzeug auf der Karte für seine Geschichte.", "Speichere deine Lieblingslinien im Menü."], "pl": ["Wpisz numer rejestracyjny, aby znaleźć pojazd.", "Dotknij pojazdu na mapie, aby poznać jego historię."], "es": ["Escribe una matrícula para encontrar un vehículo.", "Toca un vehículo en el mapa para ver su historia."], "ru": ["Введите номер, чтобы найти транспорт.", "Нажмите на транспорт на карте, чтобы узнать его историю."]};
const TIP_LABEL = {"nl": "Tip", "fr": "Astuce", "en": "Tip", "de": "Tipp", "pl": "Wskazówka", "es": "Consejo", "ru": "Совет"};
const QUICK = {"nl": ["Snel naar", "Live kaart", "Lijn zoeken", "Halte zoeken", "Verras me"], "fr": ["Accès rapide", "Carte en direct", "Ligne", "Arrêt", "Surprends-moi"], "en": ["Quick links", "Live map", "Find line", "Find stop", "Surprise me"], "de": ["Schnellzugriff", "Live-Karte", "Linie suchen", "Halt suchen", "Überrasch mich"], "pl": ["Na skróty", "Mapa na żywo", "Linia", "Przystanek", "Zaskocz mnie"], "es": ["Acceso rápido", "Mapa en directo", "Buscar línea", "Buscar parada", "Sorpréndeme"], "ru": ["Быстро", "Живая карта", "Линия", "Остановка", "Удиви меня"]};

export function pickLanguage(header = "") {
  for (const part of String(header).toLowerCase().split(",")) {
    const code = part.trim().slice(0, 2);
    if (TEXT[code]) return code;
  }
  return "nl";
}

const normId = (value) => String(value ?? "").replace(/[^0-9a-z]/gi, "").replace(/^0+/, "").toLowerCase();

export function summarizeFeed(feed, tramIds = new Set()) {
  const entities = Array.isArray(feed?.entity) ? feed.entity : [];
  const vehicles = new Set();
  let trams = 0;
  let onTime = 0;
  let withDelay = 0;
  for (const entity of entities) {
    const vp = entity?.vehicle || entity?.vehiclePosition || entity?.vehicle_position;
    if (vp?.position) {
      const d = vp.vehicle || vp.vehicleDescriptor || vp.vehicle_descriptor || {};
      const id = normId(d.id || d.vehicleId || d.vehicle_id || d.label);
      if (id && !vehicles.has(id)) {
        vehicles.add(id);
        if (tramIds.has(id)) trams += 1;
      }
    }
    const tu = entity?.tripUpdate || entity?.trip_update;
    const updates = tu?.stopTimeUpdate || tu?.stop_time_update;
    if (Array.isArray(updates) && updates.length) {
      const first = updates[0];
      const delay = Number(first?.departure?.delay ?? first?.arrival?.delay ?? tu?.delay);
      if (Number.isFinite(delay)) {
        withDelay += 1;
        if (delay <= 180 && delay >= -60) onTime += 1;
      }
    }
  }
  return {
    vehicles: vehicles.size,
    trams,
    buses: vehicles.size - trams,
    onTimePct: withDelay ? Math.round((onTime / withDelay) * 100) : null
  };
}

export function parseTramIds(text = "") {
  const ids = new Set();
  String(text).split(/\r?\n/).slice(1).forEach((line) => {
    const id = normId(line.split(";")[0]);
    if (id) ids.add(id);
  });
  return ids;
}

export function buildWidgetData(summary, lang, now = new Date()) {
  const t = TEXT[lang] || TEXT.nl;
  const slot = Math.floor(now.getTime() / (10 * 60 * 1000));
  const fmt = (n) => (n === null || n === undefined ? "–" : new Intl.NumberFormat(lang === "en" ? "en-US" : `${lang}-BE`).format(n));
  const time = new Intl.DateTimeFormat("nl-BE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" }).format(now);
  const ok = summary && summary.vehicles > 0;
  return {
    brand: "BUSBIB",
    logo: "https://busbib.be/windows/widget/logo-256.png",
    background: "https://busbib.be/windows/widget/achtergrond.png",
    live: t.live,
    isLive: Boolean(ok),
    vehicles: ok ? fmt(summary.vehicles) : "–",
    vehiclesLabel: ok ? t.onderweg : t.offline,
    buses: ok ? fmt(summary.buses) : "–",
    busesLabel: t.bussen,
    trams: ok ? fmt(summary.trams) : "–",
    tramsLabel: t.trams,
    onTime: ok && summary.onTimePct !== null ? `${summary.onTimePct}%` : "–",
    onTimeLabel: t.optijd,
    slogan: t.slogans[slot % t.slogans.length],
    updated: `${t.update} ${time}`,
    openLabel: t.open,
    searchLabel: t.zoek,
    time,
    busesWeight: ok ? String(Math.max(1, summary.buses)) : "1",
    tramsWeight: ok ? String(Math.max(0, summary.trams)) : "0",
    hasTrams: Boolean(ok && summary.trams > 0),
    tipLabel: TIP_LABEL[lang] || TIP_LABEL.nl,
    tip: (TIPS[lang] || TIPS.nl)[slot % (TIPS[lang] || TIPS.nl).length],
    quickLabel: (QUICK[lang] || QUICK.nl)[0],
    mapLabel: (QUICK[lang] || QUICK.nl)[1],
    lineLabel: (QUICK[lang] || QUICK.nl)[2],
    stopLabel: (QUICK[lang] || QUICK.nl)[3],
    randomLabel: (QUICK[lang] || QUICK.nl)[4],
    openUrl: "https://busbib.be/?source=widget",
    searchUrl: "https://busbib.be/?action=search&source=widget"
  };
}

export async function onRequest({ request }) {
  const url = new URL(request.url);
  const lang = pickLanguage(url.searchParams.get("lang") || request.headers.get("Accept-Language"));
  let summary = null;
  try {
    const [feedRes, tramsRes] = await Promise.all([
      fetch(`${url.origin}/api?resource=realtime`, { headers: { Accept: "application/json" } }),
      fetch(`${url.origin}/dataset/trams.txt`).catch(() => null)
    ]);
    if (feedRes.ok) {
      const tramIds = tramsRes && tramsRes.ok ? parseTramIds(await tramsRes.text()) : new Set();
      summary = summarizeFeed(await feedRes.json(), tramIds);
    }
  } catch (error) {
    console.error("Widget: live data mislukt", error);
  }
  // Laatste goede telling bewaren; lukt de live data even niet, dan tonen we die (zonder "Nu live").
  const lastGoodKey = new Request(`${url.origin}/__widget-last-good`);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  let stale = false;
  let staleAt = null;
  if (summary && summary.vehicles > 0) {
    if (cache) await cache.put(lastGoodKey, new Response(JSON.stringify({ summary, at: Date.now() }), { headers: { "Cache-Control": "public, max-age=21600" } })).catch(() => {});
  } else if (cache) {
    const cached = await cache.match(lastGoodKey).catch(() => null);
    if (cached) {
      try {
        const saved = await cached.json();
        summary = saved.summary;
        staleAt = new Date(saved.at);
        stale = true;
      } catch (_) {}
    }
  }
  const data = buildWidgetData(summary, lang, staleAt || new Date());
  if (stale) data.isLive = false;
  return new Response(JSON.stringify(data), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${stale ? 30 : CACHE_SECONDS}`,
      "Access-Control-Allow-Origin": "*",
      Vary: "Accept-Language"
    }
  });
}
