import { useEffect, useRef, useState } from "react";
import {
  FiArrowRight,
  FiMapPin,
  FiGrid,
  FiSliders,
  FiChevronUp,
  FiHome,
} from "react-icons/fi";
import axios from "../../api/axios";
import { useNavigate } from "react-router-dom";
import { PropertyCard, propertyPath } from "./PropertyDiscoverySection";
import fallback from "../../assets/images/property.png";

export default function ProjectDiscovery() {
  const [projects, setProjects] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [city, setCity] = useState("");
  const [query, setQuery] = useState("");
  const request = useRef(0),
    panel = useRef(null),
    section = useRef(null);
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    axios
      .get("/v1/home/projects", {
        params: {
          city: localStorage.getItem("diginiwas.selectedCity") || undefined,
        },
      })
      .then((r) => {
        if (active) setProjects(Array.isArray(r.data.data) ? r.data.data : []);
      })
      .catch(() => {});
    return () => {
      active = false;
      request.current++;
    };
  }, []);
  const open = async (p) => {
    const id = ++request.current;
    setSelected(p);
    setDetail(null);
    setError("");
    setLoading(true);
    try {
      const r = await axios.get(
        `/v1/home/projects/${encodeURIComponent(p.projectId || p._id)}`,
      );
      if (id === request.current) setDetail(r.data.data);
    } catch {
      if (id === request.current)
        setError("Unable to load project details. Please try again.");
    } finally {
      if (id === request.current) setLoading(false);
    }
  };
  const close = () => {
    request.current++;
    setSelected(null);
    setDetail(null);
    setLoading(false);
    setError("");
  };
  useEffect(() => {
    if (selected)
      panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);
  if (!projects.length) return null;
  const cities = [
    ...new Set(projects.map((p) => p.location?.city).filter(Boolean)),
  ].sort();
  const visible = projects.filter(
    (p) =>
      (!city || p.location?.city === city) &&
      `${p.title || ""} ${p.location?.city || ""}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const properties = Array.isArray(detail?.properties) ? detail.properties : [];
  const cover = (p) => p.coverImage || p.image || fallback;
  return (
    <section
      ref={section}
      className="relative isolate overflow-hidden bg-gradient-to-br from-[#f7fafc] via-[#edf4f7] to-[#dceeea] text-[#142d3d]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 overflow-hidden"
      >
        <img
          src={cover(projects[0])}
          alt=""
          className="absolute right-0 top-0 h-full w-2/3 object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#f7fafc] via-[#f7fafc]/95 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#edf4f7] to-transparent" />
      </div>
      <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <header className="mb-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#d7efe7] px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-[#08664e]">
            <span className="h-2 w-2 rounded-full bg-emerald-600" /> Discover ·
            Develop · Grow
          </span>
          <h2 className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
            Explore{" "}
            <span className="relative text-[#087354]">
              Projects
              <span
                aria-hidden="true"
                className="absolute -bottom-2 right-0 h-2 w-2/3 rounded-[50%] border-t-4 border-[#eabf36]"
              />
            </span>
          </h2>
          <p className="mt-4 text-base text-slate-600 sm:text-lg">
            Find your next property in a curated project.
          </p>
        </header>
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
          <div className="grid gap-5 sm:grid-cols-3">
            {visible.map((p) => (
              <button
                type="button"
                key={p._id}
                onClick={() => open(p)}
                aria-expanded={selected?._id === p._id}
                className={`group overflow-hidden rounded-[24px] border bg-white text-left shadow-[0_12px_30px_rgba(20,45,61,.10)] transition hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-700 ${selected?._id === p._id ? "border-emerald-600 ring-2 ring-emerald-500/30" : "border-white"}`}
              >
                <div className="relative h-52 overflow-hidden sm:h-56">
                  <img
                    src={cover(p)}
                    alt={p.title || "Project"}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = fallback;
                    }}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
                  <span className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-[#123b38]/90 px-3 py-2 text-xs font-semibold text-white">
                    <FiMapPin />
                    {p.location?.city || "Project"}
                  </span>
                  <span className="absolute bottom-4 right-4 grid h-11 w-11 place-items-center rounded-full bg-white text-xl text-[#087354] shadow">
                    <FiArrowRight />
                  </span>
                </div>
                <div className="flex gap-4 p-5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#d7efe7] text-2xl text-[#087354]">
                    <FiHome />
                  </span>
                  <div className="min-w-0">
                    <h3 className="break-words text-xl font-bold">{p.title}</h3>
                    <p className="mt-1 text-sm text-slate-600">
                      {p.location?.city || "Location on request"} ·{" "}
                      {p.propertyCount ?? 0} properties
                    </p>
                    <span className="mt-4 inline-flex items-center gap-2 font-bold text-[#087354]">
                      View Project <FiArrowRight />
                    </span>
                  </div>
                </div>
              </button>
            ))}
            {!visible.length && (
              <p className="rounded-2xl bg-white p-6 text-slate-600 sm:col-span-2">
                No projects match your filters.
              </p>
            )}
          </div>
          {/* <aside className="rounded-[24px] border border-white bg-white/90 p-6 shadow-[0_12px_30px_rgba(20,45,61,.10)] lg:sticky lg:top-28">
            <h3 className="flex items-center gap-3 text-xl font-bold">
              <FiSliders className="text-emerald-700" /> Filter Projects
            </h3>
            <label
              className="mt-6 block text-sm font-semibold"
              htmlFor="project-city"
            >
              City
            </label>
            <select
              id="project-city"
              value={city}
              onChange={(e) => {
                close();
                setCity(e.target.value);
              }}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3"
            >
              <option value="">All available cities</option>
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <label
              className="mt-4 block text-sm font-semibold"
              htmlFor="project-search"
            >
              Project name
            </label>
            <input
              id="project-search"
              value={query}
              onChange={(e) => {
                close();
                setQuery(e.target.value);
              }}
              placeholder="Search projects"
              className="mt-2 w-full rounded-xl border border-slate-200 p-3"
            />
            <p className="mt-5 text-sm text-slate-500">
              {visible.length} projects available
            </p>
            <button
              type="button"
              onClick={() => {
                close();
                setCity("");
                setQuery("");
              }}
              className="mt-4 w-full rounded-full bg-[#08664e] px-4 py-3 font-bold text-white hover:bg-[#07533f]"
            >
              Reset Filters
            </button>
          </aside> */}
        </div>
        {selected && (
          <div
            ref={panel}
            className="mt-8 scroll-mt-28 rounded-[28px] border border-white bg-white/85 p-4 shadow-[0_18px_45px_rgba(20,45,61,.12)] sm:p-7"
          >
            <div className="mb-6 flex items-start justify-between gap-3">
              <div className="flex items-center gap-4">
                <span className="hidden h-14 w-14 shrink-0 place-items-center rounded-full bg-[#d7efe7] text-2xl text-[#087354] sm:grid">
                  <FiGrid />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[.2em] text-[#087354]">
                    Project inventory
                  </p>
                  <h3 className="mt-1 text-2xl font-black sm:text-3xl">
                    {detail?.title || selected.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    {detail?.location?.city || selected.location?.city} ·{" "}
                    {detail?.propertyCount ?? selected.propertyCount ?? 0}{" "}
                    properties
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                className="flex shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold"
              >
                Close <FiChevronUp />
              </button>
            </div>
            {loading ? (
              <p role="status" className="p-6 text-slate-600">
                Loading properties…
              </p>
            ) : error ? (
              <div role="alert" className="p-6">
                <p>{error}</p>
                <button
                  onClick={() => open(selected)}
                  className="mt-3 font-bold text-emerald-700"
                >
                  Try again
                </button>
              </div>
            ) : (
              detail && (
                <div
                  className={`grid gap-5 ${properties.length > 2 ? "sm:grid-cols-2 lg:grid-cols-3" : "lg:grid-cols-[minmax(0,2fr)_minmax(220px,1fr)]"}`}
                >
                  {properties.length > 2 ? (
                    properties.map((p) => (
                      <PropertyCard
                        key={p.propertyId || p._id}
                        property={p}
                        size="large"
                        onOpen={(property) =>
                          navigate(propertyPath(property), {
                            state: { property },
                          })
                        }
                      />
                    ))
                  ) : (
                    <>
                      <div
                        className={`grid gap-5 ${properties.length === 2 ? "sm:grid-cols-2" : ""}`}
                      >
                        {properties.map((p) => (
                          <PropertyCard
                            key={p.propertyId || p._id}
                            property={p}
                            size="large"
                            onOpen={(property) =>
                              navigate(propertyPath(property), {
                                state: { property },
                              })
                            }
                          />
                        ))}
                        {!properties.length && (
                          <p className="p-6 text-slate-600">
                            No live properties available.
                          </p>
                        )}
                      </div>
                      <aside className="flex flex-col justify-center rounded-3xl bg-gradient-to-br from-[#edf8f4] to-[#dceeea] p-7">
                        <FiHome
                          aria-hidden="true"
                          className="mb-6 text-6xl text-emerald-700/50"
                        />
                        <p className="text-2xl font-bold leading-tight">
                          Your dream property is just a{" "}
                          <span className="italic text-[#087354]">
                            click away.
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            section.current?.scrollIntoView({
                              behavior: "smooth",
                              block: "start",
                            });
                          }}
                          className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#08664e] px-4 py-3 text-sm font-bold text-white"
                        >
                          Explore More Projects <FiArrowRight />
                        </button>
                      </aside>
                    </>
                  )}
                </div>
              )
            )}
          </div>
        )}
      </div>
    </section>
  );
}
