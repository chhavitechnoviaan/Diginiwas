import Lead from '../../models/Lead.js';
import Partner from '../../models/Partner.js';
import {partnerRole,validId,eligiblePartner,isSub,leadLookup,canEditConversation,lastNoteFields,boundedText} from '../../utils/partnerLeadAccess.js';
const fail=(res,status,message)=>res.status(status).json({success:false,message});
export async function updateLastConversation(req,res){
 if(!partnerRole(req.user?.role)||!validId(req.user?.id))return fail(res,403,'Partner access required');
 const q=leadLookup(req.params.id),note=boundedText(req.body?.note??req.body?.lastConversationNote,2000);
 if(!q||note===null)return fail(res,400,'Valid Lead ID and non-empty note (max 2000 characters) required');
 try{
  const [partner,lead]=await Promise.all([Partner.findById(req.user.id).lean(),Lead.findOne(q).lean()]);
  if(!eligiblePartner(partner))return fail(res,403,'Verified active partner required');
  if(!lead||!canEditConversation(lead,partner))return fail(res,404,'Accessible unlocked lead not found');
  const filter={_id:lead._id,isUnlockedByPartner:true,'buyer.consentVerified':true,'assignedPartner.partnerMongoId':isSub(partner)?partner.parentPartnerId:partner._id,...(isSub(partner)?{'assignedSubPartner.subPartnerMongoId':partner._id}:{})};
  const updated=await Lead.findOneAndUpdate(filter,{$set:{lastConversationNote:note,lastConversationAt:new Date(),lastConversationUpdatedBy:partner._id}},{new:true,runValidators:true}).select('_id leadId lastConversationNote lastConversationAt lastConversationUpdatedBy').lean();
  if(!updated)return fail(res,409,'Lead access changed; refresh and retry');
  return res.json({success:true,data:{_id:updated._id,leadId:updated.leadId,...lastNoteFields(updated)}});
 }catch(e){console.error('Conversation note error',e.message);return fail(res,500,'Unable to save conversation note');}
}
