export const audiences = ['ALL_PARTNERS','ALL_SELLERS','INDIVIDUAL_PARTNER','INDIVIDUAL_SELLER','ALL_PARTNERS_SELLERS'];
export const audienceRoles = a => a==='ALL_PARTNERS_SELLERS'?['partner','seller']:['ALL_PARTNERS','INDIVIDUAL_PARTNER'].includes(a)?['partner']:['ALL_SELLERS','INDIVIDUAL_SELLER'].includes(a)?['seller']:[];
export const individual = a=>['INDIVIDUAL_PARTNER','INDIVIDUAL_SELLER'].includes(a);
export const validId = v=>typeof v==='string'&&/^[0-9a-f]{24}$/i.test(v);
export function validateCampaign(body={}) {
 const {title,message,audience,targetUserId,requestId}=body;
 if(typeof title!=='string'||!title.trim()||title.trim().length>100)throw Error('Title must contain 1-100 characters');
 if(typeof message!=='string'||!message.trim()||message.trim().length>500)throw Error('Message must contain 1-500 characters');
 if(!audiences.includes(audience))throw Error('Select a valid audience');
 if(individual(audience)?!validId(targetUserId):targetUserId!=null&&targetUserId!=='')throw Error('Select a valid individual user only for an individual audience');
 if(typeof requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))throw Error('Valid requestId (UUID) required');
 return {title:title.trim(),message:message.trim(),audience,targetUserId:individual(audience)?targetUserId:null,requestId};
}
export function buildMarketingPayload(campaign,tokens,icon='') {
 return {tokens,notification:{title:campaign.title,body:campaign.message},
  data:{type:'MARKETING_PUSH',campaignId:String(campaign._id),actionUrl:campaign.actionUrl||'',appName:'DigiNiwas'},
  android:{priority:'high',...(icon?{notification:{icon}}:{})},apns:{payload:{aps:{sound:'default'}}}};
}
export const chunks=(a,size)=>Array.from({length:Math.ceil(a.length/size)},(_,i)=>a.slice(i*size,(i+1)*size));
