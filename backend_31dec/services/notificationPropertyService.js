import mongoose from 'mongoose';
import Property from '../models/NewProperty.js';
import Lead from '../models/Lead.js';
import Visit from '../models/Visit.js';
import SavedProperty from '../models/SavedProperty.js';
import PromotionRequest from '../models/PromotionRequest.js';
import SellerBoostRequest from '../models/SellerBoostRequest.js';
import LeadRefundRequest from '../models/LeadRefundRequest.js';
import CreditTransaction from '../models/CreditTransaction.js';
import PropertyOffer from '../models/PropertyOffer.js';
import { publicProperty } from '../utils/publicProperty.js';
import { publicListing } from '../utils/insightRules.js';
import { sellerOwnsProperty } from '../utils/sellerPropertyOwnership.js';

const propertyModels = new Set(['newproperty','property','residentialsaleproperty','commercialsaleproperty','rentalproperty','commercialrentalproperty']);
const models = {visit:Visit,lead:Lead,savedproperty:SavedProperty,promotionrequest:PromotionRequest,sellerboostrequest:SellerBoostRequest,leadrefundrequest:LeadRefundRequest,credittransaction:CreditTransaction,propertyoffer:PropertyOffer};
const modelKey = v => String(v ?? '').toLowerCase();
const validId = v => /^[a-f0-9]{24}$/i.test(String(v ?? ''));
const plain = value => typeof value?.toObject === 'function' ? value.toObject() : value;
const pick = (value, keys) => Object.fromEntries(keys.split(' ').filter(k => Object.hasOwn(value || {}, k)).map(k => [k, value[k]]));
const httpUrl = value => typeof value === 'string' && /^https?:\/\/[^\s]+$/i.test(value.trim()) ? value.trim() : '';
const mediaItem = (value) => {
  const url = httpUrl(typeof value === 'string' ? value : value?.url || value?.secure_url);
  return url ? {...pick(value, '_id publicId public_id category isCover isCoverImage caption title name mimeType'), url} : null;
};
const uniqueMedia = (...sources) => {
  const result = new Map();
  for (const source of sources) for (const raw of Array.isArray(source) ? source : []) {
    const item = mediaItem(raw); if (!item) continue;
    const prev = result.get(item.url);
    result.set(item.url, prev ? {...prev, ...item, isCover:Boolean(prev.isCover || prev.isCoverImage || item.isCover || item.isCoverImage)} : item);
  }
  return [...result.values()];
};

// Never serialize the raw DB document (owner contacts, private files and internal audit fields).
export function propertyDetailsForNotification(property, recipient = {}) {
  const p = plain(property); if (!p) return null;
  const out = publicProperty(p);
  const admin = modelKey(recipient.userRole) === 'admin';
  const owner = modelKey(recipient.userRole) === 'seller' && sellerOwnsProperty({id:recipient.userId,role:'seller'}, p);
  const privileged = admin || owner;
  const images = uniqueMedia(p.media?.images, p.images, p.image ? [p.image] : []);
  const videos = uniqueMedia(p.media?.videos, p.videos, [p.video, p.videoLink]);
  out.images = images;
  out.media = {images, videos};
  out.image = images.find(i => i.isCover || i.isCoverImage)?.url || images[0]?.url || '';
  out.video = httpUrl(p.video) || videos[0]?.url || '';
  out.videoLink = httpUrl(p.videoLink) || out.video;
  // Keep additional listing-facing fields from all four category schemas.
  Object.assign(out, pick(p,'pricePerGaj pricePerGajUnit plotArea plotAreaUnit plotDimensions plotFacing plotType boundaryWall constructionAllowed floorsAllowed openSides roadWidth bookingAmount maintenanceCharges possessionDate reraNumber projectId'));
  if (p.floorPlan) out.floorPlan = mediaItem(p.floorPlan);
  if (privileged) {
    if (p.reraCertificate) out.reraCertificate = mediaItem(p.reraCertificate);
    if (Array.isArray(p.documents)) out.documents = uniqueMedia(p.documents);
    if (p.review) out.review = pick(p.review,'notes rejectionReason reviewedAt');
    if (Array.isArray(p.statusHistory)) out.statusHistory = p.statusHistory.map(s => pick(s,'status updatedAt remarks'));
    if (Array.isArray(p.promotionRequests)) out.promotionRequests = p.promotionRequests.map(s => pick(s,'requestId requestCode promotionType creditsCharged status requestedAt approvedAt rejectedAt expiresAt'));
    if (Array.isArray(p.promotionHistory)) out.promotionHistory = p.promotionHistory.map(s => pick(s,'requestId promotionType action credits createdAt'));
    if (Array.isArray(p.promotionFeatureKeys)) out.promotionFeatureKeys = p.promotionFeatureKeys;
  } else {
    // Notifications can outlive a visit or assignment; avoid private unit/address data.
    delete out.address; delete out.latitude; delete out.longitude;
    if (out.location) {delete out.location.address; delete out.location.latitude; delete out.location.longitude;}
    if (out.specifications?.keepUnitNoPrivate) { delete out.specifications.unitNo; delete out.specifications.towerBlock; }
  }
  return out;
}

