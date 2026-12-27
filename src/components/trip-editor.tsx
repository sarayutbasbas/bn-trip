"use client";
import { prepareDocumentFile } from "@/src/lib/client-image-compression";
import { uploadPrivateDocument } from "@/src/lib/client-blob-upload";
import { useState, useRef, useEffect } from "react";
import {
  type CoverDraft,
  tripCovers,
  uploadTripCovers,
} from "@/src/lib/trip-covers";
import {
  type AttachmentMediaPreview,
  AttachmentPreviewOverlay,
} from "@/src/components/attachment-preview-overlay";
import { useFormDirty } from "@/src/components/use-form-dirty";
import {
  countryByCode,
  inferTripCountry,
  TRIP_COUNTRIES,
} from "@/src/lib/countries";
import {
  TRIP_DESTINATION_OPTIONS,
  type TripDestinationOption,
} from "@/src/lib/travel-badges";
import { useEditorDraft } from "./editor-draft";
import { invalidateClientResourcesContaining } from "@/src/lib/client-resource-cache";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { TripNameInput } from "@/src/components/trip-name-input";
import { TripNoteField } from "@/src/components/trip-note-field";
import { Plane, Images, ImagePlus, Plus } from "lucide-react";
import { FetchSkeleton } from "@/src/components/fetch-skeleton";
import { CompactDeleteButton, AppButton } from "@/src/components/ui/buttons";
import { DocumentFilePicker } from "@/src/components/document-file-picker";
import { FormErrorDialog } from "@/src/components/form-error-dialog";
import {
  type PendingTimelineDocument,
  type TimelineDocument,
  type Modal,
  type Trip,
  type Itinerary,
  useT,
  DEFAULT_TRIP_COVER,
  type Confirmation,
  localDate,
  addDays,
  timelineImageUsage,
  nextPlanTime,
  TripCoverPicker,
  TripCountryPicker,
  TripDestinationPicker,
  NativeDateTimeInput,
  localTime,
  MoneyInput,
  CoverImagePicker,
  displayTripDay,
  TripLocationInput,
  timelineLocationImageSource,
  TimelineDocumentThumbnail,
  PendingTimelineDocumentThumbnail,
  ConfirmDialog,
} from "./bn-trip-app";

async function uploadTimelineDocument(
  tripId: string,
  itineraryId: string,
  item: PendingTimelineDocument,
) {
  const file = await prepareDocumentFile(item.file);
  const payload = new FormData();
  payload.set("title", item.title);
  payload.set("file", file);
  payload.set("itineraryId", itineraryId);
  const response = await fetch(`/api/trips/${tripId}/documents`, {
    method: "POST",
    body: payload,
  });
  const body = await response.json().catch(() => ({}));
  if (response.ok) return body as TimelineDocument;
  if (response.status !== 400 || body.error !== "กรุณาอัปโหลดผ่าน Client Upload")
    throw new Error(body.error || "อัปโหลดเอกสารไม่สำเร็จ");
  const extension =
    file.name
      .split(".")
      .pop()
      ?.replace(/[^a-z0-9]/gi, "") || "bin";
  const pathname = `documents/${tripId}/doc-${crypto.randomUUID()}.${extension}`;
  const blob = await uploadPrivateDocument({ tripId, pathname, file });
  const finalized = await fetch(`/api/trips/${tripId}/documents`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: item.title,
      originalFilename: file.name,
      mimeType: file.type,
      size: file.size,
      blobUrl: blob.url,
      pathname: blob.pathname,
      itineraryId,
    }),
  });
  const saved = await finalized.json().catch(() => ({}));
  if (!finalized.ok) throw new Error(saved.error || "อัปโหลดเอกสารไม่สำเร็จ");
  return saved as TimelineDocument;
}

