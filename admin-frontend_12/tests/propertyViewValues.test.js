import assert from "node:assert/strict";
import test from "node:test";
import { hasPropertyValue, firstPropertyValue, propertyAmount, propertyMoney, propertyDate, propertyList, propertyFurnishing } from "../src/pages/Admin/Property/propertyViewValues.js";

test("blank and placeholder values are excluded", () => {
  for (const value of [null, undefined, "", " ", "—", "-", "N/A", "null", "undefined", "Invalid Date", NaN, Infinity, [], {}]) assert.equal(hasPropertyValue(value), false);
});
test("meaningful zero, false, and real text are retained", () => {
  for (const value of [0, false, "0", "No", "Immediately", "Plot"]) assert.equal(hasPropertyValue(value), true);
  assert.equal(firstPropertyValue(null, "—", 0, 42), 0);
  assert.equal(firstPropertyValue("", false, true), false);
});
test("money does not turn absent values into zero", () => {
  for (const value of [undefined, null, "", " ", "—", "invalid", false, NaN, {}]) assert.equal(propertyMoney(value), "");
  assert.equal(propertyMoney(0), "₹0");
  assert.equal(propertyMoney(propertyAmount({amount: 1500})), "₹1,500");
  assert.equal(propertyMoney(propertyAmount({frequency:"Monthly"})), "");
});
test("dates, lists and nested furnishing use available values", () => {
  assert.equal(propertyDate("not a date"), "");
  assert.equal(propertyDate(null), "");
  assert.ok(propertyDate("2026-12-16"));
  assert.deepEqual(propertyList(["Gym", "", "—", null, " Lift "]), ["Gym", "Lift"]);
  assert.deepEqual(propertyList("Gym, , Lift"), ["Gym", "Lift"]);
  assert.equal(propertyFurnishing({status:"Furnished"}), "Furnished");
  assert.equal(propertyFurnishing({}), "");
});
