// Partner completion is intentionally separate from the admin status editor.
// Inject dependencies so the authorization and atomic update can be tested without MongoDB.
const PARTNER_ROLES = new Set(["partner", "agency_owner", "agent", "team_manager"]);
const COMPLETABLE = new Set(["Upcoming", "Rescheduled", "Follow-up"]);
const objectId = value => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
const reply = (res, status, message, extra = {}) =>
  res.status(status).json({ success: status < 400, message, ...extra });

export function makePartnerVisitCompletion({ Visit, Partner, sendVisitOutcome, now = () => new Date(), logger = console }) {
  return async function completePartnerVisit(req, res) {
    try {
      const role = String(req.user?.role || "").toLowerCase();
      const partnerId = String(req.user?.id || "");
      if (!objectId(partnerId)) return reply(res, 401, "Valid authentication is required.");
      if (!PARTNER_ROLES.has(role)) return reply(res, 403, "Partner access required.");

      const id = req.params.id;
      const lookup = objectId(id) ? { _id: id } :
        typeof id === "string" && /^VIS-\d{1,20}$/.test(id) ? { visitId: id } : null;
      if (!lookup) return reply(res, 400, "Invalid visit ID.");
      const remarks = req.body?.remarks === undefined ? undefined : req.body.remarks;
      if (remarks !== undefined && (typeof remarks !== "string" || remarks.trim().length > 1000)) {
        return reply(res, 400, "Remarks must be text (maximum 1000 characters).");
      }

      const partner = await Partner.findById(partnerId).lean();
      if (!partner?.isApproved || !partner.isVerified || partner.isBlocked ||
          partner.isRejected || partner.applicationStatus !== "Verified" || partner.isDeleted) {
        return reply(res, 403, "Active verified partner required.");
      }

      // Do not disclose whether a visit belonging to someone else exists.
      const owned = { ...lookup, partnerId };
      const visit = await Visit.findOne(owned).lean();
      if (!visit) return reply(res, 404, "Visit not found.");
      if (visit.status === "Completed") {
        return reply(res, 200, "Visit already completed.", { alreadyCompleted: true, data: visit });
      }
      if (visit.approvalStatus !== "Approved" || !COMPLETABLE.has(visit.status)) {
        return reply(res, 409, "Only an approved upcoming, rescheduled or follow-up visit can be completed.");
      }
      if (visit.rescheduleRequests?.some(request => request.status === "Pending")) {
        return reply(res, 409, "A reschedule request is pending admin review.");
      }

      const completedAt = now();
      const filter = {
        _id: visit._id, partnerId, approvalStatus: "Approved", status: visit.status,
        "rescheduleRequests.status": { $ne: "Pending" },
        ...(visit.updatedAt ? { updatedAt: visit.updatedAt } : {}),
      };
      const set = { status: "Completed", outcome: "Completed", completedAt };
      if (remarks !== undefined) set.partnerRemarks = remarks.trim();

      // Conditional single-document update prevents concurrent double-completion,
      // and preserves reschedule and history arrays.
      const updated = await Visit.findOneAndUpdate(filter, {
        $set: set,
        $push: { history: {
          action: "Visit Completed by Partner", fromStatus: visit.status, toStatus: "Completed",
          remarks: remarks?.trim() || "",
          updatedBy: { userId: partnerId, name: partner.name || "Partner", role },
          updatedAt: completedAt,
        } },
      }, { new: true, runValidators: true }).lean();

      if (!updated) {
        const current = await Visit.findOne(owned).lean();
        if (current?.status === "Completed") {
          return reply(res, 200, "Visit already completed.", { alreadyCompleted: true, data: current });
        }
        return reply(res, 409, "Visit changed. Refresh and try again.");
      }

      // Existing visit-outcome sender notifies buyer and assigned partner.
      // Existing committed-change workers notify seller, admin and team owner.
      // A notification failure must not misreport the committed visit update.
      try {
        await sendVisitOutcome(updated, "Completed", `partner-completion:${completedAt.getTime()}`);
      } catch (error) {
        logger.error("Partner visit completion notification failed:", error.message);
      }
      return reply(res, 200, "Visit completed successfully.", { alreadyCompleted: false, data: updated });
    } catch (error) {
      logger.error("Partner visit completion failed:", error.message);
      return reply(res, 500, "Unable to complete visit.");
    }
  };
}
