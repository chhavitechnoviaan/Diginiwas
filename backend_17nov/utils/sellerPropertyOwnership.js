const sellerRole = value => ['seller', 'owner'].includes(String(value ?? '').trim().toLowerCase());
const mongoId = value => {
  const id = String(value ?? '');
  return /^[a-f0-9]{24}$/i.test(id) ? id.toLowerCase() : null;
};

// Only persisted ownership and authenticated identity are trusted. A null
// creator ID with a default role is not evidence of ownership.
export function sellerOwnsProperty(user, property) {
  const id = mongoId(user?.id);
  if (!id || !sellerRole(user?.role) || !property) return false;
  const sources = [
    [property.createdBy?.id, property.createdBy?.role],
    [property.addedBy?.userId, property.addedBy?.role],
  ];
  let matched = false;
  for (const [rawId, role] of sources) {
    if (rawId == null || rawId === '') continue;
    if (mongoId(rawId) !== id || !sellerRole(role)) return false;
    matched = true;
  }
  return matched;
}
