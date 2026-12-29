// Distinguish raw data presence from display eligibility. Zero is retained
// for fallback selection, coordinates and calculations, but hidden in detail cards.
export function hasPropertyValue(value) {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "boolean") return true;
  if (typeof value !== "string") return false;
  const text = value.trim();
  return text.length > 0 && !/^(?:[-–—]+|n\/?a|not available|null|undefined|nan|invalid date)$/i.test(text);
}

export function isZeroPropertyValue(value) {
  return (typeof value === "number" || typeof value === "string") &&
    hasPropertyValue(value) && Number(value) === 0;
}

export function hasVisiblePropertyValue(value) {
  return hasPropertyValue(value) && !isZeroPropertyValue(value);
}

export function firstPropertyValue(...values) {
  return values.find(hasPropertyValue) ?? "";
}

export function propertyAmount(value) {
  return value && typeof value === "object" ? value.amount : value;
}

export function propertyMoney(value) {
  if (!hasVisiblePropertyValue(value) || typeof value === "boolean") return "";
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toLocaleString("en-IN")}` : "";
}

export function propertyDate(value) {
  if (!hasVisiblePropertyValue(value) || typeof value === "boolean") return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString("en-IN") : "";
}

export function propertyList(value) {
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return list.filter((item) => typeof item !== "boolean" && hasVisiblePropertyValue(item)).map((item) => typeof item === "string" ? item.trim() : item);
}

export function propertyFurnishing(value) {
  return firstPropertyValue(value?.status, value);
}
