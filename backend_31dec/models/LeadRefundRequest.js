import mongoose from "mongoose";

const schema = new mongoose.Schema({
  leadMongoId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", required: true, index: true },
  leadId: { type: String, default: "", index: true },
  partnerMongoId: { type: mongoose.Schema.Types.ObjectId, ref: "Partner", required: true, index: true },
  partnerCode: { type: String, default: "" },
  debitTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: "CreditTransaction", default: undefined },
  creditsClaimed: {type:Number, default:0},
  refundedCredits: {type:Number, default:0},
  refundTransactionIds: [{type:mongoose.Schema.Types.ObjectId, ref:"CreditTransaction"}],
  reason: { type: String, required: true, trim: true },
  details: { type: String, default: "", trim: true },
  status: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending", index: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  adminRemarks: { type: String, default: "" },
}, { timestamps: true });

schema.index({ leadMongoId: 1, partnerMongoId: 1, status: 1 });
schema.index({debitTransactionId:1},{unique:true,partialFilterExpression:{debitTransactionId:{$type:"objectId"}}});
export default mongoose.models.LeadRefundRequest || mongoose.model("LeadRefundRequest", schema);
