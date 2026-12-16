import { useEffect, useState } from "react";
import {
  MessageSquareQuote,
  RefreshCw,
  Save,
  Star,
  Trash2,
} from "lucide-react";
import axiosInstance from "../../../../Services/axios";

const field =
  "mt-1 w-full rounded-lg border border-[#DCE5E9] bg-white px-3 py-2 text-sm text-[#173247] outline-none focus:border-[#35A98C]";
export default function PropertyReviewsCMS() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const load = async () => {
    setLoading(true);
    try {
      const { data } = await axiosInstance.get("/property-reviews/admin");
      setReviews(data.reviews || []);
      setMessage("");
    } catch (e) {
      setMessage(
        e?.response?.data?.message ||
          "Could not load reviews. Confirm admin login and backend availability.",
      );
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);
  const updateLocal = (id, key, value) =>
    setReviews((items) =>
      items.map((r) =>
        String(r._id) === String(id) ? { ...r, [key]: value } : r,
      ),
    );
  const save = async (review) => {
    setBusy(String(review._id));
    setMessage("");
    try {
      await axiosInstance.patch(`/property-reviews/admin/${review._id}`, {
        rating: Number(review.rating),
        remark: review.remark,
        isVisible: review.isVisible,
      });
      setMessage("Review updated successfully.");
      await load();
    } catch (e) {
      setMessage(e?.response?.data?.message || "Review could not be updated.");
    } finally {
      setBusy("");
    }
  };
  const remove = async (review) => {
    if (
      !window.confirm(
        `Delete review by ${review.reviewerName || "reviewer"}? This cannot be undone.`,
      )
    )
      return;
    setBusy(String(review._id));
    try {
      await axiosInstance.delete(`/property-reviews/admin/${review._id}`);
      setReviews((items) => items.filter((r) => r._id !== review._id));
      setMessage("Review deleted.");
    } catch (e) {
      setMessage(e?.response?.data?.message || "Review could not be deleted.");
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="overflow-hidden rounded-[20px] border border-[#DCE5E9] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#E7EDF0] p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EAF9F4] text-[#15966F]">
            <MessageSquareQuote size={24} />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#173247]">
              Property Reviews
            </h2>
            <p className="mt-1 text-sm text-[#74868F]">
              Edit ratings and remarks, hide a review or delete it permanently.
            </p>
          </div>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 rounded-lg border border-[#DCE5E9] px-3 py-2 text-sm font-semibold text-[#173247]"
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      <div className="space-y-4 p-5 sm:p-6">
        {message && (
          <p className="rounded-lg bg-[#EAF9F4] p-3 text-sm text-[#176A52]">
            {message}
          </p>
        )}
        {loading ? (
          <p className="text-sm text-[#74868F]">Loading reviews…</p>
        ) : reviews.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#DCE5E9] p-8 text-center text-sm text-[#74868F]">
            No property reviews have been submitted yet.
          </p>
        ) : (
          reviews.map((r) => (
            <article
              key={r._id}
              className="rounded-xl border border-[#E0E8EC] p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-[#173247]">
                    {r.propertyTitle || "Property review"}
                  </h3>
                  <p className="mt-1 text-xs text-[#74868F]">
                    {r.propertyId} · {r.reviewerName} ({r.reviewerRole}) ·{" "}
                    {r.createdAt ? new Date(r.createdAt).toLocaleString() : ""}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF7DF] px-3 py-1 text-xs font-bold text-[#946C00]">
                  <Star size={14} fill="currentColor" />
                  {r.rating}/5
                </span>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-[140px_minmax(0,1fr)]">
                <label className="text-xs font-bold text-[#526B78]">
                  Rating (1–5)
                  <select
                    className={field}
                    min="1"
                    max="5"
                    value={r.rating}
                    onChange={(e) =>
                      updateLocal(r._id, "rating", e.target.value)
                    }
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-bold text-[#526B78]">
                  Remark
                  <textarea
                    className={`${field} min-h-[82px] resize-y`}
                    value={r.remark || ""}
                    onChange={(e) =>
                      updateLocal(r._id, "remark", e.target.value)
                    }
                  />
                </label>
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm text-[#526B78]">
                <input
                  type="checkbox"
                  checked={r.isVisible !== false}
                  onChange={(e) =>
                    updateLocal(r._id, "isVisible", e.target.checked)
                  }
                />{" "}
                Visible on public property page
              </label>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button
                  disabled={busy === String(r._id)}
                  onClick={() => save(r)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#087F5B] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                >
                  <Save size={15} />
                  {busy === String(r._id) ? "Saving…" : "Save changes"}
                </button>
                <button
                  disabled={busy === String(r._id)}
                  onClick={() => remove(r)}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-600 disabled:opacity-50"
                >
                  <Trash2 size={15} /> Delete
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
