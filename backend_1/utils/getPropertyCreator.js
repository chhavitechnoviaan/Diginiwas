import mongoose from "mongoose";
import Seller from "../models/Seller.js";
import Partner from "../models/Partner.js";
import Admin from "../models/User.js";

export const creatorRole = role => {
  const r = String(role || "").trim().toLowerCase();
  return r === "owner" ? "seller" : ["agent","team_manager","agency_owner","subagent"].includes(r) ? "partner" : r;
};
const models = {seller: Seller, partner: Partner, admin: Admin};
const valid = id => /^[a-f0-9]{24}$/i.test(String(id || ""));
export const getPropertyCreator = async (id, role) => {
  const r = creatorRole(role);
  if (!valid(id) || !Object.hasOwn(models,r)) return null;
  const user = await models[r].findById(id).select("name sellerId partnerId partnerType email phone role").lean();
  if (!user || (r === "admin" && user.role !== "admin")) return null;
  return {userId:user._id, sellerId:user.sellerId || null, partnerId:user.partnerId || null,
    partnerType:user.partnerType || null, publicId:user.sellerId || user.partnerId || String(user._id),
    role:r[0].toUpperCase()+r.slice(1), name:user.name || "", email:user.email || "", phone:user.phone || ""};
};
export const creatorIdentity = doc => {
  const c = doc.createdBy || {}, a = doc.addedBy || {};
  // Prefer authenticated typed-schema identity; legacy NewProperty uses addedBy.
  if (valid(c.id) && Object.hasOwn(models,creatorRole(c.role))) return {id:c.id,role:creatorRole(c.role)};
  if (valid(a.userId || a.id) && Object.hasOwn(models,creatorRole(a.role))) return {id:a.userId || a.id,role:creatorRole(a.role)};
  return null;
};
export async function enrichAdminCreators(rows) {
  const cache = new Map();
  return Promise.all(rows.map(async doc => {
    const identity = creatorIdentity(doc);
    if (!identity) return doc;
    const key = `${identity.role}:${identity.id}`;
    if (!cache.has(key)) cache.set(key,getPropertyCreator(identity.id,identity.role));
    const account = await cache.get(key);
    if (!account) return doc;
    return {...doc, addedBy:{...doc.addedBy,...account}};
  }));
}
export async function creatorSearchClauses(rx) {
  const groups = await Promise.all(Object.entries(models).map(async ([role,model]) => {
    const fields = [{name:rx}];
    if (valid(rx.source)) fields.push({_id:new mongoose.Types.ObjectId(rx.source)});
    if(role==="seller") fields.push({sellerId:rx});
    if(role==="partner") fields.push({partnerId:rx});
    const accounts = await model.find({$or:fields,...(role==="admin"?{role:"admin"}:{})}).select("_id").lean();
    const ids=accounts.flatMap(x=>[x._id,String(x._id)]);
    const roles=role==="seller"?["seller","owner"]:role==="partner"?["partner","agent","team_manager","agency_owner","subagent"]:["admin"];
    const roleRx=new RegExp(`^(?:${roles.join("|")})$`,"i");
    return ids.length ? [ {"createdBy.id":{$in:ids},"createdBy.role":roleRx}, {"addedBy.userId":{$in:ids},"addedBy.role":roleRx}, {"addedBy.id":{$in:ids},"addedBy.role":roleRx} ] : [];
  }));
  return groups.flat();
}
