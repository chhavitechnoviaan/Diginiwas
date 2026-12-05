import { publicProjects } from "../../services/projectService.js";
import { normalizePropertyImages, propertyImageUrl } from "../../utils/propertyImages.js";
import HeroSection from "../../models/HeroSection.js";
import NewProperty from "../../models/NewProperty.js";
import Partner from "../../models/Partner.js";
import Notification from "../../models/Notification.js";
import PromotionRequest from "../../models/PromotionRequest.js";
import {
  getRankedLiveProperties,
  rankPartners,
  resolveBuyerContext,
  livePropertyFilter,
  rankProperties,
  propertyPromotionInfo,
} from "../../services/V1/discoveryService.js";

const ok = (res, data, message = "Success") => res.status(200).json({ success: true, message, data });
const fail = (res, error) => {
  console.error(error);
  return res.status(error.statusCode || 500).json({ success: false, message: error.message || "Server error" });
};


const escapeRegex = (value = "") => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildLandingFilter = (query = {}) => {
  const { city, propertyType, buildingType, transactionType, category, search } = query;
  const clauses = [livePropertyFilter];

  if (city && city !== "All") {
    const rx = new RegExp(`^${escapeRegex(city.trim())}$`, "i");
    clauses.push({ $or: [{ city: rx }, { "location.city": rx }] });
  }

  if (propertyType && propertyType !== "All") {
    clauses.push({ propertyType: new RegExp(`^${escapeRegex(propertyType.trim())}$`, "i") });
  }

  if (buildingType && buildingType !== "All") {
    clauses.push({ buildingType: new RegExp(`^${escapeRegex(buildingType.trim())}$`, "i") });
  }

  const tx = String(transactionType || category || "").trim().toLowerCase();
  if (tx === "rent" || tx === "lease") {
    clauses.push({ $or: [{ transactionType: "Rent" }, { listingType: { $in: ["Rent", "Lease"] } }] });
  } else if (["sale", "sell", "buy", "resale"].includes(tx)) {
    clauses.push({ transactionType: { $in: ["Sale", "Resale", "New Booking", "New Project"] } });
  }

  if (search?.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), "i");
    clauses.push({ $or: [
      { title: rx }, { propertyId: rx }, { city: rx }, { "location.city": rx },
      { locality: rx }, { "location.locality": rx }, { address: rx },
      { projectName: rx }, { developerName: rx }, { propertyType: rx }, { category: rx },
    ] });
  }

  return { $and: clauses };
};

const landingLocation = (req) => ({
  latitude: Number.isFinite(Number(req.query.lat)) ? Number(req.query.lat) : null,
  longitude: Number.isFinite(Number(req.query.lng)) ? Number(req.query.lng) : null,
  city: String(req.query.city || "").trim(),
  state: "",
  country: "India",
  address: Number.isFinite(Number(req.query.lat)) ? "Current location" : "",
});

export const getLandingProperties = async (req, res) => {
  try {
    const location = landingLocation(req);
    const hasSearch = Boolean(
      String(req.query.city || "").trim() ||
      String(req.query.propertyType || "").trim() ||
      String(req.query.buildingType || "").trim() ||
      String(req.query.search || "").trim() ||
      String(req.query.transactionType || req.query.category || "").trim()
    );
    const limit = Math.min(Math.max(Number(req.query.limit || 12), 1), 30);
    const filter = buildLandingFilter(req.query);
    const all = await NewProperty.find(filter).lean();

    const ranked = rankProperties(all, location);
    const boosted = ranked.filter((p) => p.promotion.sponsored);

    // Search ke time matching properties dikhao, promotion/nearby ranking ke saath.
    // Normal home load par pehle boosted properties dikhao; agar available na hon to
    // promoted/recency/distance based fallback ko "Popular" section ke roop mein use karo.
    const selected = hasSearch
      ? ranked.slice(0, limit)
      : (boosted.length ? boosted.slice(0, limit) : ranked.slice(0, limit));

    return ok(res, {
      location,
      mode: hasSearch ? "search" : boosted.length ? "boosted" : "popular",
      count: selected.length,
      properties: selected.map(propertyCard),
    }, hasSearch ? "Landing search properties loaded" : boosted.length ? "Boosted properties loaded" : "Popular properties loaded");
  } catch (error) {
    return fail(res, error);
  }
};

const greetingForNow = () => {
  const hour = Number(new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  }).format(new Date()));
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
};

