import mongoose from 'mongoose';
import Lead from '../../models/Lead.js';
import Partner from '../../models/Partner.js';
import CreditTransaction from '../../models/CreditTransaction.js';
import LeadRefundRequest from '../../models/LeadRefundRequest.js';
import {notifyAdmins} from '../../services/adminNotificationService.js';
import {creditPartnerWallet} from '../../services/creditWalletService.js';
import {partnerRole,validId,leadLookup,boundedText,sameId} from '../../utils/partnerLeadAccess.js';
import {canClaimLead,refundParts} from '../../utils/leadRefundRules.js';
const fail=(res,status,message)=>res.status(status).json({success:false,message});
const error=(status,message)=>Object.assign(new Error(message),{http:status});
const report=(res,e)=>{if(e.code===11000)return fail(res,409,'A refund claim already exists for this debit');if(!e.http)console.error('Lead refund error',e.message);return fail(res,e.http||500,e.http?e.message:'Unable to process refund claim');};

export async function createLeadRefundRequest(req,res){
 if(!partnerRole(req.user?.role)||!validId(req.user?.id))return fail(res,403,'Partner access required');
 const q=leadLookup(req.params.id??req.body?.leadId),reason=boundedText(req.body?.reason??req.body?.claimReason,1000),details=boundedText(req.body?.details??'',2000,false);
 if(!q||reason===null||details===null)return fail(res,400,'Valid Lead ID and claim reason (max 1000 characters) required');
 // Ensure unique debit constraint is ready before accepting claims.
 let session;
 try{
  await LeadRefundRequest.init();
  session=await mongoose.startSession();
  let request,lead,partner;
  await session.withTransaction(async()=>{
   lead=await Lead.findOne(q).session(session);
   partner=await Partner.findById(req.user.id).session(session);
   if(!lead||!partner||!canClaimLead(lead,partner))throw error(404,'Eligible unlocked lead not found for this partner');
   const debit=await CreditTransaction.findById(lead.unlockCredit.transactionId).session(session);
   refundParts(lead,debit,partner);
   const previous=await LeadRefundRequest.findOne({$or:[{debitTransactionId:debit._id},{leadMongoId:lead._id,status:{$in:['Pending','Approved']}}]}).session(session);
   if(previous)throw error(409,'A refund claim already exists for this lead');
   [request]=await LeadRefundRequest.create([{leadMongoId:lead._id,leadId:lead.leadId,partnerMongoId:partner._id,partnerCode:partner.partnerId,reason,details,debitTransactionId:debit._id,creditsClaimed:debit.credits}],{session});
  });
  try{await notifyAdmins({title:'False lead / refund request',message:`${partner.name||partner.partnerId} reported lead ${lead.leadId||lead._id} and requested a refund.`,type:'LEAD_REFUND_REQUEST',actionUrl:`/leads-dashboard?tab=refunds&refundRequestId=${request._id}`,entityType:'LeadRefundRequest',entityId:request._id,eventKey:`lead-refund:${request._id}:created`,data:{leadMongoId:lead._id,leadId:lead.leadId,partnerMongoId:partner._id}});}catch(e){console.error('Refund notification failed',e.message);}
  return res.status(201).json({success:true,message:'False lead/refund request submitted',data:request});
 }catch(e){return report(res,e);}finally{if(session)await session.endSession();}
}

