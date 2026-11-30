import test from "node:test";
import assert from "node:assert/strict";
import { parseDataset, findVehicle, describeVehicle, buildJsonLd, buildSeoBlock } from "../functions/bus/[id].js";

const data = "vehicle_id;bus;license_plate;id_date;ud_date;nickname;yearbuilt;owner;spotted;service_area;specs;hansea_id;intern_id;vin;hide-vin;old_vehicle_id;old_license_plate;operator;notes\n" +
  "689030;Mercedes-Benz Citaro G C2;2-ABC-123;2024-03-01;/;/;2024;bus.be;Ja;Zwevegem;/;/;/;WDB123;1;/;/;bus.be;/\n";

test("voertuigpagina vindt voertuig op nummer en nummerplaat", () => {
  const rows = parseDataset(data);
  assert.equal(findVehicle(rows, "689030").vehicle_id, "689030");
  assert.equal(findVehicle(rows, "2abc123").vehicle_id, "689030");
  assert.equal(findVehicle(rows, "999"), null);
});

test("voertuigpagina heeft titel, beschrijving en gestructureerde gegevens", () => {
  const info = describeVehicle(parseDataset(data)[0], "bus");
  assert.match(info.title, /^Bus 689030 – Mercedes-Benz Citaro G C2 \(2-ABC-123\) \| BUSBIB$/);
  assert.match(info.description, /in dienst sinds 1 maart 2024/);
  assert.equal(info.url, "https://busbib.be/bus/689030");
  assert.equal(info.vin, "", "verborgen VIN mag niet getoond worden");
  const [vehicle, crumbs] = buildJsonLd(info, "bus");
  assert.equal(vehicle["@type"], "Vehicle");
  assert.equal(crumbs["@type"], "BreadcrumbList");
  assert.match(buildSeoBlock(info), /<h1>Bus 689030/);
});
