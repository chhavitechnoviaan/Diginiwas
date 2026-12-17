import { propertyImageUrl } from './propertyImages.js';

// Do not coerce objects, booleans, blank strings or non-finite values to numbers.
const numericValue = (value) => {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  if (typeof value === 'string' && !value.trim()) return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
};
const amount = (value) => numericValue(value && typeof value === 'object' ? value.amount : value);
const area = (value) => numericValue(value && typeof value === 'object' ? value.value : value);

export const savedPropertyMediaAndNumbers = (property) => {
  const areas = Array.isArray(property.areaDetails) ? property.areaDetails : [];
  const displayed = areas.find((item) => item?.display) || areas[0];
  return {
    price: amount(property.price) ?? amount(property.rent) ?? 0,
    image: propertyImageUrl(property),
    propertySize: [property.propertySize, property.carpetArea, property.superBuiltupArea, displayed]
      .map(area).find((value) => value !== undefined && value > 0) ?? 0,
  };
};
