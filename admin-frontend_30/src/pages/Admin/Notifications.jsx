import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, ChevronRight, Clock3, HandCoins, RefreshCw, ShieldCheck, Sparkles, Building2, CalendarDays, Users, Wallet, Megaphone, Search, MapPin, Image as ImageIcon, ArrowUpRight, Images, Ruler, Video } from "lucide-react";
import AdminModuleShell from "../../components/AdminModuleShell";
import { getAdminNotificationsApi, markAllNotificationsReadApi, markNotificationReadApi } from "../../Services/notificationService";

const FILTERS = ["All", "Buyers", "Sellers", "Partners", "Properties", "Support", "Leads", "Visits", "Promotions", "Payments", "Refunds", "Other"];
const CATEGORY_RULES = [
  ["Refunds", /REFUND/], ["Visits", /VISIT|SITE_VISIT|INSPECTION/],
  ["Promotions", /PROMOTION|BOOST|ADVERTISEMENT/],
  ["Payments", /PAYMENT|CREDIT|WALLET|SUBSCRIPTION|TRANSACTION/],
  ["Buyers", /BUYER_REGISTERED/], ["Sellers", /SELLER_REGISTERED/],
  ["Support", /SUPPORT/], ["Partners", /PARTNER|TEAM/],
  ["Properties", /PROPERTY|DOCUMENT|VERIFICATION|LISTING/],
  ["Leads", /LEAD|INQUIRY|BUYER|SELLER/],
];
const CATEGORY_META = {
  Buyers: { icon: Users, tone: "bg-blue-50 text-blue-700" },
  Sellers: { icon: Users, tone: "bg-indigo-50 text-indigo-700" },
  Support: { icon: Bell, tone: "bg-orange-50 text-orange-700" },
  Partners: { icon: ShieldCheck, tone: "bg-violet-50 text-violet-700" },
  Properties: { icon: Building2, tone: "bg-sky-50 text-sky-700" },
  Leads: { icon: Users, tone: "bg-blue-50 text-blue-700" },
  Visits: { icon: CalendarDays, tone: "bg-teal-50 text-teal-700" },
  Promotions: { icon: Megaphone, tone: "bg-amber-50 text-amber-700" },
  Payments: { icon: Wallet, tone: "bg-emerald-50 text-emerald-700" },
  Refunds: { icon: HandCoins, tone: "bg-rose-50 text-rose-700" },
  Other: { icon: Bell, tone: "bg-slate-100 text-slate-600" },
};
const categoryOf = (item) => {
  const type = String(item.type || item.category || "").toUpperCase();
  return CATEGORY_RULES.find(([, pattern]) => pattern.test(type))?.[0] || "Other";
};
const routeFor = (item) => {
  const entityType = String(item.entityType || "").toLowerCase();
  const directId = item.entityId || item.data?.visitId;
  if (entityType === "visit" && directId) return `/visit-management/${encodeURIComponent(directId)}`;
  const url = item.actionUrl;
  // Only navigate to an internal admin route, never to an arbitrary URL.
  if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")) return url;
  const id = item.entityId || item.data?.visitId || item.data?.visit?._id;
  const type = String(item.type || "").toUpperCase();
  const entity = String(item.entityType || "").toUpperCase();
  if (entity === "VISIT" || /VISIT/.test(type)) return id ? `/visit-management/${encodeURIComponent(id)}` : "/visit-management";
  if (/PARTNER/.test(entity) || /PARTNER_APPLICATION/.test(type)) return "/partner-applications";
  if (/PROPERTY/.test(entity) || /PROPERTY/.test(type)) return "/property-management";
  if (/LEAD|INQUIRY/.test(type)) return "/lead-management";
  if (/CREDIT|WALLET/.test(type)) return "/wallet-credits";
  return "/dashboard";
};

