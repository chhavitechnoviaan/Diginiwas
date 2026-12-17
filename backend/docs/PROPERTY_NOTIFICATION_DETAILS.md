# DigiNiwas — Property notification details (17 Dec 2026)

## Existing APIs (no endpoint or authentication change)
- GET `/api/v1/notifications?page=1&limit=20` — logged in buyer/seller/partner/admin.
- GET `/api/v1/admin/notifications?page=1&limit=20` — admin only.
- PATCH `/api/v1/notifications/:id/read` and `/api/v1/admin/notifications/:id/read` return the same enriched record.
- Existing read-all, deletion, pagination, ownership filters, IDs, eventKey and actionUrl are unchanged.

New fields in each property-related notification's **data**:
```json
{
  "success": true,
  "data": [{
    "_id": "NOTIFICATION_MONGO_ID",
    "type": "VISIT_RESCHEDULE_REQUEST",
    "title": "Visit Reschedule Request",
    "message": "Existing notification message",
    "entityType": "Visit",
    "entityId": "VISIT_MONGO_ID",
    "isRead": false,
    "data": {
      "visitId": "VISIT_MONGO_ID",
      "requestId": "EXISTING_REQUEST_ID",
      "status": "Pending",
      "propertyMongoId": "PROPERTY_MONGO_ID",
      "propertyImage": "https://example.com/cover.jpg",
      "propertyDetails": {
        "_id": "PROPERTY_MONGO_ID",
        "propertyId": "DWRS-6867610282",
        "title": "Premium plot",
        "listingType": "Sell",
        "buildingType": "Residential",
        "propertyType": "Plot",
        "location": {"locality": "Chandra Nagar", "city": "Indore", "state": "Madhya Pradesh"},
        "price": {"amount": 1500000, "unit": "Total Price", "pricePerSqFt": 1000},
        "areaDetails": [{"value": 1500, "type": "Plot Area", "unit": "Sq. Yard"}],
        "media": {"images": [{"url": "https://example.com/cover.jpg", "isCover": true}, {"url": "https://example.com/photo2.jpg"}], "videos": [{"url": "https://example.com/tour.mp4"}]},
        "image": "https://example.com/cover.jpg",
        "status": "Live"
      }
    }
  }],
  "unreadCount": 1,
  "pagination": {"page": 1, "limit": 20, "total": 1, "pages": 1}
}
```
Illustrative response only. Optional property fields reflect stored data; rental properties have rent.amount/frequency, maintenance and securityDeposit if present. Existing data fields are not overwritten, except the new reserved propertyMongoId/propertyImage/propertyDetails fields. The object contains listing title, IDs, category, sale/rent prices, address/location as permitted, dimensions, areas, BHK, specifications, furnishing, amenities, highlights, description, availability, ownership type, all unique valid image and video URLs, floor plan and relevant status. Only admins and verified matching seller ownership can receive private document links and selected review/promotion details; raw owner/contact/credential fields are not copied. For buyer/partner/unrelated seller omit exact address and coordinates, private unit/tower fields and private documents. Unpublished current listing is not returned in full to buyers.

Use `data.propertyDetails.media.images` / `media.videos` for gallery and `data.propertyImage` for cover. The notification action remains independent of property navigation. Nonproperty notifications have no propertyDetails. A stored snapshot is taken when a new notification is created. Legacy notifications are enriched on read from their referenced property if available (no migration or database write on GET). If property is gone but linked event has a limited snapshot, `snapshotOnly:true` is returned; deleted/unresolvable old records may have no property card. Existing snapshots are historical and may differ from live listing; load property by Mongo ID for current details. Firebase push includes propertyId and eligible HTTPS cover image; entire gallery comes from authenticated notification API, not push. FCM external delivery/iOS image extension not tested. No change to existing email/WhatsApp channels.

## Events
Central enrichment resolves NewProperty (all four category schemas), Visit (request, approval, schedule, reminders, reschedule), Lead (enquiry, assignment), LeadRefundRequest via Lead, PromotionRequest / SellerBoostRequest, SavedProperty, PropertyOffer, and property-linked CreditTransaction through its reference. Profile-only promotions, generic credits and account messages remain unchanged. New committed SavedProperty insert emits buyer saved and anonymous seller saved-by-buyer events when strict seller ownership exists. Duplicate save does not emit another insert event. PropertyOffer insert/status emits buyer and seller updates. Existing event workers and checkpoint/idempotency behavior retained. No additional admin alerts for every bookmark or offer; existing admin property-related notifications receive the enriched payload. MongoDB change stream workers must be enabled for worker-generated notifications.

## Deployment
Replace Backend and Admin Frontend with the delivered archives. Rebuild/redeploy both; no new env vars, schema migration or dependencies. Website is unchanged. App developer needs to read the new data fields to display gallery cards. Keep recipient authentication and use a test database/staging first.

Testing: `node --test tests/*.test.js` (96 passing, mocked database/HTTP and unit tests). Admin: `npm ci`, `node --test tests/notification-card.test.mjs`, `npm run build`. Server render of the card and all gallery buttons passed, production build passed with existing chunk-size warning. Browser visual/interactive testing blocked by unavailable Chromium binary; live MongoDB/change streams and FCM not tested.
