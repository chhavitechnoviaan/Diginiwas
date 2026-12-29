# DigiNiwas — Partner lead API update (29 December 2026)

## Authentication

Base URL: `https://api.diginiwas.com/api/v1`. Use the existing access token:
`Authorization: Bearer <token>` and `Content-Type: application/json`.
Examples below use illustrative IDs, not real accounts. Replace with authenticated test-account IDs.
No new environment variables. MongoDB must support multi-document transactions (Atlas / replica set, as required by the existing unlock flow).

## 1. Correct property pricing and area

Existing list: `GET /leads/partner/:partnerId?page=1&limit=20`
Existing detail: `GET /leads/partner/:partnerId/:leadId`
Existing unlock: `PATCH /leads/:leadId/unlock` (unchanged method and payload; enhanced response).
Public/unified property APIs also return the same additive area-pricing fields.

Example fragment of a lead response (`data[]` in list; `data` in detail):

```json
{
  "_id": "65b010101010101010101002",
  "leadId": "LD-123456",
  "property": {
    "title": "Premium Plot",
    "propertyType": "Plot",
    "areaValue": 150,
    "areaUnit": "Sq. Yard",
    "areaType": "Plot Area",
    "priceAmount": 1500000,
    "priceUnit": "Total Price",
    "pricePerArea": 10000,
    "pricePerAreaUnit": "Gaj",
    "pricingSource": "current"
  },
  "lastConversationNote": "Buyer requested a call on Friday.",
  "lastConversationAt": "2026-12-29T07:30:00.000Z",
  "lastConversationUpdatedBy": "65b010101010101010101001",
  "canEditLastConversation": true,
  "canSubmitRefundClaim": true,
  "refundClaim": null
}
```

- Plot/land display rate: ₹/Gaj (also spelled Gaz); 1 Gaj = 1 square yard = 9 square feet.
- Other property types: ₹/Sq. Ft. For rentals the rate uses the rental amount for the returned billing frequency, e.g. `Per Month`.
- Original area and price units remain intact. Prefer `pricePerArea` and `pricePerAreaUnit` for the rate label, not the raw `price` divided by an unconverted area. A price already entered per sq.ft. is not divided by area again.
- For plots the Plot Area is preferred; otherwise the displayed valid area is preferred. Unknown/zero area or unrecognized pricing unit returns null rather than fabricating a rate. If no rate, hide or show “Not available.” Use `priceAmount` with its `priceUnit`, not as an unconditional total.
- `pricingSource` = current property, saved snapshot, or unavailable. Existing historical lead `property.price` is retained. Old leads with a current property are hydrated without migration. An older deleted property may not have enough snapshot information.
- Locked lead `propertyDetails` remains null; the permitted property snapshot has the new pricing fields. The existing detail object is enriched after unlock, without exposing additional private contact details.

## 2. Last conversation note (create or replace)

`PATCH /leads/:leadId/last-conversation`

Partner token; `leadId` can be MongoDB _id or LD code. Only an approved/verified active partner with access to the unlocked, consent-verified lead can update. Allocated sub-agents may update if the lead belongs to their team and is specifically allocated to them.

Request:
```json
{"note":"Buyer requested a call on Friday."}
```
`lastConversationNote` is accepted as an alias. Maximum 2,000 characters, trimmed, non-empty. Repeating PATCH replaces the last note (does not create contact history entries).

Success HTTP 200:
```json
{"success":true,"data":{"_id":"65b010101010101010101002","leadId":"LD-123456","lastConversationNote":"Buyer requested a call on Friday.","lastConversationAt":"2026-12-29T07:30:00.000Z","lastConversationUpdatedBy":"65b010101010101010101001"}}
```

Refresh existing lead listing or update the local row with the returned fields. For an inaccessible/locked lead, note fields are blank and `canEditLastConversation` is false. Admin can see the note in Lead Management details. Existing Contact History remains separate.

## 3. Invalid unlocked lead refund claim

