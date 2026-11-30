// Vindbare voertuigpagina's: /bus/689030 en /tram/6002.
// De server vult titel, beschrijving, gestructureerde gegevens en een tekstblok met de echte
// gegevens in, zodat Google, Gemini en andere zoekmachines de pagina zonder JavaScript begrijpen.
// Daarna neemt de gewone BUSBIB-app het over.
const SITE = "https://busbib.be";
const DATA_TTL = 6 * 60 * 60;
const MONTHS = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

const clean = (value) => {
  const text = String(value ?? "").trim();
  return text === "/" || text === "-" ? "" : text;
};
export const normId = (value) => String(value ?? "").replace(/[^0-9a-z]/gi, "").replace(/^0+(?=\d)/, "").toLowerCase();
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function parseDataset(text = "") {
  const lines = String(text).split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return [];
  const header = lines[0].split(";").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split(";");
    const row = {};
    header.forEach((key, index) => { row[key] = clean(cells[index]); });
    return row;
  });
}

export function formatDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean(value));
  if (!match) return clean(value);
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}

export function findVehicle(rows, id) {
  const wanted = normId(id);
  if (!wanted) return null;
  return rows.find((row) => normId(row.vehicle_id) === wanted)
    || rows.find((row) => normId(row.license_plate) === wanted)
    || rows.find((row) => normId(row.intern_id) === wanted)
    || null;
}

export function describeVehicle(row, kind) {
  const label = kind === "tram" ? "Tram" : "Bus";
  const id = clean(row.vehicle_id);
  const model = clean(row.bus || row.tram || row.type);
  const owner = clean(row.owner || row.operator);
  const plate = clean(row.license_plate);
  const since = formatDate(row.id_date);
  const until = formatDate(row.ud_date);
  const year = clean(row.yearbuilt);
  const area = clean(row.service_area);
  const nickname = clean(row.nickname);
  const vin = ["1", "ja", "yes", "true"].includes(clean(row["hide-vin"]).toLowerCase()) ? "" : clean(row.vin);
  const parts = [`${label} ${id}`];
  if (model) parts.push(`is een ${model}`);
  if (owner) parts.push(`van ${owner}`);
  let sentence = parts.join(" ");
  const extra = [];
  if (since) extra.push(`in dienst sinds ${since}`);
  if (until) extra.push(`uit dienst sinds ${until}`);
  if (plate) extra.push(`nummerplaat ${plate}`);
  if (year) extra.push(`bouwjaar ${year}`);
  if (area) extra.push(`werkgebied ${area}`);
  if (extra.length) sentence += `, ${extra.join(", ")}`;
  sentence += ".";
  return {
    label, id, model, owner, plate, since, until, year, area, nickname, vin,
    title: `${label} ${id}${model ? ` – ${model}` : ""}${plate ? ` (${plate})` : ""} | BUSBIB`,
    description: `${sentence} Bekijk foto's, alle gegevens en de live positie van ${label.toLowerCase()} ${id} op BUSBIB.`,
    sentence,
    url: `${SITE}/${kind}/${encodeURIComponent(id)}`
  };
}

export function buildJsonLd(info, kind) {
  const vehicle = {
    "@context": "https://schema.org",
    "@type": "Vehicle",
    name: `${info.label} ${info.id}`,
    url: info.url,
    description: info.sentence,
    vehicleConfiguration: kind === "tram" ? "Tram" : "Bus",
    identifier: info.id
  };
  if (info.model) vehicle.model = info.model;
  if (info.model) vehicle.manufacturer = { "@type": "Organization", name: info.model.split(/[\s-]/)[0] };
  if (info.year) vehicle.productionDate = info.year;
  if (info.since) vehicle.purchaseDate = info.since;
  if (info.vin) vehicle.vehicleIdentificationNumber = info.vin;
  if (info.plate) vehicle.additionalProperty = [{ "@type": "PropertyValue", name: "Nummerplaat", value: info.plate }];
  if (info.owner) vehicle.brand = { "@type": "Organization", name: info.owner };
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "BUSBIB", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: kind === "tram" ? "Trams" : "Bussen", item: `${SITE}/` },
      { "@type": "ListItem", position: 3, name: `${info.label} ${info.id}`, item: info.url }
    ]
  };
  return [vehicle, breadcrumbs];
}

