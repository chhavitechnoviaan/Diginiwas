import {test} from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {areaPricing,squareFeetFactor} from '../utils/propertyAreaPricing.js';
import {canEditConversation,leadLookup,boundedText} from '../utils/partnerLeadAccess.js';
import {canClaimLead,refundParts} from '../utils/leadRefundRules.js';
import Lead from '../models/Lead.js';
import Partner from '../models/Partner.js';
import CreditTransaction from '../models/CreditTransaction.js';
import LeadRefundRequest from '../models/LeadRefundRequest.js';
import {updateLastConversation} from '../controllers/Lead/leadConversationController.js';
import {reviewLeadRefundRequest,createLeadRefundRequest} from '../controllers/Lead/leadRefundRequestController.js';

const ownerId='65b010101010101010101001',leadId='65b010101010101010101002',debitId='65b010101010101010101003',claimId='65b010101010101010101004',adminId='65b010101010101010101005',subId='65b010101010101010101006';
const owner=()=>({_id:ownerId,accountType:'single',isApproved:true,isVerified:true,applicationStatus:'Verified'});
const lead=()=>({_id:leadId,leadId:'LD-123456',isUnlockedByPartner:true,buyer:{consentVerified:true},assignedPartner:{partnerMongoId:ownerId},assignedSubPartner:{subPartnerMongoId:subId},unlockCredit:{chargedPartnerMongoId:ownerId,creditsCharged:100,transactionId:debitId}});
const debit=()=>({_id:debitId,credits:100,paidCredits:70,promotionalCredits:30,type:'LEAD_UNLOCK_DEBIT',productCode:'LEAD_UNLOCK',referenceType:'Lead',referenceId:leadId,direction:'DEBIT',status:'SUCCESS',walletType:'SINGLE',walletOwnerPartnerId:ownerId,attributedPartnerId:ownerId});
const plot=(value,unit)=>({propertyType:'Plot',price:{amount:1500000,unit:'Total Price'},areaDetails:[{value,unit,type:'Plot Area'}]});
test('plot source Gaj or square feet both calculate correct Gaj rate',()=>{
  assert.equal(areaPricing(plot(150,'Sq. Yard')).pricePerArea,10000);
  assert.equal(areaPricing(plot(1350,'Sq. Ft.')).pricePerArea,10000);
  assert.equal(areaPricing(plot(150,'Gaz')).pricePerAreaUnit,'Gaj');
  assert.equal(squareFeetFactor('Sq. Meter'),10.76391041671);
});
test('apartment uses advertised display area in square feet; sale rate not double divided',()=>{
  const p={...plot(1500,'Sq. Ft.'),propertyType:'Apartment'};
  p.areaDetails=[{value:800,unit:'Sq. Ft.',type:'Carpet Area'},{value:1500,unit:'Sq. Ft.',type:'Built Up Area',display:true}];
  assert.equal(areaPricing(p).pricePerArea,1000);
  assert.equal(areaPricing({...p,price:{amount:6500,unit:'Price Per Sq. Ft.'}}).pricePerArea,6500);
  assert.equal(areaPricing({...plot(150,'Sq. Yard'),price:{amount:1000,unit:'Price Per Sq. Ft.'}}).pricePerArea,9000);
});
test('rental rate uses rental amount and preserves billing frequency',()=>{
  const p=areaPricing({propertyType:'Office',listingType:'Rent',rent:{amount:35000,frequency:'Per Month'},areaDetails:[{value:700,unit:'Sq. Ft.'}]});
  assert.equal(p.pricePerArea,50);assert.equal(p.priceUnit,'Per Month');assert.equal(p.pricePerAreaUnit,'Sq. Ft.');
});
test('missing, unknown and zero area never produce fabricated price',()=>{
  assert.equal(areaPricing(plot(100,'Bigha')).pricePerArea,null);
  assert.equal(areaPricing(plot(0,'Sq. Yard')).pricePerArea,null);
  assert.equal(areaPricing({propertyType:'Plot'}).pricePerArea,null);
});
test('note permissions enforce unlocked ownership, consent and allocated subagent',()=>{
  assert.equal(canEditConversation(lead(),owner()),true);
  assert.equal(canEditConversation({...lead(),isUnlockedByPartner:false},owner()),false);
  assert.equal(canEditConversation({...lead(),buyer:{consentVerified:false}},owner()),false);
  assert.equal(canEditConversation(lead(),{...owner(),_id:subId,accountType:'subagent',parentPartnerId:ownerId}),true);
  assert.equal(canEditConversation(lead(),{...owner(),_id:adminId,accountType:'subagent',parentPartnerId:ownerId}),false);
  assert.equal(canEditConversation(lead(),{...owner(),isBlocked:true}),false);
  assert.deepEqual(leadLookup('LD-123456'),{leadId:'LD-123456'});
  assert.equal(boundedText(' '.repeat(10),2000),null);
});
test('claim only owner with original unlocked debit; split credits exactly',()=>{
  assert.equal(canClaimLead(lead(),owner()),true);
  assert.equal(canClaimLead({...lead(),isUnlockedByPartner:false},owner()),false);
  assert.equal(canClaimLead(lead(),{...owner(),accountType:'subagent'}),false);
  assert.deepEqual(refundParts(lead(),debit(),owner()),[{bucket:'PAID',credits:70},{bucket:'PROMOTIONAL',credits:30}]);
  for(const patch of [{status:'REFUNDED'},{paidCredits:99},{walletOwnerPartnerId:adminId},{referenceId:adminId}])assert.throws(()=>refundParts(lead(),{...debit(),...patch},owner()),{http:409});
  assert.throws(()=>refundParts({...lead(),unlockCredit:{...lead().unlockCredit,refundedCredits:100}},debit(),owner()),{http:409});
});
const response=()=>({code:200,body:null,status(n){this.code=n;return this;},json(data){this.body=data;return this;}});
const query=value=>({session:async()=>value,lean:async()=>value,select(){return this;}});
test('note endpoint writes trimmed note and ownership-bound filter; rejects locked lead',async t=>{
  t.mock.method(Partner,'findById',()=>query(owner()));
  t.mock.method(Lead,'findOne',()=>query(lead()));
  t.mock.method(Lead,'findOneAndUpdate',(filter,update)=>{
    assert.equal(filter['assignedPartner.partnerMongoId'],ownerId);
    assert.equal(filter.isUnlockedByPartner,true);
    assert.equal(filter['buyer.consentVerified'],true);
    return query({_id:leadId,leadId:'LD-123456',...update.$set});
  });
  const r=response();await updateLastConversation({user:{id:ownerId,role:'partner'},params:{id:leadId},body:{note:'  Call on Friday  '}},r);
  assert.equal(r.code,200);assert.equal(r.body.data.lastConversationNote,'Call on Friday');
  const invalid=response();await updateLastConversation({user:{id:ownerId,role:'partner'},params:{id:leadId},body:{note:''}},invalid);
  assert.equal(invalid.code,400);
  t.mock.method(Lead,'findOne',()=>query({...lead(),isUnlockedByPartner:false}));
  const locked=response();await updateLastConversation({user:{id:ownerId,role:'partner'},params:{id:leadId},body:{note:'No'}},locked);
  assert.equal(locked.code,404);
});
test('admin review credits original wallet buckets, marks claim/debit and denies repeat (mock database)',async t=>{
  const save=async()=>{};
  const p={...owner(),creditWallet:{balance:20,paidBalance:15,promotionalBalance:5},save};
  const l={...lead(),save}, d={...debit(),save}, c={_id:claimId,leadMongoId:leadId,partnerMongoId:ownerId,debitTransactionId:debitId,status:'Pending',save};
  const session={withTransaction:async f=>f(),endSession:async()=>{}};
  t.mock.method(mongoose,'startSession',async()=>session);
  t.mock.method(LeadRefundRequest,'init',async()=>{});
  t.mock.method(LeadRefundRequest,'findById',()=>query(c));
  t.mock.method(Lead,'findById',()=>query(l));
  t.mock.method(Partner,'findById',()=>query(p));
  t.mock.method(CreditTransaction,'findById',()=>query(d));
  t.mock.method(CreditTransaction,'exists',()=>query(null));
  t.mock.method(CreditTransaction,'findOne',()=>query(null));
  const ledger=[];
  t.mock.method(CreditTransaction,'create',async ([row],options)=>{assert.equal(options.session,session);ledger.push(row);return [{...row,_id:new mongoose.Types.ObjectId()}];});
  const req={user:{id:adminId,role:'admin'},params:{requestId:claimId},body:{status:'Approved'}};
  const r=response();await reviewLeadRefundRequest(req,r);
  assert.equal(r.code,200,JSON.stringify(r.body));assert.equal(p.creditWallet.balance,120);assert.equal(p.creditWallet.paidBalance,85);assert.equal(p.creditWallet.promotionalBalance,35);assert.equal(p.creditWallet.totalRefunded,100);
  assert.equal(d.status,'REFUNDED');assert.equal(l.unlockCredit.refundedCredits,100);assert.equal(c.status,'Approved');assert.equal(c.refundTransactionIds.length,2);assert.equal(ledger.length,2);
  assert.equal(ledger[0].relatedTransactionId,debitId);assert.equal(ledger[1].creditBucket,'PROMOTIONAL');
  const retry=response();await reviewLeadRefundRequest(req,retry);assert.equal(retry.code,409);assert.equal(ledger.length,2);
});
test('refund endpoints reject invalid role, invalid reason, and missing rejection remarks',async()=>{
  let r=response();await createLeadRefundRequest({user:{role:'buyer',id:ownerId},params:{id:leadId},body:{reason:'bad lead'}},r);assert.equal(r.code,403);
  r=response();await createLeadRefundRequest({user:{role:'partner',id:ownerId},params:{id:leadId},body:{reason:' '}},r);assert.equal(r.code,400);
  r=response();await reviewLeadRefundRequest({user:{role:'admin',id:adminId},params:{requestId:claimId},body:{status:'Rejected'}},r);assert.equal(r.code,400);
});
test('refund claim submission links debit and rejects duplicate or locked claims (mock database)',async t=>{
  const {default:User}=await import('../models/User.js');
  t.mock.method(User,'find',()=>query([]));
  t.mock.method(mongoose,'startSession',async()=>({withTransaction:async f=>f(),endSession:async()=>{}}));
  t.mock.method(LeadRefundRequest,'init',async()=>{});
  t.mock.method(Lead,'findOne',()=>query(lead()));
  t.mock.method(Partner,'findById',()=>query(owner()));
  t.mock.method(CreditTransaction,'findById',()=>query(debit()));
  let duplicate=null,rows=[];
  t.mock.method(LeadRefundRequest,'findOne',()=>query(duplicate));
  t.mock.method(LeadRefundRequest,'create',async ([row])=>{rows.push(row);return [{...row,_id:claimId,status:'Pending'}]});
  const req={user:{id:ownerId,role:'partner'},params:{},body:{leadId:'LD-123456',claimReason:'Incorrect contact'}};
  let r=response();await createLeadRefundRequest(req,r);assert.equal(r.code,201,JSON.stringify(r.body));assert.equal(rows[0].creditsClaimed,100);assert.equal(rows[0].debitTransactionId,debitId);
  duplicate={_id:claimId,status:'Pending'};
  r=response();await createLeadRefundRequest(req,r);assert.equal(r.code,409);assert.equal(rows.length,1);
  t.mock.method(Lead,'findOne',()=>query({...lead(),isUnlockedByPartner:false}));
  r=response();await createLeadRefundRequest(req,r);assert.equal(r.code,404);
});
