import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateCampaign,audiences,audienceRoles,buildMarketingPayload} from '../utils/marketingPushRules.js';
import {deliverMarketing,resolveAudience,eligibleFilter,configuredAction} from '../services/marketingPushService.js';
import Partner from '../models/Partner.js';
import Seller from '../models/Seller.js';
import Campaign from '../models/MarketingPushCampaign.js';
import {sendMarketingPush,getMarketingRecipients} from '../controllers/marketingPushController.js';
const ids=['65b010101010101010101001','65b010101010101010101002','65b010101010101010101003','65b010101010101010101004'];
const base={title:' Test title ',message:' Test message ',audience:'ALL_PARTNERS',requestId:'bb35c8c3-c9cf-4b8d-9131-091e32196c6e'};
const campaign={_id:ids[0],title:'Hi',message:'Message',actionUrl:'/notifications'};
const device=(userId,token,extra={})=>({_id:token,userId,userRole:'partner',platform:'android',enabled:true,token,...extra});
const response=()=>({statusCode:200,body:null,status(n){this.statusCode=n;return this;},json(data){this.body=data;return this;}});
const lean=value=>({select(){return this;},lean:async()=>value});
test('all five audience enum values map only to expected roles',()=>{
 assert.deepEqual(audiences.map(audienceRoles),[['partner'],['seller'],['partner'],['seller'],['partner','seller']]);
});
test('validate title, message, role, target and UUID',()=>{
 assert.equal(validateCampaign(base).title,'Test title');assert.equal(validateCampaign({...base,audience:'INDIVIDUAL_SELLER',targetUserId:ids[0]}).targetUserId,ids[0]);
 for(const x of [{title:' '},{message:''},{title:'x'.repeat(101)},{message:'x'.repeat(501)},{audience:'ALL_BUYERS'},{audience:'INDIVIDUAL_PARTNER'},{targetUserId:ids[0]},{requestId:'-'.repeat(36)}])assert.throws(()=>validateCampaign({...base,...x}));
});
test('recipient eligibility and individual role query',async t=>{
 t.mock.method(Partner,'find',q=>{assert.deepEqual(q,{...eligibleFilter('partner'),_id:ids[0]});return lean([{_id:ids[0],name:'P'}]);});
 t.mock.method(Seller,'find',()=>{throw Error('Seller must not be queried');});
 assert.equal((await resolveAudience({audience:'INDIVIDUAL_PARTNER',targetUserId:ids[0]}))[0].users.length,1);
 assert.equal(eligibleFilter('seller').accountStatus,'ACTIVE');
});
test('all partners and sellers queries each role only',async t=>{
 t.mock.method(Partner,'find',q=>{assert.deepEqual(q,eligibleFilter('partner'));return lean([{_id:ids[0]}]);});
 t.mock.method(Seller,'find',q=>{assert.deepEqual(q,eligibleFilter('seller'));return lean([{_id:ids[1]}]);});
 assert.deepEqual((await resolveAudience({audience:'ALL_PARTNERS_SELLERS'})).map(g=>g.role),['partner','seller']);
});
test('payload includes branded mobile app data, no image, no schedule',()=>{
 const p=buildMarketingPayload(campaign,['abc'],'ic_notification');
 assert.deepEqual(p.notification,{title:'Hi',body:'Message'});assert.equal(p.android.notification.icon,'ic_notification');assert.equal(p.data.actionUrl,'/notifications');assert.equal(p.data.appName,'DigiNiwas');assert.equal(p.data.type,'MARKETING_PUSH');assert.equal(p.apns.payload.aps.sound,'default');
});
test('role, platform, enabled and selected account filters; exact user/device counts',async()=>{
 const groups=[{role:'partner',users:ids.slice(0,3).map(_id=>({_id}))}];
 const allDevices=[device(ids[0],'a'),device(ids[0],'b'),device(ids[1],'c'),device(ids[2],'web',{platform:'web'}),device(ids[2],'disabled',{enabled:false}),device(ids[2],'buyer',{userRole:'buyer'}),device(ids[3],'unselected')];
 const cleaned=[];
 const result=await deliverMarketing(campaign,groups,{findDevices:async(role,keys)=>{assert.equal(role,'partner');assert.deepEqual(keys,ids.slice(0,3));return allDevices;},
 send:async payload=>{assert.deepEqual(payload.tokens,['a','b','c']);return {responses:[{success:true},{success:false,error:{code:'messaging/registration-token-not-registered'}},{success:false,error:{code:'messaging/internal-error'}}]};},
 removeInvalid:async rows=>cleaned.push(...rows)});
 assert.equal(result.status,'Sent');assert.equal(result.recipientCount,3);assert.equal(result.successCount,1);assert.equal(result.failureCount,2);assert.equal(result.noDeviceCount,1);assert.equal(result.deviceCount,3);assert.equal(result.deviceSuccessCount,1);assert.equal(result.deviceFailureCount,2);assert.equal(cleaned[0].token,'b');assert.equal(result.countsFinal,true);
});
test('splits >500 devices into valid FCM batches',async()=>{
 const list=Array.from({length:1001},(_,i)=>device(ids[0],String(i)));const sizes=[];
 const r=await deliverMarketing(campaign,[{role:'partner',users:[{_id:ids[0]}]}],{findDevices:async()=>list,send:async p=>{sizes.push(p.tokens.length);return {responses:p.tokens.map(()=>({success:true}))};}});
 assert.deepEqual(sizes,[500,500,1]);assert.equal(r.successCount,1);assert.equal(r.deviceSuccessCount,1001);
});
test('zero devices and FCM outage produce failed outcomes',async()=>{
 const groups=[{role:'partner',users:[{_id:ids[0]}]}];
 const r=await deliverMarketing(campaign,groups,{findDevices:async()=>[]});assert.equal(r.status,'Failed');assert.equal(r.noDeviceCount,1);assert.equal(r.failureCount,1);
 const r2=await deliverMarketing(campaign,groups,{findDevices:async()=>[device(ids[0],'a')],send:async()=>{throw Error('mock outage');}});
 assert.equal(r2.status,'Failed');assert.equal(r2.deviceFailureCount,1);assert.equal(r2.failureCount,1);
});
test('invalid query role and invalid campaign fail before DB',async()=>{
 let res=response();await getMarketingRecipients({query:{role:'buyer'}},res);assert.equal(res.statusCode,400);
 res=response();await sendMarketingPush({body:{...base,audience:'ALL_BUYERS'},user:{id:ids[0]}},res);assert.equal(res.statusCode,400);
});
test('same idempotency key returns previous campaign and mismatched body is rejected',async t=>{
 const prior={...validateCampaign(base),adminId:ids[0],status:'Sent'};
 t.mock.method(Campaign,'init',async()=>{});t.mock.method(Campaign,'findOne',()=>({lean:async()=>prior}));t.mock.method(Campaign,'create',()=>{throw Error('Must not send again');});
 let res=response();await sendMarketingPush({body:base,user:{id:ids[0]}},res);assert.equal(res.body.duplicate,true);
 res=response();await sendMarketingPush({body:{...base,message:'Different'},user:{id:ids[0]}},res);assert.equal(res.statusCode,409);
});
test('configured internal destination rejects external URL',()=>{
 const old=process.env.MARKETING_PUSH_ACTION_URL;try{process.env.MARKETING_PUSH_ACTION_URL='https://example.com';assert.equal(configuredAction(),'/notifications');process.env.MARKETING_PUSH_ACTION_URL='/leads';assert.equal(configuredAction(),'/leads');}finally{if(old===undefined)delete process.env.MARKETING_PUSH_ACTION_URL;else process.env.MARKETING_PUSH_ACTION_URL=old;}
});
