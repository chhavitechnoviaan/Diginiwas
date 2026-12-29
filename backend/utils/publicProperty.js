import { areaPricing } from './propertyAreaPricing.js';
import { normalizePropertyImages, propertyImageUrl } from './propertyImages.js';

const pick = (obj, keys) => Object.fromEntries(keys.split(' ').filter(k => Object.hasOwn(obj || {}, k)).map(k => [k, obj[k]]));
export const coordinate = (v, max) => {
  if ((typeof v !== 'number' && typeof v !== 'string') || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
};
export const propertyLocation = (p = {}) => {
  const loc = pick(p.location, 'city state country locality address pinCode society latitude longitude isLocationConfirmed');
  for (const k of ['city','state','country','locality','address','pinCode','society','isLocationConfirmed']) {
    if ((!Object.hasOwn(loc,k) || loc[k] === null || loc[k] === "") && Object.hasOwn(p,k) && p[k] != null && p[k] !== "") loc[k]=p[k];
  }
  loc.latitude = coordinate(loc.latitude,90) ?? coordinate(p.latitude,90);
  loc.longitude = coordinate(loc.longitude,180) ?? coordinate(p.longitude,180);
  return loc;
};
export const distanceBetween = (a,b) => {
  const lat1=coordinate(a?.latitude,90), lon1=coordinate(a?.longitude,180);
  const lat2=coordinate(b?.latitude,90), lon2=coordinate(b?.longitude,180);
  if ([lat1,lon1,lat2,lon2].some(v=>v===null)) return null;
  const rad=v=>v*Math.PI/180;
  const h=Math.sin(rad(lat2-lat1)/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(rad(lon2-lon1)/2)**2;
  return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
};
export const distanceOrder = (a,b) => (a.distanceKm ?? Infinity) === (b.distanceKm ?? Infinity) ? 0 : (a.distanceKm ?? Infinity) < (b.distanceKm ?? Infinity) ? -1 : 1;
export const cityKey = v=>String(v??'').trim().toLowerCase();
export const publicProperty = (p, buyerLocation) => {
  const out=pick(p,'_id propertyId sourceModel title category listingType buildingType propertyType transactionType propertyLength propertyWidth dimensionUnit propertySize sizeUnit projectName developerName description oneLineDescription propertyHighlights priceAdvantages amenities additionalSpaces bhk bedrooms bathrooms balconies parking floorNo totalFloors facing ageOfProperty possessionStatus ownershipType companyLease suitedFor tags status propertyVerificationStatus verified isActive createdAt updatedAt pricePerSqft negotiable bookingAmount superBuiltupArea carpetArea video videoLink');
  const location=propertyLocation(p);
  out.location=location;
  for(const k of ['city','state','country','locality','address','pinCode','latitude','longitude']) out[k]=location[k] ?? null;
  const nested={price:'amount unit pricePerSqFt negotiable',rent:'amount frequency negotiable',maintenance:'amount frequency includedInRent',securityDeposit:'type amount description',availability:'availableFrom availableDate',workspaceFacilities:'officeSpaceType pantry personalWashroom coveredParking openParking powerBackup liftAvailable',specifications:'waterSources locationAdvantages bathrooms coveredParking openParking powerBackup balconies liftAvailable facing view flooring connectingRoadWidth totalFloorCount propertyFloor towerBlock unitNo keepUnitNoPrivate',furnishing:'status items count'};
  for(const [k,keys] of Object.entries(nested)) if(Object.hasOwn(p,k)) out[k]=p[k] && typeof p[k]==='object' ? pick(p[k],keys) : p[k];
  if(out.specifications?.keepUnitNoPrivate) delete out.specifications.unitNo;
  if(out.specifications?.connectingRoadWidth) out.specifications.connectingRoadWidth=pick(out.specifications.connectingRoadWidth,'value unit');
  if(Array.isArray(out.furnishing?.items)) out.furnishing.items=out.furnishing.items.map(i=>typeof i==='object'&&i!==null?pick(i,'name quantity'):i);
  if(Array.isArray(p.areaDetails)) out.areaDetails=p.areaDetails.map(a=>pick(a,'value type unit display _id'));
  else if(Object.hasOwn(p,'areaDetails')) out.areaDetails=p.areaDetails;
  const mediaItem=i=>pick(i,'_id url secure_url publicId public_id category isCover isCoverImage caption title');
  out.images=normalizePropertyImages(p).map(mediaItem);
  if(p.media && typeof p.media==='object') out.media={...pick(p.media,'images videos'),...(Array.isArray(p.media.images)?{images:p.media.images.map(i=>typeof i==='string'?i:mediaItem(i))}:{}),...(Array.isArray(p.media.videos)?{videos:p.media.videos.map(i=>typeof i==='string'?i:mediaItem(i))}:{})};
  out.image=out.images.find(i=>i.isCover||i.isCoverImage)?.url || propertyImageUrl(p);
  out.pricePerSqft=p.pricePerSqft ?? p.price?.pricePerSqFt ?? null;
  out.bedrooms=p.bedrooms ?? p.bhk ?? null;
  out.bathrooms=p.bathrooms ?? p.specifications?.bathrooms ?? null;
  const d=buyerLocation?distanceBetween(buyerLocation,location):p.distanceKm;
  out.distanceKm=Number.isFinite(d)?Number(d.toFixed(2)):null;
  out.sameCity=buyerLocation?Boolean(cityKey(buyerLocation.city)&&cityKey(buyerLocation.city)===cityKey(location.city)):Boolean(p.sameCity);
  if(p.promotion) { out.promotion=pick(p.promotion,'boost featured localityTop sponsored score featureKeys plans expiresAt priorityPlacement'); if(Array.isArray(out.promotion.plans)) out.promotion.plans=out.promotion.plans.map(plan=>pick(plan,'code name expiresAt')); }
  return {...out,...areaPricing(p)};
};