async function listClaims(req,res,owner={}){
 const status=req.query.status;
 if(status&&status!=='All'&&!['Pending','Approved','Rejected'].includes(status))return fail(res,400,'Invalid status');
 if(req.query.requestId&&!validId(req.query.requestId))return fail(res,400,'Invalid claim ID');
 const q={...owner,...(req.query.requestId?{_id:req.query.requestId}:{}),...(status&&status!=='All'?{status}:{})};
 // Keep existing admin list response shape; pagination additive.
 const page=Math.max(1,parseInt(req.query.page,10)||1),limit=Math.min(100,Math.max(1,parseInt(req.query.limit,10)||20));
 const [data,total]=await Promise.all([LeadRefundRequest.find(q).sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),LeadRefundRequest.countDocuments(q)]);
 return res.json({success:true,count:data.length,data,pagination:{page,limit,total,totalPages:Math.max(1,Math.ceil(total/limit))}});
}
export async function getLeadRefundRequests(req,res){
 if(String(req.user?.role).toLowerCase()!=='admin')return fail(res,403,'Admin access required');
 try{return await listClaims(req,res);}catch(e){return report(res,e);}
}
export async function getMyLeadRefundRequests(req,res){
 if(!partnerRole(req.user?.role)||!validId(req.user?.id))return fail(res,403,'Partner access required');
 try{return await listClaims(req,res,{partnerMongoId:req.user.id});}catch(e){return report(res,e);}
}
export async function reviewLeadRefundRequest(req,res){
 if(String(req.user?.role).toLowerCase()!=='admin'||!validId(req.user?.id))return fail(res,403,'Admin access required');
 const status=req.body?.status,remarks=boundedText(req.body?.remarks??'',2000,status==='Rejected');
 if(!validId(req.params.requestId)||!['Approved','Rejected'].includes(status)||remarks===null)return fail(res,400,'Valid claim ID and status required; rejection must include remarks');
 let session;
 try{
  await LeadRefundRequest.init(); session=await mongoose.startSession();let request;
  await session.withTransaction(async()=>{
   request=await LeadRefundRequest.findById(req.params.requestId).session(session);
   if(!request)throw error(404,'Refund request not found');
   if(request.status!=='Pending')throw error(409,'Refund claim already reviewed');
   if(status==='Approved'){
    const lead=await Lead.findById(request.leadMongoId).session(session),partner=await Partner.findById(request.partnerMongoId).session(session);
    // Original payer only; assignment may have changed since a valid claim was filed.
    if(!lead||!partner||partner.isDeleted||!['single','team'].includes(partner.accountType)||!lead.isUnlockedByPartner||!sameId(lead.unlockCredit?.chargedPartnerMongoId,partner._id))throw error(409,'Original charged partner or lead unavailable');
    const debit=await CreditTransaction.findById(lead.unlockCredit?.transactionId).session(session);
    if(request.debitTransactionId&&!sameId(request.debitTransactionId,debit?._id))throw error(409,'Unlock debit has changed');
    const parts=refundParts(lead,debit,partner);
    const prior=await CreditTransaction.exists({relatedTransactionId:debit._id,type:'REFUND',direction:'CREDIT',status:'SUCCESS'}).session(session);
    if(prior)throw error(409,'Original debit has already been refunded; reconcile manually');
    const transactionIds=[];
    for(const part of parts){
     const result=await creditPartnerWallet({partnerId:partner._id,credits:part.credits,bucket:part.bucket,type:'REFUND',productCode:'LEAD_UNLOCK',referenceType:'Lead',referenceId:lead._id,relatedTransactionId:debit._id,description:`Approved invalid lead claim ${request._id}`,metadata:{refundClaimId:request._id},idempotencyKey:`lead-refund:${debit._id}:${part.bucket}`,actor:{userId:req.user.id,role:'Admin'},session});
     if(result.duplicate||!result.transaction?._id)throw error(409,'Refund transaction already exists');
     transactionIds.push(result.transaction._id);
    }
    debit.status='REFUNDED';await debit.save({session});
    lead.unlockCredit.refundedCredits=debit.credits;lead.unlockCredit.refundTransactionId=transactionIds[0];
    await lead.save({session});
    request.debitTransactionId=debit._id;request.creditsClaimed=debit.credits;request.refundedCredits=debit.credits;request.refundTransactionIds=transactionIds;
   }
   request.status=status;request.reviewedBy=req.user.id;request.reviewedAt=new Date();request.adminRemarks=remarks;
   await request.save({session});
  });
  return res.json({success:true,message:status==='Approved'?'Refund approved and credits returned':'Refund request rejected',data:request});
 }catch(e){return report(res,e);}finally{if(session)await session.endSession();}
}