const propertyOf = item => item?.data?.propertyDetails;
const imageUrl = value => {
  const url = typeof value === "string" ? value : value?.url || value?.secure_url;
  return typeof url === "string" && /^https?:\/\/[^\s]+$/i.test(url) ? url : "";
};
function PropertyPhoto({ src, title, className = "" }) {
  const [failedSrc, setFailedSrc] = useState(null);
  return <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
    {src && failedSrc !== src ? <img src={src} alt={title || "Property"} onError={() => setFailedSrc(src)} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover"/> :
      <div className="flex h-full w-full items-center justify-center text-slate-400"><ImageIcon size={25}/></div>}
  </div>;
}
export function PropertyCard({ item, onView }) {
  const [selectedImage, setSelectedImage] = useState("");
  const p = propertyOf(item);
  if (!p) return null;
  const images = [...new Set([imageUrl(p.image || item.data?.propertyImage), ...(Array.isArray(p.media?.images) ? p.media.images : []).map(imageUrl), ...(Array.isArray(p.images) ? p.images : []).map(imageUrl)].filter(Boolean))];
  const cover = images.includes(selectedImage) ? selectedImage : images[0];
  const location = [p.location?.locality || p.locality, p.location?.city || p.city, p.location?.state || p.state].filter(Boolean).join(", ");
  const rent = p.rent?.amount;
  const amount = rent ?? p.price?.amount ?? (typeof p.price === "number" ? p.price : null);
  const price = Number.isFinite(Number(amount)) && Number(amount) > 0 ? `₹${Number(amount).toLocaleString("en-IN")}${rent != null && p.rent?.frequency ? " / " + p.rent.frequency : ""}` : "";
  const area = (Array.isArray(p.areaDetails) ? p.areaDetails : []).find(a => a?.value > 0 && a.display !== false);
  const size = area ? `${Number(area.value).toLocaleString("en-IN")} ${area.unit || ""}` : p.propertySize > 0 ? `${p.propertySize} ${p.sizeUnit || ""}` : "";
  const label = [...new Set([p.listingType || p.transactionType, p.buildingType, p.propertyType].filter(Boolean))];
  const videos = Array.isArray(p.media?.videos) ? p.media.videos.length : 0;
  return <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-[#dce8e6] bg-white p-3 sm:flex-row sm:items-stretch">
    <div className="flex w-full shrink-0 flex-col gap-1.5 sm:w-44">
      <div className="relative">
        <PropertyPhoto src={cover} title={p.title} className="h-36 rounded-xl sm:h-[112px]"/>
        {images.length > 0 && <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-slate-950/75 px-2 py-1 text-[10px] font-semibold text-white"><Images size={12}/>{images.length}</span>}
      </div>
      {images.length > 1 && <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label="Property photo gallery">{images.map((url,i)=><button type="button" key={url} aria-label={`Show property photo ${i+1}`} aria-pressed={cover===url} onClick={()=>setSelectedImage(url)} className={`w-12 shrink-0 overflow-hidden rounded-md border-2 focus-visible:outline focus-visible:outline-emerald-600 ${cover===url?"border-[#15966F]":"border-transparent"}`}><PropertyPhoto src={url} title={`${p.title || "Property"} photo ${i+1}`} className="h-10"/></button>)}</div>}
    </div>
    <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">{label.map(v => <span key={v} className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{v}</span>)}{p.snapshotOnly && <span className="text-[10px] text-amber-700">Historical snapshot</span>}</div>
        <p className="break-words text-sm font-bold text-[#173247]">{p.title || p.projectName || "Property"}</p>
        {p.propertyId && <p className="text-[10px] font-semibold tracking-wide text-slate-500">{p.propertyId}</p>}
        {location && <p className="flex items-start gap-1.5 text-xs text-slate-600"><MapPin size={14} className="mt-0.5 shrink-0 text-[#15966F]"/>{location}</p>}
        {price && <p className="text-base font-bold text-[#087f68]">{price}</p>}
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">{size && <span className="flex items-center gap-1"><Ruler size={13}/>{size}</span>}{p.bhk && !/plot|land/i.test(p.propertyType || "") && <span>{p.bhk}</span>}{videos > 0 && <span className="flex items-center gap-1"><Video size={13}/>{videos} {videos === 1 ? "video" : "videos"}</span>}</div>
      </div>
      {!p.snapshotOnly && p._id && <button type="button" onClick={onView} className="flex w-fit items-center gap-1.5 rounded-lg border border-[#b7dacf] px-3 py-2 text-xs font-bold text-[#087f68] hover:bg-emerald-50 focus-visible:outline focus-visible:outline-emerald-600">View property <ArrowUpRight size={14}/></button>}
    </div>
  </div>;
}

function StatCard({ label, value, hint, icon: Icon, tone }) {
  return <div className="rounded-[18px] border border-[#DCE5E9] bg-white p-4 shadow-[0_4px_18px_rgba(15,47,69,0.04)]"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#80929D]">{label}</p><p className="mt-2 text-2xl font-bold text-[#173247]">{value}</p><p className="mt-1 text-[11px] text-[#80929D]">{hint}</p></div><div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={18} /></div></div></div>;
}

export default function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async (silent = false) => {
    try {
      if (silent !== true) setLoading(true); setError("");
      const response = await getAdminNotificationsApi({ page, limit: 50,  });
      setItems(response?.data || []); setUnreadCount(response?.unreadCount || 0);
      setPages(response?.pagination?.pages || 1); setTotal(response?.pagination?.total || 0);
    } catch (err) {
      setItems([]); setError(err?.response?.data?.message || "Unable to load notifications.");
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); const timer = setInterval(() => load(true), 30000); return () => clearInterval(timer); }, [page]);
  const visibleItems = useMemo(() => items.filter(item => (filter === "All" || categoryOf(item) === filter) && `${item.title || ""} ${item.message || ""} ${item.type || ""} ${propertyOf(item)?.title || ""} ${propertyOf(item)?.propertyId || ""} ${propertyOf(item)?.location?.city || ""} ${propertyOf(item)?.location?.locality || ""}`.toLowerCase().includes(query.toLowerCase())), [items, filter, query]);
  const counts = useMemo(() => ({
    partner: items.filter((item) => categoryOf(item) === "Partners").length,
    operational: items.filter((item) => ["Leads", "Refunds", "Visits", "Support"].includes(categoryOf(item))).length,
  }), [items]);

  const openNotification = async (item, destination = routeFor(item)) => {
    try {
      if (!item.isRead) {
        await markNotificationReadApi(item._id);
        setItems(previous => previous.map(n => n._id === item._id ? { ...n, isRead: true } : n));
        setUnreadCount(n => Math.max(0, n - 1));
        window.dispatchEvent(new Event("admin-notifications-updated"));
      }
      navigate(destination);
    } catch (err) { setError(err?.response?.data?.message || "Unable to mark notification as read."); }
  };
  const markAll = async () => {
    try { setBusy(true); setError(""); await markAllNotificationsReadApi(); window.dispatchEvent(new Event("admin-notifications-updated")); await load(); }
    catch (err) { setError(err?.response?.data?.message || "Unable to mark notifications as read."); }
    finally { setBusy(false); }
  };
  const currentView = filter;
  const changeFilter = (next) => { setFilter(next); };

  return <AdminModuleShell title="Notifications" description="All Admin notifications, including property, partner, boost, lead and payment updates" icon={Bell} currentView={currentView} actions={<><button onClick={load} className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15"><RefreshCw size={14} className={loading ? "animate-spin" : ""} />Refresh</button><button onClick={markAll} disabled={!unreadCount || busy} className="flex items-center gap-2 rounded-xl bg-[#35C99A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2DB88C] disabled:opacity-50"><CheckCheck size={14} />Mark all read</button></>}>
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total" value={total} hint="All notifications" icon={Bell} tone="bg-[#EAF9F4] text-[#15966F]" />
        <StatCard label="Unread" value={unreadCount} hint="Needs your attention" icon={Clock3} tone="bg-amber-50 text-amber-600" />
        <StatCard label="Partner Updates" value={counts.partner} hint="On this page" icon={ShieldCheck} tone="bg-violet-50 text-violet-600" />
        <StatCard label="Operational" value={counts.operational} hint="On this page" icon={Sparkles} tone="bg-blue-50 text-blue-600" />
      </div>
      <section className="rounded-[18px] border border-[#DCE5E9] bg-white p-4 shadow-[0_4px_18px_rgba(15,47,69,0.04)]"><div className="flex gap-2 overflow-x-auto pb-1">{FILTERS.map((id) => <button key={id} onClick={() => changeFilter(id)} className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${filter === id ? "bg-[#1F3C50] text-white" : "bg-[#F2F6F7] text-[#667B88] hover:bg-[#EAF9F4] hover:text-[#15966F]"}`}>{id}</button>)}</div><div className="relative mt-3"><Search size={15} className="absolute left-3 top-3 text-slate-400" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search notifications on this page..." className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-400" /></div></section>
      <section className="overflow-hidden rounded-[18px] border border-[#DCE5E9] bg-white shadow-[0_4px_18px_rgba(15,47,69,0.04)]">
        {error && <div className="m-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</div>}
        {loading ? <div className="p-14 text-center text-sm text-[#80929D]">Loading notifications...</div> : visibleItems.length === 0 ? <div className="p-14 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F2F6F7] text-[#9AAEB9]"><Bell size={24} /></div><p className="mt-3 text-sm font-semibold text-[#526A78]">No notifications found</p><p className="mt-1 text-xs text-[#8CA0AC]">New updates will appear here.</p></div> : visibleItems.map((item) => {
          const category = categoryOf(item); const meta = { ...CATEGORY_META[category], label: category }; const TypeIcon = meta.icon;
          return <article key={item._id} className={`group flex items-start gap-3 border-b border-[#E7EEF1] p-4 last:border-b-0 md:gap-4 ${item.isRead ? "bg-white" : "bg-[#F0FBF7]"}`}>
            <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.tone}`}><TypeIcon size={18}/></div>
            <div className="min-w-0 flex-1">
              <button type="button" onClick={() => openNotification(item)} className="flex w-full items-start gap-2 rounded-lg text-left hover:text-[#087f68] focus-visible:outline focus-visible:outline-emerald-600">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold text-[#173247]">{item.title}</h3>{item.type === "VISIT_RESCHEDULE_REQUEST" && <span className="rounded-full bg-teal-50 px-2 py-1 text-xs text-teal-800">{item.data?.status || "Pending"}</span>}{!item.isRead && <span className="rounded-full bg-[#35C99A] px-2 py-0.5 text-[9px] font-bold uppercase text-white">New</span>}<span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${meta.tone}`}>{meta.label}</span></div>
                  <p className="mt-1.5 break-words text-xs leading-5 text-[#667B88]">{item.message}</p>
                  <p className="mt-2 flex items-center gap-1 text-[10px] font-medium text-[#8195A1]"><Clock3 size={12}/>{item.createdAt ? new Date(item.createdAt).toLocaleString("en-IN") : ""}</p>
                </div><ChevronRight className="mt-1 shrink-0 text-[#A9BAC3]" size={18}/>
              </button>
              <PropertyCard item={item} onView={() => openNotification(item, `/property-management/${encodeURIComponent(propertyOf(item)._id)}`)}/>
            </div>
          </article>;
        })}
      </section>
      <div className="flex items-center justify-between rounded-xl bg-white p-3 text-xs text-[#526A78]">
        <span>Page {page} of {pages} · {total} notifications</span>
        <div className="flex gap-2"><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</button></div>
      </div>
    </div>
  </AdminModuleShell>;
}