export function ModalForm({
  modal,
  trip,
  day,
  items,
  close,
  submit,
  deleteItem,
  deleteTrip,
  canDelete,
  onDocumentsChanged,
}: {
  modal: Extract<NonNullable<Modal>, { type: "trip" | "place" }>;
  trip: Trip | null;
  day: number;
  items: Itinerary[];
  close: (reason?: "cancel" | "saved") => void;
  submit: (data: Record<string, unknown>) => Promise<unknown>;
  deleteItem: (item: Itinerary) => Promise<void>;
  deleteTrip: (trip: Trip) => Promise<void>;
  canDelete: boolean;
  onDocumentsChanged: () => Promise<void>;
}) {
  const t = useT();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [coverDrafts, setCoverDrafts] = useState<CoverDraft[]>(() =>
    modal.type === "trip" && (modal.trip || modal.preset)
      ? tripCovers({
          cover_image_url:
            modal.trip?.cover_image_url || modal.preset?.coverImageUrl,
          cover_image_urls:
            modal.trip?.cover_image_urls || modal.preset?.coverImageUrls,
        }).filter((url) => url !== DEFAULT_TRIP_COVER)
      : [],
  );
  const [coversChanged, setCoversChanged] = useState(false);
  const [summaryImageFile, setSummaryImageFile] = useState<File | null>(null);
  const [summaryImageRemoved, setSummaryImageRemoved] = useState(false);
  const [timelineImageFile, setTimelineImageFile] = useState<File | null>(null);
  const [timelineImageRemoved, setTimelineImageRemoved] = useState(false);
  const [selectedLocationImage, setSelectedLocationImage] = useState<
    string | null | undefined
  >(undefined);
  const [locationAddressEdited, setLocationAddressEdited] = useState(false);
  const [timelineDocuments, setTimelineDocuments] = useState<
    TimelineDocument[]
  >([]);
  const [documentTitleDrafts, setDocumentTitleDrafts] = useState<
    Record<string, string>
  >({});
  const renamedDocuments = timelineDocuments.filter(
    (document) =>
      documentTitleDrafts[document.id] !== undefined &&
      documentTitleDrafts[document.id].trim() !== document.title,
  );
  const [pendingTimelineDocuments, setPendingTimelineDocuments] = useState<
    PendingTimelineDocument[]
  >([]);
  const [documentTitle, setDocumentTitle] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentsLoading, setDocumentsLoading] = useState(
    modal.type === "place" && Boolean(modal.item),
  );
  const [documentDeletingId, setDocumentDeletingId] = useState<string | null>(
    null,
  );
  const [persistedNewPlaceId, setPersistedNewPlaceId] = useState<string | null>(
    null,
  );
  const documentInputRef = useRef<HTMLInputElement>(null);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [confirmDisableFlights, setConfirmDisableFlights] = useState(false);
  const [fileRemovalConfirmation, setFileRemovalConfirmation] =
    useState<Confirmation | null>(null);
  const [mediaPreview, setMediaPreview] =
    useState<AttachmentMediaPreview | null>(null);
  const flightDisableConfirmed = useRef(false);
  const modalBackdropRef = useRef<HTMLDivElement>(null);
  const focusedTripFieldRef = useRef<HTMLElement | null>(null);
  const focusVisibilityTimerRef = useRef<number | null>(null);
  const canDeleteCurrent =
    modal.type === "trip"
      ? modal.trip?.access_role === "owner" ||
        modal.trip?.access_role === "admin"
      : canDelete;
  const formDirtyKey =
    modal.type === "trip"
      ? `trip:${modal.trip?.id || "new"}`
      : `place:${modal.item?.id || "new"}`;
  const { formRef, hasChanges, checkForChanges } = useFormDirty(formDirtyKey);
  useEffect(() => {
    if (modal.type !== "place" || !modal.item || !trip) return;
    let active = true;
    fetch(
      `/api/trips/${trip.id}/documents?itineraryId=${encodeURIComponent(modal.item.id)}`,
    )
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "โหลดเอกสารไม่สำเร็จ");
        if (active) setTimelineDocuments(Array.isArray(body) ? body : []);
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error ? reason.message : "โหลดเอกสารไม่สำเร็จ",
          );
      })
      .finally(() => {
        if (active) setDocumentsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [modal, trip]);
  const initialCountry =
    modal.type === "trip"
      ? countryByCode(modal.trip?.country_code) ||
        countryByCode(modal.preset?.countryCode) ||
        countryByCode(
          TRIP_DESTINATION_OPTIONS.find((option) => {
            const destination = (modal.preset?.destination || "")
              .trim()
              .toLowerCase();
            return [option.nameTh, option.nameEn, ...option.searchTerms].some(
              (term) => term.trim().toLowerCase() === destination,
            );
          })?.countryCode,
        ) ||
        inferTripCountry(modal.trip?.destination, modal.trip?.timezone)
      : TRIP_COUNTRIES[0];
  const [countryCodes, setCountryCodes] = useState(() => [
    ...new Set([
      initialCountry.code,
      ...(modal.type === "trip"
        ? (
            modal.trip?.trip_destinations ||
            modal.preset?.tripDestinations ||
            []
          ).map((item) => item.countryCode)
        : []),
    ]),
  ]);
  const countryCode = countryCodes[0];
  const [tripDestinations, setTripDestinations] = useState<
    TripDestinationOption[]
  >(() => {
    if (modal.type !== "trip") return [];
    if (!modal.trip && modal.preset) {
      if (modal.preset.tripDestinations?.length) {
        return modal.preset.tripDestinations;
      }
      if (modal.preset.locationIds?.length) {
        return modal.preset.locationIds.flatMap((id) => {
          const candidate = TRIP_DESTINATION_OPTIONS.find(
            (option) => option.id === id,
          );
          return candidate ? [candidate] : [];
        });
      }
      const destination = modal.preset.destination.trim().toLowerCase();
      const option = TRIP_DESTINATION_OPTIONS.find((candidate) =>
        [candidate.nameTh, candidate.nameEn, ...candidate.searchTerms].some(
          (term) => term.trim().toLowerCase() === destination,
        ),
      );
      return option ? [option] : [];
    }
    const saved = modal.trip?.trip_destinations || [];
    const resolved = saved.flatMap((destination) => {
      const option = TRIP_DESTINATION_OPTIONS.find(
        (candidate) => candidate.id === destination.id,
      );
      return option
        ? [option]
        : destination.nameTh || destination.nameEn
          ? [
              {
                ...destination,
                searchTerms: [destination.nameTh, destination.nameEn].filter(
                  Boolean,
                ),
              } as TripDestinationOption,
            ]
          : [];
    });
    if (resolved.length) return resolved;
    const legacy =
      `${modal.trip?.destination || ""} ${modal.trip?.country_name || ""}`.toLowerCase();
    return TRIP_DESTINATION_OPTIONS.filter(
      (option) =>
        option.countryCode === initialCountry.code &&
        [option.nameTh, option.nameEn, ...option.searchTerms].some((term) => {
          const normalized = term.trim().toLowerCase();
          return normalized.length >= 3 && legacy.includes(normalized);
        }),
    );
  });
  useEffect(() => {
    const viewport = window.visualViewport;
    const backdrop = modalBackdropRef.current;
    if (!viewport || !backdrop) return;
    const keepFocusedFieldVisible = () => {
      const modalElement = formRef.current;
      const focused = focusedTripFieldRef.current;
      if (!modalElement || !focused || !modalElement.contains(focused)) return;
      const scrollElement =
        modalElement.querySelector<HTMLElement>(".bottom-sheet-body") ||
        modalElement;
      const field = focused.closest<HTMLElement>(".field") || focused;
      const fieldRect = field.getBoundingClientRect();
      const modalRect = modalElement.getBoundingClientRect();
      const visibleTop = Math.max(modalRect.top + 18, viewport.offsetTop + 14);
      const visibleBottom = Math.min(
        modalRect.bottom - 86,
        viewport.offsetTop + viewport.height - 14,
      );
      if (fieldRect.top < visibleTop) {
        scrollElement.scrollTop = Math.max(
          0,
          scrollElement.scrollTop + fieldRect.top - visibleTop,
        );
      } else if (fieldRect.bottom > visibleBottom) {
        scrollElement.scrollTop += fieldRect.bottom - visibleBottom;
      }
    };
    const scheduleFocusedFieldVisibility = () => {
      requestAnimationFrame(keepFocusedFieldVisible);
      if (focusVisibilityTimerRef.current) {
        window.clearTimeout(focusVisibilityTimerRef.current);
      }
      focusVisibilityTimerRef.current = window.setTimeout(
        keepFocusedFieldVisible,
        380,
      );
    };
    const syncViewport = () => {
      const modalElement = formRef.current;
      const focused = focusedTripFieldRef.current;
      if (
        !modalElement ||
        !focused ||
        document.activeElement !== focused ||
        !modalElement.contains(focused)
      ) {
        backdrop.style.removeProperty("--modal-viewport-height");
        backdrop.style.removeProperty("--modal-viewport-top");
        return;
      }
      backdrop.style.setProperty(
        "--modal-viewport-height",
        `${viewport.height}px`,
      );
      backdrop.style.setProperty(
        "--modal-viewport-top",
        `${viewport.offsetTop}px`,
      );
      scheduleFocusedFieldVisibility();
    };
    const handleFocus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement)) return;
      focusedTripFieldRef.current = event.target;
      backdrop.classList.remove("sheet-keyboard-dismissed");
      syncViewport();
      scheduleFocusedFieldVisibility();
    };
    const handleBlur = () => {
      window.setTimeout(() => {
        const active = document.activeElement;
        const isEditing =
          active instanceof HTMLElement &&
          backdrop.contains(active) &&
          active.matches("input,textarea,select,[contenteditable='true']");
        if (isEditing) return;
        focusedTripFieldRef.current = null;
        backdrop.style.removeProperty("--modal-viewport-height");
        backdrop.style.removeProperty("--modal-viewport-top");
        backdrop.classList.add("sheet-keyboard-dismissed");
      }, 0);
    };
    syncViewport();
    backdrop.addEventListener("focusin", handleFocus);
    backdrop.addEventListener("focusout", handleBlur);
    viewport.addEventListener("resize", syncViewport, { passive: true });
    viewport.addEventListener("scroll", syncViewport, { passive: true });
    return () => {
      backdrop.removeEventListener("focusin", handleFocus);
      backdrop.removeEventListener("focusout", handleBlur);
      viewport.removeEventListener("resize", syncViewport);
      viewport.removeEventListener("scroll", syncViewport);
      if (focusVisibilityTimerRef.current) {
        window.clearTimeout(focusVisibilityTimerRef.current);
      }
    };
  }, [formRef]);
  const initialOutboundDate =
    modal.type === "trip"
      ? localDate(
          modal.trip?.outbound_departure_at,
          modal.trip?.start_date || modal.preset?.outboundDate || "",
        )
      : "";
  const returnFallback =
    modal.type === "trip" && modal.trip
      ? addDays(modal.trip.start_date, modal.trip.total_days - 1)
      : "";
  const savedReturnDate =
    modal.type === "trip"
      ? localDate(modal.trip?.return_departure_at, returnFallback)
      : "";
  const initialReturnDate =
    initialOutboundDate && savedReturnDate < initialOutboundDate
      ? initialOutboundDate
      : savedReturnDate;
  const [outboundDate, setOutboundDate] = useState(initialOutboundDate);
  const [returnDate, setReturnDate] = useState(initialReturnDate);
  const placeSource = modal.type === "place" ? modal.item : undefined;
  const currentImageUsage = placeSource
    ? timelineImageUsage(placeSource, items)
    : null;
  const hasOwnTimelineImage = Boolean(
    timelineImageFile || (placeSource?.image_url && !timelineImageRemoved),
  );
  const inheritedImageUrl =
    selectedLocationImage !== undefined
      ? selectedLocationImage
      : locationAddressEdited
        ? null
        : placeSource?.location_image_url ||
          placeSource?.accommodation_image_url ||
          null;
  const inheritedImageSource = inheritedImageUrl
    ? items.find(
        (item) =>
          item.accommodation_id &&
          item.accommodation_image_url === inheritedImageUrl,
      ) ||
      items.find((item) => item.image_url === inheritedImageUrl) ||
      items.find((item) => item.accommodation_image_url === inheritedImageUrl)
    : null;
  const timelineImageFollowers = locationAddressEdited
    ? 0
    : currentImageUsage?.kind === "own"
      ? currentImageUsage.followers
      : 0;
  const [placeName, setPlaceName] = useState(placeSource?.place_name || "");
  const initialPlaceDay =
    modal.type === "place"
      ? placeSource?.day_number || modal.defaultDay || day
      : day;
  const [placeDay, setPlaceDay] = useState(initialPlaceDay);
  const [placeStartTime, setPlaceStartTime] = useState(
    modal.type === "place"
      ? modal.item
        ? modal.item.start_time?.slice(0, 5) || "09:00"
        : modal.defaultTime || nextPlanTime(items, initialPlaceDay)
      : "09:00",
  );
  useEditorDraft(
    "trip",
    modal.type === "trip" ? modal.trip?.id || "new" : undefined,
    ".trip-modal-backdrop form.bottom-sheet",
    { countryCodes, tripDestinations, outboundDate, returnDate },
    (saved) => {
      setCountryCodes(saved.countryCodes);
      setTripDestinations(saved.tripDestinations);
      setOutboundDate(saved.outboundDate);
      setReturnDate(saved.returnDate);
    },
  );
  useEditorDraft(
    "place",
    modal.type === "place" ? modal.item?.id || "new" : undefined,
    ".trip-modal-backdrop form.bottom-sheet",
    { placeName, placeDay, placeStartTime },
    (saved) => {
      setPlaceName(saved.placeName);
      setPlaceDay(saved.placeDay);
      setPlaceStartTime(saved.placeStartTime);
    },
  );
  const placeIsFirst =
    modal.type === "place" &&
    !items.some(
      (item) =>
        item.id !== modal.item?.id &&
        item.day_number === placeDay &&
        (item.start_time || "99:99").slice(0, 5) < placeStartTime,
    );
  const amount = (f: FormData, name: string) =>
    Number(String(f.get(name) || "0").replace(/,/g, ""));
  function selectSummaryImage(file: File | null) {
    setSummaryImageFile(file);
    setSummaryImageRemoved(file === null);
    checkForChanges();
  }
  function closeMediaPreview() {
    setMediaPreview((current) => {
      if (current?.temporary) URL.revokeObjectURL(current.url);
      return null;
    });
  }
  function openStoredDocument(document: TimelineDocument) {
    if (!trip) return;
    setMediaPreview({
      url: `/api/trips/${trip.id}/documents/${document.id}/file`,
      title: document.title,
      mimeType: document.mime_type,
      temporary: false,
    });
  }
  function openPendingDocument(document: PendingTimelineDocument) {
    setMediaPreview({
      url: URL.createObjectURL(document.file),
      title: document.title,
      mimeType: document.file.type,
      temporary: true,
    });
  }
  function askRemovePendingDocument(document: PendingTimelineDocument) {
    setFileRemovalConfirmation({
      title: `นำ “${document.title}” ออกจากลิสต์?`,
      description: "ไฟล์นี้จะไม่ถูกอัปโหลดเมื่อกดบันทึก",
      confirmLabel: "นำออก",
      onConfirm: () =>
        setPendingTimelineDocuments((current) =>
          current.filter((item) => item.id !== document.id),
        ),
    });
  }
  function askRemoveExistingDocument(document: TimelineDocument) {
    setFileRemovalConfirmation({
      title: `ลบ “${document.title}”?`,
      description: "ไฟล์นี้จะถูกลบออกจากรายการอย่างถาวร",
      confirmLabel: "ลบไฟล์",
      onConfirm: () => removeExistingDocument(document.id),
    });
  }
  function addPendingDocument() {
    const title = documentTitle.trim();
    if (!title || !documentFile) {
      setError("กรุณาตั้งชื่อและเลือกเอกสาร");
      return;
    }
    setPendingTimelineDocuments((current) => [
      ...current,
      { id: crypto.randomUUID(), title, file: documentFile },
    ]);
    setDocumentTitle("");
    setDocumentFile(null);
    if (documentInputRef.current) documentInputRef.current.value = "";
    setError("");
    checkForChanges();
  }
  async function removeExistingDocument(documentId: string) {
    if (!trip) return;
    setDocumentDeletingId(documentId);
    try {
      const response = await fetch(
        `/api/trips/${trip.id}/documents/${documentId}`,
        { method: "DELETE" },
      );
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "ลบเอกสารไม่สำเร็จ");
      setTimelineDocuments((current) =>
        current.filter((document) => document.id !== documentId),
      );
      invalidateClientResourcesContaining(`trip:${trip.id}:`);
      await onDocumentsChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ลบเอกสารไม่สำเร็จ");
    } finally {
      setDocumentDeletingId(null);
    }
  }
  async function handle(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (
      modal.type === "trip" &&
      modal.trip?.has_flights &&
      f.get("hasFlights") !== "true" &&
      !flightDisableConfirmed.current
    ) {
      setConfirmDisableFlights(true);
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (modal.type === "trip") {
        if (!tripDestinations.length)
          throw new Error("กรุณาเลือกเมืองหรือจังหวัดอย่างน้อย 1 แห่ง");
        const missingCountry = countryCodes.find(
          (code) =>
            !tripDestinations.some((place) => place.countryCode === code),
        );
        if (missingCountry)
          throw new Error(
            `กรุณาเลือกเมืองใน${countryByCode(missingCountry)?.nameTh}อย่างน้อย 1 แห่ง หรือเอาประเทศนี้ออก`,
          );
        const coverImageUrls = await uploadTripCovers(coverDrafts);
        const coverImageUrl = coverImageUrls[0];
        let summaryImageUrl = summaryImageRemoved
          ? null
          : modal.trip?.summary_image_url || null;
        if (summaryImageFile) {
          const upload = new FormData();
          upload.set("file", summaryImageFile);
          upload.set("purpose", "trip-plan");
          const response = await fetch("/api/uploads", {
            method: "POST",
            body: upload,
          });
          const result = await response.json();
          if (!response.ok)
            throw new Error(result.error || "อัปโหลดรูป Plan ไม่สำเร็จ");
          summaryImageUrl = result.url;
        }
        await submit({
          name: f.get("name"),
          note: String(f.get("note") || "").trim(),
          countryCode: f.get("countryCode"),
          countryCodes,
          locationIds: tripDestinations.map((destination) => destination.id),
          googlePhotosUrl: String(f.get("googlePhotosUrl") || "").trim(),
          outboundDate: f.get("outboundDate"),
          outboundTime: f.get("outboundTime"),
          returnDate: f.get("returnDate"),
          returnTime: f.get("returnTime"),
          budgetThb: amount(f, "budgetThb"),
          shoppingBudgetThb: amount(f, "shoppingBudgetThb"),
          hasFlights: f.get("hasFlights") === "true",
          coverImageUrl,
          coverImageUrls,
          summaryImageUrl,
        });
      }
      if (modal.type === "place") {
        if (
          renamedDocuments.some(
            (document) => !documentTitleDrafts[document.id].trim(),
          )
        )
          throw new Error("กรุณาตั้งชื่อเอกสาร");
        let imageUrl = timelineImageRemoved
          ? null
          : modal.item?.image_url || null;
        if (timelineImageFile) {
          const upload = new FormData();
          upload.set("file", timelineImageFile);
          const response = await fetch("/api/uploads", {
            method: "POST",
            body: upload,
          });
          const result = await response.json();
          if (!response.ok)
            throw new Error(result.error || "อัปโหลดรูปสถานที่ไม่สำเร็จ");
          if (typeof result.url !== "string" || !result.url)
            throw new Error("ไม่พบ URL ของรูปที่อัปโหลด");
          imageUrl = result.url;
        }
        const stagedTimelineDocuments = [...pendingTimelineDocuments];
        if (documentFile) {
          const title = documentTitle.trim();
          if (!title) throw new Error("กรุณาตั้งชื่อเอกสาร");
          stagedTimelineDocuments.push({
            id: crypto.randomUUID(),
            title,
            file: documentFile,
          });
        }
        const startTime = String(f.get("startTime"));
        const hour = Number(startTime.slice(0, 2));
        const timeSlot =
          hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
        const saved =
          modal.item || !persistedNewPlaceId
            ? ((await submit({
                placeName: f.get("placeName"),
                address: f.get("address"),
                transportMode: placeIsFirst
                  ? undefined
                  : f.get("transportMode"),
                transportNote: f.get("transportNote"),
                imageUrl,
                costItems: modal.item?.cost_items || [],
                dayNumber: Number(f.get("dayNumber")),
                timeSlot,
                startTime,
              })) as Itinerary)
            : null;
        const itineraryId = saved?.id || persistedNewPlaceId || modal.item?.id;
        if (!modal.item && saved?.id) setPersistedNewPlaceId(saved.id);
        if (trip && renamedDocuments.length) {
          for (const document of renamedDocuments) {
            const title = documentTitleDrafts[document.id].trim();
            const response = await fetch(
              `/api/trips/${trip.id}/documents/${document.id}`,
              {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title }),
              },
            );
            const body = await response.json();
            if (!response.ok)
              throw new Error(body.error || "แก้ชื่อเอกสารไม่สำเร็จ");
            setTimelineDocuments((current) =>
              current.map((item) =>
                item.id === document.id ? { ...item, title } : item,
              ),
            );
          }
          invalidateClientResourcesContaining(`trip:${trip.id}:`);
          await onDocumentsChanged();
        }
        if (trip && itineraryId && stagedTimelineDocuments.length) {
          for (const document of stagedTimelineDocuments) {
            await uploadTimelineDocument(trip.id, itineraryId, document);
            setPendingTimelineDocuments((current) =>
              current.filter((item) => item.id !== document.id),
            );
          }
          invalidateClientResourcesContaining(`trip:${trip.id}:`);
          await onDocumentsChanged();
        }
      }
      close("saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
      setSaving(false);
    }
  }
  const title = t(
    modal.type === "trip"
      ? modal.trip
        ? "แก้ไขทริป"
        : "สร้างทริปใหม่"
      : modal.item
        ? "แก้ไขรายการ"
        : "เพิ่มแผนเที่ยว",
  );
  const transportOptions = [
    "เดิน",
    "รถไฟ",
    "รถยนต์",
    "รถบัส",
    "แท็กซี่",
    "เครื่องบิน",
    "เรือ",
  ];
  return (
    <>
      <BottomSheet
        title={title}
        subtitle={t(
          modal.type === "trip"
            ? "จัดการข้อมูลและรายละเอียดของทริป"
            : "จัดการรายละเอียดของรายการใน Timeline",
        )}
        closeLabel={t("ยกเลิก")}
        onClose={() => close()}
        onSubmit={handle}
        formRef={formRef}
        onChange={checkForChanges}
        busy={saving}
        backdropClassName="trip-modal-backdrop"
        backdropRef={modalBackdropRef}
        submitLabel={t(saving ? "กำลังบันทึก…" : "บันทึก")}
        submitDisabled={
          saving ||
          (!hasChanges &&
            !coversChanged &&
            !summaryImageFile &&
            !summaryImageRemoved &&
            !timelineImageFile &&
            !timelineImageRemoved &&
            !documentFile &&
            pendingTimelineDocuments.length === 0 &&
            renamedDocuments.length === 0)
        }
        onDelete={
          canDeleteCurrent &&
          ((modal.type === "place" && modal.item) ||
            (modal.type === "trip" && modal.trip))
            ? () => setPendingDelete(true)
            : undefined
        }
        deleteDisabled={saving}
        deleteLabel={t(modal.type === "trip" ? "ลบทริป" : "ลบรายการ")}
      >
        <div className="form-grid">
          {modal.type === "trip" && (
            <>
              <TripCoverPicker
                value={coverDrafts}
                onChange={(value) => {
                  setCoverDrafts(value);
                  setCoversChanged(true);
                }}
              />
              <div className="field">
                <label>{t("ชื่อทริป")}</label>
                <TripNameInput
                  defaultValue={modal.trip?.name || modal.preset?.destination}
                />
              </div>
              <TripCountryPicker
                selected={countryCodes}
                onChange={(nextCountryCodes) => {
                  setCountryCodes(nextCountryCodes);
                  setTripDestinations((current) =>
                    current.filter((item) =>
                      nextCountryCodes.includes(item.countryCode),
                    ),
                  );
                  window.setTimeout(checkForChanges, 0);
                }}
              />
              <TripDestinationPicker
                countryCode={countryCode}
                countryCodes={countryCodes}
                selected={tripDestinations}
                onChange={(next) => {
                  setTripDestinations(next);
                  window.setTimeout(checkForChanges, 0);
                }}
              />
              <TripNoteField
                defaultValue={modal.trip?.note || modal.preset?.note || ""}
              />
              <div className="form-row trip-photos-flight-row">
                <div className="field">
                  <label>{t("ลิงก์โฟลเดอร์ Google Photos")}</label>
                  <input
                    name="googlePhotosUrl"
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    defaultValue={modal.trip?.google_photos_url || ""}
                    placeholder="https://photos.app.goo.gl/..."
                  />
                </div>
                <div className="field">
                  <label>{t("เที่ยวบิน")}</label>
                  <label className="trip-flight-checkbox">
                    <input
                      name="hasFlights"
                      type="checkbox"
                      value="true"
                      defaultChecked={Boolean(modal.trip?.has_flights)}
                    />
                    <span className="split-checkmark" aria-hidden="true" />
                    <span
                      className="trip-flight-option-icon"
                      aria-hidden="true"
                    >
                      <Plane size={23} />
                    </span>
                    <strong>{t("มีเที่ยวบิน")}</strong>
                  </label>
                </div>
              </div>
              <div className="form-row flight-datetime-row">
                <div className="field">
                  <label>{t("วันเดินทางไป")}</label>
                  <NativeDateTimeInput
                    name="outboundDate"
                    type="date"
                    required
                    defaultValue={initialOutboundDate}
                    value={outboundDate}
                    onValueChange={(value) => {
                      setOutboundDate(value);
                      if (value && returnDate < value) setReturnDate(value);
                    }}
                    label={t("วันเดินทางไป")}
                  />
                </div>
                <div className="field">
                  <label>{t("เวลาเดินทางไป")}</label>
                  <NativeDateTimeInput
                    name="outboundTime"
                    type="time"
                    required
                    defaultValue={
                      modal.trip
                        ? localTime(modal.trip.outbound_departure_at, "08:00")
                        : "08:00"
                    }
                    label={t("เวลาเดินทางไป")}
                  />
                </div>
              </div>
              <div
                className={`form-row flight-datetime-row ${outboundDate ? "" : "disabled-row"}`}
              >
                <div className="field">
                  <label>{t("วันเดินทางกลับ")}</label>
                  <NativeDateTimeInput
                    name="returnDate"
                    type="date"
                    required
                    defaultValue={initialReturnDate}
                    value={returnDate}
                    onValueChange={setReturnDate}
                    min={outboundDate || undefined}
                    disabled={!outboundDate}
                    label={t("วันเดินทางกลับ")}
                  />
                </div>
                <div className="field">
                  <label>{t("เวลาเดินทางกลับ")}</label>
                  <NativeDateTimeInput
                    name="returnTime"
                    type="time"
                    required
                    defaultValue={localTime(
                      modal.trip?.return_departure_at,
                      "18:00",
                    )}
                    disabled={!outboundDate}
                    label={t("เวลาเดินทางกลับ")}
                  />
                </div>
              </div>
              <div className="form-row budget-row">
                <div className="field">
                  <label>{t("งบหลัก (THB)")}</label>
                  <MoneyInput
                    name="budgetThb"
                    required
                    defaultValue={modal.trip?.budget_thb || 0}
                  />
                </div>
                <div className="field">
                  <label>{t("งบ Shopping ของฉัน (THB)")}</label>
                  <MoneyInput
                    name="shoppingBudgetThb"
                    required
                    defaultValue={modal.trip?.shopping_budget_thb || 0}
                  />
                </div>
              </div>
              <section className="trip-plan-image-editor">
                <div className="trip-plan-image-head">
                  <div>
                    <strong>{t("รูป Plan รวม")}</strong>
                    <small>
                      {t("ไม่บังคับ · เพิ่มได้หนึ่งรูป และเปลี่ยนหรือลบได้ภายหลัง")}
                    </small>
                  </div>
                </div>
                <CoverImagePicker
                  key={`summary-image-${modal.trip?.id || "new"}`}
                  existingUrl={modal.trip?.summary_image_url}
                  variant="portrait"
                  removable
                  onChange={selectSummaryImage}
                />
              </section>
            </>
          )}
          {modal.type === "place" && (
            <>
              <CoverImagePicker
                key={`timeline-image-${placeSource?.id || "new"}`}
                existingUrl={placeSource?.image_url}
                variant="square"
                removable
                onChange={(file) => {
                  setTimelineImageFile(file);
                  setTimelineImageRemoved(file === null);
                  checkForChanges();
                }}
              />
              {(placeSource ||
                selectedLocationImage !== undefined ||
                timelineImageFile) && (
                <p
                  className={`timeline-location-image-status ${hasOwnTimelineImage ? "is-own-image" : inheritedImageUrl ? "has-image" : "uses-default"}`}
                  role="status"
                >
                  {hasOwnTimelineImage || inheritedImageUrl ? (
                    <Images size={15} />
                  ) : (
                    <ImagePlus size={15} />
                  )}
                  <span>
                    {hasOwnTimelineImage
                      ? timelineImageFollowers > 0
                        ? `รูปต้นทางของโลเคชันนี้ · อีก ${timelineImageFollowers} รายการที่ยังไม่มีรูปของตัวเองจะเปลี่ยนตามเมื่อเปลี่ยนรูปนี้`
                        : "รูปของรายการนี้เอง · จะไม่เปลี่ยนตามรูปจากรายการอื่น"
                      : inheritedImageUrl
                        ? `ใช้รูปจาก ${inheritedImageSource?.place_name || "โลเคชันนี้"} · หากรูปต้นทางเปลี่ยน รายการนี้จะเปลี่ยนตาม จนกว่าจะเพิ่มรูปของตัวเอง`
                        : "โลเคชันนี้ยังไม่มีรูป ระบบจะใช้รูปเริ่มต้น"}
                  </span>
                </p>
              )}
              <div className="form-row">
                <div className="field">
                  <label>{t("วัน")}</label>
                  <select
                    name="dayNumber"
                    required
                    value={placeDay}
                    onChange={(event) => {
                      const nextDay = Number(event.target.value);
                      setPlaceDay(nextDay);
                      if (!modal.item)
                        setPlaceStartTime(nextPlanTime(items, nextDay));
                    }}
                  >
                    {Array.from(
                      { length: trip?.total_days || 1 },
                      (_, index) => index + 1,
                    ).map((number) => (
                      <option key={number} value={number}>
                        Day {displayTripDay(trip, number)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>{t("เวลา")}</label>
                  <NativeDateTimeInput
                    name="startTime"
                    type="time"
                    required
                    defaultValue={placeStartTime}
                    value={placeStartTime}
                    onValueChange={setPlaceStartTime}
                    label={t("เวลาเริ่มรายการ")}
                  />
                </div>
              </div>
              <p className="field-hint">
                {t(
                  "เปลี่ยนแผนได้ทุกเมื่อ ระบบจะย้ายรายการไปยังวันที่เลือกและเรียงตามเวลาให้อัตโนมัติ",
                )}
              </p>
              <div className="field">
                <label>{t("ชื่อรายการ")}</label>
                <input
                  name="placeName"
                  required
                  value={placeName}
                  onChange={(event) => setPlaceName(event.target.value)}
                />
              </div>
              <TripLocationInput
                key={`${modal.item ? "edit" : "new"}-${placeSource?.id || "location"}`}
                items={items}
                currentItem={placeSource}
                onSelectPlace={(item) => {
                  const imageSource = timelineLocationImageSource(
                    items,
                    item.address,
                    placeSource?.id,
                  );
                  setSelectedLocationImage(
                    imageSource?.accommodation_image_url ||
                      imageSource?.image_url ||
                      imageSource?.location_image_url ||
                      null,
                  );
                  setLocationAddressEdited(
                    Boolean(
                      placeSource &&
                      item.address
                        ?.trim()
                        .toLocaleLowerCase()
                        .replace(/\s+/g, " ") !==
                        placeSource.address
                          ?.trim()
                          .toLocaleLowerCase()
                          .replace(/\s+/g, " "),
                    ),
                  );
                  requestAnimationFrame(checkForChanges);
                }}
                onAddressChange={() => {
                  setSelectedLocationImage(undefined);
                  setLocationAddressEdited(true);
                }}
              />
              {!placeIsFirst && (
                <div className="field">
                  <label>{t("วิธีเดินทางมาที่นี่")}</label>
                  <select
                    name="transportMode"
                    defaultValue={
                      placeSource?.transport_mode ||
                      (modal.defaultTime && trip?.country_code === "TH"
                        ? "รถยนต์"
                        : "")
                    }
                  >
                    <option value="">{t("- / ไม่ระบุ")}</option>
                    {transportOptions.map((option) => (
                      <option key={option} value={option}>
                        {t(option)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="field">
                <label>{t("รายละเอียด")}</label>
                <textarea
                  name="transportNote"
                  rows={3}
                  defaultValue={placeSource?.transport_note || ""}
                  placeholder={t("รายละเอียดร้าน การเดินทาง หรือสิ่งที่ต้องจำ")}
                />
              </div>
              <section className="timeline-document-editor">
                <div className="timeline-document-heading">
                  <div>
                    <strong>{t("เอกสารแนบ")}</strong>
                    <small>{t("เพิ่มรูปหรือ PDF พร้อมตั้งชื่อไฟล์")}</small>
                  </div>
                </div>
                {documentsLoading ? (
                  <FetchSkeleton rows={2} label={t("กำลังโหลดเอกสาร…")} />
                ) : null}
                {(timelineDocuments.length > 0 ||
                  pendingTimelineDocuments.length > 0) && (
                  <div className="timeline-document-list">
                    {timelineDocuments.map((document) => (
                      <div className="timeline-document-row" key={document.id}>
                        <TimelineDocumentThumbnail
                          url={`/api/trips/${trip?.id}/documents/${document.id}/file`}
                          title={document.title}
                          mimeType={document.mime_type}
                          onClick={() => openStoredDocument(document)}
                        />
                        <label className="timeline-document-name">
                          <span className="sr-only">{t("ชื่อไฟล์")}</span>
                          <input
                            aria-label={`${t("ชื่อไฟล์")} ${document.original_filename}`}
                            value={
                              documentTitleDrafts[document.id] ?? document.title
                            }
                            onChange={(event) =>
                              setDocumentTitleDrafts((current) => ({
                                ...current,
                                [document.id]: event.target.value,
                              }))
                            }
                            readOnly={!canDeleteCurrent}
                            maxLength={180}
                            required
                          />
                        </label>
                        {canDeleteCurrent ? (
                          <CompactDeleteButton
                            type="button"
                            disabled={documentDeletingId === document.id}
                            onClick={() => askRemoveExistingDocument(document)}
                            aria-label={t("ลบเอกสาร")}
                          />
                        ) : null}
                      </div>
                    ))}
                    {pendingTimelineDocuments.map((document) => (
                      <div
                        className="timeline-document-row is-pending"
                        key={document.id}
                      >
                        <PendingTimelineDocumentThumbnail
                          document={document}
                          onClick={() => openPendingDocument(document)}
                        />
                        <button
                          type="button"
                          className="timeline-document-open"
                          onClick={() => openPendingDocument(document)}
                        >
                          <strong>{document.title}</strong>
                          <small>{t("พร้อมอัปโหลดเมื่อกดบันทึก")}</small>
                        </button>
                        <CompactDeleteButton
                          type="button"
                          onClick={() => askRemovePendingDocument(document)}
                          aria-label={t("นำออกจากลิสต์")}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <div className="field">
                  <label>{t("ชื่อไฟล์")}</label>
                  <input
                    value={documentTitle}
                    onChange={(event) => setDocumentTitle(event.target.value)}
                    maxLength={180}
                    placeholder={t("เช่น ใบจองโรงแรม")}
                  />
                </div>
                <DocumentFilePicker
                  fileName={documentFile?.name || ""}
                  inputRef={documentInputRef}
                  onFileChange={(file) => {
                    setDocumentFile(file);
                    if (file && !documentTitle.trim())
                      setDocumentTitle(
                        file.name.replace(/\.[^.]+$/, "").slice(0, 180),
                      );
                  }}
                  selectedNote={t("พร้อมอัปโหลดเมื่อกดบันทึก")}
                />
                <AppButton
                  variant="secondary"
                  className="timeline-document-add"
                  type="button"
                  onClick={addPendingDocument}
                  disabled={!documentFile || !documentTitle.trim()}
                >
                  <Plus size={16} />
                  {t("เพิ่มในลิสต์")}
                </AppButton>
              </section>
            </>
          )}
        </div>
      </BottomSheet>
      {error && (
        <FormErrorDialog
          title={
            modal.type === "trip" ? "บันทึกการแก้ไขทริปไม่สำเร็จ" : "ดำเนินการไม่สำเร็จ"
          }
          description={error}
          onClose={() => setError("")}
        />
      )}
      {canDeleteCurrent &&
        pendingDelete &&
        modal.type === "place" &&
        modal.item && (
          <ConfirmDialog
            confirmation={{
              title: `ลบ “${modal.item.place_name}”?`,
              description:
                "รายการนี้ รวมถึงรายละเอียดและราคาที่บันทึกไว้จะถูกลบออกจาก Timeline",
              confirmLabel: "ลบรายการ",
              onConfirm: async () => {
                await deleteItem(modal.item!);
                setPendingDelete(false);
                close();
              },
            }}
            close={() => setPendingDelete(false)}
          />
        )}{" "}
      {confirmDisableFlights && modal.type === "trip" && modal.trip && (
        <ConfirmDialog
          confirmation={{
            title: "ปิดการเดินทางแบบมีเที่ยวบิน?",
            description:
              "ข้อมูลเที่ยวบิน ผู้โดยสาร รายการ Timeline ค่าใช้จ่ายตั๋ว ข้อมูลประกัน และไฟล์ประกันที่เชื่อมไว้จะถูกลบถาวร",
            confirmLabel: "ปิดและลบข้อมูล",
            onConfirm: () => {
              flightDisableConfirmed.current = true;
              setConfirmDisableFlights(false);
              window.setTimeout(() => formRef.current?.requestSubmit(), 0);
            },
          }}
          close={() => setConfirmDisableFlights(false)}
        />
      )}
      {canDeleteCurrent &&
        pendingDelete &&
        modal.type === "trip" &&
        modal.trip && (
          <ConfirmDialog
            confirmation={{
              title: `ลบทริป “${modal.trip.name}”?`,
              description: "แผนเที่ยว ค่าใช้จ่าย และข้อมูลทั้งหมดในทริปนี้จะถูกลบถาวร",
              confirmLabel: "ลบทริป",
              onConfirm: async () => {
                await deleteTrip(modal.trip!);
                setPendingDelete(false);
                close();
              },
            }}
            close={() => setPendingDelete(false)}
          />
        )}
      {fileRemovalConfirmation && (
        <ConfirmDialog
          confirmation={fileRemovalConfirmation}
          close={() => setFileRemovalConfirmation(null)}
        />
      )}
      {mediaPreview && (
        <AttachmentPreviewOverlay
          preview={mediaPreview}
          onClose={closeMediaPreview}
        />
      )}
    </>
  );
}
