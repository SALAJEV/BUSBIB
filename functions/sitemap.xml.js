// Sitemap met alle voertuigpagina's (/voertuig/...), voor Google Search Console.
import { loadDataset } from "./voertuig/[id].js";

const SITE = "https://busbib.be";
const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;");

export async function onRequest(context) {
  const origin = new URL(context.request.url).origin;
  const [buses, trams] = await Promise.all([
    loadDataset(origin, "bus", context).catch(() => []),
    loadDataset(origin, "tram", context).catch(() => [])
  ]);
  const urls = [`${SITE}/`, `${SITE}/map`, `${SITE}/line`, `${SITE}/stop`, `${SITE}/privacy`];
  const seen = new Set();
  for (const [kind, rows] of [["bus", buses], ["tram", trams]]) {
    for (const row of rows) {
      const id = String(row.vehicle_id || "").trim();
      if (!id || id === "/" || seen.has(id)) continue;
      seen.add(id);
      urls.push(`${SITE}/voertuig/${encodeURIComponent(id)}`);
    }
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=21600" } });
}
