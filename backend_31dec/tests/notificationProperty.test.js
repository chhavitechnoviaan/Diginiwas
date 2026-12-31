import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Property from '../models/NewProperty.js';
import Visit from '../models/Visit.js';
import Lead from '../models/Lead.js';
import PromotionRequest from '../models/PromotionRequest.js';
import Notification from '../models/Notification.js';
import PushDevice from '../models/PushDevice.js';
import {propertyDetailsForNotification,referenceFromEntity,enrichNotification,enrichNotificationList} from '../services/notificationPropertyService.js';
import {notifyUser} from '../services/notificationService.js';
import {listNotifications} from '../controllers/notificationController.js';
import {getAdminNotifications} from '../controllers/Admin/notificationController.js';
import {buyerEvents} from '../services/buyerEventRules.js';
import {sellerEvents} from '../services/sellerEventRules.js';
const id='abcdef123456abcdef123456', user='123456abcdef123456abcdef', entity='a123456abcdef123456abcde', img='https://example.com/one.jpg', img2='https://example.com/two.jpg', img3='https://example.com/three.jpg';
const listing={_id:id,propertyId:'DWRS-1',title:'Premium plot',sourceModel:'ResidentialSaleProperty',listingType:'Sell',buildingType:'Residential',propertyType:'Plot',price:{amount:1500000,unit:'Total Price',pricePerSqFt:1000},location:{city:'Indore',locality:'Chandra Nagar',address:'Private address',latitude:22,longitude:75},areaDetails:[{value:1500,type:'Plot Area',unit:'Sq. Yard'}],specifications:{unitNo:'PRIVATE UNIT',keepUnitNoPrivate:true,connectingRoadWidth:{value:30,unit:'Feet'}},media:{images:[{url:img},{url:img2,isCover:true}],videos:[{url:'https://example.com/tour.mp4'}]},images:[{url:img},img3],documents:[{url:'https://example.com/private.jpg',name:'ownership'}],reraCertificate:{url:'https://example.com/rera.pdf'},floorPlan:{url:'https://example.com/plan.jpg'},createdBy:{id:user,role:'seller'},assignedPartner:{phone:'PRIVATE PHONE'},promotionFeatureKeys:['FEATURED'],status:'Live',propertyVerificationStatus:'Verified'};
const notification=(over={})=>({userId:user,userRole:'buyer',entityType:'Visit',entityId:entity,type:'VISIT_APPROVED',data:{requestId:'existing',status:'Approved'},...over});
const lean=value=>({lean:async()=>value});
test('all gallery items, cover, video and modern listing details retained',()=>{
 const p=propertyDetailsForNotification(listing,{userRole:'admin'});
 assert.equal(p.image,img2);assert.deepEqual(p.media.images.map(i=>i.url),[img,img2,img3]);assert.equal(p.media.videos.length,1);assert.equal(p.price.amount,1500000);assert.equal(p.areaDetails[0].value,1500);assert.equal(p.specifications.connectingRoadWidth.unit,'Feet');assert.equal(p.documents[0].name,'ownership');assert.equal(p.floorPlan.url,'https://example.com/plan.jpg');
});
test('buyer/partner and unrelated seller cannot see private fields',()=>{
 for(const role of ['buyer','partner','seller']){
  const p=propertyDetailsForNotification(listing,{userId:id,userRole:role}); const json=JSON.stringify(p);
  for(const value of ['PRIVATE PHONE','PRIVATE UNIT','Private address','private.jpg','rera.pdf'])assert.ok(!json.includes(value),role+value);
  assert.equal(p.media.images.length,3);
 }
 assert.equal(propertyDetailsForNotification(listing,{userId:user,userRole:'seller'}).documents.length,1);
});
test('legacy string images and rental amount',()=>{
 const p=propertyDetailsForNotification({_id:id,images:[img,' ',{secure_url:img2},'javascript:alert(1)'],rent:{amount:12000,frequency:'Per Month'}});
 assert.deepEqual(p.media.images.map(i=>i.url),[img,img2]);assert.equal(p.rent.amount,12000);
});
test('all property types map directly; known entity links are explicit',()=>{
 for(const model of ['NewProperty','ResidentialSaleProperty','CommercialSaleProperty','RentalProperty','CommercialRentalProperty','Property'])assert.equal(referenceFromEntity(model,listing).id,id);
 for(const model of ['Visit','SavedProperty','SellerBoostRequest','PropertyOffer'])assert.equal(referenceFromEntity(model,{propertyId:id}).id,id);
 assert.equal(referenceFromEntity('Lead',{property:{propertyMongoId:id}}).id,id);
 assert.equal(referenceFromEntity('PromotionRequest',{targetType:'PROPERTY',propertyMongoId:id}).id,id);
 assert.deepEqual(referenceFromEntity('PromotionRequest',{targetType:'PARTNER',propertyMongoId:id}),{});
 assert.equal(referenceFromEntity('LeadRefundRequest',{leadMongoId:entity}).nextType,'lead');
 assert.equal(referenceFromEntity('CreditTransaction',{referenceType:'PromotionRequest',referenceId:entity}).nextId,entity);
 assert.deepEqual(referenceFromEntity('Buyer',{propertyId:id}),{});
});
test('linked visit enrichment preserves original data and IDs; duplicate lookups cached',async t=>{
 let propertyCalls=0, visitCalls=0;
 t.mock.method(Visit,'findById',()=>{visitCalls++;return lean({propertyId:id})});
 t.mock.method(Property,'findById',()=>{propertyCalls++;return lean(listing)});
 const rows=await enrichNotificationList([notification(),notification({userRole:'admin'}),notification({userRole:'seller'})]);
 assert.equal(visitCalls,1);assert.equal(propertyCalls,1);
 assert.equal(rows[0].data.requestId,'existing');assert.equal(rows[0].entityId,entity);assert.equal(rows[0].data.propertyMongoId,id);assert.equal(rows[0].data.propertyImage,img2);
 assert.equal(rows[0].data.propertyDetails.documents,undefined);assert.equal(rows[1].data.propertyDetails.documents.length,1);assert.equal(rows[2].data.propertyDetails.documents.length,1);
});
test('deleted listing yields limited historical card, not another listing by code',async t=>{
 t.mock.method(Lead,'findById',()=>lean({property:{propertyMongoId:id,propertyCode:'DWRS-1',title:'Old plot',image:img,price:500}}));
 t.mock.method(Property,'findById',()=>lean(null));
 t.mock.method(Property,'findOne',()=>{throw Error('must not match another property')});
 const n=await enrichNotification(notification({entityType:'Lead'}));assert.equal(n.data.propertyDetails.snapshotOnly,true);assert.equal(n.data.propertyImage,img);
});
test('profile boost and ordinary notifications are not enriched',async t=>{
 t.mock.method(PromotionRequest,'findById',()=>lean({targetType:'PARTNER',propertyMongoId:id}));
 t.mock.method(Property,'findById',()=>{throw Error('unexpected property lookup')});
 const n=notification({entityType:'PromotionRequest',data:{propertyId:id}});
 assert.deepEqual(await enrichNotification(n),n);
 const account=notification({entityType:'Buyer',type:'BUYER_REGISTERED',data:{propertyId:id}});
 assert.deepEqual(await enrichNotification(account),account);
});
test('property lookup error leaves notification usable',async t=>{
 t.mock.method(Visit,'findById',()=>{throw Error('DB offline')});
 const n=notification();assert.deepEqual(await enrichNotification(n),n);
});
test('new stored notification contains metadata, idempotent event does not resend',async t=>{
 t.mock.method(Visit,'findById',()=>lean({propertyId:id}));
 t.mock.method(Property,'findById',()=>lean(listing));
 let saved, count=0, pushes=0;
 t.mock.method(Notification,'updateOne',async(q,u)=>{if(count++===0){saved={_id:new mongoose.Types.ObjectId(),...u.$setOnInsert};return {upsertedCount:1}}return {upsertedCount:0}});
 t.mock.method(Notification,'findOne',async()=>saved);
 t.mock.method(PushDevice,'find',()=>{pushes++;return lean([])});
 const n={...notification(),title:'Visit approved',eventKey:'visit:approved'};
 assert.equal((await notifyUser(n)).data.propertyDetails.media.images.length,3);
 assert.equal((await notifyUser(n)).data.propertyImage,img2);assert.equal(pushes,1);
});
test('list controllers enforce recipient filter and return enriched legacy notifications',async t=>{
 const filters=[];
 t.mock.method(Notification,'find',q=>{filters.push(q);return {sort(){return this},skip(){return this},limit(){return this},lean:async()=>[notification()]};});
 t.mock.method(Notification,'countDocuments',async()=>1);
 t.mock.method(Visit,'findById',()=>lean({propertyId:id}));
 t.mock.method(Property,'findById',()=>lean(listing));
 const req={user:{id:user,role:'buyer'},query:{}};
 const res={json(payload){return payload},status(){return this}};
 const buyerResult=await listNotifications(req,res);assert.equal(buyerResult,undefined); // controller writes response
 let body;res.json=x=>{body=x;return x};
 await listNotifications(req,res);assert.equal(body.data[0].data.propertyImage,img2);
 await getAdminNotifications({...req,user:{id:user,role:'admin'}},res);
 assert.equal(body.data[0].data.propertyImage,img2);
 assert.deepEqual(filters.map(f=>[f.userId,f.userRole]),[[user,'buyer'],[user,'buyer'],[user,'admin']]);
});
test('save events and offer events fire only for valid event transitions',()=>{
 const insert={operationType:'insert'}, update={operationType:'update',updateDescription:{updatedFields:{updatedAt:'now'}}};
 assert.equal(buyerEvents('SavedProperty',{},insert)[0].type,'PROPERTY_SAVED');
 assert.equal(sellerEvents('SavedProperty',{},insert)[0].type,'PROPERTY_SAVED_BY_BUYER');
 assert.equal(buyerEvents('SavedProperty',{},update).length,0);
 assert.equal(sellerEvents('PropertyOffer',{},insert)[0].type,'PROPERTY_OFFER_RECEIVED');
 assert.equal(buyerEvents('PropertyOffer',{status:'Accepted'},{operationType:'update',updateDescription:{updatedFields:{status:'Accepted'}}})[0].type,'PROPERTY_OFFER_ACCEPTED');
});
test('nested rent and media change notification text is valid',()=>{
 const events=buyerEvents('NewProperty',{status:'Live',rent:{amount:12000}},{operationType:'update',updateDescription:{updatedFields:{'rent.amount':12000,'media.images':[]}}});
 assert.ok(events[0].message.includes('12,000'));assert.ok(events.some(e=>e.type==='SAVED_PROPERTY_UPDATED'));
});

test('unpublished current listing never exposes gallery to buyer via saved notification',async t=>{
 t.mock.method(Property,'findById',()=>lean({...listing,status:'Draft'}));
 const n=await enrichNotification(notification({entityType:'NewProperty',entityId:id,type:'SAVED_PROPERTY_AVAILABILITY'}));
 assert.equal(n.data.propertyDetails.snapshotOnly,true);assert.equal(n.data.propertyDetails.media.images.length,0);assert.equal(n.data.propertyDetails.title,'Property unavailable');
});
