# DigiNiwas - Digital Marketing / Push Notifications

Updated 30 December 2026. Admin Panel > Digital Marketing > Push Notifications.
The Website is unchanged. Existing automatic business notifications and the earlier lead/refund features are unchanged.

## Scope and recipient policy
- Create title (1-100 characters), message (1-500 characters), select an audience, optionally select a user, confirm, then send now.
- All Partners = approved, finally verified active partners (excluding blocked, rejected, deleted).
- All Sellers = seller accountStatus ACTIVE (excluding deleted).
- Individual Partner / Seller = exact MongoDB user ID in the respective eligible account collection.
- All Partners & Sellers = union of both eligible groups. No buyers, admins, web browser tokens, email, SMS or WhatsApp.
- Only enabled Android/iOS device registrations from the selected role and account are used. Tokens are deduplicated and FCM sends are batched in chunks of up to 500.
- No image upload, scheduling or drafts. The history records send initiation and outcomes, not a draft.
- Sent means at least one recipient's device was accepted by Firebase; Failed means no recipient accepted (or a send was interrupted). Sending is a temporary state during immediate delivery. Partial success is visible in the counts.
- Success/failure counts are user-level, not device-level: one accepted FCM token = accepted user, no accepted tokens = failed user. No-device count is a subset of failed users. Device attempts/accepted/failed are provided separately. FCM acceptance is not proof of display/read on a phone.
- Send requests are idempotent by requestId. If a send times out, inspect history before retrying with the same ID. Do not send again with a new ID until the result has been checked. Interrupted sends may have incomplete counts and are never automatically retried.

## Admin APIs
Base URL: https://api.diginiwas.com/api/v1
Authorization: Bearer <admin_access_token>
Content-Type: application/json

### GET /admin/push-notifications/recipients?role=partner&search=Anand&page=1&limit=30
role = partner or seller. Search by name or code. Pagination max 100. Only minimal recipient info is returned.
Example:
```json
{"success":true,"data":[{"_id":"65b010101010101010101001","name":"Example Partner","code":"PRT-123456"}],"pagination":{"page":1,"limit":30,"total":1,"totalPages":1}}
```

### POST /admin/push-notifications/send
Immediately send after admin confirms.
```json
{"title":"New leads available","message":"Check the latest assigned leads in DigiNiwas.","audience":"INDIVIDUAL_PARTNER","targetUserId":"65b010101010101010101001","requestId":"bb35c8c3-c9cf-4b8d-9131-091e32196c6e"}
```
Valid audience: ALL_PARTNERS, ALL_SELLERS, INDIVIDUAL_PARTNER, INDIVIDUAL_SELLER, ALL_PARTNERS_SELLERS.
targetUserId is required for individual audience and omitted for bulk. requestId must be a unique UUID for each intentional send. A repeated identical request ID returns the original result (HTTP 200). Different content with same ID returns 409. HTTP 201 sample (selected response fields):
```json
{"success":true,"data":{"_id":"65b010101010101010101005","title":"New leads available","message":"Check the latest assigned leads in DigiNiwas.","audience":"INDIVIDUAL_PARTNER","targetUserId":"65b010101010101010101001","targetName":"Example Partner","targetCode":"PRT-123456","status":"Sent","recipientCount":1,"successCount":1,"failureCount":0,"noDeviceCount":0,"deviceCount":2,"deviceSuccessCount":1,"deviceFailureCount":1,"countsFinal":true,"sentAt":"2026-12-30T05:00:00.000Z","finishedAt":"2026-12-30T05:00:01.000Z"}}
```
HTTP 201 can also have status Failed (e.g. no registered mobile devices). success=true indicates the send record was created, not that every device received it.
400 invalid inputs; 401 missing/expired JWT; 403 non-admin; 404 selected active user not found; 409 duplicate request mismatch; 500 server error. Access is restricted by both existing API access rules and route middleware.

