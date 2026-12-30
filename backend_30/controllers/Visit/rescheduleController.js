import mongoose from "mongoose";
import Visit from "../../models/Visit.js";
import Partner from "../../models/Partner.js";
import Notification from "../../models/Notification.js";
import {notifyAdmins} from "../../services/adminNotificationService.js";
import {notifyUser} from "../../services/notificationService.js";
import {queueVisitWhatsApp} from "../../services/externalNotificationService.js";
const fail=(res,status,message)=>res.status(status).json({success:false,message});
const eligible={approvalStatus:"Approved",status:{$in:["Upcoming","Rescheduled"]}};
const fmt=d=>new Date(d).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"});
export async function requestReschedule(req,res){try{
 const id=req.params.id, actor=req.user.id;
 if(!mongoose.isValidObjectId(id))return fail(res,400,"Invalid visit ID");
 if(!["partner","agent","team_manager","agency_owner"].includes(req.user.role))return fail(res,403,"Partner access required");
 const p=await Partner.findById(actor); if(!p?.isApproved||!p.isVerified||p.isBlocked||p.isRejected||p.applicationStatus!=="Verified")return fail(res,403,"Verified partner required");
 const date=new Date(req.body.proposedVisitAt), reason=String(req.body.reason||"").trim();
 if(!Number.isFinite(+date)||+date<=Date.now()||!reason||reason.length>1000)return fail(res,400,"Future date and reason (max 1000 characters) required");
 const v=await Visit.findOne({_id:id,partnerId:actor,...eligible}); if(!v)return fail(res,404,"Eligible visit not found");
 const original=v.approvedVisitAt||v.requestedVisitAt; if(+original===+date)return fail(res,400,"Choose a different schedule");
 const r={_id:new mongoose.Types.ObjectId(),originalVisitAt:original,proposedVisitAt:date,reason,partnerId:actor,requestedAt:new Date(),status:"Pending"};
 const updated=await Visit.findOneAndUpdate({_id:id,partnerId:actor,...eligible,updatedAt:v.updatedAt,"rescheduleRequests.status":{$ne:"Pending"}},{$push:{rescheduleRequests:r}},{new:true});
 if(!updated)return fail(res,409,"Visit changed or request already pending");
 const message=`Partner: ${p.name}. Property: ${v.propertySnapshot?.title||v.propertyId}. Lead: ${v.leadId||"N/A"}. Original: ${fmt(original)}. Requested: ${fmt(date)}. Reason: ${reason}`;
 const eventKey=`visit-reschedule:${r._id}`;
 await notifyAdmins({title:"Visit Reschedule Request",message,type:"VISIT_RESCHEDULE_REQUEST",entityType:"Visit",entityId:v._id,actionUrl:`/visit-management/${v._id}`,eventKey,data:{requestId:r._id,visitId:v._id,status:"Pending"}});
 let whatsappQueued=false;try{await queueVisitWhatsApp(eventKey,[String(p.name),String(v.propertySnapshot?.title||v.propertyId),fmt(original),fmt(date),reason,String(r._id)]);whatsappQueued=true;}catch(e){console.error("WhatsApp queue failed",e.message);}
 return res.status(201).json({success:true,data:r,whatsappQueued});
}catch(e){console.error(e);return fail(res,500,"Unable to submit request");}}
export async function reviewReschedule(req,res){try{
 const {id,requestId}=req.params; const {action}=req.body; const remarks=String(req.body.remarks||"").trim();
 if(!mongoose.isValidObjectId(id)||!mongoose.isValidObjectId(requestId)||!["Approved","Rejected"].includes(action)||remarks.length>1000)return fail(res,400,"Invalid review");
 const v=await Visit.findById(id);const r=v?.rescheduleRequests.id(requestId);if(!r||r.status!=="Pending")return fail(res,409,"Pending request not found");
 if(action==="Approved"&&(!["Upcoming","Rescheduled"].includes(v.status)||v.approvalStatus!=="Approved"||+r.proposedVisitAt<=Date.now()||+(v.approvedVisitAt||v.requestedVisitAt)!==+r.originalVisitAt))return fail(res,409,"Visit schedule changed or proposed time expired");
 const final=action==="Approved"?r.proposedVisitAt:(v.approvedVisitAt||v.requestedVisitAt);
 const set={"rescheduleRequests.$.status":action,"rescheduleRequests.$.reviewedBy":req.user.id,"rescheduleRequests.$.reviewedAt":new Date(),"rescheduleRequests.$.finalVisitAt":final,"rescheduleRequests.$.adminRemarks":remarks};
 if(action==="Approved")Object.assign(set,{approvedVisitAt:final,requestedVisitAt:final,status:"Rescheduled",rescheduleReason:r.reason});
 const updated=await Visit.findOneAndUpdate({_id:id,updatedAt:v.updatedAt,rescheduleRequests:{$elemMatch:{_id:requestId,status:"Pending"}}},{$set:set,$push:{history:{action:`Reschedule ${action}`,fromStatus:v.status,toStatus:set.status||v.status,remarks,updatedBy:{userId:req.user.id,role:"Admin"},updatedAt:new Date()}}},{new:true});
 if(!updated)return fail(res,409,"Request already processed or visit changed");
 await Notification.updateMany({userRole:"admin",eventKey:`visit-reschedule:${requestId}`},{$set:{"data.status":action,isRead:true,readAt:new Date()}});
 await notifyUser({userId:v.partnerId,userRole:"partner",title:`Reschedule ${action}`,message:`Visit ${v.visitId}: ${action}. Final schedule: ${fmt(final)}. ${remarks}`,type:`VISIT_RESCHEDULE_${action.toUpperCase()}`,entityType:"Visit",entityId:v._id,actionUrl:`/visits/${v._id}`,eventKey:`visit-reschedule:${requestId}:${action}`,data:{requestId,status:action,finalVisitAt:final}});
 return res.json({success:true,data:updated});
}catch(e){console.error(e);return fail(res,500,"Unable to review request");}}
export async function rescheduleHistory(req,res){try{if(!mongoose.isValidObjectId(req.params.id))return fail(res,400,"Invalid visit ID");const filter={_id:req.params.id};if(req.user.role!=="admin"){if(!["partner","agent","team_manager","agency_owner"].includes(req.user.role))return fail(res,403,"Access denied");filter.partnerId=req.user.id;}const v=await Visit.findOne(filter).select("rescheduleRequests");return v?res.json({success:true,data:v.rescheduleRequests}):fail(res,404,"Visit not found");}catch(e){return fail(res,500,"Unable to load history");}}
