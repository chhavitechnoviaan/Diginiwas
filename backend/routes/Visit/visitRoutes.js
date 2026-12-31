import express from "express";
import {
  createVisitRequest,
  getAdminVisits,
  getVisitSummary,
  getVisitById,
  reviewVisitRequest,
  updateVisitStatus,
  completePartnerVisit,
  getVisitsByPartner,
  reviewSubAgentVisitByTeamOwner,
  getTeamPendingVisitRequests,
} from "../../controllers/Visit/visitController.js";

import {protect, requireAdmin} from "../../middleware/authMiddleware.js";
import {requestReschedule,reviewReschedule,rescheduleHistory} from "../../controllers/Visit/rescheduleController.js";
const router = express.Router();

// IMPORTANT: Static routes before /:id
router.post("/:id/reschedule-request",protect,requestReschedule);
router.get("/:id/reschedule-requests",protect,rescheduleHistory);
router.patch("/:id/reschedule-requests/:requestId/review",protect,requireAdmin,reviewReschedule);
router.get("/summary", protect, requireAdmin, getVisitSummary);
router.get("/admin", protect, requireAdmin, getAdminVisits);
router.get("/partner/:partnerId", protect, (req,res,next)=>req.user.role==="admin" || (["partner","agency_owner","agent","team_manager"].includes(req.user.role)&&String(req.user.id)===req.params.partnerId) ? next():res.status(403).json({success:false,message:"Access denied"}), getVisitsByPartner);
router.get("/team/:ownerId/pending", getTeamPendingVisitRequests);
router.post("/request", createVisitRequest);
router.patch("/:id/team-review", reviewSubAgentVisitByTeamOwner);
router.patch("/:id/review", protect, requireAdmin, reviewVisitRequest);
router.patch("/:id/complete", protect, completePartnerVisit);
router.patch("/:id/status", protect, requireAdmin, updateVisitStatus);
router.get("/:id", protect, getVisitById);

export default router;
