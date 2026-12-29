export const partnerRole = role => ['partner','agent','agency_owner','team_manager'].includes(String(role||'').toLowerCase());
export const validId = v => /^[a-f0-9]{24}$/i.test(String(v??''));
export const sameId = (a,b)=>validId(a)&&validId(b)&&String(a).toLowerCase()===String(b).toLowerCase();
export const eligiblePartner = p=>Boolean(p?.isApproved && p.isVerified && !p.isBlocked && !p.isRejected && !p.isDeleted && p.applicationStatus==='Verified');
export const isSub = p=>p?.accountType==='subagent'||p?.isSubPartner;
export const leadLookup = id=>validId(id)?{_id:id}: typeof id==='string' && /^LD-[A-Za-z0-9-]{1,40}$/.test(id)?{leadId:id}:null;
export function canEditConversation(lead,p){
 if(!eligiblePartner(p)||!lead?.isUnlockedByPartner||!lead?.buyer?.consentVerified)return false;
 const owner=lead.assignedPartner?.partnerMongoId;
 return isSub(p)?sameId(owner,p.parentPartnerId)&&sameId(lead.assignedSubPartner?.subPartnerMongoId,p._id):sameId(owner,p._id);
}
export const lastNoteFields=l=>({lastConversationNote:l.lastConversationNote||'',lastConversationAt:l.lastConversationAt||null,lastConversationUpdatedBy:l.lastConversationUpdatedBy||null});
export const boundedText=(v,max,required=true)=>typeof v==='string'&&v.trim().length<=max&&(!required||v.trim().length>0)?v.trim():null;
