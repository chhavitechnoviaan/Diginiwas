import mongoose from 'mongoose';
import Property from '../models/NewProperty.js';
import Lead from '../models/Lead.js';
import Visit from '../models/Visit.js';
import SavedProperty from '../models/SavedProperty.js';
import PropertyViewEvent from '../models/PropertyViewEvent.js';
import PropertyOffer from '../models/PropertyOffer.js';
import {sellerOwnsProperty} from '../utils/sellerPropertyOwnership.js';
import {mongoId,visitCountFilters,rangeMetadata} from '../utils/insightRules.js';

export const asId=value=>new mongoose.Types.ObjectId(String(value));
export async function sellerPropertyIds(sellerId) {
  const id=asId(sellerId);
  // Raw collection retains ownership fields from all four shared listing schemas.
  const rows=await Property.collection.find({$or:[{'createdBy.id':{$in:[id,String(id)]}},{'addedBy.userId':{$in:[id,String(id)]}}]},
    {projection:{_id:1,createdBy:1,addedBy:1}}).toArray();
  return rows.filter(p=>sellerOwnsProperty({id:sellerId,role:'seller'},p)).map(p=>p._id);
}
export function listingSellerId(property) {
  const id=property?.createdBy?.id || property?.addedBy?.userId;
  return mongoId(id) && sellerOwnsProperty({id,role:'seller'},property) ? asId(id) : null;
}
export async function visitCounts(base) {
  const f=visitCountFilters(base);
  const [scheduledVisits,completedVisits,totalVisits]=await Promise.all([
    Visit.countDocuments(f.scheduled),Visit.countDocuments(f.completed),Visit.countDocuments(f.all)
  ]);
  return {siteVisits:scheduledVisits+completedVisits,scheduledVisits,completedVisits,totalVisits};
}
export async function getInsights(role, id, range) {
  const userId=asId(id), date=range.filter;
  const seller=role==='seller';
  const propertyIds=seller?await sellerPropertyIds(id):null;
  const scoped=seller?{propertyId:{$in:propertyIds}}:{buyerId:userId};
  const leads=seller?{'property.propertyMongoId':{$in:propertyIds}}:{'buyer.buyerMongoId':userId};
  const offers=seller?{sellerId:userId,propertyId:{$in:propertyIds}}:{buyerId:userId};
  const [propertyViews,saved,enquiries,visits,activeOffers]=await Promise.all([
    PropertyViewEvent.countDocuments({...scoped,...date}),
    SavedProperty.countDocuments({...scoped,...date}),
    Lead.countDocuments({...leads,...date}),
    visitCounts({...scoped,...date}),
    PropertyOffer.countDocuments({...offers,...date,status:'Pending'})
  ]);
  return {...rangeMetadata(range), propertyViews,
    ...(seller?{savedByBuyers:saved}:{savedByYou:saved}),
    enquiries,...visits,activeOffers};
}
