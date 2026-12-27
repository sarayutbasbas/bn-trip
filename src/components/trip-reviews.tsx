"use client";
import { AnimalAvatar } from "./ui/animal-avatar";
import "./trip-reviews.css";
import { Star, Minus, Plus } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useOnline } from "@/src/components/online-controls";
import { hasSubmittedReview } from "@/src/lib/review-visibility";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { FetchSkeleton } from "@/src/components/fetch-skeleton";
import { AppButton, EditButton } from "@/src/components/ui/buttons";
import { type TripReview, type Trip, useT } from "./bn-trip-app";

function ReviewMemberAvatar({ item }: { item: TripReview }) {
  const label = (item.display_name || item.email || "?").trim();
  return (
    <span
      className={`review-member-avatar ${item.role === "owner" ? "is-owner" : ""}`}
      style={
        item.avatar_url
          ? { backgroundImage: `url("${item.avatar_url}")` }
          : undefined
      }
      aria-label={label}
    >
      {!item.avatar_url && <AnimalAvatar id={item.user_id} />}
    </span>
  );
}

function ReviewStars({
  value,
  editable = false,
  onChange,
}: {
  value: number;
  editable?: boolean;
  onChange?: (value: number) => void;
}) {
  return (
    <span
      className={`review-stars ${editable ? "is-editable" : ""}`}
      aria-label={`${value.toFixed(1)} / 5`}
    >
      {Array.from({ length: 5 }, (_, index) => index + 1).map((star) => (
        <button
          type="button"
          key={star}
          disabled={!editable}
          onClick={() => onChange?.(star)}
          aria-label={`${star} ดาว`}
        >
          <span className="review-star-glyph">
            <Star size={21} />
            <span
              style={{
                width: `${Math.max(0, Math.min(1, value - (star - 1))) * 100}%`,
              }}
            >
              <Star size={21} fill="currentColor" />
            </span>
          </span>
        </button>
      ))}
    </span>
  );
}

function ReviewRatingInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const normalize = (next: number) =>
    Math.round(Math.max(1, Math.min(5, next)) * 10) / 10;
  const selected = value >= 1 && value <= 5;
  const current = selected ? value : 1;
  return (
    <div className="review-rating-input">
      <div className="review-rating-value">
        <button
          type="button"
          onClick={() => onChange(normalize(selected ? value - 0.1 : 1))}
          disabled={selected && value <= 1}
          aria-label="ลดคะแนน 0.1"
        >
          <Minus size={17} />
        </button>
        <output aria-live="polite">
          <strong>{selected ? value.toFixed(1) : "—"}</strong>
          <small>/ 5.0</small>
        </output>
        <button
          type="button"
          onClick={() => onChange(normalize(selected ? value + 0.1 : 1))}
          disabled={selected && value >= 5}
          aria-label="เพิ่มคะแนน 0.1"
        >
          <Plus size={17} />
        </button>
      </div>
      <input
        type="range"
        min="1"
        max="5"
        step="0.1"
        value={current}
        onChange={(event) => onChange(normalize(Number(event.target.value)))}
        aria-label="คะแนนรีวิว 1.0 ถึง 5.0"
        aria-valuetext={
          selected ? `${value.toFixed(1)} จาก 5` : "ยังไม่ได้เลือกคะแนน"
        }
      />
      <div className="review-rating-scale" aria-hidden="true">
        <span>1.0</span>
        <span>ปรับครั้งละ 0.1</span>
        <span>5.0</span>
      </div>
    </div>
  );
}