const propertyCard = (p) => ({
  _id: p._id,
  propertyId: p.propertyId,
  title: p.title,
  transactionType: p.transactionType,
  category: p.category,
  price: p.price,
  pricePerSqft: p.pricePerSqft,
  city: p.city,
  locality: p.locality,
  address: p.address,
  latitude: p.latitude,
  longitude: p.longitude,
  bedrooms: p.bedrooms,
  bathrooms: p.bathrooms,
  furnishing: p.furnishing,
  images: normalizePropertyImages(p),
  createdAt: p.createdAt,
  promotion: p.promotion || propertyPromotionInfo(p),
  distanceKm: p.distanceKm == null ? null : Number(p.distanceKm.toFixed(2)),
  sameCity: Boolean(p.sameCity),
});

const agentCard = (a) => ({
  _id: a._id,
  partnerId: a.partnerId,
  name: a.name,
  avatar: a.avatar || "",
  phone: a.phone,
  email: a.email,
  accountType: a.accountType,
  role: a.role,
  business: a.business,
  rera: a.rera,
  location: a.location,
  isVerified: a.isVerified,
  promotion: a.promotion || {},
  distanceKm: a.distanceKm == null ? null : Number(a.distanceKm.toFixed(2)),
  sameCity: Boolean(a.sameCity),
  serviceLocalityMatch: Boolean(a.serviceLocalityMatch),
  contact: {
    canCall: Boolean(a.phone),
    canChat: true,
    phone: a.phone,
    partnerMongoId: a._id,
  },
});

export const getDashboardHeader = async (req, res) => {
  try {
    const { buyer, location } = await resolveBuyerContext(req);
    const notifications = await Notification.find({ userId: buyer._id, userRole: "buyer" })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    const unreadCount = await Notification.countDocuments({
      userId: buyer._id,
      userRole: "buyer",
      isRead: false,
    });

    return ok(res, {
      greeting: `${greetingForNow()}, ${buyer.name}`,
      user: {
        _id: buyer._id,
        buyerId: buyer.buyerId,
        name: buyer.name,
        avatar: buyer.avatar || "",
      },
      location,
      unreadNotificationsCount: unreadCount,
      notifications,
    }, "Dashboard header loaded");
  } catch (error) {
    return fail(res, error);
  }
};

const buildCategoryFilter = (tab, category) => {
  if (category) return { category };
  switch (String(tab || "").toLowerCase()) {
    case "buy":
      return { transactionType: "Sale", category: { $in: ["Residential", "Sell"] } };
    case "rent":
      return { $or: [{ transactionType: "Rent" }, { category: "Rental" }] };
    case "plot":
      return { category: "Plot/Land" };
    case "commercial":
      return { category: "Commercial" };
    default:
      return {};
  }
};

