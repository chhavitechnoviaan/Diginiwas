import { Link } from "react-router-dom";
import AdminModuleShell from "../../../components/AdminModuleShell";
import { useEffect, useState } from "react";
import {
  Building2,
  MapPin,
  User,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Layers,
  CheckCircle,
  FolderOpen,
  Eye,
} from "lucide-react";
import api from "../../../Services/axios";
import Swal from "sweetalert2";
const blank = {
  title: "",
  ownerName: "",
  location: { city: "", state: "", locality: "" },
};
const message = (e) => e.response?.data?.message || e.message;
const field =
  "mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-[#087f79] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#066b66] disabled:opacity-40";
const secondary =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm hover:bg-slate-50 disabled:opacity-40";
function Status({ value }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${["Active", "Live"].includes(value) ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {value}
    </span>
  );
}
function Modal({ title, subtitle, onClose, busy, children }) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-lg font-semibold text-[#1F3C50]">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg p-2 hover:bg-slate-100"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
async function uploadCover(id, file) {
  if (!file) return;
  const data = new FormData();
  data.append("coverImage", file);
  await api.post(`/projects/${id}/cover`, data, {headers: {"Content-Type": "multipart/form-data"}});
}
export function ProjectForm({ value, onChange }) {
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!value.coverFile) { setPreview(value.coverImage || ""); return; }
    const url = URL.createObjectURL(value.coverFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value.coverFile, value.coverImage]);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="sm:col-span-2 text-sm font-medium">Project Cover Photo
        {preview && <img src={preview} alt="Project cover preview" className="my-2 h-40 w-full rounded-lg object-cover" />}
        <input type="file" accept="image/jpeg,image/png,image/webp" className={field} onChange={e => onChange({...value, coverFile:e.target.files?.[0] || null})} />
      </label>
      {[
        ["title", "Project Title", "e.g. Jaipur Residency"],
        ["ownerName", "Project Owner Name", "Enter owner name"],
      ].map(([k, label, hint]) => (
        <label className="text-sm font-medium text-slate-700" key={k}>
          {label} <span className="text-red-500">*</span>
          <input
            required
            className={field}
            placeholder={hint}
            value={value[k]}
            onChange={(e) => onChange({ ...value, [k]: e.target.value })}
          />
        </label>
      ))}
      {[
        ["city", "City"],
        ["state", "State"],
        ["locality", "Locality"],
      ].map(([k, label]) => (
        <label className="text-sm font-medium text-slate-700" key={k}>
          {label}
          {k === "city" && <span className="text-red-500"> *</span>}
          <input
            required={k === "city"}
            className={field}
            placeholder={`Enter ${label.toLowerCase()}`}
            value={value.location?.[k] || ""}
            onChange={(e) =>
              onChange({
                ...value,
                location: { ...value.location, [k]: e.target.value },
              })
            }
          />
        </label>
      ))}
    </div>
  );
}
export function AddToProject({ ids, onDone, onClose }) {
  const [projects, setProjects] = useState([]),
    [existing, setExisting] = useState(""),
    [form, setForm] = useState(blank),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api
      .get("/projects")
      .then((r) => setProjects(r.data.data))
      .catch((e) => Swal.fire("Error", message(e), "error"));
  }, []);
  return (
    <Modal
      title="Add to Project"
      subtitle={`${ids.length} selected properties`}
      onClose={onClose}
      busy={busy}
    >
      <form
        className="space-y-5 p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const response = await api.post(
              existing ? `/projects/${existing}/properties` : "/projects",
              existing ? { propertyIds: ids } : { title:form.title, ownerName:form.ownerName, location:form.location, propertyIds: ids },
            );
            if (!existing) await uploadCover(response.data.data._id, form.coverFile);
            onDone();
          } catch (e) {
            Swal.fire("Error", message(e), "error");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="text-sm font-medium">
          Choose project
          <select
            className={field}
            value={existing}
            onChange={(e) => setExisting(e.target.value)}
          >
            <option value="">Create new project</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        {!existing && <ProjectForm value={form} onChange={setForm} />}
        <div className="flex justify-end gap-2 border-t pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={secondary}
          >
            Cancel
          </button>
          <button disabled={busy} className={primary}>
            {busy ? "Saving…" : "Save project"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export default function ProjectManagement() {
  const [projects, setProjects] = useState([]),
    [current, setCurrent] = useState(null),
    [available, setAvailable] = useState([]),
    [selected, setSelected] = useState(""),
    [picker, setPicker] = useState(false),
    [form, setForm] = useState(blank),
    [editing, setEditing] = useState(null),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("All");
  const load = async (id) => {
    const r = await api.get("/projects");
    setProjects(r.data.data);
    if (id) {
      setCurrent(r.data.data.find((p) => p._id === id) || null);
      setAvailable(
        (await api.get(`/projects/${id}/available-properties`)).data.data,
      );
    }
  };
  useEffect(() => {
    load().catch((e) => Swal.fire("Error", message(e), "error"));
  }, []);
  const action = async (fn, id = current?._id) => {
    setBusy(true);
    try {
      await fn();
      await load(id);
    } catch (e) {
      Swal.fire("Error", message(e), "error");
    } finally {
      setBusy(false);
    }
  };
  const visible = projects.filter(
    (p) =>
      (filter === "All" || p.status === filter) &&
      [p.title, p.ownerName, p.location?.city, p.projectId].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
  );
  return (
    <AdminModuleShell
      title="Project Management"
      description="Organize projects and manage associated properties"
      icon={Building2}
      currentView="Projects"
      actions={
        <button
          className={primary}
          disabled={busy}
          onClick={() => {
            setForm(blank);
            setEditing("new");
          }}
        >
          <Plus size={17} /> Create Project
        </button>
      }
    >
      <div className="space-y-3 text-[#1F3C50]">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            [Building2, "Total projects", projects.length],
            [
              CheckCircle,
              "Active projects",
              projects.filter((p) => p.status === "Active").length,
            ],
            [
              Layers,
              "Associated properties",
              projects.reduce((n, p) => n + Number(p.propertyCount || 0), 0),
            ],
          ].map(([Icon, label, count]) => (
            <div
              key={label}
              className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="rounded-xl bg-teal-50 p-3 text-teal-700">
                <Icon size={22} />
              </div>
              <div>
                <p className="text-xs text-slate-500">{label}</p>
                <p className="text-2xl font-semibold">{count}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(250px,1fr)_minmax(0,2fr)]">
          <aside className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="font-semibold">
              All Projects{" "}
              <span className="ml-1 text-xs text-slate-400">
                {visible.length}
              </span>
            </h2>
            <div className="relative mt-3">
              <Search
                size={16}
                className="absolute left-3 top-3 text-slate-400"
              />
              <input
                aria-label="Search projects"
                className={`${field} pl-9`}
                placeholder="Search projects..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="my-3 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
              {["All", "Active", "Inactive"].map((s) => (
                <button
                  key={s}
                  onClick={() => setFilter(s)}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs ${filter === s ? "bg-white font-medium text-teal-700 shadow-sm" : "text-slate-500"}`}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="max-h-[520px] space-y-2 overflow-y-auto">
              {visible.map((p) => (
                <button
                  disabled={busy}
                  key={p._id}
                  className={`w-full rounded-xl border p-3 text-left transition ${current?._id === p._id ? "border-teal-500 bg-teal-50/60" : "border-slate-200 hover:border-teal-300"}`}
                  onClick={() => {
                    setSelected("");
                    action(() => Promise.resolve(), p._id);
                  }}
                >
                  {p.image && <img src={p.image} alt="" className="mb-2 h-28 w-full rounded-lg object-cover" />}
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium break-all">{p.title}</span>
                    <Status value={p.status} />
                  </div>
                  <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin size={13} />
                    {p.location?.city || "—"}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <User size={13} />
                    {p.ownerName}
                  </p>
                  <p className="mt-3 text-xs font-medium text-teal-700">
                    {p.propertyCount} properties
                  </p>
                </button>
              ))}
              {!visible.length && (
                <p className="py-8 text-center text-sm text-slate-500">
                  No projects found.
                </p>
              )}
            </div>
          </aside>
          <section className="min-w-0 rounded-xl border border-slate-200 bg-white">
            {current ? (
              <>
                <div className="border-b border-slate-100 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="rounded-xl bg-[#1F3C50] p-3 text-white">
                        <Building2 size={25} />
                      </div>
                      <div className="min-w-0">
                        <h2 className="break-words text-xl font-semibold">
                          {current.title}
                        </h2>
                        <p className="break-all text-xs text-slate-400">
                          {current.projectId}
                        </p>
                      </div>
                    </div>
                    <Status value={current.status} />
                  </div>
                  <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-slate-500">Project owner</p>
                      <p className="mt-1 flex items-center gap-2 text-sm">
                        <User size={15} />
                        {current.ownerName}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Location</p>
                      <p className="mt-1 flex items-center gap-2 text-sm">
                        <MapPin size={15} />
                        {[
                          current.location?.locality,
                          current.location?.city,
                          current.location?.state,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      disabled={busy}
                      className={secondary}
                      onClick={() => {
                        setForm({
                          title: current.title,
                          ownerName: current.ownerName,
                          coverImage: current.coverImage,
                          location: current.location,
                        });
                        setEditing("edit");
                      }}
                    >
                      <Pencil size={15} /> Edit project
                    </button>
                    <button
                      disabled={busy}
                      className={secondary}
                      onClick={() =>
                        action(() =>
                          api.patch(`/projects/${current._id}/status`, {
                            status:
                              current.status === "Active"
                                ? "Inactive"
                                : "Active",
                          }),
                        )
                      }
                    >
                      {current.status === "Active" ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="font-semibold">
                    Associated Properties{" "}
                    <span className="ml-1 rounded-full bg-teal-50 px-2 py-1 text-xs text-teal-700">
                      {current.properties.length}
                    </span>
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Add or remove listings without deleting the original
                    property.
                  </p>
                  <div className="my-4 flex justify-end">
                    <button
                      className={primary}
                      disabled={busy}
                      onClick={() => setPicker(true)}
                    >
                      <Plus size={16} /> Add Properties
                    </button>
                  </div>
                  {picker && (
                    <PropertyPicker
                      rows={available}
                      busy={busy}
                      onClose={() => setPicker(false)}
                      onAdd={(ids) =>
                        action(async () => {
                          await api.post(
                            `/projects/${current._id}/properties`,
                            { propertyIds: ids },
                          );
                          setPicker(false);
                        })
                      }
                    />
                  )}
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs text-slate-500">
                        <tr>
                          <th className="p-3 font-medium">Property / ID</th>
                          <th className="p-3 font-medium">Status</th>
                          <th className="p-3 text-right font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {current.properties.map((p) => (
                          <tr key={p._id} className="hover:bg-slate-50">
                            <td className="p-3">
                              <div className="flex items-center gap-2">
                                <PropertyThumb p={p} />
                                <div>
                                  <p className="font-medium">{p.title}</p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {p.propertyId}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="p-3">
                              <Status value={p.status} />
                              <p className="mt-1 text-xs text-slate-500">
                                {p.propertyVerificationStatus}
                              </p>
                            </td>
                            <td className="p-3 text-right">
                              <Link
                                className="inline-flex items-center gap-1 px-2 py-2 text-xs text-teal-700"
                                to={`/property-management/${p._id}`}
                              >
                                <Eye size={15} /> View
                              </Link>
                              <button
                                disabled={busy}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-xs text-red-600 hover:bg-red-50"
                                onClick={async () => {
                                  const r = await Swal.fire({
                                    title: "Remove association?",
                                    text: "The original property will not be deleted.",
                                    showCancelButton: true,
                                  });
                                  if (r.isConfirmed)
                                    action(() =>
                                      api.delete(
                                        `/projects/${current._id}/properties/${p._id}`,
                                      ),
                                    );
                                }}
                              >
                                <Trash2 size={15} /> Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!current.properties.length && (
                      <p className="p-8 text-center text-sm text-slate-500">
                        No associated properties yet.
                      </p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex min-h-[360px] flex-col items-center justify-center p-8 text-center">
                <div className="rounded-2xl bg-teal-50 p-5 text-teal-700">
                  <FolderOpen size={34} />
                </div>
                <h2 className="mt-4 font-semibold">Select a project</h2>
                <p className="mt-2 text-sm text-slate-500">
                  Choose a project to view details and manage properties.
                </p>
              </div>
            )}
          </section>
        </div>
        {editing && (
          <Modal
            title={editing === "edit" ? "Edit Project" : "Create Project"}
            subtitle="Enter the project information below."
            busy={busy}
            onClose={() => setEditing(null)}
          >
            <form
              className="space-y-5 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                action(async () => {
                  const r =
                    editing === "edit"
                      ? await api.patch(`/projects/${current._id}`, {title:form.title,ownerName:form.ownerName,location:form.location})
                      : await api.post("/projects", {title:form.title,ownerName:form.ownerName,location:form.location});
                  await uploadCover(r.data.data._id, form.coverFile);
                  setEditing(null);
                  setSelected("");
                  await load(r.data.data._id);
                }, null);
              }}
            >
              <ProjectForm value={form} onChange={setForm} />
              <div className="flex justify-end gap-2 border-t pt-4">
                <button
                  type="button"
                  disabled={busy}
                  className={secondary}
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
                <button disabled={busy} className={primary}>
                  {busy ? "Saving…" : "Save project"}
                </button>
              </div>
            </form>
          </Modal>
        )}
      </div>
    </AdminModuleShell>
  );
}

function PropertyThumb({ p }) {
  const [failed, setFailed] = useState(false);
  const url = p.image || p.images?.[0]?.url;
  useEffect(() => setFailed(false), [url]);
  return (
    <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-400">
      {url && !failed ? (
        <img
          src={url}
          alt={p.title || "Property"}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Building2 size={22} />
      )}
    </div>
  );
}
const filterFields = [
  ["role", "Added by"],
  ["seller", "Seller"],
  ["partner", "Created by partner"],
  ["admin", "Admin"],
  ["assigned", "Assigned partner"],
  ["type", "Property type"],
  ["transaction", "Transaction type"],
  ["state", "State"],
  ["city", "City"],
  ["locality", "Locality"],
];
const roleOf = (p) => String(p.creator?.role || "").toLowerCase();
const filterValue = (p, k) =>
  ({
    role: roleOf(p),
    seller: roleOf(p) === "seller" ? String(p.creator?.id || "") : "",
    partner: roleOf(p) === "partner" ? String(p.creator?.id || "") : "",
    admin: roleOf(p) === "admin" ? String(p.creator?.id || "") : "",
    assigned: String(p.assignedPartner?.id || ""),
    type: p.propertyType,
    transaction: p.transactionType,
    state: p.state,
    city: p.city,
    locality: p.locality,
  })[k] || "";
function PropertyPicker({ rows, busy, onClose, onAdd }) {
  const [q, setQ] = useState(""),
    [filters, setFilters] = useState({}),
    [ids, setIds] = useState([]);
  const visible = rows.filter(
    (p) =>
      filterFields.every(
        ([k]) => !filters[k] || filterValue(p, k) === filters[k],
      ) &&
      [
        p.title,
        p.propertyId,
        p.city,
        p.state,
        p.locality,
        p.address,
        p.creator?.name,
        p.assignedPartner?.name,
      ].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
      ),
  );
  return (
    <Modal
      title="Add Properties"
      subtitle="Only live and verified properties are eligible."
      busy={busy}
      onClose={onClose}
    >
      <div className="space-y-4 p-5">
        <input
          className={field}
          placeholder="Search title, ID, location or name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filterFields.map(([k, label]) => {
            const options = new Map();
            rows.forEach((p) => {
              const v = filterValue(p, k);
              if (v)
                options.set(
                  v,
                  ["seller", "partner", "admin"].includes(k)
                    ? `${p.creator?.name || v} (${v})`
                    : k === "assigned"
                      ? `${p.assignedPartner?.name || v} (${p.assignedPartner?.code || v})`
                      : v,
                );
            });
            return (
              <label key={k} className="text-xs text-slate-600">
                {label}
                <select
                  className={field}
                  value={filters[k] || ""}
                  onChange={(e) =>
                    setFilters({ ...filters, [k]: e.target.value })
                  }
                >
                  <option value="">All</option>
                  {[...options]
                    .sort((a, b) => a[1].localeCompare(b[1]))
                    .map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                </select>
              </label>
            );
          })}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm">{visible.length} available</span>
          <button
            className={secondary}
            onClick={() => {
              setQ("");
              setFilters({});
            }}
          >
            Clear filters
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y rounded-lg border border-slate-200">
          {visible.map((p) => (
            <label
              key={p._id}
              className="flex cursor-pointer items-center gap-3 p-3 hover:bg-teal-50"
            >
              <input
                type="checkbox"
                checked={ids.includes(p._id)}
                onChange={(e) =>
                  setIds((old) =>
                    e.target.checked
                      ? [...old, p._id]
                      : old.filter((x) => x !== p._id),
                  )
                }
              />
              <PropertyThumb p={p} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{p.title}</p>
                <p className="text-xs text-slate-500">
                  {[p.propertyId, p.propertyType, p.locality, p.city]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="text-xs text-slate-500">
                  {p.creator?.role} · {p.creator?.name}
                </p>
              </div>
              <span className="text-xs text-emerald-700">Live · Verified</span>
            </label>
          ))}
          {!visible.length && (
            <p className="p-5 text-center text-sm text-slate-500">
              No matching properties.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">{ids.length} selected</span>
          <button
            className={primary}
            disabled={busy || !ids.length}
            onClick={() => onAdd(ids)}
          >
            Add Selected Properties
          </button>
        </div>
      </div>
    </Modal>
  );
}