### GET /admin/push-notifications?page=1&limit=10
Returns {success,data:[campaign records],pagination:{page,limit,total,totalPages}} sorted by initiation time newest first.
### GET /admin/push-notifications/:id
Returns {success:true,data:campaign record}. No device tokens are exposed.
History persists to marketingpushcampaigns. All times are UTC ISO timestamps; Admin displays IST.

## Mobile app developer integration
The backend uses the existing Firebase Admin FCM instance and PushDevice collection. Existing mobile token registration is reused. Request permission and obtain the current FCM token after login. Register on login/startup and on token refresh:
```http
POST /api/v1/notifications/devices
Authorization: Bearer <partner_or_seller_access_token>
Content-Type: application/json
```
```json
{"token":"<real FCM registration token>","platform":"android"}
```
Use "ios" for iOS. Response: {"success":true,"message":"Push device registered"}. Unregister on logout / account switch BEFORE clearing the token:
```http
DELETE /api/v1/notifications/devices
Authorization: Bearer <same user's access token>
Content-Type: application/json
```
```json
{"token":"<real FCM registration token>"}
```
Response {"success":true}. Existing register endpoint maps agent/team_manager/agency_owner to partner role.

Each FCM message has these fields (example):
```json
{
  "notification":{"title":"New leads available","body":"Check the latest assigned leads in DigiNiwas."},
  "data":{
    "type":"MARKETING_PUSH",
    "campaignId":"65b010101010101010101005",
    "actionUrl":"/notifications",
    "appName":"DigiNiwas"
  }
}
```
- All data values are strings. No image URL. campaignId identifies the admin send record, not a user Notification document. This module is direct mobile push, not the existing in-app business notification feed.
- For Flutter, handle FirebaseMessaging.onMessage for foreground and show a local notification using the app's notification plugin. In background the OS may display the notification payload automatically; avoid a duplicate local notification. Handle FirebaseMessaging.onMessageOpenedApp and getInitialMessage() for notification clicks. Route only whitelisted actionUrl values inside the app, and make sure the user is signed in and authorized. The default /notifications destination must be mapped to an actual app screen, or configured to an app-supported path.
- Add DigiNiwas branded Android notification drawable (monochrome small icon, e.g. ic_notification) and default notification icon metadata in AndroidManifest.xml. Configure the local notification channel/icon for foreground notifications. Android OS uses the app's default icon if no icon override is sent. iOS uses the installed DigiNiwas app icon. The logo is automatic in Admin Preview; full-color notification branding/rendering is controlled by the app and OS, not an uploaded message image. App source is not included in the supplied ZIPs.
- Existing Firebase environment credentials are reused. Optional environment vars: MARKETING_PUSH_ACTION_URL=/notifications (internal path; only configure known app routes), MARKETING_PUSH_ANDROID_ICON=ic_notification (only if drawable is bundled into the app). Neither is mandatory. Do not place Firebase service account credentials in mobile/frontend code.

## Deployment and UAT
Deploy Backend and Admin Frontend using existing pipeline. No website replacement, no new npm dependencies, no mandatory new env variables. Database user must be allowed to create campaign indexes, including unique requestId. Use test accounts/devices before mass sending.
1. Register test Android/iOS device for eligible Partner, eligible Seller and separately Buyer.
2. Verify 5 audience choices; individual search returns only eligible users and chosen individual receives push. Buyer/web token must never receive marketing push.
3. Verify confirmation cancel performs no post; confirm sends and shows counts. Test no registered device and expired token.
4. Check history, view details, timestamps in IST, success/failure counts, repeated requestId returns original result. Test invalid body and non-admin token.
5. Check background/foreground notification, DigiNiwas small icon and app navigation on click on both mobile platforms.
6. Check a large audience in staging. For reverse-proxy timeouts, use history; do not blindly retry with a new request ID.

Verification: backend 117 automated tests passed (including 11 marketing tests with mocked FCM/database); Admin production build passed (existing chunk size warning). Actual FCM credentials, connected phones, live database, browser interaction and app-side display/navigation were not tested. No live notification was sent from this development environment.