export function buildSeoBlock(info) {
  const rows = [
    ["Type", info.model], ["Eigenaar", info.owner], ["Nummerplaat", info.plate], ["In dienst sinds", info.since],
    ["Uit dienst", info.until], ["Bouwjaar", info.year], ["Werkgebied", info.area], ["Bijnaam", info.nickname], ["VIN", info.vin]
  ].filter(([, value]) => value);
  return `<article id="bbSeoVehicle" class="bb-seo-vehicle" aria-label="${esc(info.label)} ${esc(info.id)}">
  <h1>${esc(info.label)} ${esc(info.id)}${info.model ? ` – ${esc(info.model)}` : ""}</h1>
  <p>${esc(info.sentence)}</p>
  <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
  <p><a href="/?vehicle=${encodeURIComponent(info.id)}">Bekijk ${esc(info.label.toLowerCase())} ${esc(info.id)} live in BUSBIB</a></p>
</article>`;
}

export async function loadDataset(origin, kind, context) {
  const file = kind === "tram" ? "trams.txt" : "buses.txt";
  const url = `${origin}/dataset/${file}`;
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(`${origin}/__seo-cache/${file}`);
  let response = cache ? await cache.match(cacheKey) : null;
  if (!response) {
    const fresh = await fetch(url);
    if (!fresh.ok) return [];
    response = new Response(await fresh.text(), { headers: { "Cache-Control": `public, max-age=${DATA_TTL}` } });
    if (cache && context?.waitUntil) context.waitUntil(cache.put(cacheKey, response.clone()));
  }
  return parseDataset(await response.text());
}

export function kindFromUrl(url) {
  return new URL(url).pathname.startsWith("/tram/") ? "tram" : "bus";
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const url = new URL(request.url);
  const kind = kindFromUrl(request.url);
  const id = decodeURIComponent(String(params?.id || "")).trim();
  const shell = await env.ASSETS.fetch(new Request(`${url.origin}/`));
  let rows = [];
  try { rows = await loadDataset(url.origin, kind, context); } catch (error) { console.error("SEO: dataset laden mislukt", error); }
  let row = findVehicle(rows, id);
  // Een tram die per ongeluk via /bus/ gevraagd wordt (of omgekeerd): stuur door naar het juiste adres.
  if (!row) {
    const otherKind = kind === "tram" ? "bus" : "tram";
    const otherRows = await loadDataset(url.origin, otherKind, context).catch(() => []);
    const other = findVehicle(otherRows, id);
    if (other) return Response.redirect(`${url.origin}/${otherKind}/${encodeURIComponent(clean(other.vehicle_id))}`, 301);
  }
  if (row && clean(row.vehicle_id) !== id) {
    return Response.redirect(`${url.origin}/${kind}/${encodeURIComponent(clean(row.vehicle_id))}`, 301);
  }
  // index.html heeft zelf al <base href="/">, dus relatieve paden werken ook op /bus/ID.
  const base = new HTMLRewriter();
  if (!row) {
    const notFound = base.on("head", { element(el) { el.append('<meta name="robots" content="noindex">', { html: true }); } }).transform(shell);
    return new Response(notFound.body, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  const info = describeVehicle(row, kind);
  const jsonLd = buildJsonLd(info, kind).map((item) => `<script type="application/ld+json">${JSON.stringify(item).replace(/</g, "\\u003c")}</script>`).join("");
  const transformed = base
    .on("title", { element(el) { el.setInnerContent(info.title); } })
    .on('meta[name="description"]', { element(el) { el.setAttribute("content", info.description); } })
    .on('meta[property="og:title"]', { element(el) { el.setAttribute("content", info.title); } })
    .on('meta[property="og:description"]', { element(el) { el.setAttribute("content", info.description); } })
    .on('meta[property="og:type"]', { element(el) { el.setAttribute("content", "article"); } })
    .on("head", { element(el) {
      el.append(`<link rel="canonical" href="${esc(info.url)}"><meta property="og:url" content="${esc(info.url)}">${jsonLd}`, { html: true });
    } })
    .on("#routePageOutlet", { element(el) { el.before(buildSeoBlock(info), { html: true }); } })
    .transform(shell);
  const headers = new Headers(transformed.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "public, max-age=600");
  return new Response(transformed.body, { status: 200, headers });
}
