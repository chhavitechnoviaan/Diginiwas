import assert from "node:assert/strict";
import test from "node:test";
import { hasPropertyValue, hasVisiblePropertyValue, isZeroPropertyValue, firstPropertyValue, propertyAmount, propertyMoney, propertyDate, propertyList, propertyFurnishing } from "../src/pages/Admin/Property/propertyViewValues.js";

test("blank and placeholder values are excluded", () => {
  for (const value of [null, undefined, "", " ", "—", "-", "N/A", "null", "undefined", "Invalid Date", NaN, Infinity, [], {}]) assert.equal(hasPropertyValue(value), false);
});
test("raw zero is retained for data selection but not displayed", () => {
  for (const value of [0, false, "0", "No", "Immediately", "Plot"]) assert.equal(hasPropertyValue(value), true);
  assert.equal(firstPropertyValue(null, "—", 0, 42), 0);
  assert.equal(firstPropertyValue("", false, true), false);
  for (const value of [0, -0, "0", "0.00", " 00 ", "-0", "0e2"]) {
    assert.equal(isZeroPropertyValue(value), true);
    assert.equal(hasVisiblePropertyValue(value), false);
  }
  for (const value of [false, true, "No", "Yes", 1, "0.01", "1000", "Ground Floor"]) assert.equal(hasVisiblePropertyValue(value), true);
});
test("money does not turn absent values into zero", () => {
  for (const value of [undefined, null, "", " ", "—", "invalid", false, NaN, {}]) assert.equal(propertyMoney(value), "");
  assert.equal(propertyMoney(0), "");
  assert.equal(propertyMoney("0.00"), "");
  assert.equal(propertyMoney(propertyAmount({amount: 1500})), "₹1,500");
  assert.equal(propertyMoney(propertyAmount({frequency:"Monthly"})), "");
});
test("dates, lists and nested furnishing use available values", () => {
  assert.equal(propertyDate("not a date"), "");
  assert.equal(propertyDate(null), "");
  assert.ok(propertyDate("2026-12-16"));
  assert.deepEqual(propertyList(["Gym", "", "—", null, " Lift ", 0, "0"]), ["Gym", "Lift"]);
  assert.deepEqual(propertyList("Gym, , Lift"), ["Gym", "Lift"]);
  assert.equal(propertyFurnishing({status:"Furnished"}), "Furnished");
  assert.equal(propertyFurnishing({}), "");
});
