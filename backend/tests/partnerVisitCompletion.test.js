import test from "node:test";
import assert from "node:assert/strict";
import { makePartnerVisitCompletion } from "../services/partnerVisitCompletion.js";
import { adminEvents } from "../services/adminEventRules.js";
import { sellerEvents } from "../services/sellerEventRules.js";

const id = "65a000000000000000000001", owner = "65a000000000000000000002", other = "65a000000000000000000003";
const timestamp = new Date("2026-12-31T10:00:00Z");
function harness(visitPatch = {}, partnerPatch = {}, opts = {}) {
  let visit = {
    _id: id, visitId: "VIS-123456", partnerId: owner, approvalStatus: "Approved",
    status: "Upcoming", outcome: "Pending", updatedAt: new Date(timestamp - 1000),
    history: [], rescheduleRequests: [], partnerRemarks: "Original remarks", ...visitPatch,
  };
  const sent = [], updates = [];
  const query = fn => ({ lean: async () => structuredClone(fn()) });
  const matches = filter => Object.entries(filter).every(([k,v]) => {
    if (k === "rescheduleRequests.status") return !visit.rescheduleRequests.some(r => r.status === v.$ne);
    return k === "updatedAt" ? +visit[k] === +v : visit[k] === v;
  });
  const Visit = {
    findOne: filter => query(() => matches(filter) ? visit : null),
    findOneAndUpdate: (filter, change, options) => query(() => {
      updates.push({filter, change, options});
      if (opts.beforeUpdate) opts.beforeUpdate(visit);
      if (!matches(filter)) return null;
      visit = { ...visit, ...change.$set, updatedAt: timestamp, history: [...visit.history, change.$push.history] };
      return visit;
    }),
  };
  const Partner = { findById: () => query(() => ({
    name: "Verified Partner", isApproved: true, isVerified: true, applicationStatus: "Verified", ...partnerPatch,
  })) };
  const handler = makePartnerVisitCompletion({Visit, Partner, now: () => timestamp, logger: {error(){}},
    sendVisitOutcome: async (...args) => { sent.push(args); if (opts.notificationFails) throw Error("Mock notification error"); }});
  async function call({user = {id: owner,role:"partner"}, visitId = id, body = {remarks:" Visit done "}} = {}) {
    const res = {status(code){this.code=code;return this;},json(result){this.result=result;return this;}};
    await handler({user, params:{id:visitId},body},res);
    return res;
  }
  return {call, sent, updates, current: () => visit};
}
test("assigned active partner completes approved visit and preserves history", async () => {
  const h = harness({history:[{action:"Approved"}]});
  const res = await h.call();
  assert.equal(res.code,200); assert.equal(res.result.alreadyCompleted,false);
  const v=h.current(); assert.equal(v.status,"Completed"); assert.equal(v.outcome,"Completed");
  assert.deepEqual(v.completedAt,timestamp); assert.equal(v.partnerRemarks,"Visit done");
  assert.equal(v.history.length,2); assert.deepEqual(v.history[1].updatedBy,{userId:owner,name:"Verified Partner",role:"partner"});
  assert.equal(h.sent.length,1); assert.equal(h.sent[0][1],"Completed"); assert.equal(h.updates[0].options.runValidators,true);
});
test("supports public visit ID and valid partner roles", async () => {
  for(const role of ["partner","agency_owner","agent","team_manager"]){
    const h=harness({status:"Rescheduled"});
    assert.equal((await h.call({user:{id:owner,role},visitId:"VIS-123456",body:{}})).code,200);
    assert.equal(h.current().partnerRemarks,"Original remarks");
  }
});
test("allows approved follow-up", async()=>assert.equal((await harness({status:"Follow-up"}).call()).code,200));
test("other partner cannot see or complete visit",async()=>{
  const h=harness();assert.equal((await h.call({user:{id:other,role:"partner"}})).code,404);assert.equal(h.updates.length,0);
});
test("buyer, seller, admin cannot use partner endpoint; missing user denied",async()=>{
  for(const role of ["buyer","seller","admin"])assert.equal((await harness().call({user:{id:owner,role}})).code,403);
  assert.equal((await harness().call({user:{}})).code,401);
});
test("inactive unverified blocked rejected or deleted partner denied",async()=>{
  for(const patch of [{isApproved:false},{isVerified:false},{isBlocked:true},{isRejected:true},{isDeleted:true},{applicationStatus:"Pending"}])
    assert.equal((await harness({},patch).call()).code,403);
});
test("rejects malformed ID and remarks",async()=>{
  for(const visitId of ["x","VIS-no","bad/id"])assert.equal((await harness().call({visitId})).code,400);
  for(const remarks of [null,1,{}, "x".repeat(1001)])assert.equal((await harness().call({body:{remarks}})).code,400);
});
test("rejects non-approved and terminal visits",async()=>{
  for(const patch of [{approvalStatus:"Pending"},{approvalStatus:"Rejected"},{status:"Requested"},{status:"Cancelled"},{status:"No Show"}]){
    const h=harness(patch);assert.equal((await h.call()).code,409);assert.equal(h.updates.length,0);
  }
});
test("pending reschedule prevents completion; processed reschedules remain",async()=>{
  assert.equal((await harness({rescheduleRequests:[{status:"Pending"}]}).call()).code,409);
  const h=harness({rescheduleRequests:[{status:"Approved"},{status:"Rejected"}]});
  assert.equal((await h.call()).code,200);assert.equal(h.current().rescheduleRequests.length,2);
});
test("repeat and concurrent completion are idempotent",async()=>{
  const h=harness();
  const [a,b]=await Promise.all([h.call(),h.call()]);
  assert.equal(a.code,200);assert.equal(b.code,200);
  assert.equal([a,b].filter(r=>!r.result.alreadyCompleted).length,1);
  assert.equal(h.current().history.length,1);assert.equal(h.sent.length,1);
  const again=await h.call();assert.equal(again.result.alreadyCompleted,true);
  assert.equal(h.sent.length,1);
});
test("concurrent pending reschedule or changed state fails without updating or notifying",async()=>{
  for(const beforeUpdate of [v=>v.rescheduleRequests.push({status:"Pending"}),v=>{v.status="Cancelled";},v=>{v.updatedAt=timestamp;}]){
    const h=harness({}, {}, {beforeUpdate});assert.equal((await h.call()).code,409);assert.equal(h.current().history.length,0);assert.equal(h.sent.length,0);
  }
});
test("notification failure cannot undo or falsely report completion",async()=>{
  const h=harness({}, {}, {notificationFails:true});assert.equal((await h.call()).code,200);assert.equal(h.current().status,"Completed");
});
test("existing event rules emit admin and seller completed events",()=>{
  const d={_id:id,status:"Completed",visitId:"VIS-123456",propertySnapshot:{title:"Plot"}};
  const change={operationType:"update",updateDescription:{updatedFields:{status:"Completed"}}};
  assert.ok(adminEvents("Visit",d,change).some(e=>e.type==="VISIT_COMPLETED"));
  assert.ok(sellerEvents("Visit",d,change).some(e=>e.type==="PROPERTY_VISIT_COMPLETED"));
});
