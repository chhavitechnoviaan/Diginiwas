import MarketingPushCampaign from '../models/MarketingPushCampaign.js';
import {validateCampaign,individual,validId} from '../utils/marketingPushRules.js';
import {audienceModel,eligibleFilter,resolveAudience,deliverMarketing,configuredAction} from '../services/marketingPushService.js';
const fail=(res,n,message)=>res.status(n).json({success:false,message});
const pageOf=q=>({page:Math.max(1,Math.min(100000,parseInt(q.page,10)||1)),limit:Math.max(1,Math.min(100,parseInt(q.limit,10)||20))});
const safeError=(res,e)=>{console.error('Marketing push error',e?.code||e?.name);return fail(res,500,'Unable to process push notifications');};
function publicCampaign(row){
 if(!row)return row;
 // A crashed request must not remain "Sending" forever. Counts are provisional.
 if(row.status==='Sending'&&Date.now()-new Date(row.updatedAt||row.sentAt).getTime()>60*60*1000)return {...row,status:'Failed',error:'Delivery interrupted; counts may be incomplete. Do not automatically resend.',countsFinal:false};
 return row;
}
export async function getMarketingRecipients(req,res){
 try{
  const role=req.query.role;
  if(!['partner','seller'].includes(role))return fail(res,400,'Select partner or seller');
  const {page,limit}=pageOf(req.query),search=String(req.query.search||'').trim().slice(0,100);
  const codeField=role==='partner'?'partnerId':'sellerId',escaped=search.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&');
  const q={...eligibleFilter(role),...(search?{$or:[{name:{$regex:escaped,$options:'i'}},{[codeField]:{$regex:escaped,$options:'i'}}]}:{})};
  const model=audienceModel(role);
  const [rows,total]=await Promise.all([model.find(q).select('_id name '+codeField).sort({name:1,_id:1}).skip((page-1)*limit).limit(limit).lean(),model.countDocuments(q)]);
  return res.json({success:true,data:rows.map(u=>({_id:u._id,name:u.name,code:u[codeField]||''})),pagination:{page,limit,total,totalPages:Math.max(1,Math.ceil(total/limit))}});
 }catch(e){return safeError(res,e);}
}
export async function sendMarketingPush(req,res){
 let input;
 try{input=validateCampaign(req.body);}catch(e){return fail(res,400,e.message);}
 let campaign;
 try{
  await MarketingPushCampaign.init();
  const prior=await MarketingPushCampaign.findOne({requestId:input.requestId}).lean();
  if(prior){
   if(String(prior.adminId)!==String(req.user.id)||prior.title!==input.title||prior.message!==input.message||prior.audience!==input.audience||String(prior.targetUserId||'')!==String(input.targetUserId||''))return fail(res,409,'Request ID already used');
   return res.json({success:true,data:publicCampaign(prior),duplicate:true});
  }
  const groups=await resolveAudience(input);
  if(individual(input.audience)&&!groups[0]?.users.length)return fail(res,404,'Selected user is not active or not found');
  const target=individual(input.audience)?groups[0].users[0]:null;
  campaign=await MarketingPushCampaign.create({...input,adminId:req.user.id,targetName:target?.name||'',targetCode:target?.partnerId||target?.sellerId||'',actionUrl:configuredAction(),recipientCount:groups.reduce((n,g)=>n+g.users.length,0)});
  const result=await deliverMarketing(campaign,groups,{checkpoint:async(counts,error)=>{await MarketingPushCampaign.updateOne({_id:campaign._id},{$set:{...counts,error}});}});
  const final=await MarketingPushCampaign.findByIdAndUpdate(campaign._id,{$set:{...result,finishedAt:new Date()}},{new:true}).lean();
  return res.status(201).json({success:true,data:final});
 }catch(e){
  if(e.code===11000)return fail(res,409,'A send request with this ID already exists; check history');
  if(campaign){await MarketingPushCampaign.updateOne({_id:campaign._id},{$set:{status:'Failed',error:'Delivery interrupted; counts may be incomplete. Do not automatically resend.',finishedAt:new Date(),countsFinal:false}}).catch(()=>{});}
  return safeError(res,e);
 }
}
export async function listMarketingPush(req,res){
 try{
  const {page,limit}=pageOf(req.query);
  const [rows,total]=await Promise.all([MarketingPushCampaign.find().sort({sentAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean(),MarketingPushCampaign.countDocuments()]);
  return res.json({success:true,data:rows.map(publicCampaign),pagination:{page,limit,total,totalPages:Math.max(1,Math.ceil(total/limit))}});
 }catch(e){return safeError(res,e);}
}
export async function getMarketingPush(req,res){
 if(!validId(req.params.id))return fail(res,400,'Invalid notification ID');
 try{
  const row=await MarketingPushCampaign.findById(req.params.id).lean();
  if(!row)return fail(res,404,'Notification not found');
  return res.json({success:true,data:publicCampaign(row)});
 }catch(e){return safeError(res,e);}
}
