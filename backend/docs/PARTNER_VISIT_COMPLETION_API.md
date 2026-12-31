# DigiNiwas — Partner Visit Completion API
Updated: 31 December 2026

## Deployment
Deploy this backend in place of backend(8). Preserve your existing server .env
and Firebase credentials; the supplied .env is deliberately omitted from this
archive. No new environment variables or database migration are needed.
Admin and website source files are unchanged.

## Partner application

### 1. Fetch assigned visits (existing)
GET https://api.diginiwas.com/api/v1/visits/partner/{{partnerMongoId}}

Header: Authorization: Bearer {{partnerToken}}

Use the visit document's _id from data[]. The existing visit detail endpoint is
GET /api/v1/visits/:id. The authenticated partner's ID must match partnerMongoId.

### 2. Complete visit (new)
PATCH https://api.diginiwas.com/api/v1/visits/{{visitId}}/complete

Headers:
- Authorization: Bearer {{partnerToken}}
- Content-Type: application/json

Path parameter: visit document MongoDB _id (preferred) or VIS- numeric visit code.
Do not send property ID or lead ID.

Request:
```json
{
  "remarks": "Site visit completed. Buyer is interested."
}
```

remarks is optional, must be text up to 1000 characters after trimming. If omitted,
previous partnerRemarks are preserved. If supplied as an empty string, it clears
partnerRemarks. The token identifies the actor; do not send partnerId or actor
in the body. The server sets status, outcome and completedAt.

Success response (HTTP 200; excerpt, actual data is the full updated visit):
```json
{
  "success": true,
  "message": "Visit completed successfully.",
  "alreadyCompleted": false,
  "data": {
    "_id": "65a000000000000000000001",
    "visitId": "VIS-123456",
    "partnerId": "65a000000000000000000002",
    "approvalStatus": "Approved",
    "status": "Completed",
    "outcome": "Completed",
    "completedAt": "2026-12-31T10:00:00.000Z",
    "partnerRemarks": "Site visit completed. Buyer is interested.",
    "history": [
      {
        "action": "Visit Completed by Partner",
        "fromStatus": "Upcoming",
        "toStatus": "Completed",
        "remarks": "Site visit completed. Buyer is interested.",
        "updatedBy": {
          "userId": "65a000000000000000000002",
          "name": "Verified Partner",
          "role": "partner"
        },
        "updatedAt": "2026-12-31T10:00:00.000Z"
      }
    ]
  }
}
```

Already completed: HTTP 200, success:true, alreadyCompleted:true,
message:"Visit already completed.", data: existing visit. No second history
entry, completion timestamp update or completion notification is generated.

Example error (HTTP 409):
```json
{
  "success": false,
  "message": "A reschedule request is pending admin review."
}
```

| HTTP | Meaning |
|---|---|
| 400 | Invalid visit ID or remarks |
| 401 | Missing, invalid or expired token |
| 403 | Not a permitted partner role or partner is inactive/unverified |
| 404 | Visit not found or owned by another partner |
| 409 | Not eligible (approval/status), pending reschedule or concurrent change; refresh |
| 500 | Unexpected server error |

### App UI behavior
1. Show Mark Completed if approvalStatus == Approved and status is Upcoming,
   Rescheduled or Follow-up, with no pending reschedule request.
2. Ask partner to confirm actual site visit completion; optionally collect remarks.
3. Disable button while PATCH is in flight.
4. On HTTP 200, show success or already-completed message, use response data to
   update local state and refresh assigned visits, completed count and visit detail.
5. On errors show response message and refresh on 409.
6. No automatic time-based restriction is added; the partner confirms that the visit
   has happened. Cancelled, No Show and pending/rejected visits cannot be completed.

### Permissions and side effects
- Roles: partner, agency_owner, agent, team_manager with an approved/verified active
  account. The visit must belong to that exact partner ID; team ownership does not
  grant permission to complete another agent's visit.
- Database status/outcome, server time and audit history updated atomically.
- Existing Admin PATCH /api/v1/visits/:id/status is unchanged and remains Admin-only.
- Existing Admin Completed tab and Buyer/Seller insight counts read the stored status.
  Refresh to see the updated data; no new admin UI is needed.
- Buyer and assigned partner receive the existing visit outcome notifications;
  seller/admin/team-owner notifications use the existing MongoDB change-stream
  workers, subject to seller mapping, worker availability and recipient push setup.
  Notification failures do not roll back completion. Actual push delivery is not
  proof of device receipt and is not verified here.

## Testing
- New isolated handler tests: node --test tests/partnerVisitCompletion.test.js
  13 passed (mocked database/notification dependencies).
- Selected existing regression + new tests: 95 passed, 1 could not run because
  express is not installed in the execution environment.
- Live MongoDB, HTTP/Postman, FCM delivery and mobile-device UAT not performed.
- Before deployment: install project dependencies using the existing deployment
  process; verify status change with a partner token and wrong-owner token,
  Admin Completed tab, history, repeated PATCH, reschedule conflict and notifications.