// Resolve only known, server-created entity references. Never accept arbitrary collection names.
export function referenceFromEntity(type, entity) {
  const model = modelKey(type), d = plain(entity);
  if (!d) return {};
  if (propertyModels.has(model)) return {id:d._id, code:d.propertyId};
  if (model === 'promotionrequest' && String(d.targetType).toUpperCase() !== 'PROPERTY') return {};
  if (model === 'leadrefundrequest') return {nextType:'lead',nextId:d.leadMongoId};
  if (model === 'credittransaction') {
    const nextType = modelKey(d.referenceType);
    return ['lead','promotionrequest'].includes(nextType) ? {nextType,nextId:d.referenceId} : {};
  }
  if (model === 'lead') return {id:d.property?.propertyMongoId,code:d.property?.propertyCode,snapshot:d.property};
  if (['visit','savedproperty','promotionrequest','sellerboostrequest','propertyoffer'].includes(model)) return {
    id:d.propertyMongoId || d.propertyId,code:d.propertyCode || d.propertySnapshot?.propertyCode,snapshot:d.propertySnapshot || (model === 'promotionrequest' ? {title:d.propertyTitle,city:d.city,locality:d.locality} : model === 'propertyoffer' ? {title:d.propertyTitle} : null),
  };
  return {};
}

export function notificationPropertyResolver() {
  const cache = new Map();
  const cached = (key, fn) => {
    if (!cache.has(key)) cache.set(key, Promise.resolve().then(fn));
    return cache.get(key);
  };
  const entity = (type,id) => validId(id) && models[type] ? cached(type+':'+id,()=>models[type].findById(id).lean()) : null;
  const byId = id => validId(id) ? cached('property:'+id,()=>Property.findById(id).lean()) : null;
  const byCode = code => typeof code === 'string' && code.trim() && code.length <= 100 && !validId(code) ? cached('code:'+code,()=>Property.findOne({propertyId:code}).lean()) : null;
  return async function resolve(n) {
    const type = modelKey(n.entityType), id = n.entityId, data = n.data || {};
    let ref = {}, p = null;
    if (propertyModels.has(type)) ref = {id,code:data.propertyCode};
    else if (models[type]) {
      const d = await entity(type,id);
      ref = referenceFromEntity(type,d);
      if (ref.nextType) ref = referenceFromEntity(ref.nextType,await entity(ref.nextType,ref.nextId));
      // Profile boosts, generic credits and other unrelated entities have no property.
      if (d && !ref.id && !ref.code && !ref.snapshot) return null;
    }
    if (!ref.id && !ref.code && (/PROPERTY|VISIT|LEAD|PROMOTION|BOOST|OFFER|ENQUIRY/.test(String(n.type)) || propertyModels.has(type) || models[type]) && data.targetType !== 'PARTNER') {
      const candidate = data.propertyMongoId || data.propertyId;
      ref = {...ref,id:validId(candidate)?candidate:null,code:data.propertyCode || (!validId(candidate)?candidate:null)};
    }
    p = await byId(ref.id);
    // Do not match a different property by code if a real Mongo id is already known.
    if (!p && !validId(ref.id)) p = await byCode(ref.code);
    if (p) {
      // A buyer can bookmark a known ID through older clients. Do not expose an
      // unpublished listing's gallery/details through notifications.
      if (modelKey(n.userRole) === 'buyer' && !publicListing(p)) {
        return {...propertyDetailsForNotification({_id:p._id,propertyId:p.propertyId,title:ref.snapshot?.title || (['Sold','Rented'].includes(p.status) ? p.title : 'Property unavailable'),status:p.status},n),snapshotOnly:true};
      }
      return propertyDetailsForNotification(p,n);
    }
    // Older related entities retain only a limited historical card after deletion.
    if (ref.snapshot && (ref.snapshot.title || ref.snapshot.image || ref.snapshot.propertyCode)) {
      const s = ref.snapshot;
      return {...propertyDetailsForNotification({_id:validId(ref.id)?ref.id:null,propertyId:ref.code || s.propertyCode,title:s.title,category:s.category,projectName:s.projectName,location:{city:s.city,locality:s.locality},price:s.price,images:s.image?[s.image]:[]},n), snapshotOnly:true};
    }
    return null;
  };
}

export async function enrichNotification(notification, resolve = notificationPropertyResolver()) {
  const n = plain(notification);
  if (!n || n.data?.propertyDetails) return n;
  try {
    const property = await resolve(n);
    if (!property) return n;
    return {...n,data:{...n.data,propertyMongoId:property._id ? String(property._id) : '',propertyImage:property.image || '',propertyDetails:property}};
  } catch (error) {
    // Property lookup must not break notification delivery or reading.
    console.warn('Notification property lookup failed:',error.code || error.name);
    return n;
  }
}
export async function enrichNotificationList(rows) {
  const resolve = notificationPropertyResolver(), result=[];
  // Limit concurrent DB queries for legacy pages; reuse identical lookups.
  for(let i=0;i<rows.length;i+=10) result.push(...await Promise.all(rows.slice(i,i+10).map(n=>enrichNotification(n,resolve))));
  return result;
}