export function ReviewsSheet({
  trip,
  close,
  notify,
  onSaved,
  loginRequired,
}: {
  trip: Trip;
  close: () => void;
  notify: (message: string) => void;
  onSaved: (average: number, count: number) => void;
  loginRequired: () => void;
}) {
  const t = useT();
  const [items, setItems] = useState<TripReview[]>([]);
  const [average, setAverage] = useState(0);
  const [count, setCount] = useState(0);
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [originalRating, setOriginalRating] = useState(0);
  const [originalReview, setOriginalReview] = useState("");
  const reviewForm = useRef<HTMLFormElement>(null);
  const online = useOnline();
  const [editingOwnReview, setEditingOwnReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/trips/${trip.id}/reviews`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        const rows = Array.isArray(data.items) ? data.items : [];
        setItems(rows);
        setAverage(Number(data.average || 0));
        setCount(Number(data.count || 0));
        const own = rows.find((item: TripReview) => item.is_current_user);
        const savedRating = own?.rating ? Number(own.rating) : 0;
        const savedReview = own?.review || "";
        setRating(savedRating);
        setReview(savedReview);
        setOriginalRating(savedRating);
        setOriginalReview(savedReview);
        setEditingOwnReview(!hasSubmittedReview(own));
      })
      .catch((reason) => {
        if ((reason as Error).name !== "AbortError") setError("โหลดรีวิวไม่สำเร็จ");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [trip.id]);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/trips/${trip.id}/reviews`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          rating,
          review,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.loginRequired) {
          loginRequired();
          return;
        }
        throw new Error(data.error);
      }
      const rows = Array.isArray(data.items) ? data.items : [];
      const own = rows.find((item: TripReview) => item.is_current_user);
      const savedRating = own?.rating ? Number(own.rating) : rating;
      const savedReview = own?.review || "";
      setItems(rows);
      setRating(savedRating);
      setReview(savedReview);
      setOriginalRating(savedRating);
      setOriginalReview(savedReview);
      setAverage(Number(data.average || 0));
      setCount(Number(data.count || 0));
      setEditingOwnReview(false);
      onSaved(Number(data.average || 0), Number(data.count || 0));
      notify("บันทึกรีวิวแล้ว");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("บันทึกรีวิวไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }
  const hasChanges =
    rating >= 1 &&
    rating <= 5 &&
    review.trim().length > 0 &&
    (rating !== originalRating || review !== originalReview);
  const scoresVisible =
    !loading &&
    hasSubmittedReview({ rating: originalRating, review: originalReview });
  function cancelEditingOwnReview() {
    setRating(originalRating);
    setReview(originalReview);
    setEditingOwnReview(false);
    setError("");
  }
  return (
    <BottomSheet
      className="reviews-sheet"
      submitLabel={
        editingOwnReview &&
        !loading &&
        items.some((item) => item.is_current_user)
          ? t(saving ? "กำลังบันทึก…" : "บันทึกรีวิว")
          : undefined
      }
      busy={saving}
      submitDisabled={!online || !hasChanges}
      onAction={() => reviewForm.current?.requestSubmit()}
      title={t("รีวิวทริป")}
      subtitle={t("ให้คะแนน 1.0–5.0 และบันทึกความรู้สึกหลังจบทริป")}
      onClose={close}
      closeLabel={t("ยกเลิก")}
    >
      {scoresVisible ? (
        <div className="review-average-card">
          <span>
            <Star size={23} fill="currentColor" />
          </span>
          <div>
            <small>{t("คะแนนเฉลี่ย")}</small>
            <strong>{count ? average.toFixed(1) : "—"}</strong>
          </div>
          <b>
            {count} {t("รีวิว")}
          </b>
        </div>
      ) : (
        !loading && (
          <p className="review-privacy-notice">
            {t(
              "บันทึกรีวิวพร้อมให้คะแนนของคุณก่อน จึงจะเห็นรีวิว คะแนนของเพื่อน และคะแนนเฉลี่ยทริป",
            )}
          </p>
        )
      )}
      {loading ? (
        <FetchSkeleton label={t("กำลังโหลดรีวิว")} />
      ) : (
        <div className="review-member-list">
          {items.map((item) => {
            const itemRating = item.is_current_user
              ? rating
              : Number(item.rating || 0);
            if (item.is_current_user && editingOwnReview)
              return (
                <form
                  ref={reviewForm}
                  className="review-member-card is-current"
                  key={item.user_id}
                  onSubmit={save}
                >
                  <div className="review-member-head">
                    <ReviewMemberAvatar item={item} />
                    <div>
                      <strong>{item.display_name}</strong>
                      <small>{t("รีวิวของคุณ")}</small>
                    </div>
                    <b
                      className={`review-selected-score ${rating ? "has-rating" : ""}`}
                    >
                      {rating ? `${rating.toFixed(1)} / 5` : t("เลือกคะแนน")}
                    </b>
                  </div>
                  <ReviewRatingInput value={itemRating} onChange={setRating} />
                  <div className="field review-text-field">
                    <label htmlFor={`trip-review-${item.user_id}`}>
                      {t("เขียนรีวิวของคุณ")}
                    </label>
                    <textarea
                      id={`trip-review-${item.user_id}`}
                      value={review}
                      onChange={(event) => setReview(event.target.value)}
                      required
                      maxLength={2000}
                      rows={4}
                      placeholder={t(
                        "เล่าความประทับใจ สิ่งที่ชอบ หรือสิ่งที่อยากปรับในทริปหน้า",
                      )}
                    />
                  </div>
                  <div className="review-form-actions">
                    {originalRating > 0 && (
                      <AppButton
                        variant="secondary"
                        type="button"
                        onClick={cancelEditingOwnReview}
                        disabled={saving}
                      >
                        {t("ยกเลิก")}
                      </AppButton>
                    )}
                  </div>
                </form>
              );
            if (item.is_current_user)
              return (
                <article
                  className="review-member-card is-current"
                  key={item.user_id}
                >
                  <div className="review-member-head">
                    <ReviewMemberAvatar item={item} />
                    <div>
                      <strong>{item.display_name}</strong>
                      <small>{t("รีวิวของคุณ")}</small>
                    </div>
                    <span className="review-member-actions">
                      <EditButton
                        onlineOnly
                        type="button"
                        className="review-edit-button"
                        onClick={() => setEditingOwnReview(true)}
                        aria-label={t("แก้ไขรีวิว")}
                      />
                      <b className="review-read-score">
                        {item.rating ? Number(item.rating).toFixed(1) : "—"}
                      </b>
                    </span>
                  </div>
                  {item.rating ? (
                    <>
                      <ReviewStars value={itemRating} />
                      <p
                        className={
                          item.review ? "review-quote" : "review-empty"
                        }
                      >
                        {item.review ? `“${item.review}”` : t("ยังไม่ได้รีวิว")}
                      </p>
                    </>
                  ) : (
                    <p className="review-empty">{t("ยังไม่ได้รีวิว")}</p>
                  )}
                </article>
              );
            if (!scoresVisible)
              return (
                <article
                  className="review-member-card is-locked"
                  key={item.user_id}
                >
                  <div className="review-member-head">
                    <ReviewMemberAvatar item={item} />
                    <strong>{item.display_name}</strong>
                  </div>
                  <p className="review-empty">
                    {t("คะแนนและรีวิวจะเปิดเผยหลังคุณบันทึกรีวิวแล้ว")}
                  </p>
                </article>
              );
            return (
              <article className="review-member-card" key={item.user_id}>
                <div className="review-member-head">
                  <ReviewMemberAvatar item={item} />
                  <div>
                    <strong>{item.display_name}</strong>
                    <small>
                      {item.role === "owner" ? t("เจ้าของ") : item.email}
                    </small>
                  </div>
                  <b className="review-read-score">
                    {item.rating ? Number(item.rating).toFixed(1) : "—"}
                  </b>
                </div>
                {item.rating ? (
                  <>
                    <ReviewStars value={itemRating} />
                    <p
                      className={item.review ? "review-quote" : "review-empty"}
                    >
                      {item.review ? `“${item.review}”` : t("ยังไม่ได้รีวิว")}
                    </p>
                  </>
                ) : (
                  <p className="review-empty">{t("ยังไม่ได้รีวิว")}</p>
                )}
              </article>
            );
          })}
        </div>
      )}
      {error && <p className="login-error">{t(error)}</p>}
    </BottomSheet>
  );
}
