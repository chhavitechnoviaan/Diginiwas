import { propertyLocation, distanceBetween, distanceOrder, coordinate, cityKey } from '../../utils/publicProperty.js';
import { getPropertyCollection } from "../unifiedPropertyService.js";
import PromotionRequest from "../../models/PromotionRequest.js";
import Buyer from "../../models/Buyer.js";
import NewProperty from "../../models/NewProperty.js";
import Partner from "../../models/Partner.js";
import CreditTransaction from "../../models/CreditTransaction.js";
import CreditSetting from "../../models/CreditSetting.js";

export const PROPERTY_PROMOTION_CODES = [
  "PROPERTY_BOOST",
  "FEATURED_7_DAYS",
  "LOCALITY_TOP_30_DAYS",
];

export const PARTNER_PROMOTION_CODES = [
  "PARTNER_BOOST",
  "PARTNER_FEATURED",
  "PARTNER_LOCALITY_TOP",
];

export const isUsableCoordinate = (value) =>
  Number.isFinite(Number(value)) && Number(value) !== 0;

export const haversineKm = (lat1, lon1, lat2, lon2) => distanceBetween({latitude:lat1,longitude:lon1},{latitude:lat2,longitude:lon2});

export const resolveBuyerContext = async (req) => {
  const buyer = await Buyer.findOne({ _id: req.user.id, isDeleted: { $ne: true } }).select("-password -otp -otpExpiresAt").lean();
  if (!buyer) throw Object.assign(new Error("Buyer not found"), { statusCode: 404 });

  const requestLat = coordinate(req.query.lat ?? req.headers["x-user-latitude"],90);
  const requestLng = coordinate(req.query.lng ?? req.headers["x-user-longitude"],180);
  const hasCurrent = requestLat !== null && requestLng !== null;

  const [geoLng, geoLat] = buyer.location?.coordinates?.coordinates || [];
  const savedLng = geoLng ?? buyer.location?.longitude;
  const savedLat = geoLat ?? buyer.location?.latitude;
  const selectedCity = String(req.query.city || req.query.locationCity || req.headers["x-user-city"] || "").trim();
  const changedCity = Boolean(selectedCity && cityKey(selectedCity) !== cityKey(buyer.location?.city));
  const hasSaved = !changedCity && coordinate(savedLat,90) !== null && coordinate(savedLng,180) !== null;

  return {
    buyer,
    location: {
      source: hasCurrent ? "current" : "saved",
      latitude: hasCurrent ? requestLat : hasSaved ? Number(savedLat) : null,
      longitude: hasCurrent ? requestLng : hasSaved ? Number(savedLng) : null,
      city: selectedCity || (hasCurrent ? "" : String(buyer.location?.city || "").trim()),
      state: String(req.query.state || (changedCity || hasCurrent ? "" : buyer.location?.state) || "").trim(),
      country: String(buyer.location?.country || "India").trim(),
      address: hasCurrent ? "Current location" : changedCity ? "" : String(buyer.location?.address || "").trim(),
    },
  };
};

export const livePropertyFilter = {
  status: "Live",
  propertyVerificationStatus: "Verified",
  isActive: { $ne: false },
  deletedByAccount: { $ne: true },
};

const getPromotionDurationMap = async () => {
  const setting = await CreditSetting.findOne({ settingKey: "GLOBAL_CREDIT_SETTING" }).lean();
  const map = {};
  for (const item of setting?.products || []) map[item.code] = Number(item.durationDays || 0);
  return map;
};

export const getActivePromotionTransactions = async (codes) => {
  const durationMap = await getPromotionDurationMap();
  const txns = await CreditTransaction.find({
    productCode: { $in: codes },
    status: "SUCCESS",
    direction: "DEBIT",
    type: "PROMOTION_DEBIT",
  })
    .sort({ createdAt: -1 })
    .lean();

  const now = Date.now();
  return txns.filter((txn) => {
    const days = durationMap[txn.productCode] || Number(txn.metadata?.durationDays || 0);
    if (!days) return true;
    return new Date(txn.createdAt).getTime() + days * 86400000 > now;
  });
};

export const getPartnerPromotionMap = async () => {
 const requests=await PromotionRequest.find({targetType:"PARTNER",promotionType:"PARTNER_BOOST",status:"Approved",expiresAt:{$gt:new Date()}}).select("partnerMongoId").lean();
 return new Map(requests.map(r=>[String(r.partnerMongoId),{boost:true}]));
};

export const propertyPromotionInfo = (property, now = new Date()) => {
  const active = (node) =>
    Boolean(node?.isActive) && (!node?.expiresAt || new Date(node.expiresAt) > now);
  const boost = active(property.promotions?.boost);
  const featured = active(property.promotions?.featured);
  const localityTop = active(property.promotions?.localityTop);
  return {
    boost,
    featured,
    localityTop,
    sponsored: boost || featured || localityTop,
    score: (localityTop ? 30 : 0) + (featured ? 20 : 0) + (boost ? 10 : 0),
  };
};

