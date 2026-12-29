import Property from '../models/NewProperty.js';
import Seller from '../models/Seller.js';
import PropertyViewEvent from '../models/PropertyViewEvent.js';
import PropertyOffer from '../models/PropertyOffer.js';
import {sellerOwnsProperty} from '../utils/sellerPropertyOwnership.js';
import {asId,getInsights,listingSellerId,sellerPropertyIds} from '../services/insightsService.js';
import {actorRole,mongoId,insightRange,istDay,publicListing,offerAmount,offerTransition,OFFER_STATUSES} from '../utils/insightRules.js';

const bad=(res,status,message)=>res.status(status).json({success:false,message});
const failure=(res,e)=>{console.error('Insights API:',e.message);return bad(res,500,'Unable to process request');};
export const myInsights=role=>async(req,res)=>{
  if(actorRole(req.user)!==role || !mongoId(req.user?.id)) return bad(res,403,role+' access required');
  let range;
  try {range=insightRange(req.query);} catch(e){return bad(res,400,e.message);}
  try{return res.json({success:true,data:await getInsights(role,req.user.id,range)});}catch(e){return failure(res,e);}
};

export async function recordView(req,res) {
  if(actorRole(req.user)!=='buyer'||!mongoId(req.user?.id)) return bad(res,403,'Buyer access required');
  if(!mongoId(req.params.id))return bad(res,400,'Invalid property ID');
  try{
    const propertyId=asId(req.params.id), buyerId=asId(req.user.id);
    const property=await Property.collection.findOne({_id:propertyId},{projection:{status:1,propertyVerificationStatus:1,isActive:1,deletedByAccount:1}});
    if(!publicListing(property))return bad(res,404,'Live verified property not found');
    const now=new Date(),day=istDay(now), key=`${buyerId}:${propertyId}:${day}`;
    let counted=false;
    try{
      const result=await PropertyViewEvent.updateOne({_id:key},{$setOnInsert:{propertyId,buyerId,day,createdAt:now}},{upsert:true});
      counted=result.upsertedCount===1;
    }catch(e){if(e.code!==11000)throw e;}
    return res.status(counted?201:200).json({success:true,data:{propertyId,counted,day}});
  }catch(e){return failure(res,e);}
}
export async function createOffer(req,res){
  if(actorRole(req.user)!=='buyer'||!mongoId(req.user?.id))return bad(res,403,'Buyer access required');
  const {propertyId,amount,message=''}=req.body||{};
  if(!mongoId(propertyId))return bad(res,400,'Invalid property ID');
  let price;
  try{price=offerAmount(amount);}catch(e){return bad(res,400,e.message);}
  if(typeof message!=='string'||message.length>1000)return bad(res,400,'message must be text of at most 1000 characters');
  try{
    const property=await Property.collection.findOne({_id:asId(propertyId)});
    if(!publicListing(property))return bad(res,404,'Live verified property not found');
    const sellerId=listingSellerId(property);
    if(!sellerId)return bad(res,409,'This listing is not eligible for direct seller offers');
    const seller=await Seller.findOne({_id:sellerId,isDeleted:{$ne:true},accountStatus:{$nin:['SUSPENDED','BLOCKED']}}).select('_id').lean();
    if(!seller)return bad(res,409,'Seller is unavailable');
    // Ensure the unique partial index exists before accepting writes.
    await PropertyOffer.init();
    const offer=await PropertyOffer.create({propertyId:asId(propertyId),sellerId,buyerId:asId(req.user.id),amount:price,message:message.trim(),propertyTitle:String(property.title||property.projectName||'').slice(0,250)});
    return res.status(201).json({success:true,data:offer});
  }catch(e){if(e.code===11000)return bad(res,409,'An active offer already exists for this property');return failure(res,e);}
}
export async function listOffers(req,res){
  const role=actorRole(req.user);
  if(!['buyer','seller'].includes(role)||!mongoId(req.user?.id))return bad(res,403,'Buyer or seller access required');
  let range;
  try{range=insightRange(req.query,new Date(),'all');}catch(e){return bad(res,400,e.message);}
  const status=req.query.status;
  if(status!==undefined&&!OFFER_STATUSES.includes(status))return bad(res,400,'Invalid offer status');
  const page=Number(req.query.page??1),limit=Number(req.query.limit??20);
  if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(limit)||limit<1||limit>100)return bad(res,400,'Invalid page or limit');
  try{
    const id=asId(req.user.id);
    const q={...(role==='buyer'?{buyerId:id}:{sellerId:id,propertyId:{$in:await sellerPropertyIds(id)}}),...range.filter,...(status?{status}:{})};
    const [data,total]=await Promise.all([PropertyOffer.find(q).sort({createdAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean(),PropertyOffer.countDocuments(q)]);
    return res.json({success:true,data,count:data.length,total,page,limit});
  }catch(e){return failure(res,e);}
}
export async function changeOfferStatus(req,res){
  const role=actorRole(req.user), status=req.body?.status;
  if(!mongoId(req.user?.id)||!offerTransition(role,status))return bad(res,403,'Offer action is not allowed for this role');
  if(!mongoId(req.params.id))return bad(res,400,'Invalid offer ID');
  try{
    const owner={[role==='buyer'?'buyerId':'sellerId']:asId(req.user.id)};
    const q={_id:asId(req.params.id),...owner};
    const offer=await PropertyOffer.findOne(q).lean();
    if(!offer)return bad(res,404,'Offer not found');
    if(role==='seller'){
      const property=await Property.collection.findOne({_id:offer.propertyId});
      if(!sellerOwnsProperty(req.user,property))return bad(res,404,'Offer not found');
      if(status==='Accepted'&&!publicListing(property))return bad(res,409,'Property is no longer available');
    }
    const updated=await PropertyOffer.findOneAndUpdate({...q,status:'Pending'},{$set:{status,decidedAt:new Date(),decidedBy:asId(req.user.id)}},{new:true,runValidators:true});
    if(!updated)return bad(res,409,'Offer is no longer pending');
    return res.json({success:true,data:updated});
  }catch(e){return failure(res,e);}
}
