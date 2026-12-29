// Road width is a length, not an area. Keep this aligned with the property API enum.
export const ROAD_WIDTH_UNITS = Object.freeze(["Feet", "Meter"]);
export const ROAD_UNIT_ERROR = "Select Feet or Meter for the connecting road width, or clear the width.";

const hasWidth = (value) => value !== "" && value !== null && value !== undefined;
const validUnit = (unit) => ROAD_WIDTH_UNITS.includes(unit);

// A legacy width with an invalid or missing unit must be confirmed by the admin.
// Never reinterpret an area unit as a length unit.
export function loadRoadUnit(road) {
  if (validUnit(road?.unit)) return road.unit;
  return hasWidth(road?.value) ? "" : "Feet";
}

export function roadUnitError(form) {
  return hasWidth(form.roadWidth) && !validUnit(form.roadUnit) ? ROAD_UNIT_ERROR : "";
}

export function buildConnectingRoadWidth(form) {
  const error = roadUnitError(form);
  if (error) throw new Error(error);
  return {
    value: hasWidth(form.roadWidth) ? Number(form.roadWidth) : null,
    unit: validUnit(form.roadUnit) ? form.roadUnit : "Feet",
  };
}
