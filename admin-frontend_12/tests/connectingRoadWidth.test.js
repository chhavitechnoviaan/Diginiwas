import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ROAD_WIDTH_UNITS, loadRoadUnit, roadUnitError, buildConnectingRoadWidth,
} from "../src/pages/Admin/Property/connectingRoadWidth.js";

test("API enum contains only length units", () => {
  assert.deepEqual(ROAD_WIDTH_UNITS, ["Feet", "Meter"]);
});

for (const unit of ROAD_WIDTH_UNITS) {
  test(`valid ${unit} is preserved when loading, editing and saving`, () => {
    assert.equal(loadRoadUnit({ value: 12.5, unit }), unit);
    const form = { roadWidth: "12.5", roadUnit: unit };
    assert.equal(roadUnitError(form), "");
    assert.deepEqual(buildConnectingRoadWidth(form), { value: 12.5, unit });
  });
}

for (const unit of ["Sq. Ft.", "Sq. Meter", "Sq. Yard", "Acre", "Hectare", "Yard", "", undefined, null]) {
  test(`legacy populated width with invalid unit ${String(unit)} requires correction`, () => {
    assert.equal(loadRoadUnit({ value: 20, unit }), "");
    assert.ok(roadUnitError({ roadWidth: 20, roadUnit: unit }));
    assert.throws(() => buildConnectingRoadWidth({ roadWidth: 20, roadUnit: unit }), /Feet or Meter/);
    for (const corrected of ROAD_WIDTH_UNITS) {
      assert.deepEqual(buildConnectingRoadWidth({ roadWidth: 20, roadUnit: corrected }), { value: 20, unit: corrected });
    }
  });
}

test("optional blank width does not prevent draft saves and never sends invalid unit", () => {
  for (const roadWidth of ["", null, undefined]) {
    assert.equal(loadRoadUnit({ value: roadWidth, unit: "Acre" }), "Feet");
    assert.deepEqual(buildConnectingRoadWidth({ roadWidth, roadUnit: "Acre" }), { value: null, unit: "Feet" });
    assert.equal(roadUnitError({ roadWidth, roadUnit: "" }), "");
    assert.deepEqual(buildConnectingRoadWidth({ roadWidth, roadUnit: "Meter" }), { value: null, unit: "Meter" });
  }
  assert.equal(loadRoadUnit(undefined), "Feet");
});

test("numeric zero is not mistaken for a missing width", () => {
  assert.equal(loadRoadUnit({ value: 0, unit: "Acre" }), "");
  assert.throws(() => buildConnectingRoadWidth({ roadWidth: 0, roadUnit: "" }));
  assert.deepEqual(buildConnectingRoadWidth({ roadWidth: 0, roadUnit: "Feet" }), { value: 0, unit: "Feet" });
});

// Source integration checks complement the behavior tests above: all active
// create/update paths must use the same encoder and guard.
for (const [name, handlers, dropdownCount] of [
  ["SalePropertyForm", ["saveDraft", "submit"], 2],
  ["RentalPropertyForm", ["saveDraft", "submit"], 1],
  ["CommercialRentalPropertyForm", ["submitProperty"], 1],
]) {
  test(`${name}: active draft/edit/submit and dropdown wiring`, () => {
    const source = readFileSync(new URL(`../src/pages/Admin/Property/${name}.jsx`, import.meta.url), "utf8");
    const active = source.slice(source.indexOf("import { ROAD_WIDTH_UNITS"));
    assert.match(active, /roadUnit: loadRoadUnit\(p\.specifications\?\.connectingRoadWidth\)/);
    assert.match(active, /connectingRoadWidth: buildConnectingRoadWidth\(form\)/);
    assert.doesNotMatch(active, /unit: form\.roadUnit/);
    assert.ok(active.includes('title="Correct connecting road width"'));
    assert.equal((active.match(/options=\{ROAD_WIDTH_UNITS\}/g) || []).length + (name === "RentalPropertyForm" ? (active.match(/ROAD_WIDTH_UNITS\.map/g) || []).length - 1 : 0), dropdownCount);
    for (const handler of handlers) {
      assert.match(active, new RegExp(`const ${handler} = async \\([^)]*\\) => \\{\\s*const roadError = roadUnitError\\(form\\);\\s*if \\(roadError\\) \\{`));
    }
  });
}