`POST /leads/refund-requests` (partner token)
```json
{"leadId":"LD-123456","reason":"Buyer contact number is incorrect","details":"Called twice; number is not assigned."}
```

Alternative existing path: `POST /leads/:leadId/refund-request` with `reason` and optional `details`. `claimReason` is an alias for `reason`. MongoDB ID or LD code accepted. Reason required, max 1,000 characters; optional details max 2,000. No refund amount sent by the app.

HTTP 201 example (fragment):
```json
{"success":true,"message":"False lead/refund request submitted","data":{"_id":"65b010101010101010101004","leadId":"LD-123456","reason":"Buyer contact number is incorrect","status":"Pending","creditsClaimed":100,"refundedCredits":0}}
```

Eligibility: verified active assigned single/team owner, lead unlocked, original recorded successful unlock debit charged to that owner. Current unlock flow charges owner; sub-agents cannot request the owner's refund. One claim per actual debit, including rejected claims. Duplicate or invalid original debit returns 409; locked/inaccessible lead 404; missing/invalid input 400; unauthorized 401/403. The server validates the ledger, not the amount reported by the app.

`GET /leads/refund-requests/me?status=Pending&page=1&limit=20`
Authenticated partner's own claims only. Status filter accepts Pending, Approved, Rejected, All. Omit filter for all. Response has `success,count,data,pagination` where pagination has page, limit, total, totalPages. The existing lead listing has `refundClaim` (latest claim summary) and `canSubmitRefundClaim` (preliminary eligibility hint; server validates actual debit on submission). After review, refresh lead listing or own claims endpoint to see status, adminRemarks, creditsClaimed and refundedCredits.

### Admin
In Admin Panel → Lead Management → Refund Claims. Admin notification links directly to submitted claim.
`GET /leads/refund-requests?status=Pending&page=1&limit=20`
Optional `requestId` to load one claim. Admin token required.
`PATCH /leads/refund-requests/:requestId/review`
```json
{"status":"Approved","remarks":"Verified incorrect contact."}
```
or `{"status":"Rejected","remarks":"Buyer contact was verified."}`.
Rejection remarks required; approval optional. Approval atomically returns original credits to original paid/promotional wallet buckets, writes refund ledger entries and marks original debit as refunded. No auto-relock or lead close. Reject returns no credits. Repeated approvals/rejections are denied with 409; terminal claims cannot be reviewed again. Legacy approved claims are not retroactively credited automatically. Legacy pending claims without provable original debit require manual reconciliation.
The unique debit index initializes before refund operations; ensure the database account can create indexes.

## Postman smoke test checklist

1. Authenticate verified test partner and admin separately. Use the existing partner login and admin login.
2. With partner token GET list and detail; validate plot example (₹15,00,000 / 150 Gaj = ₹10,000/Gaj), 1,350 sq.ft. equivalent, apartment and rental rate.
3. Unlock an eligible test lead using the existing unlock API, then PATCH note twice; GET list confirms latest text. Locked lead or another partner must not write the note.
4. Submit claim with the test lead and valid reason; second submission must fail. Confirm another partner cannot submit for that lead and cannot read your claim.
5. Admin GET claims and approve; GET own claim and existing wallet API; confirm original paid/promotional balances restored and credit ledger refund entries created exactly once. Repeated approve must return 409. For a separate test debit, reject and verify no wallet increase.
6. Confirm Admin UI list/filter, direct notification navigation, detail note, approval and rejection. Do not use production funds for smoke testing.

## Verification
- Existing automated suite + new tests: 106 passed, 0 failed.
- Added tests include area conversion, missing values, rental frequency, authorization, note create/update path, claim creation/duplicate and approval using the actual wallet-credit logic with mocked database and session.
- Admin Vite production build passed. Existing bundle size/dynamic import warnings remain.
- Live MongoDB transaction, deployed Postman and browser UI integration tests were not run; production deployment is not performed.
- Website source unchanged; mobile app developer needs to consume the APIs.
