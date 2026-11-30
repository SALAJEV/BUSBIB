import test from "node:test";
import assert from "node:assert/strict";
import { summarizeFeed, parseTramIds, buildWidgetData, pickLanguage } from "../functions/api/widget.js";
import { readFileSync } from "node:fs";

test("telt unieke live voertuigen, trams en stiptheid", () => {
  const feed = { entity: [
    { vehicle: { vehicle: { id: "4452" }, position: { latitude: 51, longitude: 3 } } },
    { vehicle: { vehicle: { id: "4452" }, position: { latitude: 51, longitude: 3 } } },
    { vehicle: { vehicle: { id: "07001" }, position: { latitude: 51, longitude: 3 } } },
    { tripUpdate: { stopTimeUpdate: [{ departure: { delay: 60 } }] } },
    { tripUpdate: { stopTimeUpdate: [{ departure: { delay: 600 } }] } }
  ] };
  const s = summarizeFeed(feed, parseTramIds("vehicle_id;tram\n7001;Flexity"));
  assert.deepEqual(s, { vehicles: 2, trams: 1, buses: 1, onTimePct: 50 });
});

test("widgetdata in de juiste taal, met fallback zonder live data", () => {
  assert.equal(pickLanguage("fr-BE,fr;q=0.9"), "fr");
  assert.equal(pickLanguage("ja"), "nl");
  const ok = buildWidgetData({ vehicles: 1284, buses: 1163, trams: 121, onTimePct: 87 }, "nl", new Date("2026-11-30T21:40:00Z"));
  assert.equal(ok.vehicles, "1.284");
  assert.equal(ok.onTime, "87%");
  assert.equal(ok.isLive, true);
  const off = buildWidgetData(null, "en");
  assert.equal(off.isLive, false);
  assert.equal(off.vehicles, "–");
});

test("Adaptive Card-template is geldig en gebruikt alle datavelden", () => {
  const card = JSON.parse(readFileSync(new URL("../widgets/busbib-live.json", import.meta.url), "utf8"));
  assert.equal(card.type, "AdaptiveCard");
  const text = JSON.stringify(card);
  for (const key of Object.keys(buildWidgetData(null, "nl"))) {
    if (["openUrl", "searchUrl"].includes(key)) continue;
    assert.ok(text.includes("${" + key + "}"), key);
  }
  const manifest = JSON.parse(readFileSync(new URL("../manifest-windows.json", import.meta.url), "utf8"));
  assert.equal(manifest.widgets[0].tag, "busbib-live");
});