export const rankProperties = (items, location) =>
  items
    .map((p) => {
      const promotion = p.promotion || propertyPromotionInfo(p);
      const loc = propertyLocation(p);
      const distanceKm = distanceBetween(location,loc);
      const sameCity = Boolean(cityKey(location.city) && cityKey(location.city) === cityKey(loc.city));
      return { ...p, promotion, distanceKm, sameCity };
    })
    .sort((a, b) => {
      if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
      if (Boolean(a.promotion.sponsored) !== Boolean(b.promotion.sponsored)) return a.promotion.sponsored ? -1 : 1;
      if (distanceOrder(a,b)) return distanceOrder(a,b);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

export const getRankedLiveProperties = async (location, extraFilter = {}, limit = 20) => {
  const rows = await getPropertyCollection().find({ $and: [livePropertyFilter, extraFilter] }).toArray();
  const approved = await approvedPropertyPromotions();
  return rankProperties(rows.map(p=>({...p, promotion:approved.get(String(p._id)) || {sponsored:false,score:0}})), location).slice(0, limit);
};

export const rankPartners = async (items, location) => {
  const promotionMap = await getPartnerPromotionMap();
  return items
    .map((partner) => {
      const promoFromTxn = promotionMap.get(String(partner._id)) || {};
      const active = (node) =>
        Boolean(node?.isActive) && (!node?.expiresAt || new Date(node.expiresAt) > new Date());
      const promotion = {
        boost: active(partner.promotions?.boost) || Boolean(promoFromTxn.boost),
        featured: active(partner.promotions?.featured) || Boolean(promoFromTxn.featured),
        localityTop: active(partner.promotions?.localityTop) || Boolean(promoFromTxn.localityTop),
      };
      promotion.codes = [
        ...(promotion.boost ? ["PARTNER_BOOST"] : []),
        ...(promotion.featured ? ["PARTNER_FEATURED"] : []),
        ...(promotion.localityTop ? ["PARTNER_LOCALITY_TOP"] : []),
      ];
      promotion.score =
        (promotion.localityTop ? 30 : 0) + (promotion.featured ? 20 : 0) + (promotion.boost ? 10 : 0);

      const [lng, lat] = partner.location?.coordinates?.coordinates || [];
      const validPartnerCoords = isUsableCoordinate(lat) && isUsableCoordinate(lng);
      const distanceKm =
        validPartnerCoords && location.latitude != null && location.longitude != null
          ? haversineKm(location.latitude, location.longitude, lat, lng)
          : null;
      const sameCity =
        location.city && partner.location?.city &&
        location.city.toLowerCase() === String(partner.location.city).toLowerCase();
      const serviceLocalityMatch = (partner.location?.serviceLocalities || []).some((x) =>
        String(location.address || "").toLowerCase().includes(String(x).toLowerCase()),
      );
      promotion.boost = Boolean(promoFromTxn.boost) && distanceKm != null && distanceKm <= 10;
      promotion.featured=false; promotion.localityTop=false; promotion.codes=promotion.boost?["PARTNER_BOOST"]:[]; promotion.score=promotion.boost?10:0;
      return { ...partner, promotion, distanceKm, sameCity, serviceLocalityMatch };
    })
    .sort((a, b) => {
      if (b.promotion.score !== a.promotion.score) return b.promotion.score - a.promotion.score;
      if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
      if (a.serviceLocalityMatch !== b.serviceLocalityMatch) return a.serviceLocalityMatch ? -1 : 1;
      if (b.promotion.score !== a.promotion.score) return b.promotion.score - a.promotion.score;
      if (a.distanceKm != null && b.distanceKm != null && a.distanceKm !== b.distanceKm)
        return a.distanceKm - b.distanceKm;
      return new Date(b.verifiedAt || b.createdAt) - new Date(a.verifiedAt || a.createdAt);
    });
};

export async function approvedPropertyPromotions() {
  const now = new Date();
  const rows = await PromotionRequest.find({targetType:"PROPERTY",status:"Approved",approvedAt:{$lte:now},expiresAt:{$gt:now}}).select("propertyMongoId planSnapshot promotionType").lean();
  const map = new Map();
  for (const r of rows) {
    const key = String(r.propertyMongoId);
    const features = [...new Set([...(map.get(key)?.featureKeys || []), ...(r.planSnapshot?.features || []).map(x=>String(x).toUpperCase())])];
    map.set(key,{sponsored:true,featured:true,boost: Boolean(map.get(key)?.boost || r.promotionType === "PROPERTY_BOOST" || features.includes("PROPERTY_BOOST")),localityTop:false,score:10,featureKeys:features});
  }
  return map;
}
