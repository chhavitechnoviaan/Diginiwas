import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Wallet, RefreshCw, CheckCircle2, XCircle, Clock, ArrowUpRight } from "lucide-react";
import { getLeadRefundRequestsApi, reviewLeadRefundRequestApi } from "../../../Services/leadservice";

const styles = {
  Pending: "bg-amber-50 text-amber-800 border-amber-200",
  Approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  Rejected: "bg-rose-50 text-rose-800 border-rose-200",
};
const date = value => value ? new Date(value).toLocaleString("en-IN") : "—";
export default function RefundClaims({ requestId, onClearRequest }) {
  const [filter, setFilter] = useState("Pending");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({data:[],pagination:{total:0,totalPages:1}});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [review, setReview] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [success, setSuccess] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    getLeadRefundRequestsApi({status:requestId ? "All" : filter,page:requestId ? 1:page,limit:20,...(requestId?{requestId}:{})})
      .then(data => {if(active) setResult(data);})
      .catch(e => {if(active) setError(e.response?.data?.message || "Unable to load refund claims.");})
      .finally(() => {if(active) setLoading(false);});
    return () => {active=false;};
  }, [filter,page,requestId,refresh]);
  const open = (claim,status) => {setReview({claim,status});setRemarks("");setReviewError("");setSuccess("");};
  const submit = async () => {
    if (busy || !review || (review.status === "Rejected" && !remarks.trim())) return;
    setBusy(true);setReviewError("");
    try {
      const data = await reviewLeadRefundRequestApi(review.claim._id,{status:review.status,remarks:remarks.trim()});
      setSuccess(data.message);setReview(null);setRefresh(n=>n+1);
    } catch(e) {setReviewError(e.response?.data?.message || "Unable to review claim.");}
    finally {setBusy(false);}
  };
  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-3"><span className="rounded-xl bg-teal-50 p-3 text-teal-800"><Wallet size={24}/></span><div><h2 className="text-lg font-semibold text-slate-900">Invalid lead refund claims</h2><p className="text-sm text-slate-500">Review submitted claims and return the original unlock credits on approval.</p></div></div>
      <button onClick={()=>setRefresh(n=>n+1)} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"><RefreshCw size={16}/> Refresh</button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      {requestId ? <button onClick={()=>{setPage(1);onClearRequest();}} className="rounded-lg border px-4 py-2 text-sm font-medium text-teal-800">← All claims</button> :
      <div className="flex flex-wrap gap-2">{["Pending","Approved","Rejected","All"].map(s=><button key={s} onClick={()=>{setFilter(s);setPage(1);}} className={`rounded-lg border px-4 py-2 text-sm font-medium ${filter===s?"border-teal-800 bg-teal-800 text-white":"border-slate-200 bg-white text-slate-600"}`}>{s}</button>)}</div>}
      <span className="text-sm text-slate-500">{result.pagination?.total || 0} claims</span>
    </div>
    {success && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>}
    {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p> : loading ? <p className="rounded-xl border bg-white p-8 text-center text-slate-500">Loading claims…</p> : !result.data?.length ? <div className="rounded-xl border bg-white p-12 text-center text-slate-500"><Clock className="mx-auto mb-3 text-slate-400"/>No matching refund claims.</div> :
      <div className="grid gap-4 xl:grid-cols-2">{result.data.map(claim=><article key={claim._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Lead</p><Link to={`/leads-dashboard?tab=promotions&leadId=${claim.leadMongoId}`} className="flex items-center gap-1 font-semibold text-teal-800 hover:underline">{claim.leadId || claim.leadMongoId}<ArrowUpRight size={14}/></Link><p className="mt-1 text-xs text-slate-500">Partner: {claim.partnerCode || claim.partnerMongoId}</p></div><span className={`rounded-full border px-3 py-1 text-xs font-medium ${styles[claim.status] || ""}`}>{claim.status}</span></div>
        <div className="mt-4 rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold uppercase text-slate-500">Claim reason</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{claim.reason}</p>{claim.details&&<p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">{claim.details}</p>}</div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><p className="text-xs text-slate-500">Credits claimed</p><p className="font-semibold">{claim.creditsClaimed || "Legacy claim"}</p></div><div><p className="text-xs text-slate-500">Credits refunded</p><p className="font-semibold">{claim.refundedCredits || 0}</p></div><div><p className="text-xs text-slate-500">Submitted</p><p>{date(claim.createdAt)}</p></div>{claim.reviewedAt&&<div><p className="text-xs text-slate-500">Reviewed</p><p>{date(claim.reviewedAt)}</p></div>}</div>
        {claim.adminRemarks&&<p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-600">Admin remarks: {claim.adminRemarks}</p>}
        {claim.status==="Pending"&&<div className="mt-4 flex flex-wrap gap-2 border-t pt-4"><button onClick={()=>open(claim,"Approved")} className="flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2 text-sm font-medium text-white"><CheckCircle2 size={16}/> Approve & refund</button><button onClick={()=>open(claim,"Rejected")} className="flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-rose-700"><XCircle size={16}/> Reject</button></div>}
      </article>)}</div>}
    {!requestId && result.pagination?.totalPages>1 && <div className="flex items-center justify-end gap-3 text-sm"><button disabled={page<=1||loading} onClick={()=>setPage(p=>p-1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous</button> Page {page} of {result.pagination.totalPages}<button disabled={page>=result.pagination.totalPages||loading} onClick={()=>setPage(p=>p+1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Next</button></div>}
    {review&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-label="Review refund claim"><div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"><h3 className="text-lg font-semibold">{review.status==="Approved"?"Approve and return credits?":"Reject refund claim?"}</h3><p className="text-sm text-slate-600">{review.status==="Approved"?"The original charged credits will be returned to the original wallet. This action cannot be repeated.":"The claim will be rejected and no credits will be returned."}</p><label className="block text-sm font-medium text-slate-700">Admin remarks {review.status==="Rejected"?"(required)":"(optional)"}<textarea value={remarks} onChange={e=>setRemarks(e.target.value)} maxLength={2000} rows={4} className="mt-2 w-full rounded-lg border border-slate-300 p-3" /></label>{reviewError&&<p role="alert" className="text-sm text-rose-700">{reviewError}</p>}<div className="flex justify-end gap-2"><button disabled={busy} onClick={()=>setReview(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button><button disabled={busy||(review.status==="Rejected"&&!remarks.trim())} onClick={submit} className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${review.status==="Approved"?"bg-teal-800":"bg-rose-700"}`}>{busy?"Processing…":"Confirm"}</button></div></div></div>}
  </section>;
}
