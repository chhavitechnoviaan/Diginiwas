import {getMessaging} from 'firebase-admin/messaging';
import Partner from '../models/Partner.js';
import Seller from '../models/Seller.js';
import PushDevice from '../models/PushDevice.js';
import {firebaseApp} from './pushService.js';
import {audienceRoles,individual,chunks,buildMarketingPayload} from '../utils/marketingPushRules.js';

export const audienceModel=role=>role==='partner'?Partner:Seller;
export const eligibleFilter=role=>role==='partner'
 ? {isDeleted:{$ne:true},isBlocked:{$ne:true},isRejected:{$ne:true},isApproved:true,isVerified:true,applicationStatus:'Verified'}
 : {isDeleted:{$ne:true},accountStatus:'ACTIVE'};
export const configuredAction=()=>{
 const s=String(process.env.MARKETING_PUSH_ACTION_URL||'/notifications').trim();
 return /^\/(?!\/)[A-Za-z0-9_/?=&.%#-]{1,250}$/.test(s)?s:'/notifications';
};
export async function resolveAudience(campaign) {
 const groups=[];
 for(const role of audienceRoles(campaign.audience)){
  const q={...eligibleFilter(role),...(individual(campaign.audience)?{_id:campaign.targetUserId}:{})};
  const users=await audienceModel(role).find(q).select('_id name partnerId sellerId').lean();
  groups.push({role,users});
 }
 return groups;
}
const invalidCodes=new Set(['messaging/registration-token-not-registered','messaging/invalid-registration-token']);
// Direct FCM; no SMS, WhatsApp, email, web notification or extra recipient.
export async function deliverMarketing(campaign,groups,{send,findDevices,removeInvalid,checkpoint}={}){
 const sendBatch=send|| (payload=>getMessaging(firebaseApp()).sendEachForMulticast(payload));
 const devicesFor=findDevices||((role,ids)=>PushDevice.find({userRole:role,userId:{$in:ids},platform:{$in:['android','ios']},enabled:true}).select('_id userId userRole token platform enabled').lean());
 const cleanup=removeInvalid||((devices,role)=>PushDevice.deleteMany({userRole:role,$or:devices.map(d=>({_id:d._id,userId:d.userId,token:d.token}))}));
 const counts={recipientCount:groups.reduce((n,g)=>n+g.users.length,0),successCount:0,failureCount:0,noDeviceCount:0,deviceCount:0,deviceSuccessCount:0,deviceFailureCount:0};
 let error='';
 const icon=String(process.env.MARKETING_PUSH_ANDROID_ICON||'').trim();
 for(const {role,users} of groups) {
  for(const batch of chunks(users,500)){
   const allowed=new Set(batch.map(u=>String(u._id)));
   const successful=new Set(),hasDevice=new Set();
   let devices;
   try{devices=await devicesFor(role,batch.map(u=>u._id));}catch{error='Some recipient devices could not be loaded';counts.failureCount+=batch.length;await checkpoint?.(counts,error);continue;}
   const tokenMap=new Map();
   for(const d of devices){
    if(d.enabled!==true||d.userRole!==role||!allowed.has(String(d.userId))||!['android','ios'].includes(d.platform)||typeof d.token!=='string'||!d.token)continue;
    if(!tokenMap.has(d.token))tokenMap.set(d.token,d);
    hasDevice.add(String(d.userId));
   }
   counts.noDeviceCount+=batch.length-hasDevice.size;
   for(const list of chunks([...tokenMap.values()],500)){
    counts.deviceCount+=list.length;
    try{
     const result=await sendBatch(buildMarketingPayload(campaign,list.map(d=>d.token),/^[a-z][a-z0-9_]*$/.test(icon)?icon:''));
     const invalid=[];
     list.forEach((d,i)=>{
      const r=result.responses?.[i];
      if(r?.success){counts.deviceSuccessCount++;successful.add(String(d.userId));}
      else{counts.deviceFailureCount++;if(invalidCodes.has(r?.error?.code))invalid.push(d);}
     });
     if(invalid.length){try{await cleanup(invalid,role);}catch{console.error('Marketing push token cleanup failed');}}
    }catch(e){
     counts.deviceFailureCount+=list.length;
     error='Firebase push request failed; check FCM setup and service availability';
     console.error('Marketing FCM error:',e?.code||e?.name||'Error');
    }
   }
   counts.successCount+=successful.size;counts.failureCount+=batch.length-successful.size;
   await checkpoint?.(counts,error);
  }
 }
 return {...counts,status:counts.successCount>0?'Sent':'Failed',error:error||(!counts.recipientCount?'No eligible recipients':!counts.deviceCount?'No registered mobile devices':!counts.successCount?'Firebase did not accept any notifications':''),countsFinal:true};
}
