import {sameId,eligiblePartner,isSub} from './partnerLeadAccess.js';
export function canClaimLead(lead,partner){
 return eligiblePartner(partner)&&!isSub(partner)&&['single','team'].includes(partner.accountType)&&lead?.isUnlockedByPartner===true&&sameId(lead.assignedPartner?.partnerMongoId,partner._id)&&sameId(lead.unlockCredit?.chargedPartnerMongoId,partner._id)&&Number(lead.unlockCredit?.creditsCharged)>0;
}
export function refundParts(lead,debit,partner){
 const qty=Number(debit?.credits), paid=Number(debit?.paidCredits??0), promo=Number(debit?.promotionalCredits??0);
 if(!debit || !sameId(debit._id,lead.unlockCredit?.transactionId) || !sameId(debit.referenceId,lead._id) ||
 debit.type!=='LEAD_UNLOCK_DEBIT'||debit.productCode!=='LEAD_UNLOCK'||debit.referenceType!=='Lead'||debit.direction!=='DEBIT'||debit.status!=='SUCCESS'||
 !sameId(debit.attributedPartnerId,partner._id)||!sameId(debit.walletOwnerPartnerId,partner._id)||
 debit.walletType!==(partner.accountType==='team'?'TEAM_SHARED':'SINGLE')||
 !Number.isFinite(qty)||qty<=0||qty!==Number(lead.unlockCredit?.creditsCharged)||Number(lead.unlockCredit?.refundedCredits||0)>0||lead.unlockCredit?.refundTransactionId||
 !Number.isFinite(paid)||!Number.isFinite(promo)||paid<0||promo<0||Math.abs(paid+promo-qty)>1e-8) throw Object.assign(new Error('Original debit cannot be safely refunded; contact admin for reconciliation'),{http:409});
 return [{bucket:'PAID',credits:paid},{bucket:'PROMOTIONAL',credits:promo}].filter(p=>p.credits>0);
}
