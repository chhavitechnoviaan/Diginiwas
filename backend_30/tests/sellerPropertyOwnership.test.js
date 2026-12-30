import test from 'node:test';
import assert from 'node:assert/strict';
import { sellerOwnsProperty as owns } from '../utils/sellerPropertyOwnership.js';
const id='abcdef123456abcdef123456', other='123456abcdef123456abcdef';
const user={id,role:'seller'};
const createdBy={id,role:'seller'}, addedBy={userId:id,role:'Seller'};
for (const [name, actor, property, expected] of [
 ['createdBy only',user,{createdBy},true],
 ['legacy addedBy only',user,{addedBy},true],
 ['both agree',user,{createdBy,addedBy},true],
 ['default null admin ignored',user,{createdBy:{id:null,role:'admin'},addedBy},true],
 ['conflicting IDs',user,{createdBy,addedBy:{userId:other,role:'Seller'}},false],
 ['conflicting roles',user,{createdBy,addedBy:{userId:id,role:'Admin'}},false],
 ['other seller', {id:other,role:'seller'},{createdBy},false],
 ['partner denied',{id,role:'partner'},{createdBy},false],
 ['missing ownership',user,{},false],
 ['owner alias',{id,role:'Owner'},{addedBy:{userId:id,role:'Owner'}},true],
 ['invalid identity',{id:'bad',role:'seller'},{createdBy:{id:'bad',role:'seller'}},false],
 ['missing role',user,{createdBy:{id}},false],
 ['ObjectId-like persisted value',user,{createdBy:{id:{toString:()=>id},role:'seller'}},true],
]) test(name,()=>assert.equal(owns(actor,property),expected));
