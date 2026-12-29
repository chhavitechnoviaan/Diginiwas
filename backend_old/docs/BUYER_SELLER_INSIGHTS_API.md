# Buyer and seller insights APIs (implemented)

Base: `https://api.diginiwas.com/api/v1` (after deploying this backend). Legacy `/api` is also mounted. All routes require the access JWT in `Authorization: Bearer <token>`. Never send administrator JWT to buyer/seller apps.

## Canonical mobile counts
- GET `/buyers/me/insights?period=30d` (buyer token).
- GET `/sellers/me/insights?period=30d` (seller token).

Default period is 30d, supported: `7d`, `30d`, `90d`, `all`; custom `?from=2026-12-01&to=2026-12-16` (both inclusive dates, Asia/Kolkata). Optional `period=custom` only with both dates; other period + dates is rejected. Calendar day filter uses createdAt from inclusive IST midnight to exclusive next midnight. Invalid input 400. Date window includes current day. No IDs sent for /me endpoints.

Illustrative seller response:

```json
{"success":true,"data":{"period":"30d","timezone":"Asia/Kolkata","from":"2026-11-17","to":"2026-12-16","propertyViews":12,"savedByBuyers":3,"enquiries":4,"siteVisits":3,"scheduledVisits":2,"completedVisits":1,"totalVisits":5,"activeOffers":1}}
```

Buyer uses `savedByYou` instead of `savedByBuyers`. For all-time from/to are null. Views = distinct buyer/property/IST day events. Seller counts scoped to currently owned listings with consistent persisted authenticated seller ownership (createdBy.id or addedBy.userId; legacy seller-code-only or conflicting ownership excluded). Saved metric = currently saved unique buyer/property rows created within period, not historical saves removed later; seller count is bookmark rows across own listings, not distinct buyers. Enquiries count Lead rows; buyer requires buyerMongoId. Visit period applies to createdAt (when request created, not scheduled date); siteVisits = approved Upcoming or Rescheduled + Completed; totalVisits includes all statuses. Pending offer count = currently pending offers created within selected period.

## Track property view
POST `/properties/:id/view-events`, buyer JWT, no body. Call when real property details opens for authenticated buyer (not on grid impressions). ID = Mongo _id. Live + Verified + active listing required. 201 first counted view; 200 repeated same day; response `{"success":true,"data":{"propertyId":"<id>","counted":true,"day":"2026-12-16"}}`. Retry safe. Public details endpoint remains read-only. Anonymous views not tracked. Views start after integration; no historic backfill. Existing search ranking viewCount fields unchanged.

## Offers (basic non-binding negotiation)
POST `/offers` buyer: `{"propertyId":"<mongoId>","amount":5000000,"message":"Interested at this price"}`. Amount is positive numeric INR, <= 1e12 and max 2 decimals; optional message max 1000 chars. Only live verified active seller-owned listings with available seller account. No admin/partner listings. 201 `{success:true,data:offer}` with _id, buyerId, sellerId, propertyId, propertyTitle, amount, currency INR, status Pending, timestamps. Duplicate active offer 409. Buyer can create new offer after previous becomes terminal.

GET `/offers?status=Pending&period=30d&page=1&limit=20`, buyer/seller JWT. Filter optional; default all time, page 1, limit 20 (max 100); status values Pending, Accepted, Rejected, Withdrawn. Response `{success:true,data:[...],count,total,page,limit}`. Only own offers; seller must still own listing.

PATCH `/offers/:id/status` with `{"status":"Accepted"}` or `{"status":"Rejected"}` for seller; `{"status":"Withdrawn"}` for buyer. Only Pending can transition; terminal repeat 409. 200 updated data; 404 unknown/not owned; 403 disallowed action; accept requires still live verified property. No payments, reservation, automatic property status change, legally binding agreement, counteroffer, notifications or admin UI.

## Existing endpoints
- GET `/sellers/:id/summary`: default all time; same period filters; existing listing status stats retained (not date-filtered). `views` now tracked views; `legacyViews` is prior finite stored counters, not added because overlap unknown. `inquiries` aliases enquiries; old `siteVisits` retains all request count, use `siteVisitsScheduledAndDone` or `insights.siteVisits` for UI. `insights` canonical data.
- GET `/buyers/:id/dashboard`: matching buyer JWT or admin; default all-time; supports same date filters, arrays and stats filtered. Buyer gets scoped projection (no private staff metadata). `stats.visits` remains all visits, `stats.upcomingVisits` legacy includes Requested, `stats.siteVisits` and `stats.scheduledVisits` canonical; `insights` canonical data. Other /buyers endpoints still admin-only.
- GET `/saved-properties/buyer/:buyerId`, POST `/saved-properties` body buyerId/propertyId, GET `/saved-properties/check/:buyerId/:propertyId`, DELETE `/saved-properties/:buyerId/:propertyId`: matching buyer JWT or admin; saved list still current all-time.
- POST `/leads/from-property`: buyer identity resolved from JWT and persisted account; buyerMongoId mismatch 403. POST `/visits/request`: buyer must supply own buyerId; partner own partnerId; admin permitted; supplied leadId if present must belong to property and buyer; existing visit verification workflow retained.

## Errors and deployment
All errors use success:false/message, 400 validation, 401 invalid/missing auth, 403 wrong role/ownership, 404 unavailable record, 409 duplicate/terminal business conflict, 500 unexpected failure.
No new env variables or package dependency. MongoDB creates propertyviewevents and propertyoffers collections + indexes on startup/first write. Ensure DB user can create indexes; test with staging DB. Existing data is not rewritten.
Test: `node --test tests/*.test.js` (83 tests pass; HTTP tests use simulated Mongo model methods, not live database). App must wire view tracking, insights and offers screens; backend only supplied.
