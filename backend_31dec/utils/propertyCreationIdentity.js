// Ownership is derived exclusively from the verified access token.
export function propertyCreator(user) {
  const role = String(user?.role || '').trim().toLowerCase();
  const mapped = ['agent','team_manager','agency_owner','subagent'].includes(role) ? 'partner' : role === 'owner' ? 'seller' : role;
  const id = user?.id || user?._id;
  if (!/^[a-f0-9]{24}$/i.test(String(id || '')) || !['admin','seller','partner'].includes(mapped)) {
    throw Object.assign(new Error('Authenticated property creator required'), {status: 403});
  }
  return {id, role: mapped};
}
export function normalizeCreationFields(payload) {
  const result = {...payload};
  const location = {...payload.location};
  for (const [key, aliases] of Object.entries({latitude:['latitude','lat'],longitude:['longitude','lng','lon'],isLocationConfirmed:['isLocationConfirmed']})) {
    if (location[key] === undefined) {
      const value = aliases.map(k => payload[k]).find(v => v !== undefined);
      if (value !== undefined) location[key] = value;
    }
  }
  if (Object.keys(location).length) result.location = location;
  if (payload.price && typeof payload.price === 'object') {
    result.price = {...payload.price};
    if (result.price.pricePerSqFt === undefined) result.price.pricePerSqFt = payload.price.pricePerSqft ?? payload.pricePerSqFt ?? payload.pricePerSqft;
    if (result.price.negotiable === undefined && payload.negotiable !== undefined) result.price.negotiable = payload.negotiable;
  }
  return result;
}
export function explicitBoolean(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  return value === true || value === 'true' || value === 1 || value === '1';
}

export async function verifiedPropertyCreator(user) {
  const identity = propertyCreator(user);
  const { getPropertyCreator } = await import("./getPropertyCreator.js");
  const account = await getPropertyCreator(identity.id, identity.role);
  if (!account) throw Object.assign(new Error("Property creator account not found"), {status:404});
  return identity;
}