export const getPropertyCategories = async (req, res) => {
  try {
    const { location } = await resolveBuyerContext(req);
    const filter = buildCategoryFilter(req.query.tab, req.query.category);
    const limit = Math.min(Number(req.query.limit || 20), 50);
    const properties = await getRankedLiveProperties(location, filter, limit);

    const counts = await NewProperty.aggregate([
      { $match: livePropertyFilter },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    return ok(res, {
      location,
      tabs: ["Buy", "Rent", "Plot", "Commercial"],
      categories: ["Residential", "Commercial", "Rental", "Sell", "Plot/Land"].map((name) => ({
        name,
        count: counts.find((x) => x._id === name)?.count || 0,
      })),
      selected: { tab: req.query.tab || null, category: req.query.category || null },
      properties: properties.map(propertyCard),
    }, "Property categories loaded");
  } catch (error) {
    return fail(res, error);
  }
};

export const getBoostedProperties = async (req, res) => {
  try {
    const { location } = await resolveBuyerContext(req);
    const now = new Date();
    const rows = await NewProperty.find({
      ...livePropertyFilter,
      $or: [
        { "promotions.boost.isActive": true, $or: [{ "promotions.boost.expiresAt": null }, { "promotions.boost.expiresAt": { $gt: now } }] },
        { "promotions.featured.isActive": true, $or: [{ "promotions.featured.expiresAt": null }, { "promotions.featured.expiresAt": { $gt: now } }] },
        { "promotions.localityTop.isActive": true, $or: [{ "promotions.localityTop.expiresAt": null }, { "promotions.localityTop.expiresAt": { $gt: now } }] },
      ],
    }).lean();

    const ranked = rankProperties(rows, location).slice(0, Math.min(Number(req.query.limit || 20), 50));
    return ok(res, { location, count: ranked.length, properties: ranked.map(propertyCard) }, "Boosted properties loaded");
  } catch (error) {
    return fail(res, error);
  }
};

export const getNewListings = async (req, res) => {
  try {
    const { location } = await resolveBuyerContext(req);
    const limit = Math.min(Number(req.query.limit || 20), 50);
    const rows = await NewProperty.find(livePropertyFilter).sort({ createdAt: -1 }).limit(200).lean();
    const ranked = rankProperties(rows, location)
      .sort((a, b) => {
        if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      })
      .slice(0, limit)
      .map((p) => {
        const ageMs = Date.now() - new Date(p.createdAt).getTime();
        const mins = Math.max(0, Math.floor(ageMs / 60000));
        const listedAgo = mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.floor(mins / 60)} hours ago` : `${Math.floor(mins / 1440)} days ago`;
        return { ...propertyCard(p), listedAgo };
      });
    return ok(res, { location, count: ranked.length, properties: ranked }, "New listings loaded");
  } catch (error) {
    return fail(res, error);
  }
};

// export const getPopularLocations = async (req, res) => {
//   try {
//     const { location } = await resolveBuyerContext(req);
//     const rows = await NewProperty.find(livePropertyFilter).select("city locality price images media.images promotions createdAt").lean();
//     const map = new Map();
//     for (const p of rows) {
//       const key = `${String(p.city || "").toLowerCase()}|${String(p.locality || "").toLowerCase()}`;
//       if (!key || key === "|") continue;
//       const item = map.get(key) || { city: p.city, locality: p.locality, propertyCount: 0, promotedCount: 0, sampleImage: p.images?.[0]?.url || "" };
//       item.propertyCount += 1;
//       if (propertyPromotionInfo(p).sponsored) item.promotedCount += 1;
//       if (!item.sampleImage && p.images?.[0]?.url) item.sampleImage = p.images[0].url;
//       map.set(key, item);
//     }
//     const areas = [...map.values()]
//       .sort((a, b) => {
//         const aCity = location.city && String(a.city).toLowerCase() === location.city.toLowerCase();
//         const bCity = location.city && String(b.city).toLowerCase() === location.city.toLowerCase();
//         if (aCity !== bCity) return aCity ? -1 : 1;
//         if (b.promotedCount !== a.promotedCount) return b.promotedCount - a.promotedCount;
//         return b.propertyCount - a.propertyCount;
//       })
//       .slice(0, Math.min(Number(req.query.limit || 15), 50));
//     return ok(res, { title: `Popular${location.city ? ` near ${location.city}` : " locations"}`, location, areas }, "Popular locations loaded");
//   } catch (error) {
//     return fail(res, error);
//   }
// };

export const getPopularLocations = async (req, res) => {
  try {
    const { location } = await resolveBuyerContext(req);

    const rows = await NewProperty.find(livePropertyFilter)
      .select(
        "_id propertyId title city locality price images media.images promotions createdAt"
      )
      .lean();

    const map = new Map();

    for (const p of rows) {
      const key = `${String(p.city || "").toLowerCase()}|${String(
        p.locality || ""
      ).toLowerCase()}`;

      if (!key || key === "|") continue;

      const item = map.get(key) || {
        city: p.city,
        locality: p.locality,
        propertyCount: 0,
        promotedCount: 0,
        sampleImage: propertyImageUrl(p),
        properties: [],
      };

      // total properties in this locality
      item.propertyCount += 1;

      // promoted property count
      if (propertyPromotionInfo(p).sponsored) {
        item.promotedCount += 1;
      }

      // first available property image
      if (!item.sampleImage && propertyImageUrl(p)) {
        item.sampleImage = propertyImageUrl(p);
      }

      // property details
      item.properties.push({
        mongoId: p._id,
        _id: p._id,
        propertyId: p.propertyId,
        title: p.title,
        price: p.price,
        image: propertyImageUrl(p),
      });

      map.set(key, item);
    }

    const areas = [...map.values()]
      .sort((a, b) => {
        const aCity =
          location.city &&
          String(a.city || "").toLowerCase() ===
            String(location.city).toLowerCase();

        const bCity =
          location.city &&
          String(b.city || "").toLowerCase() ===
            String(location.city).toLowerCase();

        // logged-in/current user city first
        if (aCity !== bCity) {
          return aCity ? -1 : 1;
        }

        // promoted locality first
        if (b.promotedCount !== a.promotedCount) {
          return b.promotedCount - a.promotedCount;
        }

        // then locality having more properties
        return b.propertyCount - a.propertyCount;
      })
      .slice(
        0,
        Math.min(Number(req.query.limit || 15), 50)
      );

    return ok(
      res,
      {
        title: `Popular${
          location.city
            ? ` near ${location.city}`
            : " locations"
        }`,
        location,
        areas,
      },
      "Popular locations loaded"
    );
  } catch (error) {
    return fail(res, error);
  }
};

export const getNearbyAgents = async (req, res) => {
  try {
    const { location } = await resolveBuyerContext(req);
    const agents = await Partner.find({
      isDeleted: { $ne: true },
      isVerified: true,
      isApproved: true,
      isBlocked: false,
      isRejected: false,
      applicationStatus: "Verified",
    }).select("-password -identityDocuments -emailVerification.otpHash -phoneVerification.otpHash").lean();
    const ranked = (await rankPartners(agents, location)).slice(0, Math.min(Number(req.query.limit || 20), 50));
    return ok(res, { location, count: ranked.length, agents: ranked.map(agentCard) }, "Nearby verified agents loaded");
  } catch (error) {
    return fail(res, error);
  }
};

// Home feed promotion eligibility is derived from approved requests, not legacy boost flags.
// A request's planSnapshot preserves the purchased features even if Admin edits a plan later.
const normalizedCity = (value) => String(value || "").trim().toLocaleLowerCase("en-IN");
const propertyCity = (property) => property.city || property.location?.city || "";
const liveTimestamp = (property) => {
  const liveEvents = (property.statusHistory || []).filter((event) => String(event.status).toLowerCase() === "live");
  const latest = liveEvents.map((event) => new Date(event.updatedAt).getTime()).filter(Number.isFinite).sort((a, b) => b - a)[0];
  return latest || new Date(property.createdAt || 0).getTime();
};
const promotionIsCurrent = (request, now) => request.status === "Approved" &&
  request.approvedAt && new Date(request.approvedAt) <= now &&
  request.expiresAt && new Date(request.expiresAt) > now;

export const getHomeFeed = async (req, res) => {
  try {
    const { location } = await resolveBuyerContext(req);
    const now = new Date();
    const [hero, allLive, agents, activeRequests] = await Promise.all([
      HeroSection.findOne({ isActive: true }).lean(),
      NewProperty.find(livePropertyFilter).lean(),
      Partner.find({ isDeleted: { $ne: true }, isVerified: true, isApproved: true, isBlocked: false, isRejected: false, applicationStatus: "Verified" })
        .select("-password -identityDocuments -emailVerification.otpHash -phoneVerification.otpHash").lean(),
      PromotionRequest.find({ status: "Approved", approvedAt: { $lte: now }, expiresAt: { $gt: now } })
        .select("targetType propertyMongoId partnerMongoId promotionType planSnapshot approvedAt expiresAt status").lean(),
    ]);

    const propertyPromotionMap = new Map();
    const boostedPartnerIds = new Set();
    for (const request of activeRequests) {
      if (!promotionIsCurrent(request, now)) continue;
      if (request.targetType === "PARTNER") {
        if (request.promotionType === "PARTNER_BOOST") boostedPartnerIds.add(String(request.partnerMongoId));
        continue;
      }
      if (request.targetType !== "PROPERTY" || !request.propertyMongoId) continue;
      const key = String(request.propertyMongoId);
      const current = propertyPromotionMap.get(key) || { features: new Set(), plans: [], expiresAt: null };
      for (const feature of request.planSnapshot?.features || []) current.features.add(String(feature).toUpperCase());
      current.plans.push({ code: request.promotionType, name: request.planSnapshot?.name || request.promotionType, expiresAt: request.expiresAt });
      if (!current.expiresAt || new Date(request.expiresAt) > new Date(current.expiresAt)) current.expiresAt = request.expiresAt;
      propertyPromotionMap.set(key, current);
    }

    const prepared = allLive.map((property) => {
      const active = propertyPromotionMap.get(String(property._id));
      const features = [...(active?.features || [])];
      return {
        ...property,
        promotion: {
          boost: false, featured: false, localityTop: false,
          sponsored: Boolean(active),
          score: features.includes("PRIORITY_PLACEMENT") ? 20 : active ? 10 : 0,
          featureKeys: features,
          plans: active?.plans || [],
          expiresAt: active?.expiresAt || null,
          priorityPlacement: features.includes("PRIORITY_PLACEMENT"),
        },
      };
    });
    // rankProperties recomputes legacy promotion; restore the approved-plan metadata after ranking.
    const byId = new Map(prepared.map((p) => [String(p._id), p.promotion]));
    const rankedProperties = rankProperties(prepared, location).map((p) => ({ ...p, promotion: byId.get(String(p._id)) }));
    const sortPromoted = (items, cityFirst = true) => [...items].sort((a, b) => {
      if (cityFirst && Boolean(a.sameCity) !== Boolean(b.sameCity)) return a.sameCity ? -1 : 1;
      if (Boolean(a.promotion.priorityPlacement) !== Boolean(b.promotion.priorityPlacement)) return a.promotion.priorityPlacement ? -1 : 1;
      if (a.distanceKm != null && b.distanceKm != null && a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return liveTimestamp(b) - liveTimestamp(a);
    });
    const withFeature = (key) => sortPromoted(rankedProperties.filter((p) => p.promotion.featureKeys.includes(key)));
    const recommended = withFeature("RECOMMENDED_FOR_YOU");
    const aiSuggested = withFeature("NIWAS_AI_SUGGESTED_PROPERTIES");
    const popularNear = withFeature("POPULAR_NEAR_YOUR_LOCATION").filter((p) => normalizedCity(propertyCity(p)) === normalizedCity(location.city));
    const stories = withFeature("PROPERTY_STORIES");
    const sponsored = sortPromoted(rankedProperties.filter((p) => p.promotion.sponsored));
    const rankedAgents = (await rankPartners(agents, location))
      .filter((partner) => boostedPartnerIds.has(String(partner._id)) && partner.distanceKm != null && partner.distanceKm <= 10)
      .map((partner) => ({ ...partner, promotion: { boost: true, featured: false, localityTop: false, codes: ["PARTNER_BOOST"], score: 10 } }))
      .sort((a, b) => {
        if (Boolean(a.sameCity) !== Boolean(b.sameCity)) return a.sameCity ? -1 : 1;
        if (a.distanceKm != null && b.distanceKm != null && a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
        return new Date(b.verifiedAt || b.createdAt) - new Date(a.verifiedAt || a.createdAt);
      });

    const sameCityProperties = rankedProperties.filter((p) => normalizedCity(location.city) && normalizedCity(propertyCity(p)) === normalizedCity(location.city));
    const newListings = [...sameCityProperties].sort((a, b) => liveTimestamp(b) - liveTimestamp(a)).slice(0, 10);
    const areaMap = new Map();
    for (const p of sameCityProperties) {
      const city = propertyCity(p);
      const locality = p.locality || p.location?.locality || "";
      if (!locality) continue;
      const key = `${normalizedCity(city)}|${normalizedCity(locality)}`;
      const item = areaMap.get(key) || { city, locality, propertyCount: 0, image: propertyImageUrl(p) };
      item.propertyCount += 1;
      if (!item.image) item.image = propertyImageUrl(p);
      areaMap.set(key, item);
    }
    const popularAreas = [...areaMap.values()].sort((a, b) => b.propertyCount - a.propertyCount).slice(0, 10);
    const heroImages = [hero?.heroImage1?.url, hero?.heroImage2?.url, hero?.heroImage3?.url].filter(Boolean);
    const propertyBanners = sponsored.slice(0, 5).map((p) => ({
      type: "PROPERTY_PROMOTION", image: propertyImageUrl(p), title: p.title,
      propertyId: p.propertyId, promotion: p.promotion,
    }));
    return ok(res, {
      location,
      projects: await publicProjects().catch(error => { console.error("Project feed unavailable", error); return []; }),
      banners: [...heroImages.map((image) => ({ type: "CMS_HERO", image })), ...propertyBanners],
      recommendedProperties: recommended.slice(0, 12).map(propertyCard),
      popularNearLocation: popularNear.slice(0, 12).map(propertyCard),
      niwasAiSuggestedProperties: aiSuggested.slice(0, 12).map(propertyCard),
      propertyStories: stories.slice(0, 12).map(propertyCard),
      boostedProperties: sponsored.slice(0, 10).map(propertyCard),
      newListings: newListings.map((p) => ({ ...propertyCard(p), liveAt: new Date(liveTimestamp(p)).toISOString() })),
      popularAreas,
      agents: rankedAgents.slice(0, 10).map(agentCard),
    }, "Home feed loaded");
  } catch (error) {
    return fail(res, error);
  }
};
