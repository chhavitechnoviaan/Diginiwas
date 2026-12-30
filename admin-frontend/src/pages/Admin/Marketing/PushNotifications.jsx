import { useEffect, useRef, useState } from "react";
import { Bell, Send, RefreshCw, Eye, X } from "lucide-react";
import AdminModuleShell from "../../../components/AdminModuleShell";
import Logo from "../../../assets/images/logo.jpg";
import { fetchRecipients, fetchPushHistory, sendPushNow, fetchPushDetails } from "../../../Services/marketingPushService";
const audiences = [
  ["ALL_PARTNERS","All Partners"], ["ALL_SELLERS","All Sellers"],
  ["INDIVIDUAL_PARTNER","Individual Partner"], ["INDIVIDUAL_SELLER","Individual Seller"],
  ["ALL_PARTNERS_SELLERS","All Partners & Sellers"],
];
const label = value => audiences.find(a=>a[0]===value)?.[1] || value;
const isIndividual = value=>value==="INDIVIDUAL_PARTNER"||value==="INDIVIDUAL_SELLER";
const formatDate = value=>value ? new Date(value).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}) : "—";
const getError = (e,fallback)=>e?.response?.data?.message || fallback;
const newRequestId=()=>globalThis.crypto.randomUUID?.() || Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),(n,i)=>([4,6,8,10].includes(i)?"-":"")+n.toString(16).padStart(2,"0")).join("");
const initialForm = {title:"",message:"",audience:"ALL_PARTNERS",targetUserId:""};
const fieldClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50";
function Status({status}) {
 return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${status==="Sent"?"bg-emerald-50 text-emerald-700":status==="Failed"?"bg-rose-50 text-rose-700":"bg-amber-50 text-amber-800"}`}>{status}</span>;
}
function Counts({data}) {
 return <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[
    ["Recipients",data.recipientCount,"bg-slate-50 text-slate-800"],
    ["Accepted users",data.successCount,"bg-emerald-50 text-emerald-800"],
    ["Failed users",data.failureCount,"bg-rose-50 text-rose-800"],
    ["No mobile device",data.noDeviceCount,"bg-slate-50 text-slate-800"]
 ].map(([name,value,style])=><div className={`rounded-xl p-3 ${style}`} key={name}><p className="text-xs">{name}</p><p className="mt-1 text-2xl font-bold">{value??0}</p></div>)}</div>;
}
function Modal({title,onClose,children}) {
 useEffect(()=>{const fn=e=>{if(e.key==="Escape")onClose();};document.addEventListener("keydown",fn);return()=>document.removeEventListener("keydown",fn);},[onClose]);
 return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-label={title} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-bold text-slate-900">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100"><X size={20}/></button></div>{children}</section></div>;
}
export default function PushNotifications(){
 const [form,setForm]=useState(initialForm),[query,setQuery]=useState(""),[recipientPage,setRecipientPage]=useState(1);
 const [users,setUsers]=useState([]),[userPages,setUserPages]=useState(1),[selectedUser,setSelectedUser]=useState(null),[userLoading,setUserLoading]=useState(false),[userError,setUserError]=useState("");
 const [history,setHistory]=useState([]),[historyPage,setHistoryPage]=useState(1),[historyPages,setHistoryPages]=useState(1),[total,setTotal]=useState(0),[historyLoading,setHistoryLoading]=useState(true),[historyError,setHistoryError]=useState(""),[reload,setReload]=useState(0);
 const [confirm,setConfirm]=useState(false),[sending,setSending]=useState(false),[result,setResult]=useState(null),[formError,setFormError]=useState(""),[details,setDetails]=useState(null),[detailLoading,setDetailLoading]=useState(false),[detailError,setDetailError]=useState("");
 const requestRef=useRef(null),busyRef=useRef(false),detailsRef=useRef(0);
 const role=form.audience==="INDIVIDUAL_PARTNER"?"partner":form.audience==="INDIVIDUAL_SELLER"?"seller":null;
 useEffect(()=>{
  if(!role){setUsers([]);setUserLoading(false);return;}
  const ctrl=new AbortController();setUserLoading(true);setUserError("");
  const timer=setTimeout(()=>fetchRecipients({role,search:query,page:recipientPage,limit:30},ctrl.signal)
   .then(data=>{if(!ctrl.signal.aborted){setUsers(data.data||[]);setUserPages(data.pagination?.totalPages||1);}})
   .catch(e=>{if(!ctrl.signal.aborted){setUsers([]);setUserError(getError(e,"Unable to load users."));}})
   .finally(()=>{if(!ctrl.signal.aborted)setUserLoading(false);}),250);
  return()=>{clearTimeout(timer);ctrl.abort();};
 },[role,query,recipientPage]);
 useEffect(()=>{
  const ctrl=new AbortController();setHistoryLoading(true);setHistoryError("");
  fetchPushHistory({page:historyPage,limit:10},ctrl.signal).then(data=>{if(!ctrl.signal.aborted){setHistory(data.data||[]);setHistoryPages(data.pagination?.totalPages||1);setTotal(data.pagination?.total||0);}})
  .catch(e=>{if(!ctrl.signal.aborted)setHistoryError(getError(e,"Unable to load notification history."));}).finally(()=>{if(!ctrl.signal.aborted)setHistoryLoading(false);});
  return()=>ctrl.abort();
 },[historyPage,reload]);
 useEffect(()=>{if(!history.some(row=>row.status==="Sending"))return;const id=setInterval(()=>setReload(n=>n+1),10000);return()=>clearInterval(id);},[history]);
 const edit=(key,value)=>{
  if(busyRef.current)return;
  requestRef.current=null;setResult(null);setFormError("");
  setForm(prev=>({...prev,[key]:value,...(key==="audience"?{targetUserId:""}:{})}));
  if(key==="audience"){setUsers([]);setSelectedUser(null);setQuery("");setRecipientPage(1);}
 };
 const selectedLabel=selectedUser ? `${selectedUser.name} (${selectedUser.code||selectedUser._id})`:"";
 const valid=Boolean(form.title.trim()&&form.message.trim()&&(!role||form.targetUserId));
 function prepare(e){e.preventDefault();if(!valid||busyRef.current)return;setConfirm(true);}
 async function send(){
  if(busyRef.current||!valid)return;
  busyRef.current=true;setSending(true);setFormError("");setConfirm(false);setResult(null);
  // Reuse this request ID if the network response is lost.
  try{
   if(!requestRef.current)requestRef.current=newRequestId();
   const body={title:form.title.trim(),message:form.message.trim(),audience:form.audience,requestId:requestRef.current,...(role?{targetUserId:form.targetUserId}:{})};
   const data=await sendPushNow(body);
   setResult(data.data);
   if(data.data?.status!=="Sending"){setForm(initialForm);setSelectedUser(null);setQuery("");setRecipientPage(1);requestRef.current=null;}
  }catch(e){setFormError(getError(e,"Send result is uncertain. Check history before sending again; repeating this same request is protected against duplicates."));}
  finally{busyRef.current=false;setSending(false);setHistoryPage(1);setReload(n=>n+1);}
 }
 async function view(id){
  const marker=++detailsRef.current;setDetails({});setDetailLoading(true);setDetailError("");
  try{const data=await fetchPushDetails(id);if(detailsRef.current===marker)setDetails(data.data);}
  catch(e){if(detailsRef.current===marker)setDetailError(getError(e,"Unable to load details."));}
  finally{if(detailsRef.current===marker)setDetailLoading(false);}
 }
 const closeDetails=()=>{detailsRef.current++;setDetails(null);};
 return <AdminModuleShell title="Push Notifications" description="Send mobile push notifications to Partners and Sellers." icon={Bell} currentView="Digital Marketing">
   <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
    <form onSubmit={prepare} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
     <h2 className="text-lg font-semibold text-slate-900">Create Notification</h2>
     <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><img src={Logo} alt="DigiNiwas logo" className="h-11 w-16 rounded-md bg-white object-contain"/><div><p className="text-sm font-semibold">DigiNiwas</p><p className="text-xs text-slate-500">Automatic app branding</p></div></div>
     <label className="block text-sm font-medium text-slate-700">Notification Title <span className="text-rose-600">*</span><input required maxLength={100} disabled={sending} placeholder="Enter notification title" className={`mt-1 ${fieldClass}`} value={form.title} onChange={e=>edit("title",e.target.value)}/><span className="mt-1 block text-right text-xs text-slate-500">{form.title.length}/100</span></label>
     <label className="block text-sm font-medium text-slate-700">Notification Message <span className="text-rose-600">*</span><textarea required maxLength={500} disabled={sending} rows={4} className={`mt-1 resize-y ${fieldClass}`} placeholder="Enter notification message" value={form.message} onChange={e=>edit("message",e.target.value)}/><span className="mt-1 block text-right text-xs text-slate-500">{form.message.length}/500</span></label>
     <label className="block text-sm font-medium text-slate-700">Select Audience<select disabled={sending} className={`mt-1 ${fieldClass}`} value={form.audience} onChange={e=>edit("audience",e.target.value)}>{audiences.map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
     {isIndividual(form.audience)&&<div className="space-y-2 rounded-xl border border-slate-200 p-3"><label className="block text-sm font-medium text-slate-700">Search {role}<input value={query} disabled={sending} onChange={e=>{setQuery(e.target.value);setRecipientPage(1);}} placeholder="Search name or code" className={`mt-1 ${fieldClass}`}/></label><label className="block text-sm font-medium text-slate-700">Select {role==="partner"?"Partner":"Seller"}<select required disabled={sending||userLoading} value={form.targetUserId} className={`mt-1 ${fieldClass}`} onChange={e=>{const id=e.target.value;setSelectedUser(users.find(u=>u._id===id)||null);edit("targetUserId",id);}}><option value="">{userLoading?"Loading users…":"Select a user"}</option>{selectedUser&&!users.some(u=>u._id===selectedUser._id)&&<option value={selectedUser._id}>{selectedLabel}</option>}{users.map(u=><option key={u._id} value={u._id}>{u.name} ({u.code||u._id})</option>)}</select></label>{userError&&<p role="alert" className="text-sm text-rose-700">{userError}</p>}{!userLoading&&!userError&&!users.length&&<p className="text-xs text-slate-500">No eligible users found.</p>}<div className="flex items-center justify-between gap-2 text-xs"><button type="button" disabled={recipientPage<=1||sending} onClick={()=>setRecipientPage(p=>p-1)} className="rounded-lg border px-2 py-1 disabled:opacity-40">Previous</button>Page {recipientPage} of {userPages}<button type="button" disabled={recipientPage>=userPages||sending} onClick={()=>setRecipientPage(p=>p+1)} className="rounded-lg border px-2 py-1 disabled:opacity-40">Next</button></div></div>}
     {formError&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{formError}</p>}
     <button type="submit" disabled={!valid||sending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"><Send size={17}/>{sending?"Sending…":"Send Now"}</button>
    </form>
    <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-semibold text-slate-900">Notification Preview</h2><div className="rounded-2xl bg-[#edf2f1] p-4"><div className="rounded-xl bg-white p-4 shadow-sm"><div className="mb-3 flex items-center gap-2"><img src={Logo} alt="" className="h-8 w-10 rounded object-contain"/><span className="text-sm font-semibold">DigiNiwas</span><span className="ml-auto text-xs text-slate-400">Now</span></div><p className="break-words font-semibold text-slate-900">{form.title.trim()||"Notification title"}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{form.message.trim()||"Your notification message will appear here."}</p></div></div><div className="rounded-xl border border-slate-200 p-3 text-sm"><span className="text-slate-500">Audience</span><p className="mt-1 font-medium">{label(form.audience)}{selectedLabel&&role?": "+selectedLabel:""}</p></div><p className="text-xs text-slate-500">Only active selected accounts with registered Android/iOS devices can receive a push. The operating system controls final display.</p>{result&&<div role="status" className="space-y-3 rounded-xl border border-slate-200 p-3"><div className="flex items-center justify-between"><h3 className="font-semibold">Send result</h3><Status status={result.status}/></div><Counts data={result}/>{result.error&&<p className="text-xs text-rose-700">{result.error}</p>}{!result.countsFinal&&<p className="text-xs text-amber-700">Counts may be incomplete. Check history.</p>}<p className="text-xs text-slate-500">Accepted means FCM accepted a push for at least one device, not that the phone displayed it.</p></div>}</aside>
   </div>
   <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-slate-900">Notification History</h2><p className="text-xs text-slate-500">{total} notifications · IST</p></div><button type="button" onClick={()=>setReload(n=>n+1)} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><RefreshCw size={16}/> Refresh</button></div>{historyError?<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{historyError}</p>:historyLoading?<p className="p-8 text-center text-sm text-slate-500">Loading history…</p>:!history.length?<p className="p-8 text-center text-sm text-slate-500">No notifications sent yet.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{["Title","Message","Audience","Sent Date & Time","Status","Action"].map(h=><th key={h} className="px-3 py-3">{h}</th>)}</tr></thead><tbody>{history.map(row=><tr key={row._id} className="border-b border-slate-100 align-top"><td className="max-w-[180px] break-words px-3 py-3 font-semibold">{row.title}</td><td className="max-w-[250px] px-3 py-3"><p className="line-clamp-2 break-words text-slate-600">{row.message}</p></td><td className="px-3 py-3">{label(row.audience)}{row.targetName&&<p className="text-xs text-slate-500">{row.targetName} · {row.targetCode}</p>}</td><td className="whitespace-nowrap px-3 py-3">{formatDate(row.sentAt)}</td><td className="px-3 py-3"><Status status={row.status}/><p className="mt-1 text-xs text-slate-500">{row.successCount||0} accepted / {row.failureCount||0} failed</p></td><td className="px-3 py-3"><button onClick={()=>view(row._id)} type="button" className="flex items-center gap-1 whitespace-nowrap text-sm font-medium text-teal-700 hover:underline"><Eye size={15}/> View Details</button></td></tr>)}</tbody></table></div>}<div className="mt-4 flex items-center justify-end gap-3 text-sm"><button disabled={historyPage<=1} onClick={()=>setHistoryPage(p=>p-1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous</button>Page {historyPage} of {historyPages}<button disabled={historyPage>=historyPages} onClick={()=>setHistoryPage(p=>p+1)} className="rounded-lg border px-3 py-2 disabled:opacity-40">Next</button></div></section>
   {confirm&&<Modal title="Send notification now?" onClose={()=>setConfirm(false)}><p className="text-sm text-slate-700">This will immediately send a mobile push notification to <strong>{role?selectedLabel:label(form.audience)}</strong>. It cannot be recalled.</p><div className="my-4 rounded-xl bg-slate-50 p-4"><p className="font-semibold break-words">{form.title}</p><p className="whitespace-pre-wrap break-words text-sm text-slate-600">{form.message}</p></div><div className="flex justify-end gap-2"><button type="button" onClick={()=>setConfirm(false)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button><button type="button" onClick={send} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white">Confirm & Send</button></div></Modal>}
   {details&&<Modal title="Notification Details" onClose={closeDetails}>{detailLoading?<p>Loading…</p>:detailError?<p role="alert" className="text-rose-700">{detailError}</p>:<div className="space-y-4"><div className="flex items-center justify-between"><Status status={details.status}/><span className="text-xs text-slate-500">{formatDate(details.sentAt)}</span></div><h3 className="break-words font-bold">{details.title}</h3><p className="whitespace-pre-wrap break-words text-sm">{details.message}</p><p className="text-sm">Audience: <strong>{label(details.audience)}{details.targetName?" · "+details.targetName:""}</strong></p><Counts data={details}/><div className="rounded-lg bg-slate-50 p-3 text-sm">Device attempts: {details.deviceCount??0} · accepted: {details.deviceSuccessCount??0} · failed: {details.deviceFailureCount??0}</div>{details.error&&<p className="text-sm text-rose-700">{details.error}</p>}{!details.countsFinal&&<p className="text-sm text-amber-700">Delivery counts are not final. Do not automatically resend.</p>}<p className="text-xs text-slate-500">FCM acceptance is not confirmed on-device delivery.</p></div>}</Modal>}
 </AdminModuleShell>;
}
