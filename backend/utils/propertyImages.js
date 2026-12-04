// Legacy listings use images; newer property schemas use media.images.
// Prefer valid legacy images to preserve existing ordering and response behavior.
export const normalizePropertyImages = (doc = {}) => {
  const normalize = (source) => (Array.isArray(source) ? source : [])
    .map((image) => {
      if (typeof image === 'string') return { url: image.trim() };
      if (!image || typeof image !== 'object') return null;
      const url = [image.url, image.secure_url].find((value) => typeof value === 'string' && value.trim());
      if (!url) return null;
      return { ...image, url: url.trim(), public_id: image.public_id || image.publicId || '' };
    })
    .filter((image) => image?.url);
  const legacy = normalize(doc?.images);
  return legacy.length ? legacy : normalize(doc?.media?.images);
};

export const propertyImageUrl = (doc) => normalizePropertyImages(doc)[0]?.url || '';
