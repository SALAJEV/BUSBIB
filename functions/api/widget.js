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
    logo: "https://busbib.be/widgets/logo-256.png",
    background: "https://busbib.be/widgets/achtergrond.png",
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
  return new Response(JSON.stringify(buildWidgetData(summary, lang)), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${CACHE_SECONDS}`,
      "Access-Control-Allow-Origin": "*",
      Vary: "Accept-Language"
    }
  });
}
