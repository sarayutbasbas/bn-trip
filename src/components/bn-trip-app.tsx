"use client";
import { filterDate, flightFilter } from "@/src/lib/trip-range-filter";
import { tripAvatarOrder } from "@/src/lib/trip-avatar-order";
import { ParticipantMode, TripCompanions, type ParticipantModeValue } from "./trip-companions";
import { GUEST_REMOVAL_DESCRIPTION } from "./guest-removal";
import { ParticipantAccess, ParticipantInviteActions } from "./participant-access";
import { isValidInvitationEmail } from "@/src/lib/invitation-email";
import { tripDurationDays } from "@/src/lib/trip-duration";
import { tripCovers, uploadTripCovers, type CoverDraft } from "@/src/lib/trip-covers";
import { TripCoverArt, TripCoverCarousel } from "./trip-cover-gallery";
import { prepareTripPlanDownload, saveTripPlanDownload } from "@/src/lib/trip-plan-download";
import { useExpenseGuests, EXPENSE_GUESTS_CHANGED_EVENT } from "./use-expense-guests";
import { ExpensePeopleFields } from "./expense-people-fields";
import { safeBookingUrl } from "@/src/lib/booking-url";
import { FetchSkeleton } from "@/src/components/fetch-skeleton";
import { TimelineSkeleton } from "@/src/components/timeline-skeleton";
import { CollaboratorsSkeleton } from "@/src/components/collaborators-skeleton";
import { AutoLoadMore } from "@/src/components/auto-load-more";
import { LoginScreen as RedesignedLoginScreen } from "@/src/components/login-screen";

import { costSplitCount, isPersonalExpense, isSouvenirExpense, memberExpenseValue } from "@/src/lib/personal-expenses";
import { ExpenseCategoryBar } from "./expense-category-bar";
import { BudgetAllocationSheet } from "./budget-allocation-sheet";
import { PersonalShoppingSummary } from "./personal-shopping-summary";
import { isExpenseUnpaid, type ExpensePayment } from "@/src/lib/expense-payment";
import { useBangkokDate } from "./use-bangkok-date";
import { expenseShares, effectiveAllocation, type BudgetAllocation } from "@/src/lib/budget-allocation";
import { expenseCategoryTone, expenseCategoryColor } from "@/src/lib/expense-category";
import { hasSubmittedReview } from "@/src/lib/review-visibility";
import { type ExpensePayer } from "@/src/lib/expense-settlement";
import { expenseSettlement } from "@/src/lib/expense-settlement";
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  startTransition,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { LiquiGlass } from "@liqui-design/glass";
import Image, { type ImageLoaderProps } from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { PageIntro } from "@/src/components/page-intro";
import { NavIcon } from "@/src/components/nav-icon";
import { TripSectionHeading } from "@/src/components/trip-section-heading";
import { TripSectionSkeleton } from "@/src/components/trip-section-skeleton";
import { TripCountdownBadge } from "@/src/components/trip-countdown-badge";
import { TripFavoriteButton } from "@/src/components/trip-favorite-button";
import { ArrowDownUp, BookOpen } from "lucide-react";
import { TimelineExpenseTags } from "./timeline-expense-tags";
import { TRIP_SORT_OPTIONS, normalizeTripSort } from "@/src/lib/trip-sort";
import { tripDaysUntilLabel } from "@/src/lib/trip-countdown";
import { tripWeekdayLabel } from "@/src/lib/trip-weekday";
import { TripNoteField } from "@/src/components/trip-note-field";
import { TripImportSettings } from "@/src/components/trip-import-settings";
import { BadgeHighlightSkeleton } from "@/src/components/badge-skeleton";
import { fetchTripDirectoryPage, fetchTripDirectoryWindow } from "@/src/lib/client-trip-pagination";
import { TripMemberFilter } from "@/src/components/trip-member-filter";
import { OfflineDocumentUsage } from "@/src/components/offline-document-usage";
import { parseMemberFilter, type TripFilterMember } from "@/src/lib/trip-member-filter";
import { ideaCountdown, ideaTargetDate } from "@/src/lib/trip-idea-display";
import type { TripIdea } from "@/src/lib/trip-ideas";
import { TripSegmentedFilter, type TripFilterOption } from "@/src/components/trip-segmented-filter";
import { DocumentFilePicker } from "@/src/components/document-file-picker";
import {
  AttachmentPreviewOverlay,
  type AttachmentMediaPreview,
} from "@/src/components/attachment-preview-overlay";
import { BlockingSaveOverlay, BottomSheet, useBlockingSubmit } from "@/src/components/bottom-sheet";
import { InvitationNotifications } from "@/src/components/invitation-notifications";
import { HomeLoading } from "@/src/components/app-route-loading";
import { TripNameInput } from "@/src/components/trip-name-input";
import { useCardReorder } from "@/src/components/use-card-reorder";
import { FormErrorDialog } from "@/src/components/form-error-dialog";
import type {
  CountryHighlight,
  FavoriteAccommodation,
  TravelAnalyticsCollection,
  TravelAnalyticsPayload,
  TravelAnalyticsScope,
} from "@/src/lib/trip-loaders";
import {
  clearOfflineDocuments,
  clearPrivateOfflineData,
} from "@/src/components/pwa-runtime";
import { useFormDirty } from "@/src/components/use-form-dirty";
import {
  clearCurrentAccount,
  ACCOUNT_UPDATED_EVENT,
  getCurrentAccount,
  updateCurrentAccount,
} from "@/src/lib/client-account";
import { ProfileAvatarEditor } from "./profile-avatar-editor";
import { optimizedCanvasFile, prepareDocumentFile } from "@/src/lib/client-image-compression";
import { uploadPrivateDocument } from "@/src/lib/client-blob-upload";
import { scrollPageToTopAfterOverlay } from "@/src/lib/client-scroll";
import {
  accommodationResourceKey,
  invalidateClientResource,
  invalidateClientResourcesContaining,
  workspaceResourceKey,
} from "@/src/lib/client-resource-cache";
import {
  TRIP_COUNTRIES,
  countryByCode,
  tripDestinationRows,
  inferTripCountry,
  isDomesticTrip,
} from "@/src/lib/countries";
import {
  badgesHrefForScope,
  createCustomTripDestination,
  TRIP_DESTINATION_OPTIONS,
  type TravelBadgeCollection,
  type TripDestinationOption,
  type TripDestinationSelection,
} from "@/src/lib/travel-badges";
import { bookingPlatformByValue } from "@/src/lib/booking-platforms";
import { FlightPassengerInfoList } from "@/src/components/flight-passenger-info";
import { AirlineLogo } from "@/src/components/airline-logo";
import { flightDurationLabel } from "@/src/lib/flight-display";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BedDouble,
  Bell,
  BusFront,
  CalendarDays,
  CarFront,
  ChartNoAxesColumnIncreasing,
  CheckCircle2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Clapperboard,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Clock,
  Crown,
  Download,
  FolderOpen,
  FileText,
  Footprints,
  Gem,
  Globe2,
  ImagePlus,
  ImageIcon,
  Images,
  GripVertical,
  Heart,
  House,
  LocateFixed,
  LogOut,
  Luggage,
  Map as MapIcon,
  MapPin,
  Menu,
  Minus,
  Moon,
  Navigation,
  Pencil,
  Plane,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Ship,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
  Telescope,
  Ticket,
  TrainFront,
  Trash2,
  UserRound,
  UserPlus,
  Utensils,
  WalletCards,
  Wallet,
  PiggyBank,
  X,
} from "lucide-react";

const TripWorkspace = dynamic(
  () =>
    import("@/src/components/trip-workspace").then(
      (module) => module.TripWorkspace,
    ),
  { loading: () => <TripSectionSkeleton variant="checklist" /> },
);
const TripFlights = dynamic(
  () => import("@/src/components/trip-flights").then((module) => module.TripFlights),
  { loading: () => <TripSectionSkeleton variant="flights" /> },
);
const TripInsurance = dynamic(
  () => import("@/src/components/trip-flights").then((module) => module.TripFlights),
  { loading: () => <TripSectionSkeleton variant="insurance" /> },
);
const TripAccommodations = dynamic(
  () => import("@/src/components/trip-accommodations").then((module) => module.TripAccommodations),
  { loading: () => <TripSectionSkeleton variant="accommodations" /> },
);
const TravelBadgesPage = dynamic(
  () =>
    import("@/src/components/travel-badges-page").then(
      (module) => module.TravelBadgesPage,
    ),
  {
    loading: () => <BadgeHighlightSkeleton />,
  },
);

type Screen =
  | "dashboard"
  | "album"
  | "analytics"
  | "trips"
  | "trip"
  | "timeline"
  | "expenses"
  | "settings";
type WorkspaceTab = "checklist" | "documents";
type Lang = "TH" | "EN";
type TripStatus = "all" | "ongoing" | "upcoming" | "past" | "favorite";
type TripType = "all" | "domestic" | "international";
type TripFilters = {
  from?: string;
  to?: string;
  flights?: string;
  member?: string;
  status: string;
  type: string;
  year: string;
  q: string;
  sort: string;
  focus: string;
  loaded: string;
};
export type DashboardCounts = {
  total: number;
  ongoing: number;
  upcoming: number;
  past: number;
  countries?: number;
  destinations?: number;
  travel_days?: number;
  badges_unlocked?: number;
  badges_total?: number;
};
type AccountProfile = {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
};
type TripInvitation = {
  id: string;
  invitation_type: "trip" | "trip_idea";
  trip_id: string | null;
  trip_idea_id: string | null;
  email: string;
  created_at: string;
  trip_name: string;
  destination: string;
  cover_image_url: string | null;
  outbound_departure_at: string | null;
  return_departure_at: string | null;
  total_days: number | null;
  owner_name: string;
  owner_email: string;
  owner_avatar_url: string | null;
};
type TripMember = {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  role: "owner" | "collaborator";
  access_level?: "owner" | "view" | "admin";
};
type ExpenseGuest = {
  id: string;
  name: string;
  participant_type?: "guest" | "member";
};
export type Trip = {
  budget_user_id?: string;
  budget_allocation?: BudgetAllocation | null;
  owner_id?: string;
  companions?: ExpenseGuest[];
  favorite_total?: number;
  is_favorite?: boolean;
  collaborator_count?: number;
  cover_image_urls?: string[];
  id: string;
  name: string;
  note?: string;
  destination: string;
  country_code?: string | null;
  country_name?: string | null;
  trip_destinations?: TripDestinationSelection[];
  start_date: string;
  total_days: number;
  traveller_count?: number;
  budget_thb: string;
  shopping_budget_thb: string;
  actual_spent_thb?: number | string;
  outbound_departure_at: string | null;
  return_departure_at: string | null;
  cover_image_url: string | null;
  summary_image_url?: string | null;
  google_photos_url: string | null;
  timezone?: string;
  has_flights?: boolean;
  flight_summaries?: Array<{
    journey_type: "outbound" | "return" | "internal";
    segment_order: number;
    airline_code: string;
    flight_number: string;
  }>;
  has_day_zero?: boolean;
  access_role?: "owner" | "view" | "admin";
  members?: TripMember[];
  review_average?: number;
  review_count?: number;
  has_incomplete_setup?: boolean;
};
type TripReview = {
  user_id: string;
  email: string | null;
  display_name: string;
  avatar_url: string | null;
  role: "owner" | "collaborator";
  rating: string | null;
  review: string | null;
  updated_at: string | null;
  is_current_user: boolean;
};
type Collaborator = {
  id: string;
  email: string;
  user_id: string | null;
  joined: boolean;
  display_name?: string | null;
  avatar_url?: string | null;
  access_level: "view" | "admin";
};
type CardBrand = "visa" | "mastercard" | "jcb" | "unionpay" | "amex";
export type PaymentCard = {
  id: string;
  nickname: string;
  brand: CardBrand | null;
  last_four: string;
  is_active: boolean;
  sort_order?: number;
  owner_id?: string;
  owner_name?: string;
  owner_email?: string | null;
  owner_avatar_url?: string | null;
  is_own?: boolean;
  member_role?: "owner" | "collaborator";
};
type CostItem = ExpensePayment & {
  paidBy?: ExpensePayer | ExpensePayer[];
  id?: string;
  key: string;
  value: number;
  category?: string;
  currency?: string;
  foreignAmount?: number;
  exchangeRate?: number;
  rateDate?: string;
  paymentMethod?: string;
  creditCardId?: string;
  paymentOwnerName?: string;
  splitMemberIds?: string[];
  splitGuestIds?: string[];
  splitCount?: number;
};
type NearbyFlight = {
  id: string;
  trip_id: string;
  journey_type: "outbound" | "return" | "internal";
  airline_code: string;
  airline_name: string;
  flight_number: string;
  departure_airport_code: string;
  departure_airport_name: string | null;
  arrival_airport_code: string;
  arrival_airport_name: string | null;
  scheduled_departure_at: string;
  scheduled_arrival_at: string;
  entered_departure_local_text: string | null;
  entered_arrival_local_text: string | null;
  latest_departure_at: string | null;
  latest_arrival_at: string | null;
  departure_terminal: string | null;
  departure_gate: string | null;
  arrival_terminal: string | null;
  arrival_gate: string | null;
  status: string;
  last_synced_at: string | null;
  booking_reference: string | null;
  cabin_class: string | null;
  baggage_note: string | null;
  ticket_price: string | null;
  ticket_currency: string | null;
  passengers: Array<{
    user_id: string;
    seat_number: string | null;
    meal_preference: string | null;
    carry_on_baggage: string | null;
    checked_baggage: string | null;
    display_name: string | null;
    avatar_url: string | null;
  }>;
  trip_name: string;
};
type TimelineDocument = {
  id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  itinerary_id: string | null;
};

export type Itinerary = {
  id: string;
  created_at?: string | null;
  image_added_at?: string | null;
  day_number: number;
  time_slot: "morning" | "afternoon" | "evening";
  start_time: string | null;
  place_name: string;
  address: string | null;
  image_url: string | null;
  transport_mode: string | null;
  transport_note: string | null;
  cost_items: CostItem[];
  linked_cost_item_ids?: string[];
  accommodation_id?: string | null;
  accommodation_night?: number | null;
  accommodation_nights?: number | null;
  accommodation_booking_platform?: string | null;
  accommodation_image_url?: string | null;
  location_image_url?: string | null;
  documents?: TimelineDocument[];
};

function timelineLocationImageSource(
  items: Itinerary[],
  address: string | null | undefined,
  excludedId?: string,
) {
  const normalizedAddress = address?.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  if (!normalizedAddress) return null;
  const matching = items.filter(
    (candidate) =>
      candidate.id !== excludedId &&
      candidate.address?.trim().toLocaleLowerCase().replace(/\s+/g, " ") ===
        normalizedAddress,
  );
  const accommodationSource = matching.find(
    (candidate) => candidate.accommodation_id && candidate.accommodation_image_url,
  ) || matching.find((candidate) => candidate.accommodation_image_url);
  if (accommodationSource) return accommodationSource;
  const original = matching
    .filter((candidate) => Boolean(candidate.image_url))
    .sort(
      (a, b) =>
        (a.image_added_at || a.created_at || "").localeCompare(
          b.image_added_at || b.created_at || "",
        ) ||
        a.id.localeCompare(b.id),
    )[0];
  return original || matching.find(
    (candidate) => candidate.location_image_url || candidate.accommodation_image_url,
  ) || null;
}

function timelineImageUsage(item: Itinerary, items: Itinerary[]) {
  const address = item.address?.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  const sameLocation = (candidate: Itinerary) =>
    Boolean(address) &&
    candidate.address?.trim().toLocaleLowerCase().replace(/\s+/g, " ") === address;
  if (item.accommodation_id && item.accommodation_image_url) {
    const followers = items.filter((candidate) =>
      candidate.id !== item.id &&
      !candidate.image_url &&
      sameLocation(candidate) &&
      candidate.location_image_url === item.accommodation_image_url &&
      !candidate.accommodation_id,
    ).length;
    return { kind: "accommodation" as const, followers, sourceName: item.place_name };
  }
  if (item.image_url) {
    const followers = items.filter((candidate) =>
      candidate.id !== item.id &&
      !candidate.image_url &&
      sameLocation(candidate) &&
      candidate.location_image_url === item.image_url,
    ).length;
    return { kind: "own" as const, followers, sourceName: item.place_name };
  }
  const inheritedUrl = item.location_image_url || item.accommodation_image_url;
  if (!inheritedUrl) return { kind: "default" as const, followers: 0, sourceName: "" };
  const source = items.find((candidate) =>
    candidate.id !== item.id &&
    sameLocation(candidate) &&
    candidate.accommodation_id && candidate.accommodation_image_url === inheritedUrl,
  ) || items.find((candidate) =>
    candidate.id !== item.id &&
    sameLocation(candidate) &&
    candidate.image_url === inheritedUrl,
  );
  return {
    kind: "shared" as const,
    followers: 0,
    sourceName: source?.place_name || "ที่พัก",
  };
}
type Modal =
  | { type: "trip"; trip?: Trip; preset?: TripCreationPreset }
  | {
      type: "place";
      item?: Itinerary;
      defaultDay?: number;
      defaultTime?: string;
    }
  | {
      type: "cost";
      item?: Itinerary;
      costIndex?: number;
      defaultDay?: number;
      returnToExpenseList?: () => void;
    }
  | { type: "collaborators"; trip: Trip }
  | { type: "reviews"; trip: Trip }
  | null;
export type Confirmation = {
  title: string;
  description: string;
  confirmLabel?: string;
  busyLabel?: string;
  onConfirm: () => void | Promise<void>;
};
const DEFAULT_TRIP_COVER = "/travel-postcard-fallback.jpg";
export type TripCreationPreset = {
  coverImageUrls?: string[];
  sourceIdeaId: string;
  destination: string;
  note: string;
  countryCode?: string;
  locationIds?: string[];
  tripDestinations?: TripDestinationOption[];
  coverImageUrl: string;
  outboundDate: string;
  outboundTime: string;
};
const EMPTY_ITINERARIES: Itinerary[] = [];
const coverPlaceholderCache = new Map<string, string>();
function authenticatedCoverLoader({ src, width, quality }: ImageLoaderProps) {
  const separator = src.includes("?") ? "&" : "?";
  return `${src}${separator}w=${width}&q=${quality || 76}`;
}
function TripCoverImage({
  src,
  alt,
  sizes,
  priority = false,
  className = "",
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const privateUpload = src.startsWith("/api/uploads/");
  const cachedPlaceholder = coverPlaceholderCache.get(src);
  const rememberPlaceholder = (image: HTMLImageElement) => {
    if (coverPlaceholderCache.has(src) || !image.naturalWidth) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 32;
      canvas.height = 18;
      canvas
        .getContext("2d")
        ?.drawImage(image, 0, 0, canvas.width, canvas.height);
      const placeholder = canvas.toDataURL("image/jpeg", 0.58);
      if (coverPlaceholderCache.size >= 64) {
        const oldest = coverPlaceholderCache.keys().next().value;
        if (oldest) coverPlaceholderCache.delete(oldest);
      }
      coverPlaceholderCache.set(src, placeholder);
    } catch {
      // A cover can still render normally if a browser blocks canvas access.
    }
  };
  return (
    <Image
      key={src}
      loader={privateUpload ? authenticatedCoverLoader : undefined}
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      quality={76}
      priority={priority}
      loading={!priority && cachedPlaceholder ? "eager" : undefined}
      decoding={cachedPlaceholder ? "sync" : "async"}
      className={className}
      draggable={false}
      style={
        cachedPlaceholder
          ? {
              backgroundImage: `url("${cachedPlaceholder}")`,
              backgroundPosition: "center",
              backgroundSize: "cover",
            }
          : undefined
      }
      onLoad={(event) => rememberPlaceholder(event.currentTarget)}
    />
  );
}
const CURRENCY_OPTIONS = [
  { value: "THB", label: "บาท (THB)" },
  { value: "CNY", label: "หยวน (CNY)" },
  { value: "JPY", label: "เยน (JPY)" },
  { value: "USD", label: "ดอลลาร์สหรัฐ (USD)" },
  { value: "EUR", label: "ยูโร (EUR)" },
  { value: "GBP", label: "ปอนด์อังกฤษ (GBP)" },
  { value: "KRW", label: "วอนเกาหลี (KRW)" },
  { value: "SGD", label: "ดอลลาร์สิงคโปร์ (SGD)" },
  { value: "HKD", label: "ดอลลาร์ฮ่องกง (HKD)" },
  { value: "TWD", label: "ดอลลาร์ไต้หวัน (TWD)" },
  { value: "MYR", label: "ริงกิตมาเลเซีย (MYR)" },
  { value: "VND", label: "ดองเวียดนาม (VND)" },
  { value: "IDR", label: "รูเปียห์อินโดนีเซีย (IDR)" },
  { value: "PHP", label: "เปโซฟิลิปปินส์ (PHP)" },
  { value: "AUD", label: "ดอลลาร์ออสเตรเลีย (AUD)" },
  { value: "NZD", label: "ดอลลาร์นิวซีแลนด์ (NZD)" },
  { value: "CAD", label: "ดอลลาร์แคนาดา (CAD)" },
  { value: "CHF", label: "ฟรังก์สวิส (CHF)" },
  { value: "AED", label: "เดอร์แฮมสหรัฐอาหรับเอมิเรตส์ (AED)" },
  { value: "INR", label: "รูปีอินเดีย (INR)" },
] as const;
let activeLang: Lang = "TH";
const EN_TEXT: Record<string, string> = {
  แผนเที่ยวทุกทริป: "Trip plans",
  อัปเดตหน้ารวมทริปแล้ว: "Trips updated",
  คัดลอกลิงก์แล้ว: "Link copied",
  แชร์: "Share",
  เมนูทริป: "Trip menu",
  เลือกข้อมูลทริป: "Choose trip section",
  เก็บทุกเส้นทาง: "Keep every journey",
  ไว้ในที่เดียว: "in one place",
  "แพลนที่เที่ยว จดโมเมนต์ และคุมงบ":
    "Plan places, save moments, and track spending",
  "ในสมุดเดินทางของ B & N": "in the B & N travel journal",
  เปิดสมุดเดินทาง: "Open travel journal",
  พื้นที่ส่วนตัว: "Private space",
  ยังไม่กำหนดวัน: "Dates not set",
  กำลังเดินทาง: "Ongoing",
  ที่ผ่านมาแล้ว: "Completed",
  ผ่านมาแล้ว: "Completed",
  รีวิวทริป: "Trip reviews",
  รีวิว: "reviews",
  คะแนนเฉลี่ย: "Average rating",
  รีวิวของแต่ละคน: "Reviews from each traveler",
  "ให้คะแนน 1.0–5.0 และบันทึกความรู้สึกหลังจบทริป":
    "Rate 1.0–5.0 and save your thoughts after the trip",
  รีวิวของคุณ: "Your review",
  เขียนรีวิวของคุณ: "Write your review",
  "เล่าความประทับใจ สิ่งที่ชอบ หรือสิ่งที่อยากปรับในทริปหน้า":
    "Share highlights, favorites, or what you would change next time",
  บันทึกรีวิว: "Save review",
  บันทึกรีวิวแล้ว: "Review saved",
  ยังไม่ได้รีวิว: "Not reviewed yet",
  เลือกคะแนน: "Choose rating",
  กำลังโหลดรีวิว: "Loading reviews",
  "โหลดรีวิวไม่สำเร็จ": "Could not load reviews",
  "บันทึกรีวิวไม่สำเร็จ": "Could not save review",
  ข้อมูลเที่ยวบินยังไม่ครบ: "Flight information is incomplete",
  "ข้อมูลเที่ยวบินหรือประกันเดินทางยังไม่ครบ":
    "Flight or travel insurance information is incomplete",
  แก้ไข: "Edit",
  ลบ: "Delete",
  เรื่องราวระหว่างทาง: "Stories along the way",
  ดึงลงเพื่อรีเฟรช: "Pull to refresh",
  ปล่อยเพื่อรีเฟรช: "Release to refresh",
  "กำลังอัปเดต…": "Refreshing…",
  อัปเดตหน้าแรกแล้ว: "Home updated",
  "รีเฟรชไม่สำเร็จ กรุณาลองอีกครั้ง":
    "Refresh failed. Please try again",
  "แพลนทริป หรือกลับมาเปิดดูความทรงจำเดิมได้ทุกเมื่อ":
    "Plan a new trip or revisit routes and memories anytime",
  สร้างทริปใหม่: "Create trip",
  "ทริปที่เล็งไว้": "Trips on the radar",
  เล็งไว้: "Radar",
  ทริปที่กำลังจะมาถึง: "Upcoming trips",
  หน้ากระดาษนี้ยังว่าง: "Nothing here yet",
  "สร้างทริปใหม่ แล้วเริ่มเติมสถานที่ที่อยากไปกัน":
    "Create a trip and start adding places you want to visit",
  ทริปที่ผ่านมาแล้ว: "Past trips",
  ย้อนกลับไปดูเส้นทางและความทรงจำเดิมได้เสมอ:
    "Revisit your routes and memories anytime",
  "เมื่อจบทริปแล้ว เราจะเก็บการเดินทางไว้ตรงนี้ให้อัตโนมัติ":
    "Completed trips will automatically appear here",
  ย้อนกลับ: "Back",
  ไป: "Depart",
  กลับ: "Return",
  ยังไม่ได้กรอกราคา: "No expenses yet",
  กรอกเงิน: "Add expense",
  เช้า: "Morning",
  บ่าย: "Afternoon",
  เย็น: "Evening",
  ค่าใช้จ่าย: "Expenses",
  แพลน: "Plan",
  วันนี้: "Today",
  พรุ่งนี้: "Tomorrow",
  เพิ่มสถานที่: "Add place",
  เพิ่มสถานที่ระหว่างจุด: "Add place between stops",
  เพิ่มสถานที่ถัดไป: "Add next place",
  เพิ่มแผน: "Add plan",
  "เพิ่มสถานที่และเวลา รายการใหม่จะถูกเรียงใน Timeline อัตโนมัติ":
    "Add a place and time. New items are sorted automatically",
  ไม่ระบุเวลา: "No time",
  ยังไม่ได้ระบุสถานที่: "Location not specified",
  ยังไม่ได้ระบุที่อยู่: "Address not specified",
  นำทางจากจุดก่อนหน้า: "Directions from previous stop",
  นำทางจากที่อยู่ปัจจุบัน: "Directions from current location",
  เส้นทางไปจุดถัดไป: "Route to next stop",
  จุดหมายสุดท้ายของวันนี้: "Final destination today",
  เพิ่มวิธีเดินทาง: "Add transport",
  "เพิ่มสถานที่ เวลา และวิธีเดินทางสำหรับวันนี้":
    "Add places, times, and transportation for today",
  งบทั้งทริป: "Trip budget",
  งบประมาณรวม: "Total budget",
  ใช้ไป: "Spent",
  ใช้ไปแล้ว: "Spent",
  เกินงบ: "Over budget",
  คงเหลือ: "Remaining",
  ยังอยู่ในงบประมาณ: "Within budget",
  งบแยกประเภท: "Budget breakdown",
  ภาพรวมค่าใช้จ่าย: "Expense overview",
  ดูรายละเอียด: "View details",
  ย่อ: "Collapse",
  ขยาย: "Expand",
  "อื่น ๆ": "Other",
  สัดส่วนค่าใช้จ่ายตามประเภท: "Expense share by category",
  ค่าใช้จ่ายทริป: "Total expense",
  "ค่า Shopping": "Shopping",
  งบหลัก: "Main budget",
  "งบ Shopping": "Shopping budget",
  แยกตามช่องทางชำระ: "By payment method",
  เจ้าของ: "Owner",
  ยังไม่มีข้อมูลช่องทางชำระ: "No payment data yet",
  รวมค่าใช้จ่าย: "Total expenses",
  กดเพื่อแสดงทั้งหมด: "Tap to show all",
  ยังไม่มีค่าใช้จ่าย: "No expenses yet",
  สรุปค่าใช้จ่ายจากแพลน: "Plan expense summary",
  ยอดรวมแปลงเป็นเงินบาทด้วยเรตของวันที่บันทึก:
    "Totals are converted to THB using the saved date's rate",
  เพิ่มค่าใช้จ่าย: "Add expense",
  กลับด้านบน: "Back to top",
  "ต้องเพิ่ม Timeline ก่อน": "Add a Timeline item first",
  "วันนี้ยังไม่มี Timeline": "No Timeline items today",
  ยังไม่มีราคาที่กรอกในวันนี้: "No expenses recorded today",
  วันนี้ไม่มีค่าใช้จ่ายหมวด: "No expenses in this category today:",
  "ยังไม่มี Timeline ในวันนี้": "No Timeline items today",
  ตั้งค่า: "Settings",
  ค่าของบัญชีและอุปกรณ์นี้: "Account and device preferences",
  ธีมการแสดงผล: "Appearance",
  "สลับ Light / Dark mode": "Switch Light / Dark mode",
  เปลี่ยนธีม: "Change theme",
  "ภาษา · Language": "Language",
  ภาษาอินเทอร์เฟซหลัก: "Primary interface language",
  บัตรและการชำระเงิน: "Cards and payments",
  ยังไม่มีบัตรที่บันทึกไว้: "No saved cards",
  เพิ่มบัตร: "Add card",
  แก้ไขบัตร: "Edit card",
  ชื่อบัตร: "Card name",
  "เช่น KBank Platinum": "e.g. KBank Platinum",
  ประเภทบัตร: "Card network",
  "เลข 4 หลักสุดท้าย": "Last 4 digits",
  "เลข 4 หลักสุดท้ายไม่สามารถแก้ไขได้": "The last 4 digits cannot be changed.",
  บันทึกบัตร: "Save card",
  "กำลังบันทึกบัตร…": "Saving card…",
  เพิ่มบัตรแล้ว: "Card added",
  แก้ไขบัตรแล้ว: "Card updated",
  ลบบัตรแล้ว: "Card deleted",
  ข้อมูลบัตรไม่ถูกต้อง: "Invalid card details",
  "บันทึกเฉพาะชื่อเรียกและเลข 4 หลักท้าย ไม่เก็บเลขบัตรเต็ม":
    "Only the card name and last 4 digits are saved. Full card numbers are never stored.",
  ลบบัตรนี้: "Delete this card",
  บัตรจะถูกนำออกจากตัวเลือกช่องทางชำระ:
    "This card will be removed from payment options",
  จัดลำดับบัตร: "Reorder cards",
  เสร็จแล้ว: "Done",
  ดูทั้งหมด: "View all",
  ซ่อน: "Hide",
  เลื่อนบัตรขึ้น: "Move card up",
  เลื่อนบัตรลง: "Move card down",
  ลากเพื่อจัดลำดับบัตร: "Drag to reorder card",
  พื้นที่ระบบ: "System storage",
  เฉพาะผู้ดูแลระบบ: "Admin only",
  เปิดข้อมูลพื้นที่ระบบ: "Show system storage",
  ซ่อนข้อมูลพื้นที่ระบบ: "Hide system storage",
  "กำลังตรวจสอบพื้นที่…": "Checking storage…",
  ตรวจสอบพื้นที่อีกครั้ง: "Refresh storage usage",
  จาก: "of",
  ไฟล์: "files",
  ข้อมูลโดยประมาณ: "Estimated",
  ไม่พร้อมใช้งาน: "Unavailable",
  อัปเดตล่าสุด: "Last updated",
  ออกจากระบบ: "Sign out",
  ออกจากบัญชีบนอุปกรณ์นี้: "Sign out of the account on this device",
  ยกเลิก: "Cancel",
  "กำลังลบ…": "Deleting…",
  ยืนยันการลบ: "Confirm deletion",
  "ลบ Checklist แล้ว": "Checklist deleted",
  "ลบหมวด Checklist แล้ว": "Checklist category deleted",
  เลือกทั้งหมด: "Select all",
  เปลี่ยนรูปหน้าปก: "Change cover image",
  เพิ่มรูปหน้าปก: "Add cover image",
  "ระบบจะ Crop เป็นภาพแนวนอน 16:9 · JPG, PNG หรือ WebP":
    "The image will be cropped to 16:9 · JPG, PNG, or WebP",
  จัดตำแหน่งรูปหน้าปก: "Position cover image",
  "ภาพที่ได้เป็นสัดส่วน 16:9": "Output ratio is 16:9",
  ซูม: "Zoom",
  "ซ้าย–ขวา": "Left–right",
  "บน–ล่าง": "Up–down",
  ใช้ภาพนี้เป็นหน้าปก: "Use as cover image",
  ครอบรูปหน้าปก: "Crop cover image",
  "ลากด้วยหนึ่งนิ้ว · จีบเข้า–ออกด้วยสองนิ้ว":
    "Drag with one finger · Pinch with two fingers",
  "ลากเพื่อขยับ · จีบเพื่อซูม": "Drag to move · Pinch to zoom",
  ยืนยันและกลับไปบันทึก: "Confirm and return",
  เลือกรูปแล้ว: "Image selected",
  แตะเพื่อเลือกและครอบรูปใหม่: "Tap to choose and crop another image",
  "เลือกภาพ แล้วจัดตำแหน่งในกรอบแนวนอน 16:9":
    "Choose an image, then position it in the 16:9 frame",
  "ลิงก์โฟลเดอร์ Google Photos": "Google Photos folder link",
  "เปิด Google Photos": "Open Google Photos",
  แก้ไขค่าใช้จ่าย: "Edit expense",
  "แก้ไขหรือย้ายรายการไปยัง Timeline อื่นได้":
    "Edit or move this expense to another Timeline item",
  เลือกรายการในแพลนที่ค่าใช้จ่ายนี้เกิดขึ้น:
    "Choose where this expense occurred",
  วันที่: "Date",
  "จุดใน Timeline": "Timeline item",
  "เลือก Timeline": "Choose Timeline",
  รายการ: "Item",
  "เช่น ค่าอาหารเย็น": "e.g. Dinner",
  หมวดหมู่: "Category",
  "หารกับ": "Split with",
  "หารทุกคน": "Everyone",
  "เลือกคนที่หาร": "Choose people",
  "กรุณาเลือกผู้ร่วมทริปอย่างน้อย 1 คน":
    "Choose at least one trip member",
  "สรุปค่าใช้จ่ายแยกตามคน": "Expense split by person",
  "คำนวณจากผู้ที่เลือกหารในแต่ละรายการ":
    "Calculated from the people selected for each expense",
  "รวมที่ต้องรับผิดชอบ": "Total share",
  อาหาร: "Food",
  เดินทาง: "Transport",
  ที่พัก: "Accommodation",
  เที่ยวบิน: "Flights",
  เที่ยวบินและที่พัก: "Flights & stays",
  กิจกรรม: "Activities",
  ของฝาก: "Souvenirs",
  ยอดเงิน: "Amount",
  สกุลเงิน: "Currency",
  "บาท (THB)": "Baht (THB)",
  "หยวน (CNY)": "Yuan (CNY)",
  "เยน (JPY)": "Yen (JPY)",
  "ดอลลาร์ (USD)": "Dollar (USD)",
  "อัตราแลกเปลี่ยนเป็น THB": "Exchange rate to THB",
  "กำลังโหลด…": "Loading…",
  ใช้เรทปัจจุบัน: "Use current rate",
  "กำลังโหลดอัตราแลกเปลี่ยน…": "Loading exchange rate…",
  ช่องทางชำระ: "Payment method",
  เงินสด: "Cash",
  โอนเงิน: "Bank transfer",
  บัตรเครดิต: "Credit card",
  บัตรเดบิต: "Debit card",
  "กำลังบันทึก…": "Saving…",
  บันทึกค่าใช้จ่าย: "Save expense",
  ลบค่าใช้จ่ายนี้: "Delete this expense",
  "ค่าใช้จ่ายนี้จะถูกลบออกจาก Timeline และหน้าสรุป":
    "This expense will be removed from the Timeline and summary",
  แก้ไขทริป: "Edit trip",
  เพิ่มแผนเที่ยว: "Add plan item",
  แก้ไขรายการ: "Edit item",
  ชื่อทริป: "Trip name",
  เมืองหรือประเทศปลายทาง: "City or country",
  วันเดินทางไป: "Departure date",
  เวลาเดินทางไป: "Departure time",
  วันเดินทางกลับ: "Return date",
  เวลาเดินทางกลับ: "Return time",
  "งบหลัก (THB)": "Main budget (THB)",
  "งบ Shopping (THB)": "Shopping budget (THB)",
  วัน: "Day",
  เวลา: "Time",
  เวลาเริ่มรายการ: "Item start time",
  "เปลี่ยนแผนได้ทุกเมื่อ ระบบจะย้ายรายการไปยังวันที่เลือกและเรียงตามเวลาให้อัตโนมัติ":
    "Change plans anytime. Items move to the selected day and sort automatically",
  ชื่อรายการ: "Item name",
  "สถานที่ / ที่อยู่": "Place / address",
  วิธีเดินทางมาที่นี่: "Transport to here",
  เดิน: "Walk",
  รถไฟ: "Train",
  รถยนต์: "Car",
  รถบัส: "Bus",
  แท็กซี่: "Taxi",
  เครื่องบิน: "Plane",
  เรือ: "Boat",
  รายละเอียด: "Details",
  "รายละเอียดร้าน การเดินทาง หรือสิ่งที่ต้องจำ":
    "Venue details, directions, or reminders",
  บันทึก: "Save",
  ลบรายการนี้: "Delete this item",
  "รายการนี้ รวมถึงรายละเอียดและราคาที่บันทึกไว้จะถูกลบออกจาก Timeline":
    "This item, its details, and recorded expenses will be removed from the Timeline",
  สถานที่ที่เคยใช้ในทริปนี้: "Places previously used in this trip",
  เลือกสถานที่: "Choose place",
  "กำลังโหลดข้อมูล…": "Loading…",
  ไม่พบทริปนี้: "Trip not found",
  ทริปอาจถูกลบหรือไม่ได้อยู่ในบัญชีนี้:
    "This trip may have been deleted or is not in this account",
  กลับไปเลือกทริป: "Back to trips",
  เมนูหลัก: "Main menu",
  หน้าแรก: "Home",
  แผนวันที่: "Day",
  เลือกวัน: "Choose day",
  "· กลับ": "· Return",
  รายการค่าใช้จ่าย: "expenses",
  "สถานที่ · เรียงตามเวลาอัตโนมัติ": "places · sorted automatically",
  สถานที่: "places",
  เวลาปัจจุบัน: "Current time",
  เรตล่าสุดสำหรับวันในอนาคต: "latest future-date rate",
  เรตประจำวันที่: "rate for",
  "กำลังบันทึกและอัปโหลด…": "Saving and uploading…",
  เรียงตามเวลาอัตโนมัติ: "sorted automatically",
  "- / ไม่ระบุ": "- / Not specified",
  "Day นี้ยังว่างอยู่": "This day is empty",
  นำทางจาก: "Directions from",
  ไปยัง: "to",
  โหลดข้อมูลทริปไม่สำเร็จ: "Could not load trips",
  เข้าสู่ระบบไม่สำเร็จ: "Sign in failed",
  บันทึกไม่สำเร็จ: "Could not save",
  อัปโหลดรูปไม่สำเร็จ: "Image upload failed",
  "รองรับเฉพาะ JPG, PNG และ WebP": "Only JPG, PNG, and WebP are supported",
  "รูปต้องมีขนาดไม่เกิน 8 MB": "Image must be no larger than 8 MB",
  ไม่สามารถอ่านไฟล์รูปนี้ได้: "Could not read this image",
  "ไม่สามารถ Crop รูปได้": "Could not crop this image",
  โหลดอัตราแลกเปลี่ยนไม่สำเร็จ: "Could not load exchange rate",
  "กรุณาเลือกจุดใน Timeline": "Choose a Timeline item",
  กรุณากรอกยอดเงินให้ถูกต้อง: "Enter a valid amount",
  กรุณากรอกอัตราแลกเปลี่ยนให้ถูกต้อง: "Enter a valid exchange rate",
  บันทึกค่าใช้จ่ายไม่สำเร็จ: "Could not save expense",
  แก้ไขทริปแล้ว: "Trip updated",
  "สร้างทริปแล้ว เลือกสิ่งที่ต้องการจัดการได้เลย":
    "Trip created. Choose what you want to manage",
  "อัปเดตวัน เวลา และรายละเอียดแล้ว": "Day, time, and details updated",
  "เพิ่มแผนเที่ยวและเรียง Timeline แล้ว": "Plan item added and Timeline sorted",
  "ลบรายการออกจาก Timeline แล้ว": "Item removed from Timeline",
  แก้ไขค่าใช้จ่ายแล้ว: "Expense updated",
  "เพิ่มค่าใช้จ่ายใน Timeline แล้ว": "Expense added to Timeline",
  ลบค่าใช้จ่ายแล้ว: "Expense deleted",
  ลบทริปสำเร็จแล้ว: "Trip deleted",
  "แผนเที่ยว ค่าใช้จ่าย และข้อมูลทั้งหมดในทริปนี้จะถูกลบถาวร":
    "Plans, expenses, and all trip data will be permanently deleted",
  ลบทริป: "Delete trip",
  ลบรายการ: "Delete item",
  ค่าตั๋วเครื่องบิน: "Airfare",
};
Object.assign(EN_TEXT, {
  ทริปทั้งหมด: "All trips",
  งบ: "Budget",
  ใช้จริง: "Spent",
  ดูทั้งหมด: "View all",
  ดูทริปทั้งหมด: "View all trips",
  ทริปที่กำลังเดินทาง: "Ongoing trips",
  "ค้นหาทริป เมือง หรือประเทศ": "Search trips, cities, or countries",
  ทั้งหมด: "All",
  ประเภททริป: "Trip type",
  ในประเทศ: "Domestic",
  กำลังจะมาถึง: "Upcoming",
  ที่ผ่านมา: "Past",
  ทุกปี: "All years",
  เรียงล่าสุด: "Latest",
  ใกล้ถึงวันเดินทาง: "Upcoming first",
  ใกล้ที่สุด: "Nearest",
  เก่าสุด: "Oldest",
  เรียงตามชื่อ: "Name",
  โหลดเพิ่มเติม: "Load more",
  "กำลังโหลดทริป…": "Loading trips…",
  ไม่พบทริปที่ตรงกับตัวกรอง: "No trips match these filters",
  ลองเปลี่ยนคำค้นหาหรือตัวกรอง: "Try changing the search or filters",
  สร้างทริป: "Create trip",
  สมุดแพลน: "Plan book",
  "เข้าสู่ระบบด้วย Google Account ของคุณ": "Sign in with your Google Account",
  "ทุกบัญชี Google สามารถเริ่มสร้างทริปได้":
    "Any Google Account can start creating trips",
  "เข้าสู่ระบบด้วย Google": "Sign in with Google",
  "ยังไม่ได้ตั้งค่า Google OAuth": "Google OAuth is not configured yet",
  "เข้าสู่ระบบด้วย Google ไม่สำเร็จ": "Google sign-in failed",
  ผู้ร่วมทริป: "Collaborators",
  สมาชิกไม่มีอีเมล: "Member without email",
  "สมาชิกไม่มีอีเมล · รวมในค่าใช้จ่ายสมาชิก": "Member without email · included in member expenses",
  "ยอดเทียบงบนับสมาชิกบัญชีและสมาชิกไม่มีอีเมล ไม่รวมผู้ร่วมทริปแบบเพิ่มชื่อ":
    "Budget usage includes account members and members without email, but excludes named guests.",
  "เพิ่มด้วย Gmail ผู้ร่วมทริปเพิ่มและแก้ไขได้ แต่ลบไม่ได้":
    "Invite by Gmail. Collaborators can add and edit, but cannot delete.",
  "กำหนด View สำหรับเพิ่มและแก้ไข หรือ Admin สำหรับลบข้อมูลได้ด้วย":
    "Use View for adding and editing, or Admin to allow deleting content too.",
  "เปลี่ยนสิทธิ์เป็น Admin แล้ว": "Permission changed to Admin",
  "เปลี่ยนสิทธิ์เป็น View แล้ว": "Permission changed to View",
  "เปลี่ยนสิทธิ์ไม่สำเร็จ": "Could not change permission",
  อีเมลผู้ร่วมทริป: "Collaborator email",
  "กำลังเพิ่ม…": "Adding…",
  เพิ่มผู้ร่วมทริป: "Add collaborator",
  เข้าร่วมแล้ว: "Joined",
  รอเข้าสู่ระบบ: "Waiting for sign-in",
  รอการตอบรับ: "Awaiting response",
  นำผู้ร่วมทริปออก: "Remove collaborator",
  ยังไม่มีผู้ร่วมทริป: "No collaborators yet",
  โหลดผู้ร่วมทริปไม่สำเร็จ: "Could not load collaborators",
  เพิ่มผู้ร่วมทริปไม่สำเร็จ: "Could not add collaborator",
  เลือกจากคนที่เพิ่มล่าสุด: "Choose a recent collaborator",
  ลบผู้ร่วมทริป: "Remove collaborator",
  ผู้ร่วมทริปคนนี้จะไม่สามารถเข้าถึงหรือแก้ไขทริปนี้ได้อีก:
    "This collaborator will no longer be able to access or edit this trip.",
  ลบผู้ร่วมทริปสำเร็จแล้ว: "Collaborator removed",
  คำเชิญเข้าร่วมทริป: "Trip invitations",
  เชิญคุณเข้าร่วมทริป: "invited you to join",
  ยอมรับ: "Accept",
  "กำลังยอมรับ…": "Accepting…",
  ปฏิเสธ: "Decline",
  "ปฏิเสธคำเชิญนี้?": "Decline this invitation?",
  "คำเชิญนี้จะถูกลบออก และทริปจะไม่ถูกเพิ่มในรายการของคุณ":
    "This invitation will be removed and the trip will not be added to your list.",
  "กำลังปฏิเสธ…": "Declining…",
  ตอบรับคำเชิญแล้ว: "Invitation accepted",
  ปฏิเสธคำเชิญแล้ว: "Invitation declined",
  ออกจากทริป: "Leave trip",
  ออกจากทริปนี้: "Leave this trip",
  "เมื่อออกแล้ว ทริปนี้จะหายจากรายการของคุณและจะไม่สามารถเปิดหรือแก้ไขได้อีก":
    "After leaving, this trip will disappear from your list and you will no longer be able to open or edit it.",
  "กำลังออกจากทริป…": "Leaving trip…",
  ออกจากทริปสำเร็จแล้ว: "You left the trip",
  ใช้ร่วมกันในทริป: "Shared cash for this trip",
  ยินดีต้อนรับกลับมา: "Welcome back",
  สถิติ: "Insights",
  สถิติการเดินทาง: "Travel insights",
  ประเทศที่ประทับใจ: "Favorite countries",
  ดูทริปทั้งหมดใน: "View all trips in",
  กรองสถิติการเดินทาง: "Filter travel insights",
  ภายในประเทศ: "Domestic",
  ต่างประเทศ: "International",
  "ภาพรวมจากทริปที่ผ่านมาแล้วเท่านั้น":
    "An overview of completed trips only",
  ทริปที่ผ่านมา: "Past trips",
  ประเทศที่เคยไป: "Countries visited",
  จังหวัดที่เคยไป: "Destinations visited",
  จังหวัดและจำนวนทริป: "Destinations and trip counts",
  เรียงจากจุดหมายที่ไปบ่อยที่สุด: "Sorted by most visited destination",
  ค่าใช้จ่ายเฉลี่ยต่อทริป: "Average spend per trip",
  ค่าใช้จ่ายทั้งหมด: "Total expenses",
  "ไม่รวมค่า Shopping": "Excluding shopping",
  ค่าใช้จ่ายทริปเฉลี่ย: "Average trip expenses",
  "ค่า Shopping เฉลี่ย": "Average shopping spend",
  ทริปในแต่ละปี: "Trips by year",
  "จำนวนทริปและค่าใช้จ่ายรวมในปีนั้น":
    "Trip count and total expenses for each year",
  ประเทศและจำนวนครั้งที่ไป: "Countries and visit count",
  "เรียงจากประเทศที่ไปบ่อยที่สุด": "Sorted by most visited",
  "ยังไม่มีทริปที่ผ่านมาให้สรุป": "No completed trips to summarize yet",
  "เมื่อทริปจบแล้ว สถิติจะปรากฏที่หน้านี้โดยอัตโนมัติ":
    "Completed trips will automatically appear here",
  เมือง: "City",
  ประเทศ: "Country",
  ค้นหาประเทศ: "Search countries",
  "ไม่พบประเทศในรายการ": "No countries found",
  "พิมพ์ชื่อประเทศเพื่อค้นหา แล้วเลือกจากรายการ":
    "Type a country name, then choose from the list",
  "เลือกประเทศก่อน แล้วจึงค้นหาเมืองด้านล่าง":
    "Choose a country, then search for a city below",
  เวลาอัตโนมัติ: "Automatic timezone",
  เรื่องราวการเดินทางของคุณ: "Your travel story",
  เรื่องราวการเดินทาง: "Travel stories",
  "ทุกประเทศ ทุกทริป และทุกความทรงจำในภาพเดียว":
    "Every country, trip, and memory in one view",
  ครั้ง: "visits",
  แก้ไขชื่อที่แสดง: "Edit display name",
  บันทึกชื่อแล้ว: "Name saved",
  "กรุณากรอกชื่ออย่างน้อย 2 ตัวอักษร": "Enter at least 2 characters",
});
Object.assign(EN_TEXT, {
  ทดลองใช้ก่อน: "Try the demo",
  กำลังทดลองใช้งาน: "Demo mode",
  "ดูข้อมูลได้เต็มที่ · การเพิ่ม แก้ไข และลบ ต้องเข้าสู่ระบบ":
    "Explore everything · Sign in to add, edit, or delete",
  เข้าสู่ระบบ: "Sign in",
  "เข้าสู่ระบบเพื่อเพิ่ม แก้ไข หรือลบข้อมูล":
    "Sign in to add, edit, or delete data",
});
Object.assign(EN_TEXT, {
  "ดอลลาร์สหรัฐ (USD)": "US Dollar (USD)",
  "ยูโร (EUR)": "Euro (EUR)",
  "ปอนด์อังกฤษ (GBP)": "British Pound (GBP)",
  "วอนเกาหลี (KRW)": "Korean Won (KRW)",
  "ดอลลาร์สิงคโปร์ (SGD)": "Singapore Dollar (SGD)",
  "ดอลลาร์ฮ่องกง (HKD)": "Hong Kong Dollar (HKD)",
  "ดอลลาร์ไต้หวัน (TWD)": "New Taiwan Dollar (TWD)",
  "ริงกิตมาเลเซีย (MYR)": "Malaysian Ringgit (MYR)",
  "ดองเวียดนาม (VND)": "Vietnamese Dong (VND)",
  "รูเปียห์อินโดนีเซีย (IDR)": "Indonesian Rupiah (IDR)",
  "เปโซฟิลิปปินส์ (PHP)": "Philippine Peso (PHP)",
  "ดอลลาร์ออสเตรเลีย (AUD)": "Australian Dollar (AUD)",
  "ดอลลาร์นิวซีแลนด์ (NZD)": "New Zealand Dollar (NZD)",
  "ดอลลาร์แคนาดา (CAD)": "Canadian Dollar (CAD)",
  "ฟรังก์สวิส (CHF)": "Swiss Franc (CHF)",
  "เดอร์แฮมสหรัฐอาหรับเอมิเรตส์ (AED)": "UAE Dirham (AED)",
  "รูปีอินเดีย (INR)": "Indian Rupee (INR)",
});
Object.assign(EN_TEXT, {
  "วันและเวลานี้มีแผนอยู่แล้ว กรุณาเลือกเวลาอื่น":
    "A plan already exists at this date and time. Choose another time.",
});
Object.assign(EN_TEXT, {
  เตรียมทริป: "Trip prep",
  Checklist: "Checklist",
  เอกสาร: "Documents",
  "เอกสารของทริป": "Trip documents",
  "เตรียมสิ่งที่ต้องทำและของที่ต้องใช้ให้พร้อมก่อนเดินทาง":
    "Prepare every task and essential before departure",
  "รวมเอกสารสำคัญของทริปไว้ในที่เดียว":
    "Keep all important trip documents in one place",
  ประวัติ: "History",
  เขตเวลาของทริป: "Trip timezone",
  "ใช้คำนวณวันปัจจุบัน เวลา Timeline และสถานะทริป":
    "Used for the current day, Timeline time, and trip status",
  เพิ่มรายการก่อนเดินทาง: "Add a pre-trip task",
  ยังไม่มอบหมาย: "Unassigned",
  เพิ่ม: "Add",
  "ยังไม่มี Checklist": "No checklist items yet",
  "ชื่อเอกสาร เช่น ใบจองโรงแรม": "Document name, e.g. hotel booking",
  อัปโหลด: "Upload",
  "PDF หรือรูปภาพ · เลือกเก็บออฟไลน์ภายหลังได้":
    "PDF or image · optionally save offline later",
  ลบออกจากออฟไลน์: "Remove offline copy",
  เก็บไว้ออฟไลน์: "Save offline",
  ยังไม่มีเอกสาร: "No documents yet",
  สมาชิกทริป: "Trip member",
  ย้อนคืนแล้ว: "Undone",
  ยังไม่มีประวัติการแก้ไข: "No activity yet",
  รีเฟรช: "Refresh",
  "อัปเดตสถิติล่าสุดแล้ว": "Statistics updated",
  Undo: "Undo",
  ดาวน์โหลดเอกสารไม่สำเร็จ: "Could not download document",
  "ดาวน์โหลดเอกสารออฟไลน์สำเร็จแล้ว": "Document saved for offline access",
  "ดาวน์โหลดแผนทริป?": "Download trip plan?",
  "ยืนยันเพื่อเริ่มดาวน์โหลดแผนทริปลงอุปกรณ์นี้": "Confirm to download the trip plan to this device",
  "ยืนยันดาวน์โหลด": "Confirm download",
  เฉพาะเจ้าของทริปที่ย้อนคืนประวัติได้: "Only the trip owner can undo changes",
  รายการนี้ไม่สามารถย้อนคืนได้: "This change cannot be undone",
});
Object.assign(EN_TEXT, {
  "Master Checklist": "Master Checklist",
  จัดหมวดหมู่และรายการสำหรับใช้ซ้ำในทุกทริป:
    "Organize reusable packing lists for every trip",
  "เลือกจาก Master": "Choose from Master",
  "ค้นหา Checklist": "Search checklist",
  "ไม่พบ Checklist ที่ค้นหา": "No matching checklist",
  "จัดการ Master": "Manage Master",
  "พิมพ์ Checklist เอง (จะบันทึกเข้า Master ด้วย)":
    "Type a checklist item (also saved to Master)",
  เลือกหมวดหมู่: "Choose category",
  "เพิ่ม Checklist": "Add checklist item",
  เพิ่มโดย: "Added by",
  นำเข้ารายการไม่สำเร็จ: "Could not import items",
  พื้นที่เอกสาร: "Document storage",
  "อัปโหลด PDF หรือรูปภาพได้ทุกขนาด · เลือกเก็บออฟไลน์ภายหลังได้":
    "Upload PDFs or images of any size · optionally save offline",
  "รูปจะถูกลดขนาดอัตโนมัติก่อนอัปโหลด · PDF หรือรูปภาพได้ทุกขนาด · เลือกเก็บออฟไลน์ภายหลังได้":
    "Images are optimized before upload · PDFs or images of any size · optionally save offline",
  "พื้นที่ใกล้เต็มมาก กรุณาลบไฟล์ที่ไม่ใช้":
    "Storage is almost full. Remove unused files.",
  "พื้นที่เหลือน้อย กรุณาตรวจสอบไฟล์":
    "Storage is running low. Review your files.",
  "เริ่มใช้พื้นที่เกิน 70% แล้ว": "Storage usage is above 70%",
  "กำลังอัปโหลด…": "Uploading…",
  เพิ่มไฟล์: "Add file",
  "ค้นหาเอกสารหรือชื่อไฟล์": "Search documents or filenames",
  "ไม่พบเอกสารที่ค้นหา": "No matching documents",
  "อัปโหลดไฟล์แล้ว": "File uploaded",
  "ลบไฟล์แล้ว": "File deleted",
  "เก็บเอกสารสำคัญไว้ดูระหว่างทริป":
    "Keep important documents available during the trip",
  "เลือกรูปหรือไฟล์": "Choose image or file",
  "รองรับ JPG, PNG, WebP และ PDF": "Supports JPG, PNG, WebP, and PDF",
  ชื่อไฟล์: "File name",
  "เช่น ใบจองโรงแรม": "e.g. Hotel booking",
  อัปโหลดไฟล์: "Upload file",
  ดูไฟล์: "View file",
  แก้ไขไฟล์: "Edit file",
  "แก้ชื่อหรือเลือกไฟล์ใหม่เพื่อแทนไฟล์เดิม":
    "Rename or choose a new file to replace the current one",
  เลือกไฟล์ใหม่: "Choose new file",
  เลือกไฟล์ใหม่แล้ว: "New file selected",
  ไฟล์ปัจจุบัน: "Current file",
  "ไม่เลือกไฟล์ใหม่ ระบบจะแก้เฉพาะชื่อ · PDF หรือรูปภาพได้ทุกขนาด":
    "Without a new file, only the name changes · PDFs or images of any size",
  "รูปจะถูกลดขนาดอัตโนมัติก่อนอัปโหลด · PDF หรือรูปภาพได้ทุกขนาด":
    "Images are optimized before upload · PDFs or images of any size",
  "รูปต้นฉบับต้องมีขนาดไม่เกิน 20 MB":
    "The source image must be 20 MB or smaller",
  "ไม่สามารถเตรียมรูปนี้ได้ กรุณาเลือกรูปอื่น":
    "Could not prepare this image. Please choose another image",
  ลบไฟล์นี้: "Delete this file",
  แก้ไขไฟล์แล้ว: "File updated",
  แก้ไขเอกสารไม่สำเร็จ: "Could not update document",
});
Object.assign(EN_TEXT, {
  เอกสารออฟไลน์: "Offline documents",
  "ลบเอกสารที่ดาวน์โหลดไว้จากทุกทริปบนอุปกรณ์นี้":
    "Remove documents downloaded from every trip on this device",
  เคลียร์ทั้งหมด: "Clear all",
  "เคลียร์เอกสารออฟไลน์ทั้งหมด?": "Clear all offline documents?",
  "เอกสารที่ดาวน์โหลดไว้จากทุกทริปจะถูกลบออกจากอุปกรณ์นี้ แต่ไฟล์ต้นฉบับบนระบบจะไม่ถูกลบ":
    "Downloaded documents from every trip will be removed from this device. Original files will remain online.",
  "กำลังเคลียร์…": "Clearing…",
  "เคลียร์เอกสารออฟไลน์ทั้งหมดแล้ว": "All offline documents cleared",
});
Object.assign(EN_TEXT, {
  "ชื่อ Checklist": "Checklist item",
  หมวดหมู่: "Category",
  มอบหมายให้: "Assign to",
  "บันทึก Checklist": "Save checklist",
  "ลบ Checklist นี้": "Delete this checklist item",
  "แก้ไขชื่อ หมวดหมู่ และผู้รับผิดชอบ":
    "Edit the name, category, and assignee",
  "แก้ไข Checklist แล้ว": "Checklist updated",
  ผู้รับผิดชอบในหมวดนี้: "Assignees in this category",
  "รายการที่เพิ่มเองจะบันทึกเข้า Master ของคุณด้วย":
    "Items you add are also saved to your Master list",
});
Object.assign(EN_TEXT, {
  เลือกรายการที่ต้องการเพิ่มเข้าทริปนี้: "Choose items to add to this trip",
  "เพิ่มรายการจาก Master ครบแล้ว": "All Master items have been added",
  เลือกผู้รับผิดชอบ: "Choose assignee",
  เลือกผู้รับผิดชอบทั้งหมวด: "Choose assignee for this group",
  มอบหมายทั้งหมวด: "Assign entire group",
  ลบทั้งหมวด: "Delete entire group",
  มอบหมายทั้งหมวดแล้ว: "Entire group assigned",
  ยกเลิกผู้รับผิดชอบทั้งหมวดแล้ว: "Group assignment removed",
  นำผู้รับผิดชอบออกจากรายการนี้: "Remove the assignee from this item",
  เจ้าของทริป: "Trip owner",
  "แก้ไข Checklist": "Edit checklist",
  "ชื่อใหม่จะอัปเดตใน Master ของคุณด้วย":
    "The new name will also update your Master list",
});
Object.assign(EN_TEXT, {
  ค้นหาสถานที่หรือรายการ: "Search places or items",
  ล้างการค้นหา: "Clear search",
  ไม่พบสถานที่หรือรายการในทริปนี้: "No matching places or items in this trip",
  ความทรงจำของเรา: "Our memories",
  วันแห่งการเดินทาง: "Travel days",
  "ออกไปเก็บความทรงจำดีๆ ด้วยกันอีกนะ": "Let's make more good memories together",
  เปิดเข็มกลัดท่องเที่ยว: "Open travel badges",
  สะสมแล้ว: "Collected",
  "ออกเดินทางต่อไป เก็บให้ครบทุกที่เลย!": "Keep traveling and collect them all!",
});
function translateUiText(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return value;
  let translated = EN_TEXT[trimmed];
  if (trimmed === "วัน" && /^\s/.test(value)) translated = "days";
  if (trimmed === "รายการ" && /^\s/.test(value)) translated = "items";
  if (!translated && /^\d+ ทริป$/.test(trimmed))
    translated = `${trimmed.split(" ")[0]} trips`;
  if (!translated) {
    const patterns: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
      [/^กำลังจะมาถึงในอีก (\d+) วัน$/, (m) => `Upcoming in ${m[1]} days`],
      [/^อีก (\d+) วัน$/, (m) => `In ${m[1]} days`],
      [/^(\d+) วัน$/, (m) => `${m[1]} days`],
      [/^(\d+) ทริปที่รอเราอยู่$/, (m) => `${m[1]} upcoming trips`],
      [/^แผนวันที่ (\d+)(.*)$/, (m) => `Day ${m[1]} plan${m[2]}`],
      [/^Day (\d+) ยังว่างอยู่$/, (m) => `Day ${m[1]} is empty`],
      [
        /^(\d+) สถานที่ · เรียงตามเวลาอัตโนมัติ$/,
        (m) => `${m[1]} places · sorted automatically`,
      ],
      [/^(\d+) สถานที่$/, (m) => `${m[1]} places`],
      [/^(\d+) รายการค่าใช้จ่าย$/, (m) => `${m[1]} expenses`],
      [/^(\d+) รายการ$/, (m) => `${m[1]} items`],
      [
        /^เวลาปัจจุบัน (.+?) · (.*)$/,
        (m) => `Current time ${m[1]} · ${translateUiText(m[2])}`,
      ],
      [
        /^ไป (.+?) · กลับ (.+?) · (\d+) วัน$/,
        (m) => `Depart ${m[1]} · Return ${m[2]} · ${m[3]} days`,
      ],
      [
        /^ใช้ไป (.+) บาท จากงบ (.+) บาท$/,
        (m) => `Spent ${m[1]} baht from a ${m[2]} baht budget`,
      ],
      [/^เพิ่มรายการวันที่ (\d+)$/, (m) => `Add item to day ${m[1]}`],
      [/^เพิ่มค่าใช้จ่าย Day (\d+)$/, (m) => `Add expense to Day ${m[1]}`],
      [
        /^Day (\d+) ยังไม่มี Timeline$/,
        (m) => `Day ${m[1]} has no Timeline items`,
      ],
      [/^เพิ่ม Checklist “(.+)”$/, (m) => `Added checklist “${m[1]}”`],
      [/^แก้ไข Checklist “(.+)”$/, (m) => `Updated checklist “${m[1]}”`],
      [/^ลบ Checklist “(.+)”$/, (m) => `Deleted checklist “${m[1]}”`],
      [/^เพิ่มเอกสาร “(.+)”$/, (m) => `Added document “${m[1]}”`],
      [/^ลบเอกสาร “(.+)”$/, (m) => `Deleted document “${m[1]}”`],
      [/^เพิ่มแผน “(.+)”$/, (m) => `Added plan “${m[1]}”`],
      [/^แก้ไขแผน “(.+)”$/, (m) => `Updated plan “${m[1]}”`],
      [/^ลบแผน “(.+)”$/, (m) => `Deleted plan “${m[1]}”`],
      [/^ลบทริป “(.+)”\?$/, (m) => `Delete trip “${m[1]}”?`],
      [
        /^ลบ “(.+)” ออกจาก Checklist\?$/,
        (m) => `Remove “${m[1]}” from the checklist?`,
      ],
      [
        /^ลบหมวด “(.+)” และ (\d+) รายการที่คุณเพิ่มออกจากทริปนี้\?$/,
        (m) =>
          `Remove category “${m[1]}” and your ${m[2]} items from this trip?`,
      ],
      [/^ลบผู้ร่วมทริป “(.+)”\?$/, (m) => `Remove collaborator “${m[1]}”?`],
      [/^ออกจากทริป “(.+)”\?$/, (m) => `Leave trip “${m[1]}”?`],
      [/^ปฏิเสธคำเชิญ “(.+)”\?$/, (m) => `Decline invitation “${m[1]}”?`],
      [/^ลบ “(.+)”\?$/, (m) => `Delete “${m[1]}”?`],
    ];
    for (const [pattern, replacer] of patterns) {
      const match = trimmed.match(pattern);
      if (match) {
        translated = replacer(match);
        break;
      }
    }
  }
  return translated ? value.replace(trimmed, translated) : value;
}
const LanguageContext = createContext<Lang>("TH");
function useT() {
  const lang = useContext(LanguageContext);
  return (value: string) => (lang === "EN" ? translateUiText(value) : value);
}
let tripListCache: Trip[] | null = null;
type DashboardSnapshot = {
  trips: Trip[];
  favoriteTrips: Trip[];
  favoriteAccommodations: FavoriteAccommodation[];
  tripIdeas: TripIdea[];
  counts: DashboardCounts;
  countryHighlights: CountryHighlight[];
};
let dashboardSnapshotCache: DashboardSnapshot | null = null;
function forgetTripFromDashboardCache(tripId: string) {
  tripListCache = tripListCache?.filter((trip) => trip.id !== tripId) || null;
  if (dashboardSnapshotCache) {
    const trips = dashboardSnapshotCache.trips.filter((trip) => trip.id !== tripId);
    dashboardSnapshotCache = {
      ...dashboardSnapshotCache,
      trips,
      favoriteTrips: dashboardSnapshotCache.favoriteTrips.filter((trip) => trip.id !== tripId),
      favoriteAccommodations: dashboardSnapshotCache.favoriteAccommodations.filter((hotel) => hotel.trip_id !== tripId),
      counts: {
        ...dashboardSnapshotCache.counts,
        total: trips.length,
      },
    };
  }
  tripReviewSummaryCache.delete(tripId);
}
let tripInvitationsCache: TripInvitation[] | null = null;
let nearbyFlightsCache: {
  flights: NearbyFlight[];
  syncConfigured: boolean;
} | null = null;
function cacheNearbyFlights(
  flights: NearbyFlight[],
  syncConfigured: boolean,
) {
  nearbyFlightsCache = { flights, syncConfigured };
}
const NAVIGATION_TOAST_KEY = "bn-trip-navigation-toast";
const tripReviewSummaryCache = new Map<
  string,
  { average: number; count: number }
>();

function applyCachedTripReviewSummary(trip: Trip): Trip {
  const summary = tripReviewSummaryCache.get(trip.id);
  return summary
    ? {
        ...trip,
        review_average: summary.average,
        review_count: summary.count,
      }
    : trip;
}

function applyCachedTripReviewSummaries(trips: Trip[]): Trip[] {
  if (!tripReviewSummaryCache.size) return trips;
  return trips.map(applyCachedTripReviewSummary);
}

async function fetchFreshDashboardSnapshot(): Promise<DashboardSnapshot> {
  const response = await fetch("/api/trips?mode=dashboard", {
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Refresh failed");
  const trips: Trip[] = [
    ...(data.ongoing || []),
    ...(data.upcoming || []),
    ...(data.past || []),
  ];
  const snapshot: DashboardSnapshot = {
    trips,
    favoriteTrips: data.favoriteTrips || [],
    favoriteAccommodations: data.favoriteAccommodations || [],
    tripIdeas: data.tripIdeas || [],
    counts: data.counts || {
      total: trips.length,
      ongoing: 0,
      upcoming: 0,
      past: 0,
    },
    countryHighlights: data.countryHighlights || [],
  };
  return snapshot;
}
const itineraryCache = new Map<string, Itinerary[]>();
const COUNTRY_FLAG_ASSET_CODES = new Set(TRIP_COUNTRIES.map(country => country.code));

export function CountryFlagImage({
  code,
  label,
  className = "",
}: {
  code: string;
  label: string;
  className?: string;
}) {
  const normalizedCode = code.toUpperCase();
  if (!COUNTRY_FLAG_ASSET_CODES.has(normalizedCode)) {
    return (
      <span
        className={`country-flag-image country-flag-emoji ${className}`.trim()}
        role="img"
        aria-label={label || countryByCode(normalizedCode)?.nameTh || normalizedCode}
      >
        {countryByCode(normalizedCode)?.flag || "🌍"}
      </span>
    );
  }
  return (
    <Image
      className={`country-flag-image ${className}`.trim()}
      src={`/flags/${normalizedCode.toLowerCase()}.svg`}
      alt={label}
      width={64}
      height={64}
      loading="eager"
      decoding="sync"
      unoptimized
      draggable={false}
    />
  );
}

export function CountryPicker({
  value,
  onChange,
  note,
  name = "countryCode",
}: {
  value: string;
  onChange: (countryCode: string) => void;
  note?: ReactNode;
  name?: string;
}) {
  const t = useT();
  const lang = useContext(LanguageContext);
  const listboxId = useId();
  const selected = countryByCode(value) || TRIP_COUNTRIES[0];
  const selectedLabel = lang === "EN" ? selected.nameEn : selected.nameTh;
  const [query, setQuery] = useState(selectedLabel);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedCodeRef = useRef(selected.code);
  const blurTimerRef = useRef<number | null>(null);
  useEffect(() => {
    selectedCodeRef.current = selected.code;
  }, [selected.code]);
  useEffect(
    () => () => {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
      }
    },
    [],
  );
  const options = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = TRIP_COUNTRIES.filter((country) => {
      if (!normalized) return true;
      return [country.code, country.nameTh, country.nameEn, ...(country.aliases || [])]
        .some((term) => term.toLowerCase().includes(normalized));
    });
    return filtered
      .sort((a, b) => Number(b.code === selected.code) - Number(a.code === selected.code))
      .slice(0, 20);
  }, [query, selected.code]);

  function selectCountry(code: string) {
    const country = countryByCode(code);
    if (!country) return;
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    selectedCodeRef.current = country.code;
    onChange(country.code);
    setQuery(lang === "EN" ? country.nameEn : country.nameTh);
    setActiveIndex(0);
    setOpen(false);
  }

  return (
    <div className="field country-select-field country-picker">
      <label>{t("ประเทศ")}</label>
      <input type="hidden" name={name} value={selected.code} />
      <div className="country-picker-control">
        <CountryFlagImage code={selected.code} label="" className="country-picker-flag" />
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          placeholder={t("ค้นหาประเทศ")}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          onFocus={(event) => {
            if (blurTimerRef.current !== null) {
              window.clearTimeout(blurTimerRef.current);
              blurTimerRef.current = null;
            }
            setOpen(true);
            setActiveIndex(0);
            if (query === selectedLabel) {
              setQuery("");
              window.setTimeout(() => event.currentTarget.select(), 0);
            }
          }}
          onBlur={() => {
            blurTimerRef.current = window.setTimeout(() => {
              const latestCountry =
                countryByCode(selectedCodeRef.current) || TRIP_COUNTRIES[0];
              setOpen(false);
              setQuery(
                lang === "EN" ? latestCountry.nameEn : latestCountry.nameTh,
              );
              setActiveIndex(0);
              blurTimerRef.current = null;
            }, 120);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              if (options.length) {
                setActiveIndex((current) => Math.min(current + 1, options.length - 1));
              }
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((current) => Math.max(current - 1, 0));
            } else if (event.key === "Enter" && open && options[activeIndex]) {
              event.preventDefault();
              selectCountry(options[activeIndex].code);
            } else if (event.key === "Escape") {
              setOpen(false);
              setQuery(selectedLabel);
              event.currentTarget.blur();
            }
          }}
        />
        <ChevronDown size={15} aria-hidden="true" />
      </div>
      {open && (
        <div id={listboxId} className="trip-destination-options country-picker-options" role="listbox">
          {options.length ? options.map((country, index) => (
            <button
              type="button"
              role="option"
              aria-selected={country.code === selected.code}
              className={index === activeIndex ? "is-active" : ""}
              key={country.code}
              onPointerDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectCountry(country.code)}
            >
              <CountryFlagImage code={country.code} label="" />
              <span>
                <strong>{lang === "EN" ? country.nameEn : country.nameTh}</strong>
                <small>{lang === "EN" ? country.nameTh : country.nameEn} · {country.code}</small>
              </span>
              {country.code === selected.code ? <CheckCircle2 size={15} /> : null}
            </button>
          )) : <p>{t("ไม่พบประเทศในรายการ")}</p>}
        </div>
      )}
      <small>{note || t("พิมพ์ชื่อประเทศเพื่อค้นหา แล้วเลือกจากรายการ")}</small>
    </div>
  );
}

export function TripDestinationLines({ trip }: { trip: Parameters<typeof tripDestinationRows>[0] }) {
  return <span className="trip-country-lines">{tripDestinationRows(trip).map(row => <span className="trip-country-line" key={row.code}><span className="trip-country-flag"><CountryFlagImage code={row.code} label={countryByCode(row.code)?.nameTh || row.code}/></span><span className="trip-country-line-label">{row.label}</span></span>)}</span>;
}

function Brand() {
  return (
    <Link className="brand" href="/" aria-label="RouteRao · หน้าแรก">
      <Image
        src="/routerao-logo-transparent-512.png"
        alt="RouteRao"
        width={48}
        height={48}
        priority
        unoptimized
      />
      <div>
        RouteRao<small>travel smarter together</small>
      </div>
    </Link>
  );
}

function AccountAvatar({
  profile,
  size = "medium",
}: {
  profile: AccountProfile | null;
  size?: "small" | "medium" | "large";
}) {
  const label = (profile?.display_name || profile?.email || "RouteRao").trim();
  const initial = label.charAt(0).toUpperCase();
  return (
    <span
      className={`account-avatar account-avatar-${size}`}
      aria-label={label}
    >
      <span
        className="account-avatar-image"
        style={
          profile?.avatar_url
            ? { backgroundImage: `url("${profile.avatar_url}")` }
            : undefined
        }
      >
        {!profile?.avatar_url && initial}
      </span>
    </span>
  );
}

function SharedTripAvatars({
  members: accountMembers = [],
  companions = [],
  variant = "card",
  limit = 3,
  onClick,
  actionLabel,
}: {
  members?: TripMember[];
  companions?: ExpenseGuest[];
  variant?: "card" | "compact" | "header";
  limit?: number;
  onClick?: () => void;
  actionLabel?: string;
}) {
  const t = useT();
  const members: TripMember[] = [...accountMembers, ...companions.map(person => ({ id: `guest:${person.id}`, display_name: person.name, email: null, avatar_url: null, role: "collaborator" as const }))];
  if (!members.length) return null;
  const { visible, hidden } = tripAvatarOrder(members, limit);
  const avatar = (member: TripMember) => {
    const label = (member.display_name || member.email || "?").trim();
    return (
      <span
        key={member.id}
        data-person-kind={member.role === "owner" ? "owner" : member.id.startsWith("guest:") ? "guest" : "email"}
        className={`shared-trip-avatar ${member.role === "owner" ? "shared-trip-avatar-owner" : "shared-trip-avatar-collaborator"}`}
        title={label}
        style={
          member.avatar_url
            ? { backgroundImage: `url("${member.avatar_url}")` }
            : undefined
        }
      >
        {!member.avatar_url && (member.id.startsWith("guest:") ? <UserRound size={18}/> : label.charAt(0).toUpperCase())}
      </span>
    );
  };
  const content = (
    <>
      {hidden > 0 && (
        <span className="shared-trip-avatar shared-trip-more">+{hidden}</span>
      )}
      {visible.map(avatar)}
    </>
  );
  const label =
    actionLabel ||
    (members.length > 1
      ? t(`แชร์ทริปกับ ${members.length - 1} คน`)
      : t("เจ้าของทริป"));
  if (onClick) {
    return (
      <button
        type="button"
        className={`shared-trip-avatars shared-trip-avatars-${variant} is-interactive`}
        onClick={onClick}
        aria-label={label}
        title={label}
      >
        {content}
      </button>
    );
  }
  return (
    <div
      className={`shared-trip-avatars shared-trip-avatars-${variant}`}
      aria-label={label}
    >
      {content}
    </div>
  );
}

function TripRatingBadge({
  trip,
  variant = "cover",
  showEmpty = false,
  onClick,
}: {
  trip: Trip;
  variant?: "cover" | "compact" | "header" | "inline";
  showEmpty?: boolean;
  onClick?: () => void;
}) {
  const t = useT();
  const average = Number(trip.review_average || 0);
  const count = Number(trip.review_count || 0);
  if ((!count || average <= 0) && !showEmpty) return null;
  const score = count && average > 0 ? average.toFixed(1) : "-";
  const label = `${t("รีวิวทริป")} ${score} (${count})`;
  const content = (
    <>
      <Star size={13} fill="currentColor" />
      <b>{score}</b>
      {variant !== "inline" && <small>({count})</small>}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        className={`trip-rating-badge trip-rating-badge-${variant} is-interactive`}
        onClick={onClick}
        aria-label={label}
        title={label}
      >
        {content}
      </button>
    );
  }
  return (
    <span
      className={`trip-rating-badge trip-rating-badge-${variant}`}
      aria-label={label}
      title={label}
    >
      {content}
    </span>
  );
}

const ownerLastTripMembers = (members: TripMember[]) =>
  [...members].sort(
    (left, right) =>
      Number(left.role === "owner") - Number(right.role === "owner"),
  );

function CollaboratorAvatar({ item }: { item: Collaborator }) {
  const label = (item.display_name || item.email || "?").trim();
  return (
    <span
      className="collaborator-avatar"
      title={label}
      style={
        item.avatar_url
          ? { backgroundImage: `url("${item.avatar_url}")` }
          : undefined
      }
    >
      {!item.avatar_url && label.charAt(0).toUpperCase()}
    </span>
  );
}

function CardBrandLogo({
  brand,
  className = "",
}: {
  brand?: CardBrand | null;
  className?: string;
}) {
  const asset = brand === "amex" ? "amex.avif" : `${brand === "visa" ? "visa-wordmark" : brand === "unionpay" ? "union-pay" : brand || "card"}.svg`;
  const label =
    brand === "visa"
      ? "VISA"
      : brand === "mastercard"
        ? "Mastercard"
        : brand === "jcb"
          ? "JCB"
          : brand === "unionpay" ? "UnionPay" : brand === "amex" ? "American Express" : "Credit card";
  return (
    <span
      className={`card-brand-logo card-brand-${brand || "generic"} ${className}`}
    >
      <Image
        src={`/card-brands/${asset}`}
        alt={label}
        width={48}
        height={28}
      />
    </span>
  );
}

const ExpenseTripMembersContext = createContext<TripMember[]>([]);
function CashPaymentIcon({ className = "" }: { className?: string }) {
  const members = useContext(ExpenseTripMembersContext);
  const orderedMembers = ownerLastTripMembers(members);
  if (className.includes("expense-cash-mark") && members.length)
    return (
      <span
        className="expense-cash-members"
        aria-label={members
          .map((member) => member.display_name || member.email)
          .filter(Boolean)
          .join(", ")}
      >
        {orderedMembers.map((member) => {
          const label = (member.display_name || member.email || "?").trim();
          return (
            <span
              key={member.id}
              className="expense-cash-avatar"
              title={label}
              style={
                member.avatar_url
                  ? { backgroundImage: `url("${member.avatar_url}")` }
                  : undefined
              }
            >
              {!member.avatar_url && label.charAt(0).toUpperCase()}
            </span>
          );
        })}
      </span>
    );
  return (
    <span className={`cash-payment-icon ${className}`} aria-hidden="true" />
  );
}
function PaymentOwnerAvatar({
  card,
  className = "",
}: {
  card: PaymentCard;
  className?: string;
}) {
  const label = (card.owner_name || card.owner_email || "?").trim();
  return (
    <span
      className={`payment-owner-avatar ${className}`}
      title={label}
      style={
        card.owner_avatar_url
          ? { backgroundImage: `url("${card.owner_avatar_url}")` }
          : undefined
      }
    >
      {!card.owner_avatar_url && label.charAt(0).toUpperCase()}
    </span>
  );
}
function cardPaymentLabel(card: PaymentCard) {
  return `${card.nickname} · x-${card.last_four}`;
}
function tripCardPaymentLabel(card: PaymentCard) {
  return card.owner_name
    ? `${card.owner_name} · ${cardPaymentLabel(card)}`
    : cardPaymentLabel(card);
}
function findPaymentCard(
  cards: PaymentCard[],
  costOrMethod?: CostItem | string,
) {
  const cardId =
    typeof costOrMethod === "object" ? costOrMethod.creditCardId : undefined;
  const method =
    typeof costOrMethod === "string"
      ? costOrMethod
      : costOrMethod?.paymentMethod;
  return (
    cards.find((card) => card.id === cardId) ||
    cards.find(
      (card) =>
        cardPaymentLabel(card) === (method || "") ||
        tripCardPaymentLabel(card) === (method || ""),
    )
  );
}

export function EmptyState({
  title,
  description,
  action,
  onClick,
  icon: Icon = Navigation,
}: {
  title: string;
  description: string;
  action: string;
  onClick: () => void;
  icon?: typeof Navigation;
}) {
  const t = useT();
  return (
    <article className="card empty-state">
      <span className="empty-icon">
        <Icon size={25} />
      </span>
      <h3>{t(title)}</h3>
      <p>{t(description)}</p>
      <button className="primary-btn" onClick={onClick}>
        <Plus size={16} />
        {t(action)}
      </button>
    </article>
  );
}

function TimelineDocumentThumbnail({
  url,
  title,
  mimeType,
  onClick,
}: {
  url: string;
  title: string;
  mimeType: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      {mimeType.startsWith("image/") ? (
        <Image src={url} alt={title} fill sizes="58px" unoptimized />
      ) : (
        <FileText size={19} />
      )}
    </>
  );
  const className = `timeline-document-thumbnail ${mimeType.startsWith("image/") ? "is-image" : "is-file"}`;
  return onClick ? (
    <button
      type="button"
      className={className}
      onClick={onClick}
      aria-label={`เปิดเอกสาร ${title}`}
      title={title}
    >
      {content}
    </button>
  ) : (
    <span className={className}>{content}</span>
  );
}

function PendingTimelineDocumentThumbnail({
  document: item,
  onClick,
}: {
  document: PendingTimelineDocument;
  onClick?: () => void;
}) {
  const previewUrl = useMemo(
    () =>
      typeof window !== "undefined" && item.file.type.startsWith("image/")
        ? URL.createObjectURL(item.file)
        : "",
    [item.file],
  );
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );
  return (
    <TimelineDocumentThumbnail
      url={previewUrl}
      title={item.title}
      mimeType={item.file.type}
      onClick={onClick}
    />
  );
}

function TimelineDocumentBadges({
  tripId,
  documents,
}: {
  tripId: string;
  documents?: TimelineDocument[];
}) {
  const [preview, setPreview] = useState<AttachmentMediaPreview | null>(null);
  if (!documents?.length) return null;
  return (
    <>
      <div className="timeline-document-badges">
        {documents.map((item) => (
          <button
            type="button"
            className="timeline-document-badge"
            key={item.id}
            title={item.title}
            onClick={(event) => {
              event.stopPropagation();
              setPreview({
                url: `/api/trips/${tripId}/documents/${item.id}/file`,
                title: item.title,
                mimeType: item.mime_type,
              });
            }}
          >
            <FileText size={11} aria-hidden="true" />
            <span>{item.title}</span>
          </button>
        ))}
      </div>
      {preview ? (
        <AttachmentPreviewOverlay preview={preview} onClose={() => setPreview(null)} />
      ) : null}
    </>
  );
}

function localDate(value: string | null | undefined, fallback = "") {
  return value ? value.slice(0, 10) : fallback.slice(0, 10);
}
function localTime(value: string | null | undefined, fallback = "09:00") {
  return value?.slice(11, 16) || fallback;
}
function addDays(dateValue: string, days: number) {
  const [year, month, date] = dateValue.slice(0, 10).split("-").map(Number);
  if (!year || !month || !date) return "";
  return new Date(Date.UTC(year, month - 1, date + days))
    .toISOString()
    .slice(0, 10);
}
function tripDayLabel(dateValue: string, day: number, withWeekday = false) {
  const value = addDays(dateValue, day - 1);
  const label = value
    ? new Date(`${value}T00:00:00`).toLocaleDateString(
        activeLang === "EN" ? "en-GB" : "th-TH",
        { day: "numeric", month: "short", year: "2-digit" },
      )
    : "";
  return label && withWeekday
    ? `${tripWeekdayLabel(dateValue, day, activeLang)} ${label}`
    : label;
}
function displayTripDay(
  trip: Pick<Trip, "has_day_zero"> | null | undefined,
  storedDay: number,
) {
  return storedDay - Number(Boolean(trip?.has_day_zero));
}
function tripDateRangeLabel(trip: Trip) {
  const label = (value: string | null) => {
    if (!value) return "";
    const date = value.slice(0, 10);
    return new Date(`${date}T00:00:00`).toLocaleDateString(
      activeLang === "EN" ? "en-GB" : "th-TH",
      { day: "numeric", month: "short", year: "2-digit" },
    );
  };
  return [
    label(trip.outbound_departure_at),
    label(trip.return_departure_at),
  ]
    .filter(Boolean)
    .join(" - ");
}
function tripHeaderRangeLabel(trip: Trip) {
  const label = (value: string | null) => {
    if (!value) return activeLang === "EN" ? "Not specified" : "ยังไม่ระบุ";
    const date = value.slice(0, 10);
    return new Date(`${date}T00:00:00`).toLocaleDateString(
      activeLang === "EN" ? "en-GB" : "th-TH",
      { day: "numeric", month: "short", year: "2-digit" },
    );
  };
  return activeLang === "EN"
    ? `${label(trip.outbound_departure_at)} - ${label(trip.return_departure_at)} (${tripDurationDays(trip)} days)`
    : `${label(trip.outbound_departure_at)} - ${label(trip.return_departure_at)} (${tripDurationDays(trip)} วัน)`;
}
function moneyFormat(value: string | number) {
  const clean = String(value ?? "")
    .replace(/,/g, "")
    .replace(/[^\d.]/g, "");
  if (!clean) return "";
  const [whole, decimal] = clean.split(".");
  return `${Number(whole || 0).toLocaleString("en-US")}${decimal !== undefined ? `.` + decimal.slice(0, 2) : ""}`;
}
function bahtFormat(value: number | string) {
  return Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
function costSourceLabel(cost: CostItem) {
  return `${Number(cost.foreignAmount ?? cost.value ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${cost.currency || "THB"}`;
}

function isLinkedExpense(item: Itinerary | undefined, cost: CostItem | undefined) {
  if (!item || !cost) return false;
  if (cost.id && item.linked_cost_item_ids?.includes(cost.id)) return true;
  if (item.accommodation_id && cost.category === "ที่พัก") {
    return cost.key === `ค่าที่พัก ${item.place_name}`;
  }
  const flightLabel = /^เที่ยวบิน\s+(.+?)\s+·/.exec(item.place_name)?.[1];
  return Boolean(
    flightLabel &&
      cost.category === "ค่าตั๋วเครื่องบิน" &&
      cost.key === `ตั๋วเครื่องบิน ${flightLabel}`,
  );
}


function costSplitLabel(cost: CostItem, fallback = 1) {
  const count = costSplitCount(cost, fallback);
  if (count <= 1) return "";
  return `หาร ${count} คน · ฿${bahtFormat(Number(cost.value || 0) / count)}/คน`;
}
function MoneyInput({
  name,
  defaultValue,
  required = false,
}: {
  name: string;
  defaultValue?: string | number;
  required?: boolean;
}) {
  const [value, setValue] = useState(() => moneyFormat(defaultValue ?? ""));
  return (
    <input
      name={name}
      inputMode="decimal"
      value={value}
      required={required}
      onChange={(e) => setValue(moneyFormat(e.target.value))}
    />
  );
}
function NativeDateTimeInput({
  name,
  type,
  defaultValue,
  required = false,
  label,
  value: controlledValue,
  onValueChange,
  min,
  disabled = false,
}: {
  name: string;
  type: "date" | "time";
  defaultValue: string;
  required?: boolean;
  label: string;
  value?: string;
  onValueChange?: (value: string) => void;
  min?: string;
  disabled?: boolean;
}) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const value = controlledValue ?? internalValue;
  const locale = activeLang === "EN" ? "en-GB" : "th-TH-u-ca-gregory";
  const display =
    type === "date" && value
      ? new Date(`${value}T00:00:00`).toLocaleDateString(locale, {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : value ||
        (type === "date"
          ? activeLang === "EN"
            ? "Choose date"
            : "เลือกวันที่"
          : activeLang === "EN"
            ? "Choose time"
            : "เลือกเวลา");
  const Icon = type === "date" ? CalendarDays : Clock;
  return (
    <label className={`native-picker-control ${disabled ? "disabled" : ""}`}>
      <span className="native-picker-value">{display}</span>
      <Icon size={18} aria-hidden="true" />
      <input
        aria-label={label}
        lang={locale}
        name={name}
        type={type}
        value={value}
        min={min}
        disabled={disabled}
        required={required}
        onChange={(event) => {
          setInternalValue(event.target.value);
          onValueChange?.(event.target.value);
        }}
      />
    </label>
  );
}
function zonedClock(now: Date, timezone = "Asia/Bangkok") {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const get = (type: string) =>
      parts.find((part) => part.type === type)?.value || "00";
    return {
      date: `${get("year")}-${get("month")}-${get("day")}`,
      minutes: Number(get("hour")) * 60 + Number(get("minute")),
    };
  } catch {
    return {
      date: now.toISOString().slice(0, 10),
      minutes: now.getHours() * 60 + now.getMinutes(),
    };
  }
}
function tripDayAt(trip: Trip, now: Date) {
  const value = localDate(trip.outbound_departure_at, trip.start_date);
  const [year, month, date] = value.split("-").map(Number);
  const todayValue = zonedClock(now, trip.timezone).date;
  const [todayYear, todayMonth, todayDate] = todayValue.split("-").map(Number);
  if (!year || !month || !date) return null;
  return (
    Math.floor(
      (Date.UTC(todayYear, todayMonth - 1, todayDate) -
        Date.UTC(year, month - 1, date)) /
        86400000,
    ) + 1
  );
}
function tripHasEnded(trip: Trip, now: Date) {
  const clock = zonedClock(now, trip.timezone);
  if (trip.return_departure_at)
    return (
      `${clock.date}T${String(Math.floor(clock.minutes / 60)).padStart(2, "0")}:${String(clock.minutes % 60).padStart(2, "0")}` >
      trip.return_departure_at.slice(0, 16)
    );
  const dayAfterTrip = addDays(trip.start_date, trip.total_days);
  return Boolean(dayAfterTrip && clock.date >= dayAfterTrip);
}
function tripTemporalStatus(trip: Trip, nowValue: Date | number) {
  const now = nowValue instanceof Date ? nowValue : new Date(nowValue);
  const clock = zonedClock(now, trip.timezone);
  const time = `${String(Math.floor(clock.minutes / 60)).padStart(2, "0")}:${String(clock.minutes % 60).padStart(2, "0")}`;
  const nowKey = `${clock.date}T${time}`;
  const departure = (
    trip.outbound_departure_at || `${trip.start_date}T00:00`
  ).slice(0, 16);
  const returnAt = (
    trip.return_departure_at ||
    `${addDays(trip.start_date, trip.total_days - 1)}T23:59`
  ).slice(0, 16);
  const [sy, sm, sd] = departure.slice(0, 10).split("-").map(Number);
  const [ny, nm, nd] = clock.date.split("-").map(Number);
  return {
    ongoing: departure <= nowKey && returnAt >= nowKey,
    past: returnAt < nowKey,
    daysUntil: Math.max(
      0,
      Math.ceil(
        (Date.UTC(sy, sm - 1, sd) - Date.UTC(ny, nm - 1, nd)) / 86400000,
      ),
    ),
  };
}
function timeInMinutes(value: string | null) {
  if (!value) return null;
  const [hour, minute] = value.slice(0, 5).split(":").map(Number);
  return Number.isFinite(hour) && Number.isFinite(minute)
    ? hour * 60 + minute
    : null;
}
function shiftedPlanTime(value: string | null | undefined) {
  const minutes = timeInMinutes(value?.slice(0, 5) || null);
  if (minutes === null) return "09:00";
  const next = Math.min(minutes + 60, 23 * 60 + 59);
  return `${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`;
}
function nextPlanTime(items: Itinerary[], day: number) {
  const latest = items
    .filter((item) => item.day_number === day && item.start_time)
    .map((item) => item.start_time!.slice(0, 5))
    .sort()
    .at(-1);
  return latest ? shiftedPlanTime(latest) : "09:00";
}
function timeFromMinutes(minutes: number) {
  const safe = Math.max(0, Math.min(23 * 60 + 59, minutes));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}
function itineraryPlanTime(item: Itinerary) {
  return item.start_time?.slice(0, 5) || (item.accommodation_id ? "23:30" : null);
}
function insertionPlanTime(previous: Itinerary, next?: Itinerary) {
  const previousMinutes = timeInMinutes(itineraryPlanTime(previous));
  if (previousMinutes === null) return "09:00";
  if (!next) return shiftedPlanTime(itineraryPlanTime(previous));
  const nextMinutes = timeInMinutes(itineraryPlanTime(next));
  if (nextMinutes === null || nextMinutes <= previousMinutes + 1) {
    return timeFromMinutes(previousMinutes + 10);
  }
  for (const increment of [60, 30, 10]) {
    if (previousMinutes + increment < nextMinutes) {
      return timeFromMinutes(previousMinutes + increment);
    }
  }
  return timeFromMinutes(previousMinutes + Math.floor((nextMinutes - previousMinutes) / 2));
}
function withoutFirstTransport(items: Itinerary[]) {
  const firstByDay = new Map<number, Itinerary>();
  for (const item of items) {
    const first = firstByDay.get(item.day_number);
    if (
      !first ||
      (item.start_time || "99:99").localeCompare(
        first.start_time || "99:99",
      ) < 0
    )
      firstByDay.set(item.day_number, item);
  }
  const firstIds = new Set([...firstByDay.values()].map((item) => item.id));
  return items.map((item) =>
    firstIds.has(item.id) && item.transport_mode
      ? { ...item, transport_mode: null }
      : item,
  );
}
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setInterval(update, 60000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return now;
}

function LoginScreen({ authError }: { authError?: string }) {
  const t = useT();
  return <RedesignedLoginScreen authError={authError} translate={t} />;
}

function TripCardFacts({ trip }: { trip: Trip }) {
  const t = useT();
  const dateRangeLabel = tripDateRangeLabel(trip);
  const hasDuration = Number(trip.total_days || 0) > 0;
  if (!dateRangeLabel && !hasDuration) return null;
  return (
    <div className="trip-card-facts">
      {dateRangeLabel && <span><CalendarDays size={11} />{dateRangeLabel}</span>}
      {dateRangeLabel && hasDuration && <i className="trip-card-facts-separator" aria-hidden="true">•</i>}
      {hasDuration && <span><Moon size={11} fill="currentColor" />{t(`${tripDurationDays(trip)} วัน`)}</span>}
    </div>
  );
}

function TripCardFlights({ trip }: { trip: Trip }) {
  const t = useT();
  const flightSummaries = (trip.flight_summaries || []).filter(
    (flight) => flight.airline_code && flight.flight_number,
  );
  if (!flightSummaries.length) return null;
  const flightTypeCounts = flightSummaries.reduce((counts, flight) => {
    counts.set(flight.journey_type, (counts.get(flight.journey_type) || 0) + 1);
    return counts;
  }, new Map<string, number>());
  const flightTypeIndexes = new Map<string, number>();
  const flightLabels = flightSummaries.map((flight) => {
    const index = flightTypeIndexes.get(flight.journey_type) || 0;
    flightTypeIndexes.set(flight.journey_type, index + 1);
    const baseLabel = flight.journey_type === "outbound"
      ? "ไป"
      : flight.journey_type === "return"
        ? "กลับ"
        : "ระหว่างทริป";
    return {
      key: `${flight.journey_type}-${flight.segment_order}-${flight.airline_code}-${flight.flight_number}`,
      label: (flightTypeCounts.get(flight.journey_type) || 0) > 1
        ? `${baseLabel}${index + 1}`
        : baseLabel,
      number: `${flight.airline_code}${flight.flight_number}`,
      direction: flight.journey_type === "return" ? "return" : "outbound",
      column: flight.journey_type === "outbound" ? "1" : flight.journey_type === "return" ? "2" : "1 / -1",
      row: index + 1 + (flight.journey_type !== "outbound" && flight.journey_type !== "return" ? Math.max(flightTypeCounts.get("outbound") || 0, flightTypeCounts.get("return") || 0) : 0),
    };
  });
  return (
    <div className="trip-card-flights">
      {flightLabels.map((flight) => (
        <span className="trip-card-flight" key={flight.key} aria-label={`${t(flight.label)} ${flight.number}`} style={{ gridColumn: flight.column, gridRow: flight.row }}>
          <i aria-hidden="true">
            <Plane className={`trip-card-flight-plane is-${flight.direction}`} size={12} />
          </i>
          <span>{t(flight.label)} {flight.number}</span>
        </span>
      ))}
    </div>
  );
}

function TripCard({
  trip,
  past,
  now,
  selectTrip,
  manageCollaborators,
  priority = false,
}: {
  trip: Trip;
  past?: boolean;
  now: number;
  selectTrip: (t: Trip) => void;
  manageCollaborators: (trip: Trip) => void;
  priority?: boolean;
}) {
  const t = useT();
  const temporal = tripTemporalStatus(trip, now);
  const budget = Number(trip.budget_thb || 0);
  const actualSpent = Number(trip.actual_spent_thb || 0);
  const ongoing = temporal.ongoing;
  const hasBudget = budget > 0 || actualSpent > 0;
  const countdownLabel = !trip.outbound_departure_at
    ? t("ยังไม่กำหนดวัน")
    : ongoing
      ? t("กำลังเดินทาง")
      : t(tripDaysUntilLabel(temporal.daysUntil));
  return (
    <article
      className={`trip-card ${past ? "past" : ""} ${trip.members?.length ? "has-shared-members" : ""}`}
    >
      <button
        className="trip-card-link"
        onClick={() => selectTrip(trip)}
        aria-label={`${past ? "View" : "Open"} trip ${trip.name}`}
      />
      <div className="trip-cover">
        <TripCoverArt record={trip} sizes="(max-width: 600px) calc(100vw - 32px), 520px" priority={priority} />
        <span />
        {!past && trip.has_incomplete_setup && (
          <i
            className="notification-dot home-trip-notification-dot"
            aria-label={t("ข้อมูลทริปยังไม่ครบ")}
          />
        )}
        {!past && (ongoing ? (
          <b className="countdown-badge ongoing-badge"><CalendarDays size={12} /><span>{countdownLabel}</span></b>
        ) : <TripCountdownBadge label={countdownLabel} />)}
        {past && <TripRatingBadge trip={trip} variant="cover" />}
        <SharedTripAvatars
          members={trip.members}
          companions={trip.companions}
          limit={3}
          actionLabel={t("ผู้ร่วมทริป")}
        />
      </div>
      <div className="trip-body">
        <h3>{trip.name}</h3>
        <p><TripDestinationLines trip={trip}/></p>
        <TripCardFacts trip={trip} />
        {trip.note?.trim() && <div className="home-trip-note">{trip.note.trim()}</div>}
        <TripCardFlights trip={trip} />
        {hasBudget && (
          <div className="trip-meta">
            {budget > 0 && (
              <span>{t("งบ")} ฿{budget.toLocaleString("th-TH", { maximumFractionDigits: 2 })}</span>
            )}
            {actualSpent > 0 && (
              <span className={actualSpent > budget && budget > 0 ? "is-over-budget" : "is-actual-spent"}>
                {t("ใช้จริง")} ฿{actualSpent.toLocaleString("th-TH", { maximumFractionDigits: 2 })}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function HomeTripIdeaCard({
  idea,
  now,
  open,
  priority = false,
}: {
  idea: TripIdea;
  now: number;
  open: () => void;
  priority?: boolean;
}) {
  const countdown = ideaCountdown(idea, new Date(now));
  const targetDate = ideaTargetDate(idea);
  return (
    <article className="trip-card home-idea-card">
      <button type="button" className="trip-card-link" onClick={open} aria-label={`เปิดทริปที่เล็งไว้ ${idea.name}`} />
      <div className="trip-cover">
        <TripCoverArt record={idea} sizes="(max-width: 600px) 50vw, 380px" priority={priority} />
        {countdown && <TripCountdownBadge label={countdown} />}
        <SharedTripAvatars members={idea.members} companions={idea.companions} limit={3} actionLabel="ผู้ร่วมวางแผน" />
      </div>
      <div className="trip-body">
        <h3>{idea.name}</h3>
        <p className="home-idea-destination"><TripDestinationLines trip={idea}/></p>
        {targetDate && <div className="trip-card-facts"><span><CalendarDays size={11} />คาดการณ์ช่วง {targetDate}</span></div>}
        {idea.note?.trim() && <div className="home-trip-note">{idea.note.trim()}</div>}
      </div>
    </article>
  );
}

function TripInvitations({
  revision,
  onChanged,
  notify,
  confirmAction,
}: {
  revision: number;
  onChanged: () => void;
  notify: (message: string) => void;
  confirmAction: (confirmation: Confirmation) => void;
}) {
  const t = useT();
  const [items, setItems] = useState<TripInvitation[]>(
    () => tripInvitationsCache || [],
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  useEffect(() => {
    if (revision === 0 && tripInvitationsCache !== null) return;
    let active = true;
    fetch("/api/invitations")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (active) {
          const rows = Array.isArray(data) ? data : [];
          tripInvitationsCache = rows;
          setItems(rows);
        }
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  async function accept(invitation: TripInvitation) {
    setBusyId(invitation.id);
    try {
      const response = await fetch(`/api/invitations/${invitation.id}`, {
        method: "PATCH",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setItems((current) => {
        const next = current.filter((item) => item.id !== invitation.id);
        tripInvitationsCache = next;
        return next;
      });
      notify("ตอบรับคำเชิญแล้ว");
      onChanged();
    } finally {
      setBusyId(null);
    }
  }
  async function decline(invitation: TripInvitation) {
    const response = await fetch(`/api/invitations/${invitation.id}`, {
      method: "DELETE",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setItems((current) => {
      const next = current.filter((item) => item.id !== invitation.id);
      tripInvitationsCache = next;
      return next;
    });
    notify("ปฏิเสธคำเชิญแล้ว");
  }
  function askDecline(invitation: TripInvitation) {
    confirmAction({
      title: `ปฏิเสธคำเชิญ “${invitation.trip_name}”?`,
      description:
        invitation.invitation_type === "trip_idea"
          ? "คำเชิญนี้จะถูกลบออก และทริปที่เล็งไว้จะไม่ถูกเพิ่มในรายการของคุณ"
          : "คำเชิญนี้จะถูกลบออก และทริปจะไม่ถูกเพิ่มในรายการของคุณ",
      confirmLabel: "ปฏิเสธ",
      busyLabel: "กำลังปฏิเสธ…",
      onConfirm: () => decline(invitation),
    });
  }
  if (!items.length) return null;
  return (
    <section className="trip-invitations">
      <div className="section-head">
        <div>
          <span className="section-kicker">TRIP INVITATIONS</span>
          <h2>{t("คำเชิญเข้าร่วมทริป")}</h2>
          <p>
            {items.length} {t("รายการ")}
          </p>
        </div>
      </div>
      <div className="trip-invitation-list">
        {items.map((invitation) => {
          const owner: AccountProfile = {
            id: `owner-${invitation.id}`,
            email: invitation.owner_email,
            display_name: invitation.owner_name || invitation.owner_email,
            avatar_url: invitation.owner_avatar_url,
          };
          return (
            <article className="trip-invitation-card" key={invitation.id}>
              <div className="trip-invitation-cover">
                <TripCoverImage
                  src={invitation.cover_image_url || DEFAULT_TRIP_COVER}
                  alt={`รูปปก ${invitation.trip_name}`}
                  sizes="74px"
                  className="trip-invitation-cover-image"
                />
              </div>
              <div className="trip-invitation-copy">
                <h3>{invitation.trip_name}</h3>
                <p>
                  <MapPin size={11} />
                  {invitation.destination}
                </p>
                <small>
                  <AccountAvatar profile={owner} size="small" />
                  <span>
                    <b>{owner.display_name}</b>
                    {invitation.invitation_type === "trip_idea"
                      ? "เชิญคุณร่วมวางแผนทริปที่เล็งไว้"
                      : t("เชิญคุณเข้าร่วมทริป")}
                  </span>
                </small>
              </div>
              <div className="trip-invitation-actions">
                <button
                  type="button"
                  className="invitation-accept"
                  onClick={() => void accept(invitation)}
                  disabled={busyId !== null}
                >
                  <CheckCircle2 size={15} />
                  {t(busyId === invitation.id ? "กำลังยอมรับ…" : "ยอมรับ")}
                </button>
                <button
                  type="button"
                  className="invitation-decline"
                  onClick={() => askDecline(invitation)}
                  disabled={busyId !== null}
                  aria-label={t("ปฏิเสธ")}
                  title={t("ปฏิเสธ")}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function FlightSnapshotCard({
  flight,
  now,
  openFlightTrip,
  onSync,
  syncing = false,
  syncDisabled = false,
  featured = false,
}: {
  flight: NearbyFlight;
  now: number;
  openFlightTrip: (tripId: string) => void;
  onSync?: (flight: NearbyFlight) => void;
  syncing?: boolean;
  syncDisabled?: boolean;
  featured?: boolean;
}) {
  const t = useT();
  const departure = new Date(flight.latest_departure_at || flight.scheduled_departure_at);
  const arrival = new Date(flight.latest_arrival_at || flight.scheduled_arrival_at);
  const isActive = departure.getTime() <= now && now <= arrival.getTime();
  const hasEnded = arrival.getTime() < now;
  const hours = Math.max(0, Math.ceil((departure.getTime() - now) / 3600000));
  const departureTime = flight.entered_departure_local_text?.slice(11, 16)
    || departure.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
  const arrivalTime = flight.entered_arrival_local_text?.slice(11, 16)
    || arrival.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
  const departureDay = flight.entered_departure_local_text?.slice(0, 10)
    ? new Date(`${flight.entered_departure_local_text.slice(0, 10)}T00:00:00`)
    : departure;
  const arrivalDay = flight.entered_arrival_local_text?.slice(0, 10)
    ? new Date(`${flight.entered_arrival_local_text.slice(0, 10)}T00:00:00`)
    : arrival;
  const airportName = (value: string) => value
    .replace(/\s+(?:International(?:\s+Airport)?|Intl\.?|Int['’]l\.?)$/i, "")
    .trim();
  const duration = flightDurationLabel({
    scheduledDepartureAt: flight.scheduled_departure_at,
    scheduledArrivalAt: flight.scheduled_arrival_at,
    enteredDepartureLocalText: flight.entered_departure_local_text,
    enteredArrivalLocalText: flight.entered_arrival_local_text,
    latestDepartureAt: flight.latest_departure_at,
    latestArrivalAt: flight.latest_arrival_at,
  });
  return (
    <article
      className={`flight-card flight-card-compact nearby-flight-card nearby-flight-card-full${featured ? " is-featured-flight" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => openFlightTrip(flight.trip_id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openFlightTrip(flight.trip_id);
        }
      }}
      aria-label={`${flight.airline_code} ${flight.flight_number} ${flight.departure_airport_code} ไป ${flight.arrival_airport_code}`}
    >
      <div className="flight-card-top nearby-flight-card-top">
        <div className="flight-card-identity">
          <AirlineLogo code={flight.airline_code} name={flight.airline_name} />
          <div className="flight-number">
            <span>{flight.airline_name || flight.airline_code}</span>
            <strong>{flight.airline_code} {flight.flight_number}</strong>
          </div>
        </div>
        <div className="nearby-flight-head-badges">
          <div className="nearby-flight-status-stack">
            <span className={`flight-status status-${flight.status.toLowerCase().replace(/\s/g, "-")}`}>{isActive ? t("กำลังบิน") : flight.status || "scheduled"}</span>
            <b>{isActive ? t("กำลังเดินทาง") : hasEnded ? t("เดินทางแล้ว") : hours < 24 ? t(`อีก ${hours} ชม.`) : t(tripDaysUntilLabel(Math.ceil(hours / 24)))}</b>
          </div>
          {onSync && !hasEnded && <button type="button" className={`icon-btn nearby-flight-sync ${syncing ? "is-syncing" : ""}`} disabled={syncDisabled} onClick={(event) => { event.stopPropagation(); onSync(flight); }} aria-label={t("อัปเดตข้อมูลเที่ยวบินทันที")}><RefreshCw size={15} /></button>}
        </div>
      </div>
      <div className="flight-route-compact">
        <div className="flight-airport-block">
          <span className="flight-route-label">{t("ต้นทาง")}</span>
          <strong>{flight.departure_airport_code}</strong>
          <em>{flight.departure_airport_name ? airportName(flight.departure_airport_name) : t("รอข้อมูลสนามบิน")}</em>
          <b>{departureTime}</b>
        </div>
        <div className="flight-route-path"><small className="flight-route-date"><CalendarDays size={10}/><span>{departureDay.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" })}</span><i>→</i><span>{arrivalDay.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" })}</span></small><div className="flight-route-track"><span /><Plane size={23} /><span /></div><small className="flight-duration-label">{duration}</small></div>
        <div className="flight-airport-block is-arrival">
          <span className="flight-route-label">{t("ปลายทาง")}</span>
          <strong>{flight.arrival_airport_code}</strong>
          <em>{flight.arrival_airport_name ? airportName(flight.arrival_airport_name) : t("รอข้อมูลสนามบิน")}</em>
          <b>{arrivalTime}</b>
        </div>
      </div>
      <div className="flight-terminal-grid">
        <span>Terminal <b>{flight.departure_terminal || t("รออัปเดต")}</b> · Gate <b>{flight.departure_gate || t("รออัปเดต")}</b></span>
        <span>Terminal <b>{flight.arrival_terminal || t("รออัปเดต")}</b> · Gate <b>{flight.arrival_gate || t("รออัปเดต")}</b></span>
      </div>
      <FlightPassengerInfoList passengers={flight.passengers} />
    </article>
  );
}

function NearbyFlights({
  openFlightTrip,
  notify,
  revision,
  onActiveFlightChange,
}: {
  openFlightTrip: (tripId: string) => void;
  notify: (message: string) => void;
  revision: number;
  onActiveFlightChange: (flight: NearbyFlight | null) => void;
}) {
  const t = useT();
  const [flights, setFlights] = useState<NearbyFlight[]>(
    () => nearbyFlightsCache?.flights || [],
  );
  const [syncConfigured, setSyncConfigured] = useState(
    () => nearbyFlightsCache?.syncConfigured || false,
  );
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const now = useMinuteClock().getTime();
  const activeFlight = useMemo(() => flights.find((flight) => {
    const departure = new Date(flight.latest_departure_at || flight.scheduled_departure_at).getTime();
    const arrival = new Date(flight.latest_arrival_at || flight.scheduled_arrival_at).getTime();
    return departure <= now && now <= arrival;
  }) || null, [flights, now]);
  const visibleFlights = useMemo(
    () => flights.filter((flight) => flight.id !== activeFlight?.id),
    [activeFlight?.id, flights],
  );
  useEffect(() => {
    onActiveFlightChange(activeFlight);
  }, [activeFlight, onActiveFlightChange]);
  useEffect(() => {
    let active = true;
    const apply = (body: { flights?: NearbyFlight[]; syncConfigured?: boolean }) => {
      if (!active) return;
      const nextFlights = Array.isArray(body.flights)
        ? body.flights
        : nearbyFlightsCache?.flights || [];
      const nextSyncConfigured =
        typeof body.syncConfigured === "boolean"
          ? body.syncConfigured
          : nearbyFlightsCache?.syncConfigured || false;
      nearbyFlightsCache = {
        flights: nextFlights,
        syncConfigured: nextSyncConfigured,
      };
      setFlights(nextFlights);
      setSyncConfigured(nextSyncConfigured);
    };
    const shouldRefreshNow = revision > 0 || nearbyFlightsCache === null;
    if (shouldRefreshNow) {
      void fetch("/api/flights/nearby", { cache: "no-store" })
        .then((response) => response.json())
        .then(apply)
        .catch(() => {});
    }
    const refreshStale = () => {
      void fetch("/api/flights/nearby", { method: "POST", cache: "no-store" })
        .then((response) => response.json())
        .then(apply)
        .catch(() => {});
    };
    if (shouldRefreshNow) refreshStale();
    const timer = window.setInterval(refreshStale, 2 * 60 * 60 * 1000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshStale();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [revision]);
  async function syncFlight(flight: NearbyFlight) {
    if (!syncConfigured || syncingId) return;
    setSyncingId(flight.id);
    try {
      const response = await fetch(`/api/trips/${flight.trip_id}/flights/${flight.id}/sync`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "อัปเดตเที่ยวบินไม่สำเร็จ");
      const refreshed = await fetch("/api/flights/nearby", { cache: "no-store" });
      const latest = await refreshed.json();
      if (refreshed.ok && Array.isArray(latest.flights)) {
        cacheNearbyFlights(latest.flights, syncConfigured);
        setFlights(latest.flights);
      }
      notify("อัปเดตข้อมูลเที่ยวบินแล้ว");
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : "อัปเดตเที่ยวบินไม่สำเร็จ");
    } finally {
      setSyncingId(null);
    }
  }
  if (!visibleFlights.length) return null;
  return (
    <section className="nearby-flight-section">
      <div className="section-head nearby-flight-heading">
        <div>
          <span className="section-kicker">LIVE FLIGHT</span>
          <div className="section-title-row">
            <h2>{t("เที่ยวบินใกล้ออก")}</h2>
            <span className="section-trip-count">{t("ล่วงหน้า 3 วัน")}</span>
          </div>
          <p>{t("Terminal, Gate และเวลาล่าสุดจะอัปเดตตามช่วงเวลา หรือกด Sync ได้ทันที")}</p>
        </div>
      </div>
      <div className="nearby-flight-list">
        {visibleFlights.map((flight) => (
          <FlightSnapshotCard
            key={flight.id}
            flight={flight}
            now={now}
            openFlightTrip={openFlightTrip}
            onSync={(item) => void syncFlight(item)}
            syncing={syncingId === flight.id}
            syncDisabled={!syncConfigured || Boolean(syncingId)}
          />
        ))}
      </div>
    </section>
  );
}

function TravelBadgeProgressCard({
  unlocked,
  total,
  onClick,
}: {
  unlocked: number;
  total: number;
  onClick: () => void;
}) {
  const t = useT();
  const progress = Math.round((unlocked / Math.max(1, total)) * 100);
  return (
    <section className="dashboard-badge-section" aria-label={t("เข็มกลัดท่องเที่ยว")}>
      <button type="button" onClick={onClick} aria-label={t("เปิดเข็มกลัดท่องเที่ยว")}>
        <span className="dashboard-badge-ring">
          <svg viewBox="0 0 70 70" aria-hidden="true">
            <circle cx="35" cy="35" r="31" fill="none" stroke="rgba(255,164,104,.22)" strokeWidth="8" />
            {progress > 0 && <circle cx="35" cy="35" r="31" fill="none" stroke="var(--orange)" strokeWidth="8" pathLength="100" strokeDasharray={`${Math.min(100, progress)} 100`} strokeLinecap="round" transform="rotate(-90 35 35)" />}
          </svg>
          <b>{progress}%</b>
        </span>
        <span className="dashboard-badge-copy">
          <small>{t("สะสมแล้ว")}</small>
          <strong>
            <span className="dashboard-badge-count-current">{unlocked} /</span>{" "}
            <span className="dashboard-badge-count-total">{total}</span>
          </strong>
          <em>{t("ออกเดินทางต่อไป เก็บให้ครบทุกที่เลย!")}</em>
        </span>
        <Image src="/badge-progress-mountains-v2.png" alt="" width={2043} height={770} className="dashboard-badge-art" aria-hidden="true" />
      </button>
    </section>
  );
}

function Dashboard({
  trips,
  favoriteTrips,
  favoriteAccommodations,
  tripIdeas,
  counts,
  countryHighlights,
  revision,
  selectTrip,
  manageCollaborators,
  openFlightTrip,
  createTrip,
  viewAll,
  viewAnalytics,
  viewBadges,
  viewTripIdeas,
  notify,
}: {
  trips: Trip[];
  favoriteTrips: Trip[];
  favoriteAccommodations: FavoriteAccommodation[];
  tripIdeas: TripIdea[];
  counts: DashboardCounts;
  countryHighlights: CountryHighlight[];
  revision: number;
  selectTrip: (t: Trip) => void;
  manageCollaborators: (trip: Trip) => void;
  openFlightTrip: (tripId: string) => void;
  createTrip: () => void;
  viewAll: (status: TripStatus) => void;
  viewAnalytics: () => void;
  viewBadges: () => void;
  viewTripIdeas: () => void;
  notify: (message: string) => void;
}) {
  const t = useT();
  const router = useRouter();
  const now = useMinuteClock().getTime();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [activeFlight, setActiveFlight] = useState<NearbyFlight | null>(null);
  const handleActiveFlightChange = useCallback((flight: NearbyFlight | null) => {
    setActiveFlight((current) => current?.id === flight?.id ? current : flight);
  }, []);
  useEffect(() => {
    let active = true;
    getCurrentAccount()
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [revision]);
  const { ongoing, upcoming, past } = useMemo(() => {
    const grouped = { ongoing: [] as Trip[], upcoming: [] as Trip[], past: [] as Trip[] };
    for (const trip of trips) {
      const status = tripTemporalStatus(trip, now);
      if (status.ongoing) grouped.ongoing.push(trip);
      else if (status.past) grouped.past.push(trip);
      else grouped.upcoming.push(trip);
    }
    return grouped;
  }, [now, trips]);
  const cards = (
    items: Trip[],
    isPast = false,
    prioritizeFirst = false,
    variant: "default" | "upcoming" = "default",
  ) => {
    const renderCard = (trip: Trip, index: number) => (
        <TripCard
          key={trip.id}
          trip={trip}
          past={isPast || tripTemporalStatus(trip, now).past}
          now={now}
          selectTrip={selectTrip}
          manageCollaborators={manageCollaborators}
          priority={prioritizeFirst && index === 0}
        />
    );
    if (variant === "upcoming") {
      return (
        <div className="trip-grid home-upcoming-grid">
          <div className="home-upcoming-column">
            {items.filter((_, index) => index % 2 === 0).map(renderCard)}
          </div>
          <div className="home-upcoming-column">
            {items.filter((_, index) => index % 2 === 1).map(renderCard)}
          </div>
        </div>
      );
    }
    return <div className="trip-grid">{items.map(renderCard)}</div>;
  };
  const featuredTrip = ongoing[0] || upcoming[0] || null;
  const upcomingForGrid = featuredTrip
    ? upcoming.filter((trip) => trip.id !== featuredTrip.id)
    : upcoming;
  const visitedCountries = counts.countries ?? countryHighlights.length;
  const visitedDestinations = counts.destinations ?? 0;
  const unlockedBadges = counts.badges_unlocked ?? 0;
  const totalBadges = counts.badges_total ?? 0;
  const plannedIdeas = tripIdeas.filter((idea) => idea.kind === "planned");
  const previewIdeas = plannedIdeas.slice(0, 6);
  const heading = (
    kicker: string,
    title: string,
    count: number,
    status: TripStatus,
    description?: string,
  ) => (
    <div className="section-head">
      <div>
        <span className="section-kicker">{kicker}</span>
        <div className="section-title-row">
          <h2>
            {status === "upcoming" && <CalendarDays size={18} />}
            {status === "past" && <Images size={18} />}
            {t(title)}
          </h2>
          {status !== "upcoming" && <span className="section-trip-count">{t(`${count} ทริป`)}</span>}
        </div>
        {description && <p>{t(description)}</p>}
      </div>
      {count > 0 && status === "past" && (
        <button className="section-view-all" onClick={() => viewAll(status)}>
          {t("ดูทั้งหมด")}
          <ArrowRight size={14} />
        </button>
      )}
    </div>
  );
  return (
    <div className="screen dashboard-home">
      <PageIntro
        title={`${t("สวัสดี")} ${profile?.display_name?.split(/\s+/)[0] || ""}`}
        titleIcon={<span aria-hidden="true">👋</span>}
        subtitle={t("ออกไปเก็บความทรงจำดีๆ ด้วยกันอีกนะ")}
        subtitleIcon={<Heart size={20} fill="currentColor" />}
      />

      {activeFlight ? (
        <section className="dashboard-featured-trip dashboard-featured-flight" aria-label={t("เที่ยวบินที่กำลังเดินทาง")}>
          <FlightSnapshotCard
            flight={activeFlight}
            now={now}
            openFlightTrip={openFlightTrip}
            featured
          />
        </section>
      ) : featuredTrip && (
        <section className="dashboard-featured-trip" aria-label={t("ทริปถัดไปของเรา")}>
          <TripCard
            trip={featuredTrip}
            now={now}
            selectTrip={selectTrip}
            manageCollaborators={manageCollaborators}
            priority
          />
        </section>
      )}

      <section className="dashboard-quick-actions" aria-label={t("ทางลัด")}>
        <button type="button" onClick={createTrip}>
          <Plus size={20} />
          <strong>{t("สร้างทริป")}</strong>
        </button>
        <button type="button" onClick={() => viewAll("all")}>
          <Luggage size={19} />
          <strong>{t("ทริปทั้งหมด")}</strong>
        </button>
        <button type="button" onClick={viewTripIdeas}>
          <Telescope size={19} />
          <strong>{t("ทริปที่เล็งไว้")}</strong>
        </button>
        <button type="button" onClick={() => router.push("/plan-book")}>
          <BookOpen size={19} />
          <strong>{t("สมุดแพลน")}</strong>
        </button>
      </section>

      <section className="dashboard-shortcuts" aria-label={t("ทางลัดเพิ่มเติม")}>
        <div className="welcome-shortcuts">
          <button
            type="button"
            className="welcome-insights-btn"
            onClick={viewTripIdeas}
            aria-label={t("ทริปที่เล็งไว้")}
          >
            <Telescope size={15} />
            <span>{t("เล็งไว้")}</span>
          </button>
          <button
            type="button"
            className="welcome-insights-btn"
            onClick={viewBadges}
            aria-label={t("เข็มกลัดท่องเที่ยว")}
          >
            <MapPin size={15} />
            <span>{t("เข็มกลัด")}</span>
          </button>
          <button
            type="button"
            className="welcome-insights-btn"
            onClick={viewAnalytics}
            aria-label={t("สถิติการเดินทาง")}
          >
            <ChartNoAxesColumnIncreasing size={15} />
            <span>{t("สถิติ")}</span>
          </button>
        </div>
      </section>
      <NearbyFlights
        openFlightTrip={openFlightTrip}
        notify={notify}
        revision={revision}
        onActiveFlightChange={handleActiveFlightChange}
      />
      {(upcomingForGrid.length > 0 || !featuredTrip) && (
        <>
          {heading(
            "UPCOMING JOURNEYS",
            "ทริปที่กำลังจะมาถึง",
            upcomingForGrid.length,
            "upcoming",
          )}
          {upcomingForGrid.length ? (
            cards(upcomingForGrid, false, false, "upcoming")
          ) : (
            <EmptyState
              title="หน้ากระดาษนี้ยังว่าง"
              description="สร้างทริปใหม่ แล้วเริ่มเติมสถานที่ที่อยากไปกัน"
              action="สร้างทริปใหม่"
              onClick={createTrip}
            />
          )}
        </>
      )}
      <TravelBadgeProgressCard unlocked={unlockedBadges} total={totalBadges} onClick={viewBadges} />
      {counts.total > 0 && <section className="dashboard-memory-stats" aria-label={t("ความทรงจำของเรา")}>
        <div>
          <button type="button" onClick={viewAnalytics}>
            <i><Luggage size={16} /></i>
            <span><strong>{counts.total}</strong><small>{t("ทริปทั้งหมด")}</small></span>
          </button>
          <button type="button" onClick={viewAnalytics}>
            <i><Globe2 size={16} /></i>
            <span><strong>{visitedCountries}</strong><small>{t("ประเทศที่เคยไป")}</small></span>
          </button>
          <button type="button" onClick={viewAnalytics}>
            <i><MapPin size={16} /></i>
            <span><strong>{visitedDestinations}</strong><small>{t("จังหวัดที่เคยไป")}</small></span>
          </button>
        </div>
      </section>}
      {countryHighlights.length > 0 && (
        <PastCountryHighlights items={countryHighlights} />
      )}
      {counts.past > 0 && <div className="past-section">
        {heading(
          "PAST JOURNEYS",
          "ทริปที่ผ่านมาแล้ว",
          counts.past,
          "past",
        )}
        {past.length ? (
          cards(past.slice(0, 6), true, false, "upcoming")
        ) : (
          <article className="card past-empty">
            {t("เมื่อจบทริปแล้ว เราจะเก็บการเดินทางไว้ตรงนี้ให้อัตโนมัติ")}
          </article>
        )}
      </div>}
      {plannedIdeas.length > 0 && <section className="dashboard-ideas-section" aria-label={t("ทริปที่เล็งไว้")}>
        <div className="section-head">
          <div>
            <span className="section-kicker">TRIPS ON THE RADAR</span>
            <div className="section-title-row">
              <h2><Telescope size={18} />{t("ทริปที่เล็งไว้")}</h2>
              <span className="section-trip-count">{t(`${plannedIdeas.length} ทริป`)}</span>
            </div>
          </div>
          <button type="button" className="section-view-all" onClick={viewTripIdeas}>
            {t("ดูทั้งหมด")}<ArrowRight size={14} />
          </button>
        </div>
        {previewIdeas.length ? (
          <div className="trip-grid home-upcoming-grid home-ideas-grid">
            <div className="home-upcoming-column">
              {previewIdeas.filter((_, index) => index % 2 === 0).map((idea, index) => <HomeTripIdeaCard key={idea.id} idea={idea} now={now} open={() => router.push(`/trip-ideas?edit=${encodeURIComponent(idea.id)}`)} priority={index === 0} />)}
            </div>
            <div className="home-upcoming-column">
              {previewIdeas.filter((_, index) => index % 2 === 1).map((idea) => <HomeTripIdeaCard key={idea.id} idea={idea} now={now} open={() => router.push(`/trip-ideas?edit=${encodeURIComponent(idea.id)}`)} />)}
            </div>
          </div>
        ) : (
          <article className="card past-empty">{t("ยังไม่มีทริปที่เล็งไว้")}</article>
        )}
      </section>}
      {favoriteTrips.length > 0 && <section className="dashboard-ideas-section" aria-label={t("ทริปที่ชื่นชอบ")}>
        <div className="section-head">
          <div className="section-title-row">
            <h2><Heart size={18} fill="currentColor" />{t("ทริปที่ชื่นชอบ")}</h2>
            <span className="section-trip-count">{favoriteTrips[0]?.favorite_total || favoriteTrips.length} {t("ทริป")}</span>
          </div>
          {(favoriteTrips[0]?.favorite_total || favoriteTrips.length) > 6 && <button type="button" className="section-view-all" onClick={() => viewAll("favorite")}>
            {t("ดูทั้งหมด")}<ArrowRight size={14} />
          </button>}
        </div>
        {cards(favoriteTrips.slice(0, 6), false, false, "upcoming")}
      </section>}
      {favoriteAccommodations.length > 0 && (
        <section
          className="dashboard-favorite-hotels"
          aria-label={t("โรงแรมที่ชื่นชอบ")}
        >
          <div className="section-head dashboard-favorite-hotels-head">
            <div className="section-title-row">
              <h2><Heart size={18} fill="currentColor" />{t("โรงแรมที่ชื่นชอบ")}</h2>
              <span className="section-trip-count">{favoriteAccommodations.length} {t("โรงแรม")}</span>
            </div>
          </div>
          <div className="dashboard-favorite-hotels-scroll">
            {favoriteAccommodations.map((hotel, index) => (
              <article
                className="dashboard-favorite-hotel-card"
                key={hotel.id}
              >
                <Link
                  className="dashboard-favorite-hotel-open"
                  href={safeBookingUrl(hotel.booking_url) || `/trips/${hotel.trip_id}?view=stays&accommodation=${hotel.id}`}
                  target="_self"
                  prefetch={false}
                  rel={safeBookingUrl(hotel.booking_url) ? "external noreferrer" : undefined}
                  aria-label={`${t("เปิดที่พัก")} ${hotel.name}`}
                >
                  <span className="dashboard-favorite-hotel-image">
                    <Image
                      src={hotel.image_url || "/travel-postcard-fallback.jpg"}
                      alt={`รูป ${hotel.name}`}
                      fill
                      sizes="(max-width: 520px) 36vw, 160px"
                      priority={index < 3}
                      unoptimized
                    />
                  </span>
                  <strong>{hotel.name}</strong>
                  <small>{hotel.location || hotel.destination}</small>
                  <em>{hotel.trip_name}</em>
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function PastCountryHighlights({ items }: { items: CountryHighlight[] }) {
  const t = useT();
  const lang = useContext(LanguageContext);
  const router = useRouter();
  return (
    <section className="country-highlights" aria-label={t("ประเทศที่เคยไป")}>
      <div className="country-highlights-head">
        <div>
          <span className="section-kicker">TRAVEL MEMORIES</span>
          <div className="section-title-row">
            <h2><MapIcon size={18} />{t("ประเทศที่เคยไป")}</h2>
            <span className="section-trip-count">{items.length} {lang === "EN" ? (items.length === 1 ? "country" : "countries") : "ประเทศ"}</span>
          </div>
        </div>
      </div>
      <div className="country-highlights-scroll">
        {items.map((item) => {
          const country =
            countryByCode(item.countryCode) || inferTripCountry(item.country);
          const name = lang === "EN" ? country.nameEn : country.nameTh;
          return (
            <button
              type="button"
              className="country-highlight-item"
              key={`${item.countryCode}:${item.country}`}
              onClick={() =>
                router.push(
                  `/trips?status=past&q=${encodeURIComponent(country.nameTh)}`,
                )
              }
              title={`${name} · ${item.averageRating.toFixed(1)}`}
              aria-label={`${t("ดูทริปทั้งหมดใน")} ${name}`}
            >
              <div className="country-highlight-flag" role="img" aria-label={name}>
                <CountryFlagImage code={country.code} label="" />
                {item.reviewCount > 0 && (
                  <b><Star size={9} fill="currentColor" />{item.averageRating.toFixed(1)}</b>
                )}
              </div>
              <strong>{name}</strong>
              <small>{t(`${item.trips} ทริป`)}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AnalyticsYearTrend({
  years,
  money,
  tripLabel,
}: {
  years: TravelAnalyticsPayload["years"];
  money: (value: number) => string;
  tripLabel: string;
}) {
  const t = useT();
  const chartId = useId();
  const chartRef = useRef<HTMLDivElement>(null);
  const [barLayout, setBarLayout] = useState({ slots: 6, gap: 16 });
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width <= 0) return;
      // Pack 28px bars with a ~16px gap, leaving 30% of the next bar visible.
      const slots = Math.max(1, Math.floor((width - 8.4) / 44));
      const gap = (width - (slots + 0.3) * 28) / slots;
      setBarLayout(previous => previous.slots === slots && previous.gap === gap ? previous : { slots, gap });
    });
    observer.observe(chart);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const closePopover = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(".analytics-year-popover")) return;
      chartRef.current?.querySelectorAll<HTMLElement>(".analytics-year-popover:popover-open").forEach(popover => popover.hidePopover());
    };
    window.addEventListener("scroll", closePopover, { passive: true, capture: true });
    window.addEventListener("resize", closePopover);
    return () => {
      window.removeEventListener("scroll", closePopover, true);
      window.removeEventListener("resize", closePopover);
    };
  }, []);
  const chronological = [...years].sort((a, b) => a.year - b.year);
  const yearDataKey = chronological.map(point => `${point.year}:${point.trips}:${point.destinations}`).join("|");
  useLayoutEffect(() => {
    const bars = chartRef.current?.querySelector<HTMLDivElement>(".analytics-year-bars");
    if (bars) bars.scrollLeft = bars.scrollWidth - bars.clientWidth;
  }, [yearDataKey, barLayout.gap, barLayout.slots]);
  const maxTrips = Math.max(1, ...chronological.map((item) => item.trips));
  return (
    <div ref={chartRef} className="analytics-year-chart">
      <div className={`analytics-year-bars${chronological.length > barLayout.slots ? " has-scroll-peek" : ""}`} style={{ "--year-bar-gap": `${barLayout.gap}px` } as CSSProperties} tabIndex={chronological.length > barLayout.slots ? 0 : undefined} aria-label={t("การเดินทางในแต่ละปี")}>
        {chronological.map((point) => (
          <div className="analytics-year-column" key={point.year}>
            <button type="button" className="analytics-year-bar" popoverTarget={`${chartId}-${point.year}`} aria-label={`${point.year}: ${point.trips} ${tripLabel}, ${point.destinations} ${t("จุดหมาย")}`} onClick={event => {
              event.preventDefault();
              const popover = document.getElementById(`${chartId}-${point.year}`);
              if (!popover) return;
              if (popover.matches(":popover-open")) { popover.hidePopover(); return; }
              popover.showPopover();
              const anchor = (event.currentTarget.querySelector(".analytics-year-bar-fill") || event.currentTarget).getBoundingClientRect();
              const box = popover.getBoundingClientRect();
              const left = Math.max(12, Math.min(window.innerWidth - box.width - 12, anchor.left + anchor.width / 2 - box.width / 2));
              const above = anchor.top - box.height - 10;
              const top = Math.max(12, Math.min(window.innerHeight - box.height - 12, above >= 12 ? above : anchor.bottom + 10));
              popover.style.left = `${left}px`;
              popover.style.top = `${top}px`;
              popover.dataset.side = above >= 12 ? "above" : "below";
              popover.style.setProperty("--popover-arrow-x", `${Math.max(18, Math.min(box.width - 18, anchor.left + anchor.width / 2 - left))}px`);
            }}>
              <span className="analytics-year-bar-fill" style={{ height: `${Math.max(4, point.trips / maxTrips * 100)}%` }}><b>{point.trips}</b></span>
              <strong>{point.year}</strong>
            </button>
            <div id={`${chartId}-${point.year}`} popover="auto" className="analytics-year-popover">
              <button type="button" popoverTarget={`${chartId}-${point.year}`} popoverTargetAction="hide" aria-label={t("ปิด")}><X size={18} /></button>
              <div className="analytics-year-popover-content">
              <h3><CalendarDays size={18} />{point.year}</h3>
              <p className="is-mint"><i><MapPin size={17} /></i><span>{t("จุดหมายที่ไป")}</span><b>{point.destinations} {t("ที่")}</b></p>
              <p className="is-blue"><i><Luggage size={17} /></i><span>{t("การเดินทาง")}</span><b>{point.trips} {tripLabel}</b></p>
              <p className="is-orange"><i><WalletCards size={17} /></i><span>{t("ค่าใช้จ่ายรวม")}</span><b>{money(point.totalExpense)}</b></p>
              <small>{t("นับจุดหมายไม่ซ้ำภายในปี จากเมืองหรือจังหวัดของทริป")}</small>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TravelAnalyticsDashboard({
  datasets,
  badges,
  refreshRequestRef,
  notify,
  createTrip,
}: {
  datasets: TravelAnalyticsCollection;
  badges: TravelBadgeCollection;
  refreshRequestRef: { current: (() => Promise<void>) | null };
  notify: (message: string) => void;
  createTrip: () => void;
}) {
  const t = useT();
  const lang = useContext(LanguageContext);
  const [analytics, setAnalytics] = useState(datasets);
  const router = useRouter();
  const [scope, setScope] = useState<TravelAnalyticsScope>("all");
  const [refreshing, setRefreshing] = useState(false);
  const data = analytics[scope];
  const refreshAnalytics = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const response = await fetch("/api/analytics", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error || "รีเฟรชไม่สำเร็จ กรุณาลองอีกครั้ง");
      }
      setAnalytics(body as TravelAnalyticsCollection);
      notify(t("อัปเดตสถิติล่าสุดแล้ว"));
    } catch (error) {
      notify(t(
        error instanceof Error
          ? error.message
          : "รีเฟรชไม่สำเร็จ กรุณาลองอีกครั้ง",
      ));
    } finally {
      setRefreshing(false);
    }
  }, [notify, refreshing, t]);
  useEffect(() => {
    refreshRequestRef.current = refreshAnalytics;
    return () => {
      if (refreshRequestRef.current === refreshAnalytics) refreshRequestRef.current = null;
    };
  }, [refreshAnalytics, refreshRequestRef]);
  const money = (value: number) => `฿${bahtFormat(value)}`;
  const rankedCountries = data.countries.filter(item => item.countryCode !== "TH");
  const maxCountryTrips = Math.max(
    1,
    ...rankedCountries.map((item) => item.trips),
  );
  const maxDestinationTrips = Math.max(
    1,
    ...data.destinations.map((item) => item.trips),
  );
  const flightInsights = data.flights;
  const ranking = scope === "domestic" ? data.destinations.slice(0, 10) : rankedCountries;
  const topAirline = flightInsights.airlines[0];
  const topPeriod = flightInsights.periods.filter(period => period.flights > 0).sort((a, b) => b.flights - a.flights)[0];
  const topRoute = flightInsights.routes[0];
  const topMonth = [...flightInsights.months].sort((a,b) => b.flights-a.flights || a.month-b.month)[0];
  const topCabin = [...flightInsights.cabins].sort((a,b) => b.flights-a.flights)[0];
  const peakYear = [...data.years].sort((a,b) => b.trips-a.trips || b.year-a.year)[0];
  const firstTravelYear = [...data.years].sort((a, b) => a.year - b.year)[0];
  const favoriteDestination = [...data.destinations].sort((a, b) => b.trips - a.trips || a.nameTh.localeCompare(b.nameTh, "th"))[0];
  const monthLabel = topMonth ? new Intl.DateTimeFormat(lang === "EN" ? "en" : "th", {month:"long"}).format(new Date(2020, topMonth.month-1, 1)) : t("ยังไม่มีข้อมูล");
  const moreInsights = [
    {label:"เดือนที่บินบ่อย",value:monthLabel,detail:topMonth ? `${topMonth.flights} ${t("เที่ยว")}` : "—",Icon:CalendarDays,tone:"orange"},
    {label:"ชั้นโดยสารที่ใช้บ่อย",value:topCabin?.name || t("ยังไม่มีข้อมูล"),detail:topCabin ? `${topCabin.flights} ${t("เที่ยว")}` : "—",Icon:Luggage,tone:"blue"},
    {label:"เวลาบินเฉลี่ย",value:flightInsights.totals.averageDurationHours > 0 ? `${flightInsights.totals.averageDurationHours.toFixed(1)} ${lang === "EN" ? "hrs" : "ชม."}` : "—",detail:lang === "EN" ? "Per flight segment" : "ต่อช่วงบินที่มีข้อมูล",Icon:Clock,tone:"mint"},
    {label:"ปีที่เที่ยวมากที่สุด",value:peakYear ? String(peakYear.year) : "—",detail:peakYear ? `${peakYear.trips} ${t("ทริป")}` : "—",Icon:CalendarDays,tone:"orange"},
    {label:"ทริปเฉลี่ยต่อปี",value:data.years.length ? (data.totals.trips/data.years.length).toFixed(1) : "—",detail:lang === "EN" ? "Across active travel years" : "เฉพาะปีที่มีทริป",Icon:ChartNoAxesColumnIncreasing,tone:"blue"},
    {label:"ช็อปปิ้งเฉลี่ยต่อทริป",value:money(data.totals.averageShoppingExpense),detail:lang === "EN" ? "Your share" : "เฉพาะส่วนของเรา",Icon:WalletCards,tone:"mint"},
    {label:"ค่าเที่ยวเฉลี่ยต่อทริป",value:money(data.totals.averageTravelExpense),detail:lang === "EN" ? "Your share, excluding shopping" : "ส่วนของเรา ไม่รวมช็อปปิ้ง",Icon:MapPin,tone:"orange"},
    {label:"เมืองที่กลับไปบ่อย",value:favoriteDestination ? (lang === "EN" ? favoriteDestination.nameEn : favoriteDestination.nameTh) : "—",detail:favoriteDestination ? `${favoriteDestination.trips} ${t("ทริป")}` : t("ยังไม่มีข้อมูล"),Icon:MapPin,tone:"blue"},
    {label:"ปีแรกที่มีทริป",value:firstTravelYear ? String(firstTravelYear.year) : "—",detail:lang === "EN" ? "From your recorded trips" : "จากทริปที่บันทึกไว้",Icon:CalendarDays,tone:"mint"},
    {label:"สายการบินที่เคยใช้",value:String(flightInsights.airlines.filter(airline => airline.name !== "ไม่ระบุ").length),detail:lang === "EN" ? "Distinct recorded airlines" : "สายการบินไม่ซ้ำกัน",Icon:Plane,tone:"orange"},
    {label:"เส้นทางบินที่เคยไป",value:String(flightInsights.routes.length),detail:lang === "EN" ? "Distinct recorded routes" : "เส้นทางที่บันทึก ไม่ซ้ำกัน",Icon:Navigation,tone:"blue"},
    {label:"ทริปที่มีเที่ยวบิน",value:data.totals.trips ? `${Math.round(flightInsights.totals.trips / data.totals.trips * 100)}%` : "—",detail:`${flightInsights.totals.trips} / ${data.totals.trips} ${t("ทริป")}`,Icon:Luggage,tone:"mint"},
    {label:"สัดส่วนช็อปปิ้ง",value:data.totals.expense > 0 ? `${Math.round(data.totals.shoppingExpense / data.totals.expense * 100)}%` : "—",detail:lang === "EN" ? "Of your recorded spending" : "จากค่าใช้จ่ายส่วนของเรา",Icon:WalletCards,tone:"orange"},
  ];
  const locationCount = scope === "domestic" ? data.totals.destinations : data.totals.countries;
  const scopeOptions: TripFilterOption<TravelAnalyticsScope>[] = [
    { value: "all", label: t("ทั้งหมด"), Icon: Luggage, count: analytics.all.totals.trips, tone: "all" },
    { value: "domestic", label: t("ภายในประเทศ"), Icon: MapPin, count: analytics.domestic.totals.trips, tone: "domestic" },
    { value: "international", label: t("ต่างประเทศ"), Icon: Globe2, count: analytics.international.totals.trips, tone: "international" },
  ];
  const scopeFilter = <TripSegmentedFilter value={scope} options={scopeOptions} onChange={setScope} ariaLabel={t("กรองสถิติการเดินทาง")} tripLabel={t("ทริป")} className="analytics-type-options" />;
  const badgeSection = <TravelBadgesPage collection={badges} embedded highlightScope={scope} progressCard={<TravelBadgeProgressCard unlocked={badges.badges.filter(badge => badge.unlocked).length} total={badges.badges.length} onClick={() => router.push(badgesHrefForScope(scope))} />} />;
  const analyticsHero = <PageIntro
    title={t("ความทรงจำของเรา")}
    titleIcon={<NavIcon name="stats" filled width={22} height={22} aria-hidden="true" />}
    subtitle={t("เก็บทุกการเดินทาง ให้เป็นเรื่องราวที่สวยงามเสมอ")}
  />;

  if (refreshing) return <div className="screen analytics-screen analytics-redesign">{analyticsHero}{scopeFilter}<FetchSkeleton rows={5} label={t("กำลังอัปเดต…")} /></div>;

  if (!data.totals.trips)
    return (
      <div className="screen analytics-screen analytics-redesign">
        {analyticsHero}
        {scopeFilter}
        <EmptyState
          icon={ChartNoAxesColumnIncreasing}
          title="ยังไม่มีทริปที่ผ่านมาให้สรุป"
          description="เมื่อทริปจบแล้ว สถิติจะปรากฏที่หน้านี้โดยอัตโนมัติ"
          action="สร้างทริป"
          onClick={createTrip}
        />
      </div>
    );

  return (
    <div className="screen analytics-screen analytics-redesign">
      {analyticsHero}

      {scopeFilter}
      {badgeSection}

      <section className="analytics-memory-kpis" aria-label={t("สถิติการเดินทาง")}>
        <article className="is-orange"><i><Luggage size={24} /></i><div><strong>{data.totals.trips}</strong><b>{t("ทริปทั้งหมด")}</b></div></article>
        <article className="is-mint"><i><Globe2 size={24} /></i><div><strong>{locationCount}</strong><b>{t(scope === "domestic" ? "จังหวัดที่เคยไป" : "ประเทศที่เคยไป")}</b></div></article>
        <article className="is-pink"><i><MapPin size={24} /></i><div><strong>{data.totals.destinations}</strong><b>{lang === "EN" ? "Destinations" : "จุดหมาย"}</b></div></article>
        <article className="is-blue"><i><WalletCards size={24} /></i><div><strong title={money(data.totals.averageExpense)}>{money(data.totals.averageExpense)}</strong><b title={t("ค่าใช้จ่ายเฉลี่ยต่อทริป")}>{lang === "EN" ? "Avg. / trip" : "เฉลี่ยต่อทริป"}</b></div></article>
      </section>

      <div className="analytics-memory-grid">
        <section className="analytics-ranking-card">
          <div className="analytics-memory-section-head"><h2><ChartNoAxesColumnIncreasing size={18} />{scope === "domestic" ? (lang === "EN" ? "Top 10 most visited provinces" : "10 อันดับจังหวัดที่ไปบ่อยที่สุด") : t("ประเทศที่เราไปบ่อยที่สุด")}</h2></div>
          <div className="analytics-ranking-list">
            {!ranking.length && <p className="page-sub">{t("ยังไม่มีข้อมูล")}</p>}
            {ranking.map((item, index) => {
              const domestic = "nameTh" in item;
              const label = domestic ? (lang === "EN" ? item.nameEn : item.nameTh) : item.country;
              const count = item.trips;
              const maximum = domestic ? maxDestinationTrips : maxCountryTrips;
              return <div key={domestic ? item.id : item.country}><b>{index + 1}</b><i>{domestic ? <MapPin size={15} /> : countryByCode(item.countryCode) ? <CountryFlagImage code={item.countryCode} label={label} /> : "🌍"}</i><span><strong>{label}</strong><em><u style={{ width: `${count / maximum * 100}%` }} /></em></span><small>{count} {t("ทริป")}</small></div>;
            })}
          </div>
        </section>

        <section className="analytics-year-card">
          <div className="analytics-memory-section-head"><h2><ArrowUp size={18} />{t("การเดินทางในแต่ละปี")}</h2></div>
          <AnalyticsYearTrend key={scope} years={data.years} money={money} tripLabel={t("ทริป")} />
          <div className="analytics-year-summary"><span><i><Plane size={18} /></i><b>{flightInsights.totals.segments}</b><small>{t("ช่วงบินทั้งหมด")}</small></span><span><i><CalendarDays size={18} /></i><b>{data.years.length}</b><small>{t("ปีที่มีทริป")}</small></span></div>
        </section>
      </div>

      <section className="analytics-insights">
        <div className="analytics-memory-section-head"><h2><Sun size={18} />{t("อินไซต์การเดินทางของเรา")}</h2></div>
        <div>
          <article className="is-orange"><i><Plane size={20} /></i><span><small>{t("สายการบินที่ใช้บ่อย")}</small><strong>{topAirline?.name || t("ยังไม่มีข้อมูล")}</strong><em>{topAirline ? `${topAirline.flights} ${t("เที่ยว")}` : "—"}</em></span></article>
          <article className="is-blue"><i><Moon size={20} /></i><span><small>{t("ช่วงเวลาที่บินบ่อย")}</small><strong>{topPeriod ? t(topPeriod.label) : t("ยังไม่มีข้อมูล")}</strong><em>{topPeriod ? `${topPeriod.flights} ${t("เที่ยว")}` : "—"}</em></span></article>
          <article className="is-mint"><i><Navigation size={20} /></i><span><small>{t("เส้นทางที่บินบ่อย")}</small><strong>{topRoute?.route || t("ยังไม่มีข้อมูล")}</strong><em>{topRoute ? `${topRoute.flights} ${t("เที่ยว")}` : "—"}</em></span></article>
          {moreInsights.map(({label,value,detail,Icon,tone}) => <article className={`is-${tone}`} key={label}><i><Icon size={20} /></i><span><small title={t(label)}>{t(label)}</small><strong title={value}>{value}</strong><em title={detail}>{detail}</em></span></article>)}
        </div>
      </section>
    </div>
  );
}

function CompactTripCard({
  trip,
  now,
  selectTrip,
  manageCollaborators,
  toggleFavorite,
  favoriteBusy = false,
  priority = false,
}: {
  trip: Trip;
  now: number;
  selectTrip: (trip: Trip) => void;
  manageCollaborators: (trip: Trip) => void;
  toggleFavorite: (trip: Trip) => void;
  favoriteBusy?: boolean;
  priority?: boolean;
}) {
  const t = useT();
  const temporal = tripTemporalStatus(trip, now);
  const budget = Number(trip.budget_thb || 0);
  const actualSpent = Number(trip.actual_spent_thb || 0);
  const amountState = Math.round(actualSpent * 100) === Math.round(budget * 100)
    ? "is-budget-placeholder"
    : actualSpent > budget
      ? "is-over-budget"
      : "is-actual-spent";
  const ongoing = temporal.ongoing;
  const past = temporal.past;
  const status = past
    ? t("ผ่านมาแล้ว")
    : ongoing
      ? t("กำลังเดินทาง")
      : t(tripDaysUntilLabel(temporal.daysUntil));
  return (
    <article
      id={`trip-card-${trip.id}`}
      className={`compact-trip-card ${ongoing ? "is-ongoing" : past ? "is-past" : "is-upcoming"} ${trip.members?.length ? "has-shared-members" : ""}`}
    >
      <button
        className="compact-trip-link"
        onClick={() => selectTrip(trip)}
        aria-label={`${t("ทริปทั้งหมด")} ${trip.name}`}
      />
      {!past && trip.has_incomplete_setup && (
        <i
          className="notification-dot compact-trip-notification-dot"
          aria-label={t("ข้อมูลทริปยังไม่ครบ")}
        />
      )}
      <div className="compact-trip-cover">
        <TripCoverArt record={trip} sizes="(max-width: 600px) 42vw, 180px" priority={priority} />
        <TripFavoriteButton favorite={Boolean(trip.is_favorite)} onToggle={() => toggleFavorite(trip)} disabled={favoriteBusy} />
        {ongoing ? <span className="compact-trip-status">
          <Navigation size={12} />
          <span>{status}</span>
        </span> : <TripCountdownBadge label={status} tone={past ? "past" : "upcoming"} />}
        {past && <TripRatingBadge trip={trip} variant="compact" />}
      </div>
      <div className="compact-trip-body">
        <h3>{trip.name}</h3>
        <p><TripDestinationLines trip={trip}/></p>
        <TripCardFacts trip={trip} />
        <TripCardFlights trip={trip} />
        <div className="compact-trip-meta">
          <span className="is-budget-placeholder">
            <PiggyBank size={12} />
            {t("งบ")} ฿{budget.toLocaleString("th-TH", { maximumFractionDigits: 2 })}
          </span>
          <span className={amountState}>
            <Wallet size={12} />
            {t("ใช้ไป")} ฿{actualSpent.toLocaleString("th-TH", { maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>
      <SharedTripAvatars
        members={trip.members}
        companions={trip.companions}
        variant="compact"
        limit={3}
        onClick={() => manageCollaborators(trip)}
        actionLabel={t("ผู้ร่วมทริป")}
      />
    </article>
  );
}

function TripsDirectory({
  notify,
  initialFilters,
  initialData,
  revision,
  selectTrip,
  manageCollaborators,
  createTrip,
  onRefreshComplete,
}: {
  initialFilters: TripFilters;
  notify: (message: string) => void;
  initialData?: { items: Trip[]; total: number; years: number[]; filterMembers?: TripFilterMember[]; hasMore: boolean; statusCounts?: Record<TripStatus,number> };
  revision: number;
  selectTrip: (trip: Trip, origin: string) => void;
  manageCollaborators: (trip: Trip) => void;
  createTrip: () => void;
  onRefreshComplete?: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const validStatus = (value: string): TripStatus =>
    ["upcoming", "past", "favorite"].includes(value)
      ? (value as TripStatus)
      : "all";
  const validType = (value: string): TripType =>
    ["domestic", "international"].includes(value)
      ? (value as TripType)
      : "all";
  const [status, setStatus] = useState<TripStatus>(() =>
    validStatus(initialFilters.status),
  );
  const [tripType, setTripType] = useState<TripType>(() =>
    validType(initialFilters.type),
  );
  const [dateFrom, setDateFrom] = useState(() => filterDate(initialFilters.from));
  const [dateTo, setDateTo] = useState(() => filterDate(initialFilters.to));
  const [selectedMembers, setSelectedMembers] = useState(() => parseMemberFilter(initialFilters.member || ""));
  const [draftMembers, setDraftMembers] = useState(selectedMembers);
  const [flights, setFlights] = useState(() => flightFilter(initialFilters.flights));
  const [draftFlights, setDraftFlights] = useState(flights);
  const [filterMembers, setFilterMembers] = useState<TripFilterMember[]>(initialData?.filterMembers || []);
  const [queryText, setQueryText] = useState(initialFilters.q || "");
  const [sort, setSort] = useState(() => normalizeTripSort(initialFilters.sort));
  const [sortOpen, setSortOpen] = useState(false);
  const [items, setItems] = useState<Trip[]>(() =>
    applyCachedTripReviewSummaries(initialData?.items || []),
  );
  const [statusCounts,setStatusCounts]=useState<Record<TripStatus,number>>(()=>initialData?.statusCounts||{all:initialData?.total||0,ongoing:0,upcoming:0,past:0,favorite:0});
  const [favoriteBusyId,setFavoriteBusyId]=useState<string|null>(null);
  const [favoriteError,setFavoriteError]=useState("");
  const [hasMore, setHasMore] = useState(Boolean(initialData?.hasMore));
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [draftTripType,setDraftTripType]=useState<TripType>(()=>validType(initialFilters.type));
  const [draftFrom, setDraftFrom] = useState(dateFrom);
  const [draftTo, setDraftTo] = useState(dateTo);
  const invalidDateRange = Boolean(draftFrom && draftTo && draftFrom > draftTo);
  const [loading, setLoading] = useState(!initialData);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState("");
  const filterKey = JSON.stringify([status, tripType, dateFrom, dateTo, selectedMembers, flights, queryText.trim(), sort]);
  const [loadedFilterKey, setLoadedFilterKey] = useState(filterKey);
  const [directoryError, setDirectoryError] = useState("");
  const previousQueryRef = useRef(queryText);
  const directoryLoading = loading || filterKey !== loadedFilterKey;
  const [refreshToken, setRefreshToken] = useState(0);
  const [now] = useState(() => Date.now());
  const skipInitialFetch = useRef(Boolean(initialData));
  const hasContentRef = useRef(Boolean(initialData));
  const visibleTripCountRef = useRef(Math.max(20, initialData?.items.length || Math.min(200, Number(initialFilters.loaded) || 20)));
  const activeFiltersRef = useRef(JSON.stringify([status, tripType, dateFrom, dateTo, selectedMembers, flights, queryText.trim(), sort]));
  const directoryRequestRef = useRef(0);
  const refreshingDirectoryRef = useRef(false);
  const loadMoreControllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => loadMoreControllerRef.current?.abort(), []);
  const lastRestoreRefreshRef = useRef(0);
  const restoredFocusRef = useRef(false);
  useEffect(()=>{if(!filtersOpen&&!sortOpen)return;const root=document.documentElement;root.classList.add("confirm-open");return()=>root.classList.remove("confirm-open")},[filtersOpen,sortOpen]);
  const focusTripId = /^[0-9a-f-]{36}$/i.test(initialFilters.focus)
    ? initialFilters.focus
    : "";
  const openTrip = (trip: Trip) => {
    const params = new URLSearchParams(window.location.search);
    params.set("focus", trip.id);
    params.set("loaded", String(Math.max(20, items.length)));
    const origin = `/trips?${params.toString()}`;
    window.history.replaceState(window.history.state, "", origin);
    selectTrip(trip, origin);
  };
  useEffect(() => {
    const restoreLatestTrips = () => {
      if (tripListCache?.length) {
        const cachedById = new Map(
          tripListCache.map((trip) => [trip.id, trip]),
        );
        setItems((current) =>
          applyCachedTripReviewSummaries(
            current.map((trip) => cachedById.get(trip.id) || trip),
          ),
        );
      } else {
        setItems((current) => applyCachedTripReviewSummaries(current));
      }
      const now = Date.now();
      if (now - lastRestoreRefreshRef.current < 180) return;
      lastRestoreRefreshRef.current = now;
      setRefreshToken((value) => value + 1);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) restoreLatestTrips();
    };
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("popstate", restoreLatestTrips);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("popstate", restoreLatestTrips);
    };
  }, []);
  useEffect(() => {
    if (loading || restoredFocusRef.current || !focusTripId) return;
    const target = document.getElementById(`trip-card-${focusTripId}`);
    if (!target) return;
    restoredFocusRef.current = true;
    const timer = window.setTimeout(() => {
      target.scrollIntoView({ block: "center", behavior: "auto" });
      target
        .querySelector<HTMLElement>(".compact-trip-link")
        ?.focus({ preventScroll: true });
      const url = new URL(window.location.href);
      url.searchParams.delete("focus");
      url.searchParams.delete("loaded");
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}`,
      );
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusTripId, items, loading]);
  useEffect(() => {
    if (skipInitialFetch.current) {
      skipInitialFetch.current = false;
      return;
    }
    const controller = new AbortController();
    const requestId = ++directoryRequestRef.current;
    loadMoreControllerRef.current?.abort();
    loadMoreControllerRef.current = null;
    setLoadingMore(false);
    setLoadMoreError("");
    const filterKey = JSON.stringify([status, tripType, dateFrom, dateTo, selectedMembers, flights, queryText.trim(), sort]);
    if (activeFiltersRef.current !== filterKey) {
      visibleTripCountRef.current = 20;
      activeFiltersRef.current = filterKey;
    }
    refreshingDirectoryRef.current = true;
    const searchChanged = previousQueryRef.current !== queryText;
    previousQueryRef.current = queryText;
    const timer = window.setTimeout(
      async () => {
        setLoading(true);
        setDirectoryError("");
        const params = new URLSearchParams({
          mode: "list",
          status,
          type: tripType,
          sort,
          limit: "20",
          offset: "0",
        });
        if (dateFrom) params.set("from", dateFrom);
        if (dateTo) params.set("to", dateTo);
        if (selectedMembers.length) params.set("member", selectedMembers.join(","));
        if (flights !== "all") params.set("flights", flights);
        if (queryText.trim()) params.set("q", queryText.trim());
        const visibleParams = new URLSearchParams(params);
        visibleParams.delete("mode");
        visibleParams.delete("limit");
        visibleParams.delete("offset");
        if (status === "all") visibleParams.delete("status");
        if (tripType === "all") visibleParams.delete("type");
        if (sort === "latest") visibleParams.delete("sort");
        // This list already fetches its own API. Do not start a second server
        // navigation for the same filters and wait for both responses.
        try {
          if (window.location.pathname === "/trips") {
            window.history.replaceState(window.history.state, "", visibleParams.size ? `/trips?${visibleParams}` : "/trips");
          }
          const data = await fetchTripDirectoryWindow<Trip>(params, visibleTripCountRef.current, controller.signal);
          if (controller.signal.aborted || requestId !== directoryRequestRef.current) return;
          const nextItems = applyCachedTripReviewSummaries(
            Array.isArray(data.items) ? data.items : [],
          );
          const nextIds = new Set(nextItems.map((trip) => trip.id));
          tripListCache = [
            ...nextItems,
            ...(tripListCache || []).filter((trip) => !nextIds.has(trip.id)),
          ];
          setItems(nextItems);
          visibleTripCountRef.current = Math.max(20, nextItems.length);
          setFilterMembers(data.filterMembers || []);
          if(data.statusCounts)setStatusCounts({all:Number(data.statusCounts.all||0),ongoing:Number(data.statusCounts.ongoing||0),upcoming:Number(data.statusCounts.upcoming||0),past:Number(data.statusCounts.past||0),favorite:Number(data.statusCounts.favorite||0)});
          setHasMore(Boolean(data.hasMore));
          hasContentRef.current = true;
        } catch (error) {
          if (controller.signal.aborted || requestId !== directoryRequestRef.current) return;
          if (!controller.signal.aborted && requestId === directoryRequestRef.current) setDirectoryError(error instanceof Error ? error.message : "โหลดทริปไม่สำเร็จ");
          if (
            (error as Error).name !== "AbortError" &&
            !hasContentRef.current
          ) {
            setItems([]);
            setHasMore(false);
          }
        } finally {
          if (!controller.signal.aborted && requestId === directoryRequestRef.current) {
            setLoadedFilterKey(filterKey);
            refreshingDirectoryRef.current = false;
            setLoading(false);
            onRefreshComplete?.();
          }
        }
      },
      searchChanged ? 250 : 0,
    );
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    status,
    tripType,
    dateFrom,
    dateTo,
    selectedMembers,
    flights,
    queryText,
    sort,
    revision,
    refreshToken,
    router,
    initialFilters.q,
    onRefreshComplete,
  ]);
  async function loadMore() {
    if (!hasMore || directoryLoading || loadMoreControllerRef.current || refreshingDirectoryRef.current) return;
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;
    const requestId = directoryRequestRef.current;
    setLoadingMore(true);
    setLoadMoreError("");
    const params = new URLSearchParams({
      mode: "list",
      status,
      type: tripType,
      sort,
      limit: "20",
      offset: String(items.length),
    });
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    if (selectedMembers.length) params.set("member", selectedMembers.join(","));
    if (flights !== "all") params.set("flights", flights);
    if (queryText.trim()) params.set("q", queryText.trim());
    try {
      const data = await fetchTripDirectoryPage(params, controller.signal);
      if (controller.signal.aborted || requestId !== directoryRequestRef.current) return;
      const existingIds = new Set(items.map(trip => trip.id));
      const nextItems: Trip[] = (Array.isArray(data.items) ? data.items : []).filter((trip: Trip) => {
        if (existingIds.has(trip.id)) return false;
        existingIds.add(trip.id);
        return true;
      });
      if (!nextItems.length && data.hasMore) throw new Error(t("โหลดทริปไม่สำเร็จ"));
      visibleTripCountRef.current = items.length + nextItems.length;
      setItems((current) => [...current, ...nextItems]);
      setHasMore(Boolean(data.hasMore));
    } catch (error) {
      if (!controller.signal.aborted && requestId === directoryRequestRef.current) setLoadMoreError(error instanceof Error ? error.message : t("โหลดทริปไม่สำเร็จ"));
    } finally {
      if (loadMoreControllerRef.current === controller) {
        loadMoreControllerRef.current = null;
        setLoadingMore(false);
      }
    }
  }
  async function toggleFavorite(trip: Trip) {
    if (favoriteBusyId) return;
    const favorite = !trip.is_favorite;
    setFavoriteBusyId(trip.id);
    setFavoriteError("");
    setItems((current) => current.map((item) => item.id === trip.id ? { ...item, is_favorite: favorite } : item));
    try {
      const response = await fetch(`/api/trips/${trip.id}/favorite`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ favorite }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "บันทึกรายการโปรดไม่สำเร็จ");
      sessionStorage.setItem("bn-trip-favorites-changed", "1");
      if (tripListCache) tripListCache = tripListCache.map((item) => item.id === trip.id ? { ...item, is_favorite: favorite } : item);
      if (dashboardSnapshotCache) dashboardSnapshotCache = {
        ...dashboardSnapshotCache,
        trips: dashboardSnapshotCache.trips.map((item) => item.id === trip.id ? { ...item, is_favorite: favorite } : item),
      };
      setStatusCounts((current) => ({ ...current, favorite: Math.max(0, current.favorite + (favorite ? 1 : -1)) }));
      if (status === "favorite" && !favorite) setRefreshToken((value) => value + 1);
      notify(favorite ? "เพิ่มทริปในรายการโปรดแล้ว" : "นำทริปออกจากรายการโปรดแล้ว");
    } catch (error) {
      setItems((current) => current.map((item) => item.id === trip.id ? { ...item, is_favorite: Boolean(trip.is_favorite) } : item));
      setFavoriteError(error instanceof Error ? error.message : "บันทึกรายการโปรดไม่สำเร็จ");
    } finally {
      setFavoriteBusyId(null);
    }
  }
  const statuses: TripFilterOption<TripStatus>[] = [
    {value:"all",label:t("ทั้งหมด"),Icon:Luggage,count:statusCounts.all,tone:"all"},
    {value:"upcoming",label:t("กำลังจะไป"),Icon:Plane,count:statusCounts.upcoming,tone:"upcoming"},
    {value:"past",label:t("ที่ผ่านมา"),Icon:CheckCircle2,count:statusCounts.past,tone:"past"},
    {value:"favorite",label:t("ติดดาว"),Icon:Heart,count:statusCounts.favorite,tone:"favorite"},
  ];
  const tripTypes:Array<{value:TripType;label:string;Icon:typeof Luggage}>=[
    {value:"all",label:"ทั้งหมด",Icon:Luggage},
    {value:"domestic",label:"ในประเทศ",Icon:MapPin},
    {value:"international",label:"ต่างประเทศ",Icon:Globe2},
  ];
  const hasActiveTripFilters=flights!=="all"||tripType!=="all"||Boolean(dateFrom||dateTo)||selectedMembers.length>0;
  const firstPastTripIndex = status === "all" && sort === "latest"
    ? items.findIndex((trip) => tripTemporalStatus(trip, now).past)
    : -1;
  return (
    <>
      <div className="screen trips-directory">
      <PageIntro title={t("ทริป")} titleIcon={<NavIcon name="trip" filled width={22} height={22} aria-hidden="true" />} subtitle={t("เก็บทุกการเดินทาง ไว้ในที่เดียว")}/>
      <div className="trip-directory-search-row">
          <label className="trip-search trip-ideas-search trip-directory-search">
            <Search size={20} />
            <input
              type="search"
              value={queryText}
              onChange={(event) => setQueryText(event.target.value)}
              placeholder={t("ค้นหาทริป เมือง หรือประเทศ")}
              aria-label={t("ค้นหาทริป เมือง หรือประเทศ")}
            />
            {queryText && (
              <button
                type="button"
                onClick={() => setQueryText("")}
                aria-label={t("ยกเลิก")}
              >
                <X size={15} />
              </button>
            )}
          </label>
          <button className={`trip-directory-filter-toggle ${filtersOpen||hasActiveTripFilters?"active":""}`} type="button" onClick={()=>{setDraftFlights(flights);setDraftTripType(tripType);setDraftFrom(dateFrom);setDraftTo(dateTo);setDraftMembers([...selectedMembers]);setFiltersOpen(true)}} aria-expanded={filtersOpen} aria-label={t("ตั้งค่าตัวกรอง")}><Settings2 size={21}/>{hasActiveTripFilters?<i className="notification-dot trip-directory-filter-dot" aria-label={t("กำลังใช้ตัวกรอง")}/>:null}</button>
          <button className={`trip-directory-filter-toggle ${sortOpen || sort !== "latest" ? "active" : ""}`} type="button" onClick={() => setSortOpen(true)} aria-expanded={sortOpen} aria-label={t("เรียงลำดับทริป")} title={t("เรียงลำดับทริป")}><ArrowDownUp size={21}/>{sort !== "latest" && <i className="notification-dot trip-directory-filter-dot" aria-label={t("กำลังใช้การเรียงลำดับ")}/>}</button>
          <button className="trip-directory-add-button" type="button" onClick={createTrip} aria-label={t("สร้างทริปใหม่")} title={t("สร้างทริปใหม่")}><Plus size={21}/></button>
      </div>
      {sortOpen && <BottomSheet className="trip-sort-sheet" title={t("เรียงลำดับทริป")} subtitle={t("เลือกแล้วแสดงผลทันที โดยใช้ตัวกรองเดิมของคุณ")} onClose={() => setSortOpen(false)}>
        <div className="trip-sort-options" role="group" aria-label={t("วิธีเรียงลำดับทริป")}>
          {TRIP_SORT_OPTIONS.map(option => <button type="button" key={option.value} className={sort === option.value ? "active" : ""} aria-pressed={sort === option.value} onClick={() => { setSort(option.value); setSortOpen(false); }}>
            <span><strong>{t(option.label)}</strong><small>{t(option.description)}</small></span><CheckCircle2 size={20} aria-hidden="true"/>
          </button>)}
        </div>
      </BottomSheet>}
      {filtersOpen&&(
        <BottomSheet
          title={t("เลือกตัวกรองทริป")}
          subtitle={t("เลือกช่วงวันที่ เที่ยวบิน และผู้ร่วมทริป แล้วกดแสดงผล")}
          closeLabel={t("ยกเลิก")}
          onClose={()=>setFiltersOpen(false)}
          onSubmit={(event)=>{event.preventDefault();if(invalidDateRange)return;setFlights(draftFlights);setTripType(draftTripType);setDateFrom(draftFrom);setDateTo(draftTo);setSelectedMembers([...draftMembers]);setFiltersOpen(false)}}
          className="trip-directory-filter-sheet"
          bodyClassName="bottom-sheet-body trip-directory-filter-body"
          submitLabel={t("แสดงผล")}
          submitDisabled={invalidDateRange}
          deleteLabel={t("รีเซ็ตตัวกรอง")}
          deleteIcon={<RotateCcw size={18}/>}
          onDelete={()=>{setFlights("all");setDraftFlights("all");setDraftTripType("all");setDraftFrom("");setDraftTo("");setDraftMembers([]);setSelectedMembers([]);setTripType("all");setDateFrom("");setDateTo("");setFiltersOpen(false)}}
        >
          <section className="trip-directory-filter-section">
            <h3>{t("ประเภททริป")}</h3>
            <div className="trip-type-options status-filter trip-directory-type-options" role="group" aria-label={t("ประเภททริป")}>
              {tripTypes.map(({value,label,Icon})=><button type="button" key={value} className={`${draftTripType===value?"active":""} status-${value}`} onClick={()=>setDraftTripType(value)} aria-pressed={draftTripType===value}><Icon size={24}/><span><strong>{t(label)}</strong></span></button>)}
            </div>
          </section>
          <section className="trip-directory-filter-section">
            <h3>{t("ช่วงวันที่เดินทาง")}</h3>
            <div className="form-row trip-directory-date-range">
              <div className="field">
                <label>{t("ตั้งแต่วันที่")}</label>
                <NativeDateTimeInput name="filterFrom" type="date" label={t("ตั้งแต่วันที่")} defaultValue={dateFrom} value={draftFrom} onValueChange={setDraftFrom}/>
              </div>
              <div className="field">
                <label>{t("ถึงวันที่")}</label>
                <NativeDateTimeInput name="filterTo" type="date" label={t("ถึงวันที่")} defaultValue={dateTo} value={draftTo} min={draftFrom || undefined} onValueChange={setDraftTo}/>
              </div>
            </div>
            {invalidDateRange ? <p role="alert" className="trip-favorite-error">{t("วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น")}</p> : null}
          </section>
          <TripMemberFilter members={filterMembers} selected={draftMembers} onChange={setDraftMembers} />
          <section className="trip-directory-filter-section">
            <div className="field">
              <label htmlFor="trip-flight-filter">{t("เที่ยวบิน")}</label>
              <select id="trip-flight-filter" value={draftFlights} onChange={event => setDraftFlights(flightFilter(event.target.value))}>
                <option value="all">{t("ทั้งหมด")}</option>
                <option value="true">{t("มีเที่ยวบิน")}</option>
                <option value="false">{t("ไม่มีเที่ยวบิน")}</option>
              </select>
            </div>
          </section>
        </BottomSheet>
      )}
      <TripSegmentedFilter value={status} options={statuses} onChange={setStatus} ariaLabel={t("กรองทริปตามสถานะ")} tripLabel={t("ทริป")}/>
      {favoriteError ? <p className="trip-favorite-error" role="alert">{favoriteError}</p> : null}
      {directoryLoading ? (
        <div className="compact-trip-grid compact-trip-list-skeleton" role="status" aria-label={t("กำลังโหลดทริป…")}>
          {Array.from({length:4},(_,index)=><span className="compact-trip-skeleton-card" key={index}><i/><b><em/><em/><em/></b></span>)}
        </div>
      ) : directoryError ? <div role="alert" className="card"><p>{directoryError}</p><button type="button" onClick={() => { setLoading(true); setRefreshToken(value => value + 1); }}>{t("ลองอีกครั้ง")}</button></div> : items.length ? (
        <>
          <div className="compact-trip-grid">
            {items.map((trip, index) => (
              <Fragment key={trip.id}>
                {firstPastTripIndex > 0 && index === firstPastTripIndex ? (
                  <div className="trip-ideas-divider trip-directory-divider" role="separator" aria-label={t("ทริปที่ผ่านมาแล้ว")}>
                    <span />
                    <h2>{t("ทริปที่ผ่านมาแล้ว")}</h2>
                    <span />
                  </div>
                ) : null}
                <CompactTripCard trip={trip} now={now} priority={index<3} selectTrip={openTrip} manageCollaborators={manageCollaborators} toggleFavorite={toggleFavorite} favoriteBusy={favoriteBusyId === trip.id}/>
              </Fragment>
            ))}
          </div>
          {hasMore && (
            <AutoLoadMore key={filterKey} loading={loadingMore} error={loadMoreError} count={items.length} onLoad={loadMore} retryLabel={t("ลองอีกครั้ง")} fallbackLabel={t("โหลดเพิ่มเติม")} />
          )}
          {loadingMore ? <FetchSkeleton rows={2} label={t("กำลังโหลดทริป…")} /> : null}
        </>
      ) : (
        <EmptyState
          icon={Search}
          title={status === "favorite" && !queryText && tripType === "all" && !dateFrom && !dateTo && !selectedMembers.length && flights === "all" ? "ยังไม่มีทริปที่ติดดาว" : queryText || status !== "all" || tripType !== "all" || dateFrom || dateTo || selectedMembers.length || flights !== "all" ? "ไม่พบทริปที่ตรงกับตัวกรอง" : "ยังไม่มีทริป"}
          description={status === "favorite" && !queryText && tripType === "all" && !dateFrom && !dateTo && !selectedMembers.length && flights === "all" ? "กดหัวใจบนการ์ดทริปเพื่อเก็บไว้ที่นี่" : queryText || status !== "all" || tripType !== "all" || dateFrom || dateTo || selectedMembers.length || flights !== "all" ? "ลองเปลี่ยนคำค้นหาหรือตัวกรอง" : "สร้างทริปใหม่ แล้วเริ่มเติมสถานที่ที่อยากไปกัน"}
          action="สร้างทริป"
          onClick={createTrip}
        />
      )}
      </div>
      <button
        className="directory-fab"
        onClick={createTrip}
        aria-label={t("สร้างทริปใหม่")}
      >
        <Plus size={22} />
        <span>{t("สร้างทริปใหม่")}</span>
      </button>
    </>
  );
}

function TripHeader({
  toggleFavorite,
  favoriteBusy,
  trip,
  openReviews,
  manageMembers,
  goBack,
  editTrip,
}: {
  trip: Trip;
  openReviews?: () => void;
  toggleFavorite?: () => void;
  favoriteBusy?: boolean;
  manageMembers?: () => void;
  goBack?: () => void;
  editTrip?: () => void;
}) {
  const t = useT();
  const now = useMinuteClock();
  const ended = tripHasEnded(trip, now);
  const temporal = tripTemporalStatus(trip, now);
  const countdownLabel = !trip.outbound_departure_at
    ? t("ยังไม่กำหนดวัน")
    : temporal.ongoing
      ? t("กำลังเดินทาง")
      : t(tripDaysUntilLabel(temporal.daysUntil));
  return (
    <div className="trip-detail-head has-cover">
      <TripCoverCarousel key={JSON.stringify(tripCovers(trip))} record={trip} />
      {goBack && (
        <button className="trip-cover-back" type="button" onClick={goBack} aria-label={t("ย้อนกลับ")}>
          <ChevronLeft size={21} />
        </button>
      )}
      {(toggleFavorite || editTrip || ((trip.access_role === "owner" || trip.access_role === "admin") && manageMembers)) && (
        <div className="trip-cover-actions">
          {toggleFavorite && <button type="button" className={`trip-cover-favorite${trip.is_favorite ? " is-favorite" : ""}`} disabled={favoriteBusy} onClick={toggleFavorite} aria-pressed={Boolean(trip.is_favorite)} aria-label={trip.is_favorite ? "นำออกจากทริปที่ติดดาว" : "ติดดาวทริปนี้"}><Heart size={16} fill={trip.is_favorite ? "currentColor" : "none"} /></button>}
          {(trip.access_role === "owner" || trip.access_role === "admin") && manageMembers && <button type="button" onClick={manageMembers} aria-label={t("เชิญเพื่อนร่วมทริป")} title={t("เชิญเพื่อนร่วมทริป")}>
            <UserPlus size={20} />
          </button>}
          {editTrip && (trip.access_role === "owner" || trip.access_role === "admin") && <button type="button" onClick={editTrip} aria-label={t("แก้ไข")} title={t("แก้ไข")}>
            <Pencil size={20} />
          </button>}
        </div>
      )}
      <div
        className={`trip-cover-copy ${trip.members?.length ? "has-collaborators" : ""}`}
      >
        {!ended && (temporal.ongoing ? (
          <span className="trip-header-countdown is-ongoing"><CalendarDays size={12} />{countdownLabel}</span>
        ) : <TripCountdownBadge label={countdownLabel} />)}
        <h1 className="page-title">{trip.name}</h1>
        <span className="eyebrow"><TripDestinationLines trip={trip}/></span>
        <p className="page-sub">{tripHeaderRangeLabel(trip)}</p>
      </div>
      <SharedTripAvatars
        members={trip.members}
        companions={trip.companions}
        variant="header"
        limit={3}
        onClick={manageMembers}
        actionLabel={
          trip.access_role !== "owner" && trip.access_role !== "admin"
            ? t("ออกจากทริป")
            : t("จัดการผู้ร่วมทริป")
        }
      />
      {ended && (
        <TripRatingBadge
          trip={trip}
          variant="header"
          showEmpty
          onClick={openReviews}
        />
      )}
    </div>
  );
}

type TripSectionView = "plan" | "expenses" | "flights" | "insurance" | "stays" | "workspace" | "contents";
type TripCompletionStatus = {
  flightIncomplete: boolean;
  accommodationIncomplete: boolean;
  insuranceIncomplete: boolean;
  checklistIncomplete: boolean;
};
function useTripCompletionStatus(
  tripId: string,
  hasFlights: boolean,
  hasAccommodations: boolean,
  totalDays: number,
  countryCode?: string | null,
) {
  const [completion, setCompletion] = useState<TripCompletionStatus>({
    flightIncomplete: false,
    accommodationIncomplete: false,
    insuranceIncomplete: false,
    checklistIncomplete: false,
  });
  useEffect(() => {
    let active = true;
    async function loadCompletion() {
      try {
        const response = await fetch(`/api/trips/${tripId}/completion`, {
          cache: "no-store",
        });
        const body = await response.json();
        if (!active || !response.ok) return;
        setCompletion({
          flightIncomplete: Boolean(body.flightIncomplete),
          accommodationIncomplete: Boolean(body.accommodationIncomplete),
          insuranceIncomplete: Boolean(body.insuranceIncomplete),
          checklistIncomplete: Boolean(body.checklistIncomplete),
        });
      } catch {
        // Status dots are supplemental; navigation remains available offline.
      }
    }
    const handleChanged = (event: Event) => {
      const changedTripId = (event as CustomEvent<{ tripId?: string }>).detail?.tripId;
      if (!changedTripId || changedTripId === tripId) void loadCompletion();
    };
    void loadCompletion();
    window.addEventListener("trip-completion-changed", handleChanged);
    return () => {
      active = false;
      window.removeEventListener("trip-completion-changed", handleChanged);
    };
  }, [tripId, hasFlights, hasAccommodations, totalDays, countryCode]);
  return completion;
}

function TripSectionNav({
  trip,
  completion,
  active,
  select,
  workspaceTab,
}: {
  trip: Trip;
  completion: TripCompletionStatus;
  active: TripSectionView;
  select: (view: TripSectionView, workspaceTab?: WorkspaceTab) => void;
  workspaceTab?: WorkspaceTab;
}) {
  const t = useT();
  const [moreOpen, setMoreOpen] = useState(false);
  const [planImageOpen, setPlanImageOpen] = useState(false);
  const [confirmDownload, setConfirmDownload] = useState(false);
  const [downloadFile, setDownloadFile] = useState<File | null>(null);
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    if (!moreOpen) return;
    const root = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY;
    const previousPosition = body.style.position;
    const previousTop = body.style.top;
    const previousWidth = body.style.width;
    const alreadyLocked = root.classList.contains("sheet-open");
    root.classList.add("sheet-open");
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";
    return () => {
      body.style.position = previousPosition;
      body.style.top = previousTop;
      body.style.width = previousWidth;
      if (!alreadyLocked) root.classList.remove("sheet-open");
      window.scrollTo(0, scrollY);
    };
  }, [moreOpen]);
  type TripMenuItem = {
    id: string;
    label: string;
    Icon: typeof MapIcon;
    disabled?: boolean;
    action: () => void;
    active?: boolean;
    availableInTrip?: boolean;
    hasNotification?: boolean;
  };
  const closeAndRun = (action: () => void) => {
    setMoreOpen(false);
    action();
  };
  const sections: TripMenuItem[] = [
    { id: "plan", label: "แผน", Icon: MapIcon, active: active === "plan", action: () => select("plan") },
    { id: "expenses", label: "ค่าใช้จ่าย", Icon: WalletCards, active: active === "expenses", action: () => select("expenses") },
    { id: "flights", label: "เที่ยวบิน", Icon: Plane, disabled: !trip.has_flights, availableInTrip: Boolean(trip.has_flights), hasNotification: completion.flightIncomplete, active: active === "flights", action: () => select("flights") },
    { id: "stays", label: "ที่พัก", Icon: BedDouble, disabled: trip.total_days <= 1, availableInTrip: trip.total_days > 1, hasNotification: completion.accommodationIncomplete, active: active === "stays", action: () => select("stays") },
    { id: "checklist", label: "Checklist", Icon: ClipboardList, hasNotification: completion.checklistIncomplete, active: active === "workspace" && workspaceTab === "checklist", action: () => select("workspace", "checklist") },
    { id: "contents", label: "Contents", Icon: Clapperboard, active: active === "contents", action: () => select("contents") },
    {
      id: "photos",
      label: "อัลบั้ม",
      Icon: Images,
      disabled: !trip.google_photos_url,
      availableInTrip: Boolean(trip.google_photos_url),
      action: () => {
        if (trip.google_photos_url) window.location.assign(trip.google_photos_url);
      },
    },
    { id: "insurance", label: "ประกัน", Icon: ShieldCheck, disabled: isDomesticTrip(trip), availableInTrip: !isDomesticTrip(trip), hasNotification: completion.insuranceIncomplete, active: active === "insurance", action: () => select("insurance") },
    { id: "documents", label: "เอกสาร", Icon: FileText, active: active === "workspace" && workspaceTab === "documents", action: () => select("workspace", "documents") },
    { id: "export", label: "Download", Icon: Download, action: () => setConfirmDownload(true) },
    ...(trip.summary_image_url ? [{ id: "plan-image", label: "แพลนเที่ยว", Icon: ImageIcon, action: () => setPlanImageOpen(true) }] : []),
  ];
  const primary = sections
    .filter(({ availableInTrip }) => availableInTrip !== false)
    .slice(0, 4);
  const primaryIds = new Set(primary.map(({ id }) => id));
  const overflowIsActive = sections.some(
    ({ id, active: isActive }) => isActive && !primaryIds.has(id),
  );
  const overflowHasNotification = sections.some(
    ({ id, hasNotification }) => hasNotification && !primaryIds.has(id),
  );
  return (
    <>
      <nav className="trip-section-nav has-5-items" aria-label={t("เลือกข้อมูลทริป")}>
        {primary.map(({ id, label, Icon, action, active: isActive, disabled, hasNotification }) => (
          <button type="button" className={`trip-menu-${id}${isActive ? " active" : ""}`} key={id} onClick={action} disabled={disabled} aria-current={isActive ? "page" : undefined}>
            <i className="trip-section-icon"><Icon className="trip-menu-fill-icon" size={26} aria-hidden="true" />{hasNotification ? <b className="notification-dot" aria-label={t("ข้อมูลยังไม่ครบ")} /> : null}</i>
            <span>{t(label)}</span>
          </button>
        ))}
        <button type="button" className={`trip-menu-more${overflowIsActive ? " active" : ""}`} onClick={() => setMoreOpen(true)} aria-expanded={moreOpen}>
          <i className="trip-section-icon"><Menu className="trip-menu-fill-icon" size={26} aria-hidden="true" />{overflowHasNotification ? <b className="notification-dot" aria-label={t("มีข้อมูลที่ต้องกรอกเพิ่มเติม")} /> : null}</i>
          <span>{t("อื่นๆ")}</span>
        </button>
      </nav>
      {moreOpen && typeof document !== "undefined" && createPortal(
        <div className="trip-menu-sheet-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setMoreOpen(false)}>
          <section className="trip-menu-sheet" role="dialog" aria-modal="true" aria-label={t("เมนูทั้งหมด")}>
            <span className="sheet-grabber" />
            <header><div><strong>{t("เมนูทั้งหมด")}</strong><small>{t("เลือกข้อมูลหรือเครื่องมือของทริป")}</small></div><button type="button" onClick={() => setMoreOpen(false)} aria-label={t("ปิด")}><X size={19} /></button></header>
            <div className="trip-menu-sheet-grid">
              {sections.map(({ id, label, Icon, action, active: isActive, disabled, hasNotification }) => (
                <button type="button" key={id} className={`trip-menu-${id}${isActive ? " active" : ""}`} disabled={disabled} onClick={() => closeAndRun(action)}>
                  <i><Icon className="trip-menu-fill-icon" size={26} aria-hidden="true" />{hasNotification ? <b className="notification-dot" aria-label={t("ข้อมูลยังไม่ครบ")} /> : null}</i><span>{t(label)}</span>
                </button>
              ))}
            </div>
          </section>
        </div>, document.body)}
      {planImageOpen && trip.summary_image_url && (
        <AttachmentPreviewOverlay
          preview={{ url: trip.summary_image_url, title: t("แพลนเที่ยว"), mimeType: "image/jpeg" }}
          onClose={() => setPlanImageOpen(false)}
          closeLabel={t("ปิดรูป")}
        />
      )}
      {(confirmDownload || downloadFile) && (
        <ConfirmDialog
          key={downloadFile ? "save-plan" : "prepare-plan"}
          confirmation={{
            title: downloadFile ? "ไฟล์แผนทริปพร้อมแล้ว" : "ดาวน์โหลดแผนทริป?",
            description: downloadError || (downloadFile ? "กดบันทึกไฟล์ แล้วเลือกบันทึกไปยังไฟล์ในเมนูของเครื่อง หน้าแอปจะยังอยู่ที่เดิม" : "ยืนยันเพื่อเริ่มดาวน์โหลดแผนทริปลงอุปกรณ์นี้"),
            confirmLabel: downloadFile ? "บันทึกไฟล์" : "ยืนยันดาวน์โหลด",
            busyLabel: downloadFile ? "กำลังบันทึก…" : "กำลังเตรียมไฟล์…",
            onConfirm: async () => {
              setDownloadError("");
              try {
                if (downloadFile) await saveTripPlanDownload(downloadFile);
                else setDownloadFile(await prepareTripPlanDownload(trip.id, trip.name));
              } catch (error) {
                if (!(error instanceof Error && error.name === "AbortError")) {
                  setDownloadError(error instanceof Error ? error.message : "ดาวน์โหลดไม่สำเร็จ กรุณาลองใหม่");
                }
                throw error;
              }
            },
          }}
          close={() => {
            setConfirmDownload(false);
            setDownloadError("");
            if (downloadFile) setDownloadFile(null);
          }}
        />
      )}
    </>
  );
}


function TransportModeIcon({ mode }: { mode: string }) {
  if (mode.includes("เดิน")) return <Footprints size={12} />;
  if (mode.includes("รถยนต์") || mode.includes("แท็กซี่"))
    return <CarFront size={12} />;
  if (mode.includes("รถบัส")) return <BusFront size={12} />;
  if (mode.includes("เครื่องบิน")) return <Plane size={12} />;
  if (mode.includes("เรือ")) return <Ship size={12} />;
  return <TrainFront size={12} />;
}

function AccommodationBookingText({ platform }: { platform?: string | null }) {
  const bookingPlatform = bookingPlatformByValue(platform);
  if (!bookingPlatform) return null;
  return (
    <span className="accommodation-booking-text">
      จองผ่าน {bookingPlatform.label}
    </span>
  );
}

function useItinerariesByDay(items: Itinerary[]) {
  return useMemo(() => {
    const grouped = new Map<number, Itinerary[]>();
    for (const item of items) {
      const dayItems = grouped.get(item.day_number);
      if (dayItems) dayItems.push(item);
      else grouped.set(item.day_number, [item]);
    }
    for (const dayItems of grouped.values())
      dayItems.sort((left, right) => {
        const accommodationOrder =
          Number(Boolean(left.accommodation_id)) -
          Number(Boolean(right.accommodation_id));
        if (accommodationOrder) return accommodationOrder;
        return (left.start_time || "99:99").localeCompare(
          right.start_time || "99:99",
        );
      });
    return grouped;
  }, [items]);
}

function SwipeableTimelineDay({
  day,
  totalDays,
  setDay,
  children,
}: {
  day: number;
  totalDays: number;
  setDay: (day: number) => void;
  children: (day: number) => ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{
    id: number;
    x: number;
    y: number;
    width: number;
    startedAt: number;
    axis: "horizontal" | "vertical" | null;
    deltaX: number;
  } | null>(null);
  const dragFrame = useRef<number | null>(null);
  const settleTimer = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const targetDay = useRef<number | null>(null);
  const settling = useRef(false);
  useEffect(() => () => {
    if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
  }, []);
  const centerTrack = () => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = "none";
    track.style.transform = "translate3d(-33.333333%, 0, 0)";
  };
  const settleTrack = (transform: string, nextDay: number | null) => {
    const track = trackRef.current;
    if (!track) return;
    settling.current = true;
    targetDay.current = nextDay;
    // Flush the drag position once so a very quick flick still animates.
    void track.offsetWidth;
    track.style.transition =
      "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)";
    track.style.transform = transform;
    // A drag that ends exactly at center may not fire transitionend.
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(finishTransition, 380);
  };
  function finishTransition() {
    if (!settling.current) return;
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = null;
    const nextDay = targetDay.current;
    targetDay.current = null;
    // Update the visible day and recenter the three panels in one frame.
    if (nextDay !== null) flushSync(() => setDay(nextDay));
    centerTrack();
    settling.current = false;
    window.setTimeout(() => {
      suppressClick.current = false;
    }, 80);
  }
  const queueDrag = () => {
    if (dragFrame.current !== null) return;
    dragFrame.current = requestAnimationFrame(() => {
      dragFrame.current = null;
      const active = pointerStart.current;
      const track = trackRef.current;
      if (active && track)
        track.style.transform = `translate3d(${active.deltaX - active.width}px, 0, 0)`;
    });
  };
  const cancelSwipe = () => {
    if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = null;
    pointerStart.current = null;
    targetDay.current = null;
    settling.current = false;
    suppressClick.current = false;
    centerTrack();
  };
  const finishSwipe = (clientX: number, clientY: number) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = null;
    if (!start) return;
    const deltaX = clientX - start.x;
    const deltaY = clientY - start.y;
    if (
      start.axis !== "horizontal" ||
      Math.abs(deltaX) <= Math.abs(deltaY)
    ) {
      centerTrack();
      return;
    }
    const width = start.width;
    const fastSwipe =
      performance.now() - start.startedAt < 260 && Math.abs(deltaX) >= 24;
    const horizontalSwipe = Math.abs(deltaX) >= Math.max(42, width * 0.14) || fastSwipe;
    if (!horizontalSwipe) {
      settleTrack("translate3d(-33.333333%, 0, 0)", null);
      return;
    }
    const nextDay = deltaX < 0 ? Math.min(totalDays, day + 1) : Math.max(1, day - 1);
    if (nextDay === day) {
      settleTrack("translate3d(-33.333333%, 0, 0)", null);
      return;
    }
    suppressClick.current = true;
    settleTrack(
      deltaX < 0
        ? "translate3d(-66.666667%, 0, 0)"
        : "translate3d(0, 0, 0)",
      nextDay,
    );
  };
  useEffect(() => {
    const container = containerRef.current;
    if (!container || totalDays <= 1) return;
    const findTouch = (touches: TouchList) => {
      const id = pointerStart.current?.id;
      for (let index = 0; index < touches.length; index++) {
        const touch = touches.item(index);
        if (touch && touch.identifier === id) return touch;
      }
      return null;
    };
    const onTouchStart = (event: TouchEvent) => {
      if (event.target instanceof Element && event.target.closest(".timeline-day-shortcuts")) return;
      if (event.touches.length !== 1) {
        cancelSwipe();
        return;
      }
      if (settling.current) return;
      const touch = event.touches.item(0);
      if (!touch) return;
      pointerStart.current = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
        width: container.clientWidth || 320,
        startedAt: performance.now(),
        axis: null,
        deltaX: 0,
      };
      centerTrack();
    };
    const onTouchMove = (event: TouchEvent) => {
      const start = pointerStart.current;
      if (!start || event.touches.length !== 1) return;
      const touch = findTouch(event.touches);
      if (!touch) return;
      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;
      if (!start.axis && Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= 4)
        start.axis = Math.abs(deltaX) >= Math.abs(deltaY) ? "horizontal" : "vertical";
      if (start.axis !== "horizontal") return;
      if (event.cancelable) event.preventDefault();
      suppressClick.current = true;
      const atBoundary =
        (day === 1 && deltaX > 0) ||
        (day === totalDays && deltaX < 0);
      start.deltaX = atBoundary ? deltaX * 0.2 : deltaX;
      queueDrag();
    };
    const onTouchEnd = (event: TouchEvent) => {
      const touch = findTouch(event.changedTouches);
      if (touch) finishSwipe(touch.clientX, touch.clientY);
    };
    const onTouchCancel = () => cancelSwipe();
    container.addEventListener("touchstart", onTouchStart, { passive: true });
    container.addEventListener("touchmove", onTouchMove, { passive: false });
    container.addEventListener("touchend", onTouchEnd, { passive: true });
    container.addEventListener("touchcancel", onTouchCancel, { passive: true });
    return () => {
      container.removeEventListener("touchstart", onTouchStart);
      container.removeEventListener("touchmove", onTouchMove);
      container.removeEventListener("touchend", onTouchEnd);
      container.removeEventListener("touchcancel", onTouchCancel);
    };
  }, [day, totalDays, setDay]);
  if (totalDays <= 1) return <>{children(day)}</>;
  const panels = [day - 1, day, day + 1];
  return (
    <div
      ref={containerRef}
      className="timeline-day-swipe"
      onPointerDown={(event) => {
        if (event.pointerType === "touch" || !event.isPrimary || settling.current) return;
        pointerStart.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          width: event.currentTarget.clientWidth || 320,
          startedAt: performance.now(),
          axis: null,
          deltaX: 0,
        };
        centerTrack();
      }}
      onPointerMove={(event) => {
        if (event.pointerType === "touch") return;
        const start = pointerStart.current;
        if (!start || start.id !== event.pointerId) return;
        const deltaX = event.clientX - start.x;
        const deltaY = event.clientY - start.y;
        if (!start.axis && Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= 6) {
          start.axis =
            Math.abs(deltaX) > Math.abs(deltaY) * 1.08
              ? "horizontal"
              : "vertical";
          if (start.axis === "horizontal") {
            event.currentTarget.setPointerCapture(event.pointerId);
            suppressClick.current = true;
          }
        }
        if (start.axis !== "horizontal") return;
        event.preventDefault();
        const atBoundary =
          (day === 1 && deltaX > 0) ||
          (day === totalDays && deltaX < 0);
        start.deltaX = atBoundary ? deltaX * 0.2 : deltaX;
        queueDrag();
      }}
      onPointerUp={(event) => {
        if (event.pointerType !== "touch") finishSwipe(event.clientX, event.clientY);
      }}
      onPointerCancel={(event) => {
        if (event.pointerType === "touch") return;
        // Native vertical scrolling cancels the active pointer. Reset
        // immediately because a centered track has no transition to finish;
        // waiting for transitionend here would leave swiping locked forever.
        cancelSwipe();
      }}
      onClickCapture={(event) => {
        if (!suppressClick.current) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div
        ref={trackRef}
        className="timeline-day-swipe-track"
        onTransitionEnd={(event) => {
          if (event.currentTarget !== event.target || event.propertyName !== "transform") return;
          finishTransition();
        }}
      >
        {panels.map((panelDay, index) => (
          <div
            key={`${day}:${index}`}
            className={`timeline-day-swipe-panel${index === 1 ? " is-current" : ""}`}
            aria-hidden={index !== 1}
          >
            {panelDay >= 1 && panelDay <= totalDays
              ? children(panelDay)
              : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function TimelineDayShortcuts({
  trip,
  day,
  setDay,
}: {
  trip: Trip;
  day: number;
  setDay: (day: number) => void;
}) {
  const t = useT();
  const baseDate = localDate(trip.outbound_departure_at, trip.start_date);
  const [weather, setWeather] = useState<{ days: Array<{ date: string; minimum: number; maximum: number; code: number; approximate: boolean }>; current: { temperature: number; code: number } | null; city: string; country: string; historical: boolean } | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const weatherLocation = trip.trip_destinations?.[0]?.nameEn || trip.destination;
  const weatherByDate = new Map((weather?.days || []).map(entry => [entry.date, entry]));
  useEffect(() => {
    let active = true;
    setWeatherLoading(true);
    setWeather(null);
    const now = new Date();
    const tripEnded = tripHasEnded(trip, now);
    const today = zonedClock(now, trip.timezone).date;
    const dates = Array.from({ length: trip.total_days }, (_, index) => addDays(baseDate, index))
      .filter(date => tripEnded || date >= today);
    if (!dates.length) {
      setWeatherLoading(false);
      return () => { active = false; };
    }
    const params = new URLSearchParams({ location: weatherLocation });
    params.set("tripId", trip.id);
    params.set("dates", dates.join(","));
    if (trip.country_code) params.set("country", trip.country_code);
    fetch(`/api/weather?${params}`, { cache: "no-store" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("Weather unavailable")))
      .then(result => { if (active) setWeather(result); })
      .catch(() => { if (active) setWeather(null); })
      .finally(() => { if (active) setWeatherLoading(false); });
    return () => { active = false; };
  }, [trip.id, trip.country_code, trip.total_days, trip.timezone, trip.return_departure_at, weatherLocation, baseDate]);
  const railRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const selected = rail.querySelector<HTMLElement>("[aria-current='date']");
    if (!selected) return;
    const left = selected.offsetLeft - rail.scrollLeft;
    if (left < 0 || left + selected.offsetWidth > rail.clientWidth)
      rail.scrollLeft = selected.offsetLeft - (rail.clientWidth - selected.offsetWidth) / 2;
  }, [day]);
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    let gesture: { id: number; x: number; y: number; scrollLeft: number; axis: "horizontal" | "vertical" | null } | null = null;
    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) { gesture = null; return; }
      const touch = event.touches[0];
      gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, scrollLeft: rail.scrollLeft, axis: null };
    };
    const onMove = (event: TouchEvent) => {
      if (!gesture || event.touches.length !== 1) return;
      const touch = Array.from(event.touches).find((entry) => entry.identifier === gesture?.id);
      if (!touch) return;
      const deltaX = touch.clientX - gesture.x;
      const deltaY = touch.clientY - gesture.y;
      if (!gesture.axis && Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= 4)
        gesture.axis = Math.abs(deltaX) >= Math.abs(deltaY) ? "horizontal" : "vertical";
      if (gesture.axis !== "horizontal") return;
      if (event.cancelable) event.preventDefault();
      rail.scrollLeft = gesture.scrollLeft - deltaX;
    };
    const onEnd = () => { gesture = null; };
    rail.addEventListener("touchstart", onStart, { passive: true });
    rail.addEventListener("touchmove", onMove, { passive: false });
    rail.addEventListener("touchend", onEnd);
    rail.addEventListener("touchcancel", onEnd);
    return () => {
      rail.removeEventListener("touchstart", onStart);
      rail.removeEventListener("touchmove", onMove);
      rail.removeEventListener("touchend", onEnd);
      rail.removeEventListener("touchcancel", onEnd);
    };
  }, []);
  return (
    <div className="timeline-day-shortcuts-area">
    <div ref={railRef} className="timeline-day-shortcuts" role="group" aria-label={t("เลือกวัน")}>
      {Array.from({ length: trip.total_days }, (_, index) => index + 1).map((number) => (
        (() => {
          const dayWeather = weatherByDate.get(addDays(baseDate, number - 1));
          const temperatureLabel = dayWeather
            ? `${Math.floor(Math.min(dayWeather.minimum, dayWeather.maximum))}°–${Math.ceil(Math.max(dayWeather.minimum, dayWeather.maximum))}°C`
            : weather?.historical ? "—" : weather?.current ? `${Math.round(weather.current.temperature)}°C` : weatherLoading ? "···" : "—";
          const weatherCode = dayWeather?.code ?? weather?.current?.code;
          return (
        <button
          type="button"
          key={number}
          className={`timeline-day-shortcut${number === day ? " is-active" : ""}`}
          aria-label={`${tripDayLabel(baseDate, number, true)} (day ${displayTripDay(trip, number)})`}
          aria-current={number === day ? "date" : undefined}
          onClick={() => {
            if (number === day) return;
            const sticky = railRef.current?.closest<HTMLElement>(".timeline-day-shortcuts-sticky");
            const swipe = sticky?.nextElementSibling;
            const dayStart = sticky && swipe
              ? swipe.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(sticky).top) - sticky.offsetHeight - 8
              : window.scrollY;
            flushSync(() => setDay(number));
            if (window.scrollY > dayStart) window.scrollTo(0, Math.max(0, dayStart));
          }}
        >
          <span className="timeline-day-shortcut-main">
            <span className="timeline-day-shortcut-label">
              <strong>{tripWeekdayLabel(baseDate, number, activeLang)} {Number(addDays(baseDate, number - 1).slice(8, 10))}</strong>
              <span className="timeline-day-shortcut-number">(day {displayTripDay(trip, number)})</span>
            </span>
            <span className="timeline-day-shortcut-weather" title={weather ? `${weather.city}${weather.country ? `, ${weather.country}` : ""}` : t("อุณหภูมิไม่พร้อมใช้งาน")}>
              {weatherLoading && !weather
                ? <RefreshCw className="analytics-refresh-spinning" size={13} aria-label={t("กำลังโหลดอุณหภูมิ")} />
                : <><WeatherIcon code={typeof weatherCode === "number" ? weatherCode : 3} /><span>{temperatureLabel}</span></>}
            </span>
          </span>
          {dayWeather?.approximate && <span className="timeline-day-shortcut-qualifier">(คาดการณ์)</span>}
        </button>
          );
        })()
      ))}
    </div>
    </div>
  );
}

function WeatherIcon({ code }: { code: number }) {
  const Icon = code === 0 ? Sun : code <= 2 ? CloudSun : code === 3 ? Cloud : code === 45 || code === 48 ? CloudFog : code >= 51 && code <= 67 || code >= 80 && code <= 82 ? CloudRain : code >= 71 && code <= 77 || code === 85 || code === 86 ? CloudSnow : code >= 95 ? CloudLightning : Cloud;
  return <Icon size={10} strokeWidth={2.5} aria-hidden="true" />;
}

function TimelineDayPicker({
  trip,
  day,
  setDay,
  dateLabel,
  itemCount,
  dayCounts,
  swapDay,
  addPlace,
}: {
  trip: Trip;
  day: number;
  setDay: (day: number) => void;
  dateLabel: string;
  itemCount: number;
  dayCounts?: Map<number, number>;
  swapDay?: (targetDay: number) => Promise<void>;
  addPlace: () => void;
}) {
  const t = useT();
  const [pickerMode, setPickerMode] = useState<"select" | "swap" | null>(null);
  const [busyDay, setBusyDay] = useState<number | null>(null);
  const [pendingSwapDay, setPendingSwapDay] = useState<number | null>(null);
  const [pickerError, setPickerError] = useState("");
  const days = Array.from({ length: trip.total_days }, (_, index) => index + 1);
  const chooseDay = (number: number) => {
    if (pickerMode === "swap") {
      if (number !== day) setPendingSwapDay(number);
      return;
    }
    startTransition(() => setDay(number));
    setPickerMode(null);
  };
  const confirmSwap = async () => {
    if (!swapDay || pendingSwapDay === null) return;
    setBusyDay(pendingSwapDay);
    setPickerError("");
    try {
      await swapDay(pendingSwapDay);
      setPickerMode(null);
      setPendingSwapDay(null);
    } catch (error) {
      setPickerError(error instanceof Error ? error.message : t("สลับวันไม่สำเร็จ"));
    } finally {
      setBusyDay(null);
    }
  };
  const dayPickerContent = (
    <>
      {pickerError && <p className="day-picker-dialog-error" role="alert">{t(pickerError)}</p>}
      <div className="day-picker-dialog-grid">
        {days.map((number) => {
          const sourceDay = number === day;
          const selected = pickerMode === "swap" ? number === pendingSwapDay : sourceDay;
          return <button type="button" key={number} className={`${selected ? "active" : ""} ${pickerMode === "swap" && sourceDay ? "source" : ""}`} disabled={(pickerMode === "swap" && sourceDay) || busyDay !== null} onClick={() => void chooseDay(number)}><small>DAY</small><strong>{displayTripDay(trip, number)}</strong><span>{dayCounts?.get(number) || 0} {t("สถานที่")}</span></button>;
        })}
      </div>
    </>
  );
  return (
    <div className="timeline-day-picker">
      <TripSectionHeading
        className="timeline-day-heading"
        title={trip.total_days > 1 ? (
          <button type="button" className="timeline-day-picker-trigger" onClick={() => { setPickerError(""); setPickerMode("select"); }} aria-haspopup="dialog">
            <strong>{t(`แผนวันที่ ${displayTripDay(trip, day)}`)}</strong><ChevronDown size={20} aria-hidden="true" />
          </button>
        ) : (
          <span className="timeline-day-picker-static"><strong>{t(`แผนวันที่ ${displayTripDay(trip, day)}`)}</strong></span>
        )}
        subtitle={`${dateLabel} · ${t(`${itemCount} สถานที่`)}`}
        actions={<>
          <button type="button" className="timeline-add-place trip-section-add" onClick={addPlace} aria-label={t(`เพิ่มรายการวันที่ ${displayTripDay(trip, day)}`)} title={t("เพิ่มสถานที่")}><Plus size={21} /><span>{t("เพิ่มสถานที่")}</span></button>
          {swapDay && trip.total_days > 1 ? <button type="button" className="timeline-swap-days" onClick={() => { setPendingSwapDay(null); setPickerError(""); setPickerMode("swap"); }} aria-label={t("สลับวัน")} title={t("สลับวัน")}><ArrowUpDown size={17} /><span>{t("สลับวัน")}</span></button> : null}
        </>}
      />
      {trip.total_days > 1 && pickerMode && typeof document !== "undefined" && createPortal(
        pickerMode === "swap" ? (
          <BottomSheet
            title={t("สลับแผนการเดินทาง")}
            subtitle={t(`แผนและค่าใช้จ่ายของวันที่ ${displayTripDay(trip, day)} จะสลับกับวันที่เลือก`)}
            closeLabel={t("ยกเลิก")}
            onClose={() => setPickerMode(null)}
            onSubmit={(event) => { event.preventDefault(); return confirmSwap(); }}
            busy={busyDay !== null}
            className="timeline-day-sheet"
            bodyClassName="bottom-sheet-body timeline-day-sheet-body"
            submitLabel={t(busyDay !== null ? "กำลังสลับ…" : "ยืนยันสลับวัน")}
            submitDisabled={pendingSwapDay === null || busyDay !== null}
          >
            {dayPickerContent}
          </BottomSheet>
        ) : (
          <BottomSheet
            title={t("เปลี่ยนแผนการเดินทาง")}
            subtitle={t("เลือกวันที่ต้องการดูแผนการเดินทาง")}
            closeLabel={t("ยกเลิก")}
            onClose={() => setPickerMode(null)}
            className="timeline-day-sheet"
            bodyClassName="bottom-sheet-body timeline-day-sheet-body"
          >
            {dayPickerContent}
          </BottomSheet>
        ), document.body)}
    </div>
  );
}

function TimelineInsertPlaceButton({
  previous,
  next,
  onClick,
}: {
  previous: Itinerary;
  next?: Itinerary;
  onClick: (defaultTime: string) => void;
}) {
  const t = useT();
  const defaultTime = insertionPlanTime(previous, next);
  const label = t(next ? "เพิ่มสถานที่ระหว่างจุด" : "เพิ่มสถานที่ถัดไป");
  const positionClass = !next
    ? "is-terminal"
    : next.transport_mode?.trim()
      ? "has-transport"
      : "is-between-cards";
  return (
    <button
      type="button"
      className={`timeline-insert-place ${positionClass}`}
      onClick={() => onClick(defaultTime)}
      aria-label={`${label} · ${defaultTime}`}
      title={`${label} · ${defaultTime}`}
    >
      <Plus size={14} />
    </button>
  );
}

function TripHub({
  toggleFavorite,
  favoriteBusy,
  trip,
  items,
  cards,
  day,
  setDay,
  openReviews,
  manageCollaborators,
  leaveTrip,
  editTrip,
  addPlace,
  editPlace,
  openCost,
  onFlightChanged,
  notify,
  initialWorkspaceTab,
  initialView,
  initialAccommodationId,
  backHref,
}: {
  trip: Trip;
  items: Itinerary[];
  cards: PaymentCard[];
  day: number;
  toggleFavorite: () => void;
  favoriteBusy: boolean;
  setDay: (day: number) => void;
  openReviews: () => void;
  manageCollaborators: () => void;
  leaveTrip: () => void;
  editTrip: () => void;
  addPlace: (day: number, defaultTime?: string) => void;
  editPlace: (item: Itinerary) => void;
  openCost: (
    item?: Itinerary,
    index?: number,
    defaultDay?: number,
    returnToExpenseList?: () => void,
  ) => void;
  onFlightChanged: () => void | Promise<void>;
  notify: (message: string) => void;
  initialWorkspaceTab?: WorkspaceTab;
  initialView?: "plan" | "flights" | "insurance" | "stays";
  initialAccommodationId?: string;
  backHref: string;
}) {
  const t = useT();
  const router = useRouter();
  const [view, setView] = useState<TripSectionView>(
    initialWorkspaceTab
      ? "workspace"
      : initialView === "stays" && trip.total_days <= 1
        ? trip.has_flights
          ? "flights"
          : "plan"
        : initialView || "plan",
  );
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<WorkspaceTab>(
    initialWorkspaceTab || "checklist",
  );
  const [openAccommodationId, setOpenAccommodationId] = useState<string | null>(
    initialAccommodationId || null,
  );
  const [openAccommodationDay, setOpenAccommodationDay] = useState<
    number | null
  >(null);
  const now = useMinuteClock();
  const membersKey = (trip.members || []).map((member) => member.id).join(":");
  const tripDay = tripDayAt(trip, now);
  const ended = tripHasEnded(trip, now);
  const itinerariesByDay = useItinerariesByDay(items);
  const hasAccommodations = items.some((item) => Boolean(item.accommodation_id));
  const completion = useTripCompletionStatus(
    trip.id,
    Boolean(trip.has_flights),
    hasAccommodations,
    trip.total_days,
    trip.country_code,
  );
  function selectView(
    nextView: TripSectionView,
    nextWorkspaceTab = activeWorkspaceTab,
  ) {
    if (nextView === "contents") {
      router.push(`/trips/${trip.id}/contents`);
      return;
    }
    setView(nextView);
    if (nextView === "workspace") setActiveWorkspaceTab(nextWorkspaceTab);
    const url = new URL(window.location.href);
    if (nextView === "workspace")
      url.searchParams.set("workspace", nextWorkspaceTab);
    else url.searchParams.delete("workspace");
    if (nextView === "flights" || nextView === "insurance" || nextView === "stays") url.searchParams.set("view", nextView);
    else url.searchParams.delete("view");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }
  useEffect(() => {
    const handleFlightsDisabled = (event: Event) => {
      const changedTripId = (event as CustomEvent<{ tripId?: string }>).detail
        ?.tripId;
      if (changedTripId !== trip.id) return;
      setView("plan");
      const url = new URL(window.location.href);
      url.searchParams.delete("workspace");
      url.searchParams.delete("view");
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    };
    window.addEventListener("trip-flights-disabled", handleFlightsDisabled);
    return () =>
      window.removeEventListener("trip-flights-disabled", handleFlightsDisabled);
  }, [trip.id]);
  useEffect(
    () =>
      setDay(
        ended
          ? 1
          : tripDay !== null && tripDay >= 1
            ? Math.min(tripDay, trip.total_days)
            : 1,
      ),
    [trip.id, trip.total_days, tripDay, ended, setDay],
  );
  const baseDate = localDate(trip.outbound_departure_at, trip.start_date);
  const swapDay = async (targetDay: number) => {
    const response = await fetch(`/api/trips/${trip.id}/itineraries/swap-days`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sourceDay: day, targetDay }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || t("สลับวันไม่สำเร็จ"));
    await onFlightChanged();
    notify(t("สลับแผนระหว่างวันแล้ว"));
  };
  const nowMinutes = zonedClock(now, trip.timezone).minutes;
  return (
    <>
      <div className="screen trip-hub-screen">
      <div className="trip-cover-region">
        <TripHeader
          trip={trip}
          toggleFavorite={toggleFavorite}
          favoriteBusy={favoriteBusy}
          openReviews={openReviews}
          goBack={() => router.replace(backHref)}
          editTrip={editTrip}
          manageMembers={
            trip.access_role !== "owner" && trip.access_role !== "admin"
              ? leaveTrip
              : manageCollaborators
          }
        />
      </div>
      <TripSectionNav
        trip={trip}
        completion={completion}
        active={view}
        workspaceTab={activeWorkspaceTab}
        select={(nextView, nextWorkspaceTab) => selectView(nextView, nextWorkspaceTab)}
      />
      <div className="trip-hub-body">
        {view === "plan" ? (
          <>
          <div className="section-head timeline-heading">
            <TimelineDayPicker
              trip={trip}
              day={day}
              setDay={setDay}
              dateLabel={tripDayLabel(baseDate, day, true)}
              itemCount={(itinerariesByDay.get(day) || EMPTY_ITINERARIES).length}
              dayCounts={new Map([...itinerariesByDay].map(([number, entries]) => [number, entries.filter((entry) => !entry.accommodation_id).length]))}
              swapDay={trip.access_role === "view" ? undefined : swapDay}
              addPlace={() => addPlace(day)}
            />
          </div>
          {trip.total_days > 1 && (
            <div className="timeline-day-shortcuts-sticky">
              <TimelineDayShortcuts trip={trip} day={day} setDay={setDay} />
            </div>
          )}
          <SwipeableTimelineDay day={day} totalDays={trip.total_days} setDay={setDay}>
          {(day) => {
            const dayItems = itinerariesByDay.get(day) || EMPTY_ITINERARIES;
            const currentIndex =
              tripDay === day
                ? dayItems.reduce((found, item, index) => {
                    const start = timeInMinutes(
                      item.start_time ||
                        (item.accommodation_id ? "23:30" : null),
                    );
                    return start !== null && start <= nowMinutes
                      ? index
                      : found;
                  }, -1)
                : -1;
            return (
            <>
            {dayItems.length === 0 ? (
              <EmptyState
                title={t(`Day ${displayTripDay(trip, day)} ยังว่างอยู่`)}
                description={t(
                  "เพิ่มสถานที่และเวลา รายการใหม่จะถูกเรียงใน Timeline อัตโนมัติ",
                )}
                action={t("เพิ่มสถานที่")}
                onClick={() => addPlace(day)}
              />
            ) : (
              <div className="timeline editable-timeline">
                {dayItems.map((item, index) => {
                  const itemCosts = item.cost_items || [];
                  const imageUsage = timelineImageUsage(item, items);
                  const openTimelineItem = () => {
                    if (item.accommodation_id) {
                      setOpenAccommodationDay(item.day_number);
                      setOpenAccommodationId(item.accommodation_id);
                    } else {
                      editPlace(item);
                    }
                  };
                  const isCurrent = index === currentIndex;
                  const isPast =
                    tripDay !== null &&
                    (tripDay > day ||
                      (tripDay === day &&
                        currentIndex >= 0 &&
                        index < currentIndex));
                  const previous = index > 0 ? dayItems[index - 1] : null;
                  const origin =
                    previous?.address || previous?.place_name || "";
                  const destination = item.address || item.place_name;
                  const mode = item.transport_mode?.includes("เดิน")
                    ? "walking"
                    : item.transport_mode?.includes("รถยนต์") ||
                        item.transport_mode?.includes("แท็กซี่")
                      ? "driving"
                      : "transit";
                  const mapsUrl = previous
                    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=${mode}`
                    : "";
                  const currentLocationMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=${mode}`;
                  return (
                    <div
                      data-itinerary-id={item.id}
                      className={`timeline-stop ${item.accommodation_id ? "accommodation-stop" : ""} ${isCurrent ? "current-stop" : ""} ${isPast ? "past-stop" : ""}`}
                      key={item.id}
                    >
                      {previous && (
                        <TimelineInsertPlaceButton
                          previous={previous}
                          next={item}
                          onClick={(defaultTime) => addPlace(day, defaultTime)}
                        />
                      )}
                      {index > 0 && item.transport_mode && (
                        <div className="transport transport-to-stop">
                          <TransportModeIcon mode={item.transport_mode} />
                          <span>{t(item.transport_mode)}</span>
                        </div>
                      )}
                      <div className="event">
                        <div className="event-dot">
                          {item.accommodation_id ? <BedDouble size={16} /> : <MapPin size={16} />}
                        </div>
                        <article
                          className={`event-card editable-event-card${itemCosts.length ? " has-expenses" : ""}`}
                        >
                          <div
                            className="event-card-main"
                            role="button"
                            tabIndex={0}
                            onClick={(event) => {
                              if (!(event.target as HTMLElement).closest("button,a")) openTimelineItem();
                            }}
                            onKeyDown={(event) => {
                              if (event.target !== event.currentTarget) return;
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                openTimelineItem();
                              }
                            }}
                          >
                            <button
                              type="button"
                              className={`event-image ${item.image_url||item.location_image_url||item.accommodation_image_url?"":"is-placeholder"}`}
                              onClick={openTimelineItem}
                              aria-label={`${t("แก้ไขรายการ")} ${item.place_name}`}
                              title={t("แก้ไขรายการ")}
                            >
                              <Image
                                src={item.image_url||item.location_image_url||item.accommodation_image_url||"/travel-postcard-fallback.jpg"}
                                alt={`รูป ${item.place_name}`}
                                fill
                                sizes="108px"
                                unoptimized
                              />
                              <span className="event-time-badge">
                                {item.start_time?.slice(0, 5) ||
                                  (item.accommodation_id
                                    ? "23:30"
                                    : t("ไม่ระบุเวลา"))}
                                {item.accommodation_id && (
                                  <>
                                    {" "}({item.accommodation_night}/
                                    {item.accommodation_nights})
                                  </>
                                )}
                              </span>
                              {(imageUsage.kind === "own" || imageUsage.kind === "accommodation") && imageUsage.followers > 0 ? (
                                <span
                                  className="event-image-source-badge is-source"
                                  title={`รูปต้นทาง · หากเปลี่ยนรูป รายการอีก ${imageUsage.followers} รายการจะเปลี่ยนตาม`}
                                >
                                  <Images size={10} />
                                  รูปต้นทาง
                                </span>
                              ) : null}
                            </button>
                            <div className="event-copy">
                              <div className="timeline-title-row">
                                <h3>{item.place_name}</h3>
                              </div>
                              <AccommodationBookingText
                                platform={item.accommodation_booking_platform}
                              />
                              <p className="event-location">
                                <MapPin size={10} aria-hidden="true" />
                                <span title={item.address || undefined}>{item.address || t("ยังไม่ได้ระบุสถานที่")}</span>
                              </p>
                              {item.accommodation_id && (
                                <>
                                  {item.transport_note &&
                                    !item.transport_note.startsWith(
                                      "พักที่นี่ · คืนที่",
                                    ) && (
                                      <p className="event-detail">
                                        {item.transport_note}
                                      </p>
                                    )}
                                </>
                              )}
                              {!item.accommodation_id && item.transport_note && (
                                <p className="event-detail">
                                  {item.transport_note}
                                </p>
                              )}
                              {(itemCosts.length > 0 || Boolean(item.documents?.length)) && (
                                <div className="timeline-card-badges">
                                  {itemCosts.length > 0 && (
                                    <TimelineExpenseTags costs={itemCosts} onOpen={costIndex => openCost(item, costIndex)} />
                                  )}
                                  <TimelineDocumentBadges tripId={trip.id} documents={item.documents} />
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="navigate-actions">
                            {previous && (
                              <a
                                className="navigate-point-btn"
                                href={mapsUrl}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`${t("นำทางจาก")} ${previous.place_name} ${t("ไปยัง")} ${item.place_name}`}
                                title={t("นำทางจากจุดก่อนหน้า")}
                              >
                                <Navigation size={17} />
                              </a>
                            )}
                            <a
                              className="navigate-point-btn navigate-current-btn"
                              href={currentLocationMapsUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`${t("นำทางจากที่อยู่ปัจจุบัน")} ${t("ไปยัง")} ${item.place_name}`}
                              title={t("นำทางจากที่อยู่ปัจจุบัน")}
                            >
                              <LocateFixed size={17} />
                            </a>
                          </div>
                        </article>
                        <div className="timeline-expense-menu">
                          <button type="button" className="timeline-expense-trigger" onClick={() => openCost(item)} aria-label={t("เพิ่มค่าใช้จ่าย")} title={t("เพิ่มค่าใช้จ่าย")}><WalletCards size={17}/></button>
                        </div>
                      </div>
                      {index === dayItems.length - 1 && (
                        <TimelineInsertPlaceButton
                          previous={item}
                          onClick={(defaultTime) => addPlace(day, defaultTime)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </>
            );
          }}
          </SwipeableTimelineDay>
          </>
        ) : view === "flights" || view === "insurance" || view === "stays" ? (
          <div className="travel-stay-section">
            {view === "flights" ? <TripFlights
              key={membersKey}
              tripId={trip.id}
              members={trip.members || []}
              tripOutboundAt={trip.outbound_departure_at}
              tripReturnAt={trip.return_departure_at}
              showTravelInsurance={!isDomesticTrip(trip)}
              canDelete={trip.access_role !== "view"}
              notify={notify}
              onChanged={onFlightChanged}
              onOpenDocuments={() => selectView("workspace", "documents")}
            /> : view === "insurance" ? <TripInsurance
              key={membersKey}
              tripId={trip.id}
              members={trip.members || []}
              tripOutboundAt={trip.outbound_departure_at}
              tripReturnAt={trip.return_departure_at}
              mode="insurance"
              showTravelInsurance={!isDomesticTrip(trip)}
              canDelete={trip.access_role !== "view"}
              notify={notify}
              onChanged={onFlightChanged}
              onOpenDocuments={() => selectView("workspace", "documents")}
            /> : <TripAccommodations
              key={membersKey}
              tripId={trip.id}
              totalDays={trip.total_days}
              hasDayZero={trip.has_day_zero}
              startDate={baseDate}
              members={trip.members || []}
              cards={cards}
              locations={items.flatMap((item) =>
                item.address
                  ? [{ name: item.place_name, address: item.address }]
                  : [],
              )}
              openAccommodationId={openAccommodationId}
              openAccommodationDay={openAccommodationDay}
              onAccommodationOpened={() => {
                setOpenAccommodationId(null);
                setOpenAccommodationDay(null);
                const url = new URL(window.location.href);
                url.searchParams.delete("accommodation");
                window.history.replaceState(
                  window.history.state,
                  "",
                  `${url.pathname}${url.search}${url.hash}`,
                );
              }}
              canDelete={trip.access_role !== "view"}
              notify={notify}
              onChanged={onFlightChanged}
            />}
          </div>
        ) : view === "expenses" ? (
          <PlanExpensesContent
            trip={trip}
            items={items}
            cards={cards}
            openCost={openCost}
          />
        ) : (
          <TripWorkspace
            key={membersKey}
            tripId={trip.id}
            label={t}
            initialTab={activeWorkspaceTab}
            onDocumentsChanged={() => onFlightChanged()}
          />
        )}
        {view === "plan" && trip.total_days > 1 && (
          <TripAccommodations
            key={membersKey}
            tripId={trip.id}
            totalDays={trip.total_days}
            hasDayZero={trip.has_day_zero}
            startDate={baseDate}
            members={trip.members || []}
            cards={cards}
            locations={items.flatMap((item) =>
              item.address
                ? [{ name: item.place_name, address: item.address }]
                : [],
            )}
            openAccommodationId={openAccommodationId}
            openAccommodationDay={openAccommodationDay}
            onAccommodationOpened={() => {
              setOpenAccommodationId(null);
              setOpenAccommodationDay(null);
            }}
            overlayOnly
            canDelete={trip.access_role !== "view"}
            notify={notify}
            onChanged={onFlightChanged}
          />
        )}
      </div>
      </div>
    </>
  );
}

function TimelineScreen({
  toggleFavorite,
  favoriteBusy,
  trip,
  items,
  cards,
  day,
  setDay,
  addPlace,
  editTrip,
  notify,
  onChanged,
  backHref,
}: {
  trip: Trip;
  toggleFavorite: () => void;
  favoriteBusy: boolean;
  items: Itinerary[];
  cards: PaymentCard[];
  day: number;
  setDay: (n: number) => void;
  addPlace: (day: number, defaultTime?: string) => void;
  editTrip: () => void;
  notify: (message: string) => void;
  onChanged: () => void | Promise<void>;
  backHref: string;
}) {
  const t = useT();
  const router = useRouter();
  const now = useMinuteClock();
  const tripDay = tripDayAt(trip, now);
  const ended = tripHasEnded(trip, now);
  const itinerariesByDay = useItinerariesByDay(items);
  const hasAccommodations = items.some((item) => Boolean(item.accommodation_id));
  const completion = useTripCompletionStatus(
    trip.id,
    Boolean(trip.has_flights),
    hasAccommodations,
    trip.total_days,
    trip.country_code,
  );
  const [openAccommodationId, setOpenAccommodationId] = useState<string | null>(null);
  const [openAccommodationDay, setOpenAccommodationDay] = useState<number | null>(null);
  useEffect(
    () =>
      setDay(
        ended
          ? 1
          : tripDay !== null && tripDay >= 1
            ? Math.min(tripDay, trip.total_days)
            : 1,
      ),
    [trip.id, trip.total_days, tripDay, ended, setDay],
  );
  const swapDay = async (targetDay: number) => {
    const response = await fetch(`/api/trips/${trip.id}/itineraries/swap-days`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sourceDay: day, targetDay }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || t("สลับวันไม่สำเร็จ"));
    await onChanged();
    notify(t("สลับแผนระหว่างวันแล้ว"));
  };
  const baseDate = localDate(trip.outbound_departure_at, trip.start_date);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return (
      <div className="screen timeline-screen">
      <div className="trip-cover-region">
        <TripHeader trip={trip} goBack={() => router.replace(backHref)} editTrip={editTrip} toggleFavorite={toggleFavorite} favoriteBusy={favoriteBusy} />
      </div>
      <TripSectionNav
        trip={trip}
        completion={completion}
        active="plan"
        select={(section, workspaceTab) => {
          if (section === "plan") return;
          if (section === "expenses") router.push(`/trips/${trip.id}/expenses`);
          else if (section === "contents") router.push(`/trips/${trip.id}/contents`);
          else if (section === "workspace") router.push(`/trips/${trip.id}?workspace=${workspaceTab || "checklist"}`);
          else router.push(`/trips/${trip.id}?view=${section}`);
        }}
      />
      <div className="section-head timeline-heading">
        <TimelineDayPicker
          trip={trip}
          day={day}
          setDay={setDay}
          dateLabel={tripDayLabel(baseDate, day, true)}
          itemCount={(itinerariesByDay.get(day) || EMPTY_ITINERARIES).length}
          dayCounts={new Map([...itinerariesByDay].map(([number, entries]) => [number, entries.filter((entry) => !entry.accommodation_id).length]))}
          swapDay={trip.access_role === "view" ? undefined : swapDay}
          addPlace={() => addPlace(day)}
        />
      </div>
      {trip.total_days > 1 && (
        <div className="timeline-day-shortcuts-sticky">
          <TimelineDayShortcuts trip={trip} day={day} setDay={setDay} />
        </div>
      )}
      <SwipeableTimelineDay day={day} totalDays={trip.total_days} setDay={setDay}>
      {(day) => {
        const dayItems = itinerariesByDay.get(day) || EMPTY_ITINERARIES;
        const currentIndex =
          tripDay === day
            ? dayItems.reduce((found, item, index) => {
                const start = timeInMinutes(
                  item.start_time || (item.accommodation_id ? "23:30" : null),
                );
                return start !== null && start <= nowMinutes ? index : found;
              }, -1)
            : -1;
        return (
      <>
      {dayItems.length === 0 ? (
        <EmptyState
          title={t(`Day ${displayTripDay(trip, day)} ยังว่างอยู่`)}
          description={t("เพิ่มสถานที่ เวลา และวิธีเดินทางสำหรับวันนี้")}
          action={t("เพิ่มสถานที่")}
          onClick={() => addPlace(day)}
        />
      ) : (
        <div className="timeline">
          {dayItems.map((item, index) => {
            const isCurrent = index === currentIndex;
            const isPast =
              tripDay !== null &&
              (tripDay > day ||
                (tripDay === day && currentIndex >= 0 && index < currentIndex));
            const previous = index > 0 ? dayItems[index - 1] : null;
            return (
              <div
                className={`timeline-stop ${item.accommodation_id ? "accommodation-stop" : ""} ${isCurrent ? "current-stop" : ""} ${isPast ? "past-stop" : ""}`}
                key={item.id}
              >
                {previous && (
                  <TimelineInsertPlaceButton
                    previous={previous}
                    next={item}
                    onClick={(defaultTime) => addPlace(day, defaultTime)}
                  />
                )}
                {index > 0 && item.transport_mode && (
                  <div className="transport transport-to-stop">
                    <TransportModeIcon mode={item.transport_mode} />
                    {t(item.transport_mode)}
                  </div>
                )}
                <div className="event">
                  <div className="event-dot">
                    {item.accommodation_id ? <BedDouble size={16} /> : <MapPin size={16} />}
                  </div>
                  <article
                    className="event-card"
                    onClick={() => {
                      if (item.accommodation_id) {
                        setOpenAccommodationDay(item.day_number);
                        setOpenAccommodationId(item.accommodation_id);
                      }
                    }}
                  >
                    <div className="event-copy">
                      <span className="event-time">
                        {item.start_time?.slice(0, 5) ||
                          (item.accommodation_id
                            ? "23:30"
                            : t("ไม่ระบุเวลา"))}
                        {item.accommodation_id && (
                          <>
                            {" "}({item.accommodation_night}/
                            {item.accommodation_nights})
                          </>
                        )}
                      </span>
                      <AccommodationBookingText
                        platform={item.accommodation_booking_platform}
                      />
                      <div className="timeline-title-row">
                        <h3>{item.place_name}</h3>
                      </div>
                      <p className="event-location">
                        <MapPin size={10} aria-hidden="true" />
                        <span title={item.address || undefined}>{item.address || t("ยังไม่ได้ระบุที่อยู่")}</span>
                      </p>
                      {item.accommodation_id && (
                        <>
                          {item.transport_note &&
                            !item.transport_note.startsWith(
                              "พักที่นี่ · คืนที่",
                            ) && (
                              <p className="event-detail">
                                {item.transport_note}
                              </p>
                            )}
                        </>
                      )}
                      {!item.accommodation_id && item.transport_note && (
                        <p className="event-detail">{item.transport_note}</p>
                      )}
                      {item.documents?.length ? (
                        <div className="timeline-card-badges">
                          <TimelineDocumentBadges tripId={trip.id} documents={item.documents} />
                        </div>
                      ) : null}
                    </div>
                  </article>
                </div>
                {index === dayItems.length - 1 && (
                  <TimelineInsertPlaceButton
                    previous={item}
                    onClick={(defaultTime) => addPlace(day, defaultTime)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      </>
        );
      }}
      </SwipeableTimelineDay>
      {trip.total_days > 1 && (
        <TripAccommodations
          tripId={trip.id}
          totalDays={trip.total_days}
          hasDayZero={trip.has_day_zero}
          startDate={baseDate}
          members={trip.members || []}
          cards={cards}
          locations={items.flatMap((item) =>
            item.address
              ? [{ name: item.place_name, address: item.address }]
              : [],
          )}
          openAccommodationId={openAccommodationId}
          openAccommodationDay={openAccommodationDay}
          onAccommodationOpened={() => {
            setOpenAccommodationId(null);
            setOpenAccommodationDay(null);
          }}
          overlayOnly
          canDelete={trip.access_role !== "view"}
          notify={notify}
          onChanged={onChanged}
        />
      )}
      </div>
  );
}


export function LegacyPlanExpensesContent({
  trip,
  items,
  openCost,
}: {
  trip: Trip;
  items: Itinerary[];
  openCost: (item?: Itinerary, index?: number, defaultDay?: number) => void;
}) {
  const t = useT();
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [collapsedDays, setCollapsedDays] = useState<Set<number>>(
    () => new Set(),
  );
  const total = items.reduce(
    (sum, item) =>
      sum +
      (item.cost_items || []).reduce(
        (costSum, cost) => costSum + Number(cost.value || 0),
        0,
      ),
    0,
  );
  const categories = Array.from(
    items
      .flatMap((item) => item.cost_items || [])
      .reduce(
        (map, cost) =>
          map.set(
            cost.category || "อื่น ๆ",
            (map.get(cost.category || "อื่น ๆ") || 0) + Number(cost.value || 0),
          ),
        new Map<string, number>(),
      ),
  ).sort((a, b) => b[1] - a[1]);
  const availableDays = Array.from(
    new Set(items.map((item) => item.day_number)),
  ).sort((a, b) => a - b);
  const firstAvailableDay = availableDays[0];
  const toggleDay = (dayNumber: number) =>
    setCollapsedDays((current) => {
      const next = new Set(current);
      if (next.has(dayNumber)) next.delete(dayNumber);
      else next.add(dayNumber);
      return next;
    });
  return (
    <div className="plan-expenses">
      <div className="toolbar expense-toolbar">
        <div>
          <h2 style={{ margin: 0, fontWeight: 500 }}>
            {t("สรุปค่าใช้จ่ายจากแพลน")}
          </h2>
          <p className="page-sub" style={{ margin: 0 }}>
            {t("ยอดรวมแปลงเป็นเงินบาทด้วยเรตของวันที่บันทึก")}
          </p>
        </div>
        <button
          type="button"
          className="primary-btn expense-add-btn"
          disabled={!firstAvailableDay}
          title={t(
            firstAvailableDay ? "เพิ่มค่าใช้จ่าย" : "ต้องเพิ่ม Timeline ก่อน",
          )}
          onClick={() =>
            firstAvailableDay &&
            openCost(undefined, undefined, firstAvailableDay)
          }
        >
          <Plus size={15} />
          {t("เพิ่มค่าใช้จ่าย")}
        </button>
      </div>
      <ExpenseCategoryBar t={t}
        categories={categories}
        total={total}
        selectedCategories={selectedCategories}
        onSelectedCategoriesChange={setSelectedCategories}
      />
      <div className="expense-days">
        {Array.from({ length: trip.total_days }, (_, index) => index + 1).map(
          (dayNumber) => {
            const dayItems = items
              .filter((item) => item.day_number === dayNumber)
              .sort((a, b) =>
                (a.start_time || "99:99").localeCompare(
                  b.start_time || "99:99",
                ),
              );
            const dayTotal = dayItems.reduce(
              (sum, item) =>
                sum +
                (item.cost_items || []).reduce(
                  (costSum, cost) => costSum + Number(cost.value || 0),
                  0,
                ),
              0,
            );
            const count = dayItems.reduce(
              (sum, item) => sum + (item.cost_items || []).length,
              0,
            );
            const isCollapsed = collapsedDays.has(dayNumber);
            return (
              <section
                className={`expense-day-card ${dayItems.length ? "" : "without-timeline"}`}
                key={dayNumber}
              >
                <div className="expense-day-head">
                  <div>
                    <span>DAY {displayTripDay(trip, dayNumber)}</span>
                    <small>{t(`${count} รายการ`)}</small>
                  </div>
                  <div className="expense-day-actions">
                    <strong>฿{dayTotal.toLocaleString()}</strong>
                    <button
                      type="button"
                      disabled={!dayItems.length}
                      title={t(
                        dayItems.length
                          ? `เพิ่มค่าใช้จ่าย Day ${displayTripDay(trip, dayNumber)}`
                          : "วันนี้ยังไม่มี Timeline",
                      )}
                      aria-label={t(
                        dayItems.length
                          ? `เพิ่มค่าใช้จ่าย Day ${displayTripDay(trip, dayNumber)}`
                          : `Day ${displayTripDay(trip, dayNumber)} ยังไม่มี Timeline`,
                      )}
                      onClick={() =>
                        dayItems.length &&
                        openCost(undefined, undefined, dayNumber)
                      }
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      type="button"
                      className="expense-day-chevron"
                      onClick={() => toggleDay(dayNumber)}
                      aria-label={t(isCollapsed ? "ขยาย" : "ย่อ")}
                      aria-expanded={!isCollapsed}
                    >
                      {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                    </button>
                  </div>
                </div>
                {!isCollapsed && (count === 0 ? (
                  <p className="expense-day-empty">
                    {t(
                      dayItems.length
                        ? "ยังไม่มีราคาที่กรอกในวันนี้"
                        : "ยังไม่มี Timeline ในวันนี้",
                    )}
                  </p>
                ) : (
                  <div className="expense-day-list">
                    {dayItems.flatMap((item) =>
                      (item.cost_items || []).map((cost, index) => {
                        if (selectedCategories.length && !selectedCategories.includes(cost.category || "อื่น ๆ")) return null;
                        const isBaht = (cost.currency || "THB") === "THB";
                        const splitLabel = costSplitLabel(cost, trip.traveller_count);
                        return (
                          <button
                            type="button"
                            className="expense-plan-row"
                            key={cost.id || `${item.id}-${index}`}
                            onClick={() => openCost(item, index)}
                          >
                            <div>
                              <strong>{cost.key}</strong>
                              <small>
                                {t(cost.category || "อื่น ๆ")} ·{" "}
                                {item.start_time?.slice(0, 5) || "--:--"} ·{" "}
                                {item.place_name}
                              </small>
                            </div>
                            <span>
                              {!isBaht && (
                                <small>{costSourceLabel(cost)}</small>
                              )}
                              <b>
                                {isBaht ? "" : "≈ "}฿
                                {Number(cost.value).toLocaleString()}
                              </b>
                              {splitLabel ? <small className="expense-row-split">{splitLabel}</small> : null}
                            </span>
                          </button>
                        );
                      }),
                    )}
                  </div>
                ))}
              </section>
            );
          },
        )}
      </div>
    </div>
  );
}


function ExpenseCategoryIcon({ category }: { category?: string | null }) {
  const tone = expenseCategoryTone(category);
  const Icon =
    tone === "food"
      ? Utensils
      : tone === "transport"
        ? CarFront
        : tone === "stay"
          ? BedDouble
          : tone === "flight"
            ? Plane
            : tone === "activity"
              ? Ticket
              : tone === "shopping"
                ? ShoppingBag
                : ReceiptText;
  return (
    <i className={`expense-category-icon is-${tone}`} style={{ "--expense-icon-color": expenseCategoryColor(category) } as CSSProperties} aria-hidden="true">
      <Icon size={20} strokeWidth={2.5} />
    </i>
  );
}

function ExpenseSplitSummary({
  trip,
  tripTotal,
}: {
  trip: Trip;
  tripTotal: number;
}) {
  const t = useT();
  const tripBudget = Number(trip.budget_thb);
  const totalBudget = tripBudget;
  const totalSpent = tripTotal;
  const remaining = totalBudget - totalSpent;
  const totalPercent = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;
  return (
    <section className={`expense-overview ${remaining < 0 ? "is-over-budget" : ""}`}>
      <div className="expense-overview-stats">
        <article className="is-budget">
          <header><WalletCards size={14} /><span>{t("งบหลักรวม")}</span></header>
          <strong>฿{bahtFormat(totalBudget)}</strong>
        </article>
        <article className="is-spent">
          <header><WalletCards size={14} /><span>{t("ใช้ไปแล้ว")}</span></header>
          <strong>฿{bahtFormat(totalSpent)}</strong>
          <small>{totalPercent.toFixed(0)}%</small>
        </article>
        <article className="is-remaining">
          <header><ChartNoAxesColumnIncreasing size={14} /><span>{t(remaining < 0 ? "เกินงบ" : "คงเหลือ")}</span></header>
          <strong>฿{bahtFormat(Math.abs(remaining))}</strong>
          <small>{totalBudget > 0 ? Math.abs(100 - totalPercent).toFixed(0) : "0"}%</small>
        </article>
      </div>
    </section>
  );
}


function ExpenseMemberSummary({
  costs,
  members,
  guests,
  allocation,
  budget,
  today,
}: {
  costs: CostItem[];
  members: TripMember[];
  guests: ExpenseGuest[];
  allocation?: BudgetAllocation | null;
  budget: number;
  today: string;
}) {
  const t = useT();
  const orderedMembers = ownerLastTripMembers(members);
  const memberIds = new Set(orderedMembers.map((member) => member.id));
  const guestIds = new Set(guests.map((guest) => guest.id));
  const memberGuestIds = guests.filter(guest => guest.participant_type === "member").map(guest => guest.id);
  const settlement = expenseSettlement(costs.filter(cost=>!isPersonalExpense(cost.category)), orderedMembers.map(member => member.id), guests.map(guest => guest.id), allocation, memberGuestIds,today);
  const weights = effectiveAllocation(allocation, [...members.map(member => `member:${member.id}`), ...memberGuestIds.map(id => `guest:${id}`)]);
  const budgets = effectiveAllocation(allocation, Object.keys(weights), Math.max(0, Math.round(budget * 100)));
  const memberTotals = new Map(
    orderedMembers.map((member) => [
      member.id,
      { trip: 0, shopping: 0 },
    ]),
  );
  const guestTotals = new Map(
    guests.map((guest) => [guest.id, { trip: 0, shopping: 0 }]),
  );
  for (const cost of costs) {
    if(isExpenseUnpaid(cost,today))continue;
    const hasExplicitMembers = Array.isArray(cost.splitMemberIds);
    const selectedMembers = (cost.splitMemberIds || []).filter((id) =>
      memberIds.has(id),
    );
    const selectedGuests = (cost.splitGuestIds || []).filter((id) =>
      guestIds.has(id),
    );
    const participants = hasExplicitMembers
      ? selectedMembers
      : orderedMembers.map((member) => member.id);
    if (!participants.length && !selectedGuests.length) continue;
    const shares = expenseShares(cost, [...memberIds], [...guestIds], allocation, memberGuestIds);
    const shopping = isPersonalExpense(cost.category);
    for (const memberId of memberIds) {
      const total = memberTotals.get(memberId);
      if (!total) continue;
      const share = (shares.get(`member:${memberId}`) || 0) / 100;
      if (shopping) total.shopping += share;
      else total.trip += share;
    }
    for (const guestId of guestIds) {
      const total = guestTotals.get(guestId);
      if (!total) continue;
      const share = (shares.get(`guest:${guestId}`) || 0) / 100;
      if (shopping) total.shopping += share;
      else total.trip += share;
    }
  }
  if (!orderedMembers.length && !guests.length) return null;
  const rows = [
    ...orderedMembers.map((member) => ({
      id: `member:${member.id}`,
      label: member.display_name || member.email || "-",
      avatarUrl: member.avatar_url,
      guest: false,
      offlineMember: false,
      total: memberTotals.get(member.id) || { trip: 0, shopping: 0 },
    })),
    ...guests.map((guest) => ({
      id: `guest:${guest.id}`,
      label: guest.name,
      avatarUrl: null,
      guest: true,
      offlineMember: guest.participant_type === "member",
      total: guestTotals.get(guest.id) || { trip: 0, shopping: 0 },
    })),
  ];
  return (
    <details className="expense-member-summary expense-member-disclosure">
      <summary className="expense-member-summary-head"><h3><UserRound size={18} />{t("สรุปค่าใช้จ่ายแยกตามคน")}</h3><ChevronDown size={17} /></summary>
      <p className="expense-main-budget-note">ยอดจ่ายแล้ว ส่วนหาร และเคลียร์เงินด้านล่างคิดเฉพาะงบหลัก · Shopping / ของฝากแยกตามผู้รับผิดชอบในแต่ละรายการ</p>
      {settlement.scheduledCount>0&&<p className="expense-main-budget-note">ไม่รวมค่าที่พักรอชำระ {settlement.scheduledCount} รายการในยอดจ่ายแล้วและยอดเคลียร์เงิน</p>}
      {settlement.pendingCount > 0 && <p className="expense-member-pending" role="status">ยังสรุปไม่ครบ: {settlement.pendingCount} รายการ (฿{bahtFormat(settlement.pendingAmount / 100)}) ยังไม่ระบุผู้จ่ายหรือผู้หารไม่ครบ ยอดเคลียร์เงินด้านล่างคิดเฉพาะรายการที่ข้อมูลครบแล้ว</p>}
      <div>
        {rows.map((row) => {
          const balance = settlement.rows.get(row.id)!;
          return (
            <article key={row.id}>
              <div className="expense-member-identity">
              <span
                className={`expense-member-avatar ${row.guest ? "is-guest" : ""}`}
                style={
                  row.avatarUrl
                    ? { backgroundImage: `url("${row.avatarUrl}")` }
                    : undefined
                }
              >
                {row.guest ? (
                  <UserRound size={19} aria-hidden="true" />
                ) : (
                  !row.avatarUrl && row.label.charAt(0).toUpperCase()
                )}
              </span>
              <div className="expense-member-copy">
                <strong>{row.label}</strong>
                <small>{t(row.guest ? row.offlineMember ? "สมาชิกไม่มีอีเมล · รวมในค่าใช้จ่ายสมาชิก" : "ผู้ร่วมทริปแบบเพิ่มชื่อ" : "รวมที่ต้องรับผิดชอบ")}</small>
              </div>
              <div className="expense-member-totals">
                {allocation && row.id in weights && <span>งบ {weights[row.id] / 100}% <b>฿{bahtFormat(budgets[row.id] / 100)}</b></span>}
                <span>
                  {t("ค่าใช้จ่ายทริป")} <b>฿{bahtFormat(row.total.trip)}</b>
                </span>
                <span>
                  {t("Shopping / ของฝาก")} <b>฿{bahtFormat(row.total.shopping)}</b>
                </span>
              </div>
              </div>
              <div className="expense-member-clearing">
                <div>
                  <span>{t("จ่ายแล้ว")} <b>฿{bahtFormat(balance.paid / 100)}</b></span>
                  <span title={t("ส่วนหารที่สรุปแล้ว")}>{t("ส่วนหาร")} <b>฿{bahtFormat(balance.share / 100)}</b></span>
                  <span className={balance.balance > 0 ? "is-receivable" : balance.balance < 0 ? "is-payable" : "is-balanced"}>
                    {t(balance.balance > 0 ? "รับคืน" : balance.balance < 0 ? "จ่ายเพิ่ม" : settlement.pendingCount ? "สุทธิ" : "พอดี")}<b>฿{bahtFormat(Math.abs(balance.balance) / 100)}</b>
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </details>
  );
}

function PlanExpensesContent({
  trip,
  items,
  openCost,
}: {
  trip: Trip;
  items: Itinerary[];
  cards: PaymentCard[];
  openCost: (item?: Itinerary, index?: number, defaultDay?: number) => void;
}) {
  const t = useT();
  const router = useRouter();
  const paymentToday=useBangkokDate();
  const [allocation, setAllocation] = useState(trip.budget_allocation);
  const [personalBudget, setPersonalBudget] = useState(Number(trip.shopping_budget_thb || 0));
  const [viewerId,setViewerId] = useState(trip.budget_user_id || "");
  useEffect(()=>{setPersonalBudget(Number(trip.shopping_budget_thb || 0));},[trip.id,trip.shopping_budget_thb]);
  useEffect(()=>{let active=true;if(trip.budget_user_id){setViewerId(trip.budget_user_id);return;}void getCurrentAccount().then(account=>{if(active)setViewerId(account.id);}).catch(()=>{});return()=>{active=false;};},[trip.id,trip.budget_user_id]);
  const [budgetSheet, setBudgetSheet] = useState(false);
  const [budgetToast, setBudgetToast] = useState("");
  useEffect(() => { setAllocation(trip.budget_allocation); }, [trip.id, trip.budget_allocation]);
  useEffect(() => { if (!budgetToast) return; const timer = setTimeout(() => setBudgetToast(""), 3500); return () => clearTimeout(timer); }, [budgetToast]);
  const { guests: expenseGuests, loaded: budgetPeopleLoaded } = useExpenseGuests(trip.id);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [collapsedDays, setCollapsedDays] = useState<Set<number>>(
    () => new Set(),
  );
  const allCosts = items.flatMap((item) => item.cost_items || []);
  const budgetMemberIds = trip.members?.length ? trip.members.map(member => member.id) : [trip.owner_id || "owner"];
  const budgetGuestIds = expenseGuests.filter(guest => guest.participant_type === "member").map(guest => guest.id);
  const budgetPeople = [...(trip.members || []).map(member => ({ key: `member:${member.id}`, name: member.display_name || member.email || "สมาชิก", avatar: member.avatar_url })), ...expenseGuests.filter(guest => guest.participant_type === "member").map(guest => ({ key: `guest:${guest.id}`, name: guest.name, avatar: null }))];
  const canSplitBudget = budgetPeopleLoaded && budgetPeople.length > 1;
  const budgetValue = (cost: CostItem) => memberExpenseValue(cost, budgetMemberIds, budgetGuestIds);
  const isShopping = (cost: CostItem) => isPersonalExpense(cost.category);
  const personalValue = (cost: CostItem) => viewerId ? (expenseShares(cost,budgetMemberIds,expenseGuests.map(guest=>guest.id)).get(`member:${viewerId}`)||0)/100 : 0;
  const tripCosts = allCosts.filter((cost) => !isShopping(cost)&&!isExpenseUnpaid(cost,paymentToday));
  const scheduledCosts=allCosts.filter(cost=>isExpenseUnpaid(cost,paymentToday));
  const scheduledTotal=scheduledCosts.reduce((sum,cost)=>sum+budgetValue(cost),0);
  const shoppingCosts = allCosts.filter(isShopping);
  const tripTotal = tripCosts.reduce(
    (sum, cost) => sum + budgetValue(cost),
    0,
  );
  const shoppingTotal = shoppingCosts.filter(cost=>!isSouvenirExpense(cost.category)).reduce((sum,cost)=>sum+personalValue(cost),0);
  const souvenirTotal = shoppingCosts.filter(cost=>isSouvenirExpense(cost.category)).reduce((sum,cost)=>sum+personalValue(cost),0);
  const personalSettlement=expenseSettlement(shoppingCosts.filter(cost=>personalValue(cost)>0 || (Array.isArray(cost.paidBy) ? cost.paidBy.some(payer => payer.type==="member"&&payer.id===viewerId) : cost.paidBy?.type==="member"&&cost.paidBy.id===viewerId)),budgetMemberIds,expenseGuests.map(guest=>guest.id));
  const personalBalance=(personalSettlement.rows.get(`member:${viewerId}`)?.balance||0)/100;
  const categories = Array.from(
    tripCosts.reduce(
      (map, cost) =>
        map.set(
          cost.category || "อื่น ๆ",
          (map.get(cost.category || "อื่น ๆ") || 0) + budgetValue(cost),
        ),
      new Map<string, number>(),
    ),
  ).sort((a, b) => b[1] - a[1]);
  const grandTotal = tripTotal;
  const selectedCategoryTotal = categories
    .filter(([category]) => selectedCategories.includes(category))
    .reduce((sum, [, amount]) => sum + amount, 0);
  const availableDays = Array.from(
    new Set(items.map((item) => item.day_number)),
  ).sort((a, b) => a - b);
  const firstAvailableDay = availableDays[0];
  const toggleDay = (dayNumber: number) =>
    setCollapsedDays((current) => {
      const next = new Set(current);
      if (next.has(dayNumber)) next.delete(dayNumber);
      else next.add(dayNumber);
      return next;
    });
  return (
    <div className="plan-expenses redesigned-plan-expenses">
      <TripSectionHeading
        className="expense-page-heading"
        title={t("ค่าใช้จ่าย")}
        subtitle={t("ยอดเทียบงบนับสมาชิกบัญชีและสมาชิกไม่มีอีเมล ไม่รวมผู้ร่วมทริปแบบเพิ่มชื่อ")}
        actions={<>{canSplitBudget && <button type="button" className="trip-section-add budget-allocation-open" aria-label="ตั้งงบรายคน" title="ตั้งงบรายคน" disabled={trip.access_role !== "owner" && trip.access_role !== "admin"} onClick={() => setBudgetSheet(true)}><UserRound size={21}/><span>งบรายคน</span></button>}<button
          type="button"
          className="trip-section-add"
          disabled={!firstAvailableDay}
          title={t(firstAvailableDay ? "เพิ่มค่าใช้จ่าย" : "ต้องเพิ่ม Timeline ก่อน")}
          aria-label={t(firstAvailableDay ? "เพิ่มค่าใช้จ่าย" : "ต้องเพิ่ม Timeline ก่อน")}
          onClick={() => firstAvailableDay && openCost(undefined, undefined, firstAvailableDay)}
        >
          <Plus size={21} />
          <span>{t("เพิ่มค่าใช้จ่าย")}</span>
        </button></>}
      />
      <ExpenseSplitSummary
        trip={trip}
        tripTotal={tripTotal}
      />
      {scheduledTotal>0&&<p className="expense-scheduled-notice" role="status">ค่าที่พักรอชำระ <b>฿{bahtFormat(scheduledTotal)}</b> · ยังไม่รวมในใช้ไปแล้วหรือยอดเคลียร์เงิน ระบบจะนับเมื่อถึงวันชำระตามเวลาไทย</p>}
      {viewerId&&<PersonalShoppingSummary tripId={trip.id} budget={personalBudget} shopping={shoppingTotal} souvenirs={souvenirTotal} balance={personalBalance} pending={personalSettlement.pendingCount}
        onSaved={budget=>{setPersonalBudget(budget);setBudgetToast("บันทึกงบ Shopping ของฉันแล้ว");tripListCache=[{...trip,shopping_budget_thb:String(budget)},...(tripListCache||[]).filter(item=>item.id!==trip.id)];window.dispatchEvent(new CustomEvent("bn-trip:shopping-budget-changed",{detail:{tripId:trip.id,budget}}));router.refresh();}} />}
      <ExpenseCategoryBar t={t}
        categories={categories}
        total={grandTotal}
        selectedCategories={selectedCategories}
        onSelectedCategoriesChange={setSelectedCategories}
      />
      <ExpenseMemberSummary costs={allCosts} members={trip.members || []} guests={expenseGuests} allocation={allocation} budget={Number(trip.budget_thb)} today={paymentToday} />
      {budgetSheet && canSplitBudget && <BudgetAllocationSheet tripId={trip.id} saved={allocation} budget={Number(trip.budget_thb)}
        people={budgetPeople}
        onClose={() => setBudgetSheet(false)} onSave={value => { setAllocation(value); setBudgetSheet(false); setBudgetToast("บันทึกสัดส่วนและคำนวณค่าใช้จ่ายใหม่แล้ว"); tripListCache = [{ ...trip, budget_allocation: value }, ...(tripListCache || []).filter(item => item.id !== trip.id)]; window.dispatchEvent(new CustomEvent("bn-trip:budget-allocation-changed", { detail: { tripId: trip.id, allocation: value } })); router.refresh(); }} />}
      {budgetToast && createPortal(<div className="toast toast-success" role="status">{budgetToast}</div>, document.body)}
      <div className="expense-list-heading">
        <span><CalendarDays size={18} /></span>
        <h2>{t("รายการค่าใช้จ่าย")}</h2>
      </div>
      <div className="expense-days">
        {Array.from({ length: trip.total_days }, (_, index) => index + 1).map(
          (dayNumber) => {
            const dayItems = items
              .filter((item) => item.day_number === dayNumber)
              .sort((a, b) =>
                (a.start_time || "99:99").localeCompare(
                  b.start_time || "99:99",
                ),
              );
            const dayCosts = dayItems.flatMap((item) => item.cost_items || []);
            const visibleDayCosts = selectedCategories.length
              ? dayCosts.filter(
                  (cost) => selectedCategories.includes(cost.category || "อื่น ๆ"),
                )
              : dayCosts;
            const dayTripTotal = dayCosts
              .filter((cost) => !isShopping(cost)&&!isExpenseUnpaid(cost,paymentToday))
              .reduce((sum, cost) => sum + budgetValue(cost), 0);
            const dayShoppingTotal = dayCosts
              .filter(isShopping)
              .reduce((sum, cost) => sum + personalValue(cost), 0);
            const selectedDayTotal = visibleDayCosts.reduce(
              (sum, cost) => sum + (isExpenseUnpaid(cost,paymentToday)?0:isShopping(cost) ? personalValue(cost) : budgetValue(cost)),
              0,
            );
            const count = visibleDayCosts.length;
            const isCollapsed = collapsedDays.has(dayNumber);
            const dayGrandTotal = dayTripTotal;
            return (
              <section
                className={`expense-day-card ${dayItems.length ? "" : "without-timeline"} ${isCollapsed ? "is-collapsed" : ""}`}
                key={dayNumber}
              >
                <div className="expense-day-head expense-day-head-interactive"
                  onClick={(event) => {
                    // Native controls handle their own action; the rest of the header toggles the day.
                    if ((event.target as Element).closest("button")) return;
                    toggleDay(dayNumber);
                  }}
                >
                  <button
                    type="button"
                    className="expense-day-toggle"
                    onClick={() => toggleDay(dayNumber)}
                    aria-expanded={!isCollapsed}
                  >
                    <span>{tripDayLabel(localDate(trip.outbound_departure_at, trip.start_date), dayNumber)}</span>
                    <small>DAY {displayTripDay(trip, dayNumber)} · {t(`${count} รายการ`)}</small>
                  </button>
                  <div className="expense-day-actions">
                    {selectedCategories.length ? (
                      <div className="day-split-total is-category-filtered">
                        <span>
                          {selectedCategories.map(category => t(category)).join(", ")}{" "}
                          <strong>฿{bahtFormat(selectedDayTotal)}</strong>
                        </span>
                      </div>
                    ) : (
                      <div className="day-split-total">
                        <span>
                          {t("ส่วนของสมาชิก")}{" "}
                          <strong>฿{bahtFormat(dayGrandTotal)}</strong>
                        </span>
                        <div className="day-member-breakdown">
                          <span title={t("ค่าใช้จ่ายทริป")} aria-label={`${t("ค่าใช้จ่ายทริป")} ฿${bahtFormat(dayTripTotal)}`}><WalletCards size={12} aria-hidden="true" /><b>฿{bahtFormat(dayTripTotal)}</b></span>
                          <span title={t("Shopping / ของฝากของฉัน")} aria-label={`${t("Shopping / ของฝากของฉัน")} ฿${bahtFormat(dayShoppingTotal)}`}><ShoppingBag size={12} aria-hidden="true" /><b>฿{bahtFormat(dayShoppingTotal)}</b></span>
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!dayItems.length}
                      title={t(
                        dayItems.length
                          ? `เพิ่มค่าใช้จ่าย Day ${displayTripDay(trip, dayNumber)}`
                          : "วันนี้ยังไม่มี Timeline",
                      )}
                      aria-label={t(
                        dayItems.length
                          ? `เพิ่มค่าใช้จ่าย Day ${displayTripDay(trip, dayNumber)}`
                          : `Day ${displayTripDay(trip, dayNumber)} ยังไม่มี Timeline`,
                      )}
                      onClick={() =>
                        dayItems.length &&
                        openCost(undefined, undefined, dayNumber)
                      }
                    >
                      <Plus size={14} />
                    </button>
                    <button
                      type="button"
                      className="expense-day-chevron"
                      onClick={() => toggleDay(dayNumber)}
                      aria-label={t(isCollapsed ? "ขยาย" : "ย่อ")}
                      aria-expanded={!isCollapsed}
                    >
                      {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                    </button>
                  </div>
                </div>
                {!isCollapsed && (count === 0 ? (
                  <p className="expense-day-empty">
                    {t(
                      selectedCategories.length
                        ? `${t("วันนี้ไม่มีค่าใช้จ่ายหมวด")} ${selectedCategories.map(category => t(category)).join(", ")}`
                        : dayItems.length
                          ? "ยังไม่มีราคาที่กรอกในวันนี้"
                          : "ยังไม่มี Timeline ในวันนี้",
                    )}
                  </p>
                ) : (
                  <div className="expense-day-list">
                    {dayItems.flatMap((item) =>
                      (item.cost_items || []).map((cost, costIndex) => {
                        if (
                          selectedCategories.length > 0 &&
                          !selectedCategories.includes(cost.category || "อื่น ๆ")
                        )
                          return null;
                        const isBaht = (cost.currency || "THB") === "THB";

                        const splitLabel = costSplitLabel(cost, trip.traveller_count);
                        return (
                          <button
                            type="button"
                            className="expense-plan-row"
                            key={cost.id || `${item.id}-${costIndex}`}
                            onClick={() => openCost(item, costIndex)}
                          >
                            <ExpenseCategoryIcon category={cost.category} />
                            <div className="expense-plan-copy">
                              <strong>{cost.key}</strong>
                              <small>
                                {item.place_name} · {item.start_time?.slice(0, 5) || "--:--"}
                              </small>
                              {isExpenseUnpaid(cost,paymentToday)&&<small className="expense-payment-pending">รอชำระ{cost.accommodationPaymentDate?` · ${new Date(`${cost.accommodationPaymentDate}T00:00:00+07:00`).toLocaleDateString("th-TH",{day:"numeric",month:"short",year:"2-digit",timeZone:"Asia/Bangkok"})}`:""}</small>}
                            </div>
                            <small className={`expense-category-pill is-${expenseCategoryTone(cost.category)}`}>
                              {t(cost.category || "อื่น ๆ")}
                            </small>
                            <span className="expense-plan-amount">
                              <b>
                                {isBaht ? "" : "≈ "}฿{bahtFormat(cost.value)}
                              </b>
                              {Math.abs(budgetValue(cost) - Number(cost.value || 0)) > 0.001 && <small>{t("ส่วนสมาชิก")} ฿{bahtFormat(budgetValue(cost))}</small>}
                              {!isBaht && (
                                <small>{costSourceLabel(cost)}</small>
                              )}
                              {splitLabel ? <small className="expense-row-split">{splitLabel}</small> : null}

                            </span>
                          </button>
                        );
                      }),
                    )}
                  </div>
                ))}
              </section>
            );
          },
        )}
      </div>
      {selectedCategories.length > 0 && typeof document !== "undefined" && createPortal(
        <button
          type="button"
          className="expense-filter-fab"
          onClick={() => setSelectedCategories([])}
          title={t("กดเพื่อแสดงทั้งหมด")}
          aria-label={`${selectedCategories.map(category => t(category)).join(", ")} ฿${bahtFormat(selectedCategoryTotal)} — ${t("กดเพื่อแสดงทั้งหมด")}`}
        >
          <span className="expense-filter-fab-copy">
            <strong>{selectedCategories.map(category => t(category)).join(", ")}</strong>
            <b>฿{bahtFormat(selectedCategoryTotal)}</b>
          </span>
          <X size={16} aria-hidden="true" />
        </button>,
        document.body,
      )}
    </div>
  );
}

function ExpensesScreen({
  trip,
  items,
  cards,
  openCost,
  editTrip,
  backHref,
}: {
  trip: Trip;
  items: Itinerary[];
  cards: PaymentCard[];
  openCost: (item?: Itinerary, index?: number, defaultDay?: number) => void;
  editTrip: () => void;
  backHref: string;
}) {
  const router = useRouter();
  const hasAccommodations = items.some((item) => Boolean(item.accommodation_id));
  const completion = useTripCompletionStatus(
    trip.id,
    Boolean(trip.has_flights),
    hasAccommodations,
    trip.total_days,
    trip.country_code,
  );
  return (
    <ExpenseTripMembersContext.Provider value={trip.members || []}>
      <div className="screen trip-hub-screen">
        <div className="trip-cover-region">
          <TripHeader trip={trip} goBack={() => router.replace(backHref)} editTrip={editTrip} />
        </div>
        <TripSectionNav
          trip={trip}
          completion={completion}
          active="expenses"
          select={(section, workspaceTab) => {
            if (section === "expenses") return;
            router.push(
              section === "plan"
                ? `/trips/${trip.id}`
                : section === "contents"
                  ? `/trips/${trip.id}/contents`
                : section === "workspace"
                  ? `/trips/${trip.id}?workspace=${workspaceTab || "checklist"}`
                : `/trips/${trip.id}?view=${section}`,
            );
          }}
        />
        <div className="trip-hub-body">
          <PlanExpensesContent
            trip={trip}
            items={items}
            cards={cards}
            openCost={openCost}
          />
        </div>
      </div>
    </ExpenseTripMembersContext.Provider>
  );
}

function CardSheet({
  card,
  close,
  save,
  remove,
}: {
  card?: PaymentCard;
  close: () => void;
  save: (
    card: PaymentCard | undefined,
    nickname: string,
    brand: CardBrand,
    lastFour: string,
  ) => Promise<void>;
  remove: (card: PaymentCard) => Promise<void>;
}) {
  const t = useT();
  const { saving: saveInFlight, guard: guardSave } = useBlockingSubmit();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { formRef, checkForChanges } = useFormDirty(card?.id || "new-card");
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("sheet-open");
    return () => root.classList.remove("sheet-open");
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nickname = String(form.get("nickname") || "").trim();
    const brand = String(form.get("brand") || "") as CardBrand;
    const lastFour = String(form.get("lastFour") || "").trim();
    if (
      !nickname ||
      !["visa", "mastercard", "jcb", "unionpay", "amex"].includes(brand) ||
      !/^\d{4}$/.test(lastFour)
    ) {
      setError(t("ข้อมูลบัตรไม่ถูกต้อง"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await save(card, nickname, brand, lastFour);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("บันทึกไม่สำเร็จ"));
      setSaving(false);
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <BlockingSaveOverlay visible={saveInFlight} />
      <form
        ref={formRef}
        className="modal card-sheet"
        onChange={checkForChanges}
        onSubmit={(event) => guardSave(event, submit)}
      >
        <div className="modal-head">
          <h2>{t(card ? "แก้ไขบัตร" : "เพิ่มบัตร")}</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={close}
            aria-label={t("ยกเลิก")}
          >
            <X size={18} />
          </button>
        </div>
        <div className="form-grid">
          <div className="field">
            <label>{t("ชื่อบัตร")}</label>
            <input
              name="nickname"
              required
              maxLength={40}
              autoComplete="off"
              defaultValue={card?.nickname || ""}
              placeholder={t("เช่น KBank Platinum")}
            />
          </div>
          <fieldset className="card-brand-picker">
            <legend>{t("ประเภทบัตร")}</legend>
            {(["visa", "mastercard", "jcb", "unionpay", "amex"] as CardBrand[]).map((brand) => (
              <label key={brand}>
                <input
                  type="radio"
                  name="brand"
                  value={brand}
                  required
                  defaultChecked={(card?.brand || "visa") === brand}
                />
                <span>
                  <CardBrandLogo brand={brand} />
                  <b>
                    {brand === "mastercard"
                      ? "Mastercard"
                      : brand === "unionpay" ? "UnionPay" : brand.toUpperCase()}
                  </b>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="field">
            <label>{t("เลข 4 หลักสุดท้าย")}</label>
            <div className="card-last-four-input">
              <span>x-</span>
              <input
                name="lastFour"
                required
                type="text"
                inputMode="numeric"
                autoComplete="off"
                pattern="[0-9]{4}"
                maxLength={4}
                defaultValue={card?.last_four || ""}
                placeholder="4323"
              />
            </div>
          </div>
          <p className="card-security-note">
            {t(
              card
                ? "แก้ไขเลขท้ายบัตรได้ โดยข้อมูลการชำระเงินเดิมจะไม่เปลี่ยน"
                : "บันทึกเฉพาะชื่อเรียกและเลข 4 หลักท้าย ไม่เก็บเลขบัตรเต็ม",
            )}
          </p>
        </div>
        <div className="modal-submit-actions">
          <button className="primary-btn" disabled={saving}>
            {t(saving ? "กำลังบันทึกบัตร…" : "บันทึกบัตร")}
          </button>
          {card && (
            <button
              type="button"
              className="delete-record-btn"
              onClick={() => setConfirmDelete(true)}
              disabled={saving}
              aria-label={t("ลบบัตรนี้")}
              title={t("ลบบัตรนี้")}
            >
              <Trash2 size={18} />
            </button>
          )}
        </div>
      </form>
      {error && <FormErrorDialog title={t("ตรวจสอบข้อมูลบัตร")} description={error} onClose={() => setError("")} />}
      {confirmDelete && card && (
        <ConfirmDialog
          confirmation={{
            title: `ลบ “${card.nickname} · x-${card.last_four}”?`,
            description: "บัตรจะถูกนำออกจากตัวเลือกช่องทางชำระ",
            confirmLabel: "ลบบัตรนี้",
            onConfirm: async () => {
              await remove(card);
              close();
            },
          }}
          close={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}

function SettingsGlass({ children, dragging = false }: { children: ReactNode; dragging?: boolean }) {
  return (
    <LiquiGlass
      className="settings-liquid-glass"
      contentClassName="settings-liquid-glass-content"
      material={dragging ? "clear" : "auto"}
      radius={20}
      blur={1.5}
      refraction={58}
      bezel={14}
    >
      {children}
    </LiquiGlass>
  );
}

function ProfileSettingsCard({
  profile,
  save,
  saveAvatar,
  lang,
  storageAdmin = false,
}: {
  profile: AccountProfile | null;
  save: (name: string) => Promise<void>;
  saveAvatar: (file: File) => Promise<void>;
  lang: Lang;
  storageAdmin?: boolean;
}) {
  const t = (value: string) => (lang === "EN" ? translateUiText(value) : value);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.display_name || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      setName(profile?.display_name || ""),
    );
    return () => cancelAnimationFrame(frame);
  }, [profile?.display_name]);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await save(name.trim());
      setEditing(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("บันทึกไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }
  function cancel() {
    setName(profile?.display_name || "");
    setError("");
    setEditing(false);
  }
  return (
    <SettingsGlass>
    <article className="card account-settings-card">
      <ProfileAvatarEditor save={saveAvatar} imageUrl={profile?.avatar_url}><AccountAvatar profile={profile} size="large" /></ProfileAvatarEditor>
      <div className="account-settings-copy">
        <form className="account-name-editor" onSubmit={submit}>
          {editing ? <input aria-label={t("ชื่อที่แสดง")} value={name} disabled={saving} onChange={event => setName(event.target.value)} minLength={2} maxLength={120} autoFocus required /> : <strong className="account-name-display" title={name}>{name || t("กำลังโหลด…")}</strong>}
          <div className="account-name-row">
            {editing ? <>
              <button className="account-name-save" aria-label={t(saving ? "กำลังบันทึก…" : "บันทึก")} disabled={saving || !name.trim()}><Check size={18} /></button>
              <button type="button" className="account-name-cancel" aria-label={t("ยกเลิก")} onClick={cancel} disabled={saving}><X size={18} /></button>
            </> : <>
              <button key="edit" type="button" disabled={!profile} onClick={(event) => { event.preventDefault(); setEditing(true); }} aria-label={t("แก้ไขชื่อที่แสดง")}><Pencil size={22} /></button>
              {storageAdmin && <Link className="storage-toggle" href="/settings/system" aria-label={t("ภาพรวมระบบ")} title={t("ภาพรวมระบบ")}><Gem size={22} /></Link>}
            </>}
          </div>
        </form>
        <small>{profile?.email || ""}</small>
        {error && <p className="login-error">{error}</p>}
      </div>
    </article>
    </SettingsGlass>
  );
}


function SettingsContent({
  dark,
  toggleTheme,
  lang,
  logout,
  cards,
  saveCard,
  deleteCard,
  reorderCards,
  clearAllOfflineDocuments,
}: {
  dark: boolean;
  toggleTheme: () => void;
  lang: Lang;
  logout: () => void;
  cards: PaymentCard[];
  saveCard: (
    card: PaymentCard | undefined,
    nickname: string,
    brand: CardBrand,
    lastFour: string,
  ) => Promise<void>;
  deleteCard: (card: PaymentCard) => Promise<void>;
  reorderCards: (cards: PaymentCard[]) => Promise<void>;
  clearAllOfflineDocuments: () => void;
}) {
  const t = (value: string) => (lang === "EN" ? translateUiText(value) : value);
  const [cardSheet, setCardSheet] = useState<{ card?: PaymentCard } | null>(
    null,
  );
  const [cardsExpanded, setCardsExpanded] = useState(false);
  const cardDrag = useCardReorder(cards, reorderCards);
  const savingOrder = cardDrag.saving;
  const orderedCards = cardDrag.ordered;
  const visibleCards =
    cardsExpanded || cardDrag.selectedId ? orderedCards : orderedCards.slice(0, 4);
  const draggedCard = cards.find(card => card.id === cardDrag.drag?.id);
  return (
    <div className="screen">
      <div className="settings-list">
        <SettingsGlass>
        <article className="card">
          <div className="setting-row">
            <div className="setting-label">
              <span className={`stat-icon settings-feature-icon settings-theme-icon ${dark ? "is-dark" : "is-light"}`}>
                {dark ? <Moon size={26} /> : <Sun size={26} />}
              </span>
              <div>
                <strong>{t("ธีมการแสดงผล")}</strong>
                <small>{t("สลับ Light / Dark mode")}</small>
              </div>
            </div>
            <div
              className="segmented theme-segmented"
              role="group"
              aria-label={t("เปลี่ยนธีม")}
            >
              <button
                type="button"
                className={!dark ? "active" : ""}
                onClick={() => dark && toggleTheme()}
                aria-label={lang === "EN" ? "Light mode" : "โหมดสว่าง"}
                title={lang === "EN" ? "Light mode" : "โหมดสว่าง"}
                aria-pressed={!dark}
              >
                <Sun size={26} />
              </button>
              <button
                type="button"
                className={dark ? "active" : ""}
                onClick={() => !dark && toggleTheme()}
                aria-label={lang === "EN" ? "Dark mode" : "โหมดมืด"}
                title={lang === "EN" ? "Dark mode" : "โหมดมืด"}
                aria-pressed={dark}
              >
                <Moon size={26} />
              </button>
            </div>
          </div>
        </article>
        </SettingsGlass>
        <SettingsGlass>
        <a className="card master-settings-link" href="/settings/checklists?returnTo=%2Fsettings">
          <div className="setting-label">
            <span className="stat-icon settings-feature-icon settings-checklist-icon">
              <ClipboardList size={26} />
            </span>
            <div>
              <strong>{t("Master Checklist")}</strong>
              <small>{t("จัดหมวดหมู่และรายการสำหรับใช้ซ้ำในทุกทริป")}</small>
            </div>
          </div>
          <ChevronRight size={18} />
        </a>
        </SettingsGlass>
        <SettingsGlass dragging={Boolean(cardDrag.drag)}>
        <article className="card payment-settings-card">
          <div className="section-head">
            <div>
              <h2 className="saved-cards-title">{t("บัตรที่บันทึกไว้")} <span>({cards.length} {lang === "EN" ? "cards" : "บัตร"})</span></h2>
            </div>
            <div className="card-section-actions">
              <button
                type="button"
                className="text-btn card-add-btn"
                onClick={() => setCardSheet({})}
              >
                <Plus size={14} />
                {t("เพิ่มบัตร")}
              </button>
            </div>
          </div>
          {cards.length > 1 && <small className="saved-card-drag-hint" role="status">{t(cardDrag.message || "กดค้างที่ไอคอน แล้วลากเพื่อเรียงบัตร")}</small>}
          {cardDrag.selectedId && !cardDrag.drag && <button className="text-btn card-move-cancel" type="button" onClick={cardDrag.cancel}>{t("ยกเลิกการย้าย")}</button>}
          {cards.length > 0 && (
            <div
              ref={cardDrag.gridRef}
              className={`saved-card-list ${cards.length > 1 ? "two-columns" : ""} ${cardDrag.drag ? "is-dragging" : ""}`}
            >
              {visibleCards.map((card) => (
                <div
                  className={`saved-card-row ${cardDrag.selectedId === card.id ? cardDrag.drag ? "is-drag-placeholder" : "is-move-source" : ""}`}
                  style={cardDrag.rowStyle(card.id)}
                  key={card.id}
                  data-card-id={card.id}
                >
                  <button
                    type="button"
                    className="saved-card-main"
                    onClick={() => { if(cardDrag.canClick()) { if(cardDrag.selectedId)cardDrag.place(card.id);else setCardSheet({ card }); } }}
                    disabled={savingOrder}
                    aria-label={`${t(cardDrag.selectedId ? "ย้ายมาที่บัตร" : "แก้ไขบัตร")} ${card.nickname}`}
                  >
                    <CardBrandLogo brand={card.brand} className="saved-card-icon" />
                    <span><strong>{card.nickname}</strong>
                    <small>
                      x-{card.last_four}
                    </small></span>
                  </button>
                  {cards.length > 1 && (
                    <button type="button" className="saved-card-drag-handle" disabled={savingOrder}
                      aria-label={`${t("กดค้างเพื่อย้ายบัตร")} ${card.nickname}`} aria-pressed={cardDrag.selectedId === card.id}
                      title={t("กดค้างแล้วลากเพื่อย้ายบัตร")}
                      onPointerDown={event=>cardDrag.pointerDown(event,card.id)}
                      onClick={event=>{event.preventDefault();if(event.detail===0&&cardDrag.canClick())cardDrag.select(card.id)}} onContextMenu={event=>event.preventDefault()}><GripVertical size={18}/></button>
                  )}
                </div>
              ))}
              {cards.length > 4 && !cardDrag.selectedId && (
                <button
                  type="button"
                  className="saved-card-expand"
                  onClick={() => setCardsExpanded((value) => !value)}
                  aria-expanded={cardsExpanded}
                >
                  {cardsExpanded ? (
                    <ChevronUp size={15} />
                  ) : (
                    <ChevronDown size={15} />
                  )}
                  <span>{t(cardsExpanded ? "ซ่อน" : "ดูทั้งหมด")}</span>
                </button>
              )}
            </div>
          )}
        </article>
        </SettingsGlass>
        {cardDrag.drag && draggedCard && createPortal(<div ref={cardDrag.ghostRef} className="saved-card-drag-ghost" aria-hidden="true" style={{left:0,top:0,width:cardDrag.drag.width,height:cardDrag.drag.height,transform:`translate3d(${cardDrag.drag.x}px,${cardDrag.drag.y}px,0)`}}>
          <CardBrandLogo brand={draggedCard.brand} className="saved-card-icon" /><span><strong>{draggedCard.nickname}</strong><small>x-{draggedCard.last_four}</small></span><GripVertical size={18}/>
        </div>,document.body)}
        <SettingsGlass>
        <TripImportSettings onImported={() => { tripListCache = null; dashboardSnapshotCache = null; }} />
        </SettingsGlass>
        <SettingsGlass>
        <article className="card offline-documents-setting">
          <div className="setting-row">
            <div className="setting-label">
              <span className="stat-icon settings-feature-icon settings-documents-icon">
                <FolderOpen size={26} />
              </span>
              <div>
                <strong>{t("เอกสารออฟไลน์")}</strong>
                <OfflineDocumentUsage english={lang === "EN"} />
                <small>
                  {t("ลบเอกสารที่ดาวน์โหลดไว้จากทุกทริปบนอุปกรณ์นี้")}
                </small>
              </div>
            </div>
            <button
              type="button"
              className="settings-clear-offline-btn"
              onClick={clearAllOfflineDocuments}
            >
              {t("เคลียร์ทั้งหมด")}
            </button>
          </div>
        </article>
        </SettingsGlass>
        <SettingsGlass>
        <article className="card logout-setting">
          <div className="setting-row">
            <div className="setting-label">
              <span className="stat-icon settings-feature-icon settings-logout-icon">
                <LogOut size={26} />
              </span>
              <div>
                <strong>{t("ออกจากระบบ")}</strong>
                <small>{t("ออกจากบัญชีบนอุปกรณ์นี้")}</small>
              </div>
            </div>
            <button
              type="button"
              className="settings-logout-btn"
              onClick={logout}
            >
              {t("ออกจากระบบ")}
            </button>
          </div>
        </article>
        </SettingsGlass>
      </div>
      {cardSheet && (
        <CardSheet
          card={cardSheet.card}
          close={() => setCardSheet(null)}
          save={saveCard}
          remove={deleteCard}
        />
      )}
    </div>
  );
}

function SettingsScreen(
  props: Parameters<typeof SettingsContent>[0] & {
    notify: (message: string) => void;
    demo?: boolean;
    demoAction?: () => void;
    storageAdmin?: boolean;
  },
) {
  const t = (value: string) =>
    props.lang === "EN" ? translateUiText(value) : value;
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  useEffect(() => {
    let active = true;
    getCurrentAccount()
      .then((data) => {
        if (active) setProfile(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  async function saveProfile(displayName: string) {
    if (props.demo) {
      props.demoAction?.();
      return;
    }
    const response = await fetch("/api/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || t("บันทึกไม่สำเร็จ"));
    updateCurrentAccount(data);
    setProfile(data);
    props.notify(t("บันทึกชื่อเรียบร้อยแล้ว"));
  }
  async function saveAvatar(file: File) {
    if (props.demo) { props.demoAction?.(); throw new Error("กรุณาเข้าสู่ระบบเพื่อเปลี่ยนรูปโปรไฟล์"); }
    const form = new FormData(); form.set("file", file);
    const response = await fetch("/api/me/avatar", { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "บันทึกรูปไม่สำเร็จ");
    updateCurrentAccount(data);
    setProfile(data);
    props.notify(t("เปลี่ยนรูปโปรไฟล์เรียบร้อยแล้ว"));
  }
  return (
    <div className="settings-page-wrapper">
      <div className="screen settings-account-intro">
        <PageIntro title={t("ตั้งค่า")} subtitle={t("ค่าของบัญชีและอุปกรณ์นี้")} />
        <ProfileSettingsCard
          profile={profile}
          save={saveProfile}
          saveAvatar={saveAvatar}
          lang={props.lang}
          storageAdmin={props.storageAdmin}
        />
      </div>
      <SettingsContent {...props} />
    </div>
  );
}

export function ConfirmDialog({
  confirmation,
  close,
}: {
  confirmation: Confirmation;
  close: () => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.documentElement.classList.add("confirm-open");
    return () => document.documentElement.classList.remove("confirm-open");
  }, []);
  const confirm = async () => {
    setBusy(true);
    try {
      await confirmation.onConfirm();
      close();
    } catch {
      setBusy(false);
    }
  };
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="confirm-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) close();
      }}
    >
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
      >
        <span className="confirm-icon">
          <AlertTriangle size={22} />
        </span>
        <h2 id="confirm-title">{t(confirmation.title)}</h2>
        <p>{t(confirmation.description)}</p>
        <div className="confirm-actions">
          <button
            type="button"
            className="confirm-cancel"
            onClick={close}
            disabled={busy}
          >
            {t("ยกเลิก")}
          </button>
          <button
            type="button"
            className="confirm-delete"
            onClick={confirm}
            disabled={busy}
          >
            {t(
              busy
                ? confirmation.busyLabel || "กำลังลบ…"
                : confirmation.confirmLabel || "ยืนยันการลบ",
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function TripCoverPicker({ value, onChange }: { value: CoverDraft[]; onChange: (value: CoverDraft[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const editing = useRef<number | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [viewing, setViewing] = useState<string | null>(null);
  useEffect(() => {
    const urls = value.map((entry) => typeof entry === "string" ? entry : URL.createObjectURL(entry));
    setPreviews(urls);
    return () => urls.forEach((url, index) => { if (typeof value[index] !== "string") URL.revokeObjectURL(url); });
  }, [value]);
  function choose(index: number | null) {
    editing.current = index;
    if (input.current) { input.current.value = ""; input.current.click(); }
  }
  return <div className="trip-cover-picker">
    <div className="trip-cover-picker-label"><strong>รูปปกทริป</strong><small>{value.length}/4 รูป · รูปแรกเป็นรูปหลัก</small></div>
    <div className="trip-cover-picker-thumbnails">
      {value.map((_, index) => <div className="trip-cover-picker-item" key={index}>
        <div className="trip-cover-picker-frame">
        <button type="button" className="trip-cover-picker-image" onClick={() => setViewing(previews[index] || null)} aria-label={`ดูรูปปกที่ ${index + 1}`}>
          {previews[index] && <Image src={previews[index]} alt={`รูปปกที่ ${index + 1}`} fill sizes="100px" unoptimized />}
          <span>{index + 1}</span>
        </button>
        <button className="trip-cover-picker-delete" type="button" aria-label={`ลบรูปปกที่ ${index + 1}`} onClick={() => onChange(value.filter((_, position) => position !== index))}><X size={15} /></button>
          <button className="trip-cover-picker-replace" type="button" aria-label={`เปลี่ยนรูปปกที่ ${index + 1}`} onClick={() => choose(index)}><Pencil size={13} /></button>
        </div>
        {index > 0 && <button className="trip-cover-picker-first" type="button" onClick={() => onChange([value[index], ...value.filter((_, position) => position !== index)])}>ใช้เป็นรูปแรก</button>}
      </div>)}
      {value.length < 4 && <button type="button" className="trip-cover-picker-add" onClick={() => choose(null)}><Plus size={24} /><span>เพิ่มรูป</span></button>}
    </div>
    {viewing && <AttachmentPreviewOverlay preview={{ url: viewing, title: "รูปปกทริป", mimeType: "image/jpeg" }} onClose={() => setViewing(null)} closeLabel="ปิดรูป" />}
    <CoverImagePicker headless fileInputRef={input} onChange={(file) => {
      if (!file) return;
      if (editing.current === null) { if (value.length < 4) onChange([...value, file]); }
      else onChange(value.map((entry, index) => index === editing.current ? file : entry));
    }} />
  </div>;
}

type CropSource = { file: File; image: HTMLImageElement; url: string };

export function CoverImagePicker({
  existingUrl,
  onChange,
  variant = "cover",
  removable = false,
  fileInputRef,
  headless = false,
  cropRequest,
}: {
  existingUrl?: string | null;
  onChange: (file: File | null) => void;
  variant?: "cover" | "square" | "portrait";
  removable?: boolean;
  fileInputRef?: React.RefObject<HTMLInputElement | null>;
  headless?: boolean;
  cropRequest?: { source: CoverDraft } | null;
}) {
  const t = useT();
  const square = variant === "square";
  const portrait = variant === "portrait";
  const cover = variant === "cover";
  const outputWidth = square ? 640 : portrait ? 1440 : 1600;
  const outputHeight = square ? 640 : portrait ? 2560 : 900;
  const ownInputRef = useRef<HTMLInputElement>(null);
  const inputRef = fileInputRef || ownInputRef;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const objectUrls = useRef<string[]>([]);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragStart = useRef<{
    clientX: number;
    clientY: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);
  const [source, setSource] = useState<CropSource | null>(null);
  const [preview, setPreview] = useState(existingUrl || "");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [showCoverGuide, setShowCoverGuide] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [error, setError] = useState("");
  const [loadingExisting, setLoadingExisting] = useState(false);
  useEffect(() => {
    if (!cropRequest) return;
    const controller = new AbortController();
    let disposed = false;
    let loadedUrl = "";
    setLoadingExisting(true);
    setError("");
    void (async () => {
      try {
        let file: File;
        if (typeof cropRequest.source === "string") {
          const response = await fetch(cropRequest.source, { signal: controller.signal });
          if (!response.ok) throw new Error("image unavailable");
          const blob = await response.blob();
          file = new File([blob], "trip-cover.jpg", { type: blob.type });
        } else file = cropRequest.source;
        if (disposed) return;
        loadedUrl = URL.createObjectURL(file);
        const image = new window.Image();
        image.src = loadedUrl;
        await image.decode();
        if (disposed) { URL.revokeObjectURL(loadedUrl); return; }
        objectUrls.current.push(loadedUrl);
        setSource({ file, image, url: loadedUrl });
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        setCropping(true);
      } catch {
        if (loadedUrl) URL.revokeObjectURL(loadedUrl);
        if (!disposed) setError("โหลดรูปเดิมไม่สำเร็จ กรุณากดจัดรูปอีกครั้ง");
      } finally {
        if (!disposed) setLoadingExisting(false);
      }
    })();
    return () => { disposed = true; controller.abort(); };
  }, [cropRequest]);
  useEffect(
    () => () => {
      objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );
  function bounds(nextZoom = zoom) {
    if (!source) return { x: 0, y: 0 };
    const scale =
      Math.max(
        outputWidth / source.image.naturalWidth,
        outputHeight / source.image.naturalHeight,
      ) * nextZoom;
    return {
      x: Math.max(0, (source.image.naturalWidth * scale - outputWidth) / 2),
      y: Math.max(0, (source.image.naturalHeight * scale - outputHeight) / 2),
    };
  }
  function clampOffset(next: { x: number; y: number }, nextZoom = zoom) {
    const limit = bounds(nextZoom);
    return {
      x: Math.max(-limit.x, Math.min(limit.x, next.x)),
      y: Math.max(-limit.y, Math.min(limit.y, next.y)),
    };
  }
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !source) return;
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    const scale =
      Math.max(
        canvas.width / source.image.naturalWidth,
        canvas.height / source.image.naturalHeight,
      ) * zoom;
    const width = source.image.naturalWidth * scale;
    const height = source.image.naturalHeight * scale;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      source.image,
      (canvas.width - width) / 2 + offset.x,
      (canvas.height - height) / 2 + offset.y,
      width,
      height,
    );
  }, [source, zoom, offset, outputWidth, outputHeight]);
  function selectFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("รองรับเฉพาะ JPG, PNG และ WebP");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError("รูปต้นฉบับต้องมีขนาดไม่เกิน 20 MB");
      return;
    }
    const url = URL.createObjectURL(file);
    objectUrls.current.push(url);
    const image = new window.Image();
    image.onload = () => {
      setSource({ file, image, url });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setCropping(true);
    };
    image.onerror = () => setError("ไม่สามารถอ่านไฟล์รูปนี้ได้");
    image.src = url;
  }
  function pointerDistance() {
    const points = Array.from(pointers.current.values());
    return points.length < 2
      ? 0
      : Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }
  function startMove(event: React.PointerEvent<HTMLCanvasElement>) {
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 1) {
      dragStart.current = {
        clientX: event.clientX,
        clientY: event.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      };
      pinchStart.current = null;
    } else if (pointers.current.size === 2) {
      dragStart.current = null;
      pinchStart.current = { distance: pointerDistance(), zoom };
    }
  }
  function moveImage(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (
      pointers.current.size >= 2 &&
      pinchStart.current &&
      pinchStart.current.distance > 0
    ) {
      const distance = pointerDistance();
      const nextZoom = Math.max(
        1,
        Math.min(
          3,
          pinchStart.current.zoom * (distance / pinchStart.current.distance),
        ),
      );
      setZoom(nextZoom);
      setOffset((current) => clampOffset(current, nextZoom));
      return;
    }
    const start = dragStart.current;
    const canvas = canvasRef.current;
    if (!start || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = 1 / Math.max(rect.width / outputWidth, rect.height / outputHeight);
    setOffset(
      clampOffset({
        x: start.offsetX + (event.clientX - start.clientX) * ratio,
        y: start.offsetY + (event.clientY - start.clientY) * ratio,
      }),
    );
  }
  function endMove(event: React.PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    pinchStart.current = null;
    const remaining = Array.from(pointers.current.values())[0];
    dragStart.current = remaining
      ? {
          clientX: remaining.x,
          clientY: remaining.y,
          offsetX: offset.x,
          offsetY: offset.y,
        }
      : null;
  }
  async function applyCrop() {
    const canvas = canvasRef.current;
    if (!canvas || !source) return;
    let croppedFile: File;
    try {
      croppedFile = await optimizedCanvasFile(canvas, source.file.name, {
        quality: square ? 0.78 : portrait ? 0.92 : 0.86,
        minQuality: square ? 0.66 : portrait ? 0.84 : 0.74,
        targetBytes: square ? 180 * 1024 : 900 * 1024,
        suffix: square ? "timeline" : portrait ? "plan" : "cover",
      });
    } catch {
      setError("ไม่สามารถ Crop รูปได้");
      return;
    }
    const url = URL.createObjectURL(croppedFile);
    source.image.onload = null;
    source.image.onerror = null;
    URL.revokeObjectURL(source.url);
    source.image.src = "";
    objectUrls.current = objectUrls.current.filter((entry) => entry !== source.url);
    if (preview.startsWith("blob:")) {
      URL.revokeObjectURL(preview);
      objectUrls.current = objectUrls.current.filter((entry) => entry !== preview);
    }
    objectUrls.current.push(url);
    setPreview(url);
    setCropping(false);
    setSource(null);
    onChange(croppedFile);
  }
  function cancelCrop() {
    if (source) {
      source.image.onload = null;
      source.image.onerror = null;
      URL.revokeObjectURL(source.url);
      source.image.src = "";
      objectUrls.current = objectUrls.current.filter((entry) => entry !== source.url);
    }
    pointers.current.clear();
    dragStart.current = null;
    pinchStart.current = null;
    setCropping(false);
    setSource(null);
    if (inputRef.current) inputRef.current.value = "";
  }
  function removeImage() {
    pointers.current.clear();
    dragStart.current = null;
    pinchStart.current = null;
    setPreview("");
    setCropping(false);
    setSource(null);
    setError("");
    setPreviewOpen(false);
    if (inputRef.current) inputRef.current.value = "";
    onChange(null);
  }
  const cropEditor = cropping ? (
    <div
      className="crop-editor"
      role="dialog"
      aria-modal="true"
      aria-label={t(portrait ? "ครอบรูปแพลนรวม" : square ? "ครอบรูปสถานที่" : "ครอบรูปหน้าปก")}
    >
      <header>
        <button type="button" onClick={cancelCrop} aria-label={t("ยกเลิก")}>
          <X size={20} />
        </button>
        <div>
          <strong>{t(portrait ? "ครอบรูปแพลนรวม" : square ? "ครอบรูปสถานที่" : "ครอบรูปหน้าปก")}</strong>
          <small>{t("ลากด้วยหนึ่งนิ้ว · จีบเข้า–ออกด้วยสองนิ้ว")}</small>
        </div>
        <span />
      </header>
      <main className={cover ? "trip-crop-main" : undefined}>
        {cover && <div className="trip-crop-guide-controls">
          <button type="button" aria-pressed={showCoverGuide} onClick={() => setShowCoverGuide((value) => !value)}>{showCoverGuide ? "ซ่อนตัวอย่างปกมือถือ" : "แสดงตัวอย่างปกมือถือ"}</button>
          <small>ข้อมูลตัวอย่างไม่ติดในรูปที่บันทึก · ลากและจีบเพื่อจัดรูป</small>
        </div>}
        <div className={`fixed-crop-frame ${square ? "is-square" : portrait ? "is-portrait" : ""}${cover && showCoverGuide ? " has-mobile-cover-guide" : ""}`}>
          <canvas
            ref={canvasRef}
            onPointerDown={startMove}
            onPointerMove={moveImage}
            onPointerUp={endMove}
            onPointerCancel={endMove}
          />
          {cover && showCoverGuide ? <div className="trip-crop-guide" aria-hidden="true">
            <div className="trip-crop-guide-nav"><i><ChevronLeft size={21} /></i><div className="trip-crop-guide-actions"><i className="trip-crop-guide-favorite"><Heart size={20} fill="currentColor" /></i><i><UserPlus size={20} /></i><i><Pencil size={20} /></i></div></div>
            <div className="trip-crop-guide-copy">
              <TripCountdownBadge label="อีก 105 วัน" />
              <strong>ทดสอบชื่อทริปยาวสองบรรทัด เพื่อทดสอบการแสดงรูป</strong>
              <div><CountryFlagImage code="JP" label="ญี่ปุ่น" className="trip-crop-guide-flag" /> โตเกียว, ญี่ปุ่น</div>
              <small>19 ก.ย. 69 - 2 ต.ค. 69 (14 วัน)</small>
            </div>
            <div className="trip-crop-guide-members">
              <span className="trip-crop-guide-rating"><Star size={14} fill="#ffd166" color="#ffd166" /> 3.9 <small>(2)</small></span>
              <div className="trip-crop-guide-avatars"><span><UserRound size={24} /></span><span><UserRound size={24} /></span></div>
            </div>
            <div className="trip-crop-guide-dots"><span /><span className="active" /><span /><span /></div>
          </div> : <><span className="crop-gesture-hint">
            {t("ลากเพื่อขยับ · จีบเพื่อซูม")}
          </span>
          <span className="crop-ratio">{square ? "1 : 1" : portrait ? "9 : 16" : "16 : 9"}</span></>}
        </div>
      </main>
      <footer>
        {error && <p className="cover-error" role="alert">{error}</p>}
        <button type="button" className="crop-apply" onClick={applyCrop}>
          <CheckCircle2 size={18} />
          {t("ยืนยันและกลับไปบันทึก")}
        </button>
      </footer>
    </div>
  ) : null;
  return (
    <div className={`cover-picker ${square ? "square-picker" : portrait ? "portrait-picker" : ""}`}>
      {loadingExisting && <p role="status">กำลังโหลดรูปเพื่อจัดตำแหน่ง…</p>}
      {!cropping && (
        <div
          className={`upload-field cover-upload ${preview ? "selected" : ""}`}
          hidden={headless}
          style={headless ? { display: "none" } : undefined}
        >
          <button
            type="button"
            className="upload-preview"
            onClick={() =>
              preview ? setPreviewOpen(true) : inputRef.current?.click()
            }
            aria-label={
              preview
                ? t("เปิดรูปเต็มจอ")
                : t(portrait ? "เพิ่มรูปแพลนรวม" : square ? "เพิ่มรูปสถานที่" : "เพิ่มรูปหน้าปก")
            }
          >
            {preview && (
              <Image
                src={preview}
                alt={t(portrait ? "รูปแพลนรวมที่เลือก" : square ? "รูปสถานที่ที่เลือก" : "รูปหน้าปกที่เลือก")}
                fill
                sizes="36vw"
                unoptimized
                className="upload-preview-image"
              />
            )}
            {!preview && <ImagePlus size={24} />}
          </button>
          <button
            type="button"
            className="upload-select-content"
            onClick={() => inputRef.current?.click()}
            aria-label={t(preview ? "เลือกรูปใหม่" : "เลือกไฟล์รูป")}
          >
            <strong>
              {preview ? (
                <>
                  <CheckCircle2 size={15} />
                  {t("เลือกรูปแล้ว")}
                </>
              ) : (
                t(portrait ? "เพิ่มรูปแพลนรวม" : square ? "เพิ่มรูปสถานที่" : "เพิ่มรูปหน้าปก")
              )}
            </strong>
            <small>
              {t(
                preview
                  ? "พร้อมอัปโหลดเมื่อกดบันทึก · แตะด้านนี้เพื่อเลือกและครอบรูปใหม่"
                  : portrait
                    ? "เลือกภาพ แล้วจัดตำแหน่งในกรอบแนวตั้ง 9:16"
                  : square
                    ? "เลือกภาพ แล้วจัดตำแหน่งในกรอบสี่เหลี่ยมจัตุรัส"
                    : "เลือกภาพ แล้วจัดตำแหน่งในกรอบแนวนอน 16:9",
              )}
            </small>
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={selectFile}
          />
        </div>
      )}
      {removable && preview && !cropping && (
        <button
          type="button"
          className="cover-picker-remove"
          onClick={removeImage}
          aria-label={t(portrait ? "ลบรูปแพลนรวม" : "ลบรูปสถานที่")}
        >
          <Trash2 size={16} />
        </button>
      )}
      {cropEditor && createPortal(cropEditor, document.body)}
      {previewOpen && preview && (
        <AttachmentPreviewOverlay
          preview={{
            url: preview,
            title: t(portrait ? "รูปแพลนรวม" : square ? "รูปสถานที่" : "รูปหน้าปก"),
            mimeType: "image/jpeg",
          }}
          onClose={() => setPreviewOpen(false)}
          closeLabel={t("ปิดรูป")}
        />
      )}
      {error && !cropping && <p className="cover-error" role="alert">{error}</p>}
    </div>
  );
}

function ReviewMemberAvatar({ item }: { item: TripReview }) {
  const label = (item.display_name || item.email || "?").trim();
  return (
    <span
      className={`review-member-avatar ${item.role === "owner" ? "is-owner" : ""}`}
      style={item.avatar_url ? { backgroundImage: `url("${item.avatar_url}")` } : undefined}
      aria-label={label}
    >
      {!item.avatar_url && label.charAt(0).toUpperCase()}
    </span>
  );
}

function ReviewStars({ value, editable = false, onChange }: { value: number; editable?: boolean; onChange?: (value: number) => void }) {
  return (
    <span className={`review-stars ${editable ? "is-editable" : ""}`} aria-label={`${value.toFixed(1)} / 5`}>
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
        aria-valuetext={selected ? `${value.toFixed(1)} จาก 5` : "ยังไม่ได้เลือกคะแนน"}
      />
      <div className="review-rating-scale" aria-hidden="true">
        <span>1.0</span>
        <span>ปรับครั้งละ 0.1</span>
        <span>5.0</span>
      </div>
    </div>
  );
}

function ReviewsSheet({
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
  const [editingOwnReview, setEditingOwnReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("sheet-open");
    return () => root.classList.remove("sheet-open");
  }, []);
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
  const scoresVisible = !loading && hasSubmittedReview({ rating: originalRating, review: originalReview });
  function cancelEditingOwnReview() {
    setRating(originalRating);
    setReview(originalReview);
    setEditingOwnReview(false);
    setError("");
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal reviews-sheet">
        <div className="modal-head">
          <div>
            <h2>{t("รีวิวทริป")}</h2>
            <p>{t("ให้คะแนน 1.0–5.0 และบันทึกความรู้สึกหลังจบทริป")}</p>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label={t("ยกเลิก")}>
            <X size={18} />
          </button>
        </div>
        {scoresVisible ? <div className="review-average-card">
          <span><Star size={23} fill="currentColor" /></span>
          <div><small>{t("คะแนนเฉลี่ย")}</small><strong>{count ? average.toFixed(1) : "—"}</strong></div>
          <b>{count} {t("รีวิว")}</b>
        </div> : !loading && <p className="review-privacy-notice">{t("บันทึกรีวิวพร้อมให้คะแนนของคุณก่อน จึงจะเห็นรีวิว คะแนนของเพื่อน และคะแนนเฉลี่ยทริป")}</p>}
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
                  <form className="review-member-card is-current" key={item.user_id} onSubmit={save}>
                    <div className="review-member-head">
                      <ReviewMemberAvatar item={item} />
                      <div><strong>{item.display_name}</strong><small>{t("รีวิวของคุณ")}</small></div>
                      <b className={`review-selected-score ${rating ? "has-rating" : ""}`}>
                        {rating ? `${rating.toFixed(1)} / 5` : t("เลือกคะแนน")}
                      </b>
                    </div>
                    <ReviewRatingInput
                      value={itemRating}
                      onChange={setRating}
                    />
                    <div className="field review-text-field">
                      <label htmlFor={`trip-review-${item.user_id}`}>{t("เขียนรีวิวของคุณ")}</label>
                      <textarea id={`trip-review-${item.user_id}`} value={review} onChange={(event) => setReview(event.target.value)} required maxLength={2000} rows={4} placeholder={t("เล่าความประทับใจ สิ่งที่ชอบ หรือสิ่งที่อยากปรับในทริปหน้า")} />
                    </div>
                    <div className="review-form-actions">
                      <button className="primary-btn" disabled={saving || !hasChanges}>{saving ? t("กำลังบันทึก…") : t("บันทึกรีวิว")}</button>
                      {originalRating > 0 && (
                        <button type="button" className="secondary-btn" onClick={cancelEditingOwnReview} disabled={saving}>{t("ยกเลิก")}</button>
                      )}
                    </div>
                  </form>
                );
              if (item.is_current_user)
                return (
                  <article className="review-member-card is-current" key={item.user_id}>
                    <div className="review-member-head">
                      <ReviewMemberAvatar item={item} />
                      <div><strong>{item.display_name}</strong><small>{t("รีวิวของคุณ")}</small></div>
                      <span className="review-member-actions">
                        <button
                          type="button"
                          className="review-edit-button"
                          onClick={() => setEditingOwnReview(true)}
                          aria-label={t("แก้ไขรีวิว")}
                        >
                          <Pencil size={14} />
                        </button>
                        <b className="review-read-score">{item.rating ? Number(item.rating).toFixed(1) : "—"}</b>
                      </span>
                    </div>
                    {item.rating ? <><ReviewStars value={itemRating} /><p className={item.review ? "review-quote" : "review-empty"}>{item.review ? `“${item.review}”` : t("ยังไม่ได้รีวิว")}</p></> : <p className="review-empty">{t("ยังไม่ได้รีวิว")}</p>}
                  </article>
                );
              if (!scoresVisible) return (
                <article className="review-member-card is-locked" key={item.user_id}>
                  <div className="review-member-head"><ReviewMemberAvatar item={item} /><strong>{item.display_name}</strong></div>
                  <p className="review-empty">{t("คะแนนและรีวิวจะเปิดเผยหลังคุณบันทึกรีวิวแล้ว")}</p>
                </article>
              );
              return (
                <article className="review-member-card" key={item.user_id}>
                  <div className="review-member-head">
                    <ReviewMemberAvatar item={item} />
                    <div><strong>{item.display_name}</strong><small>{item.role === "owner" ? t("เจ้าของ") : item.email}</small></div>
                    <b className="review-read-score">{item.rating ? Number(item.rating).toFixed(1) : "—"}</b>
                  </div>
                  {item.rating ? <><ReviewStars value={itemRating} /><p className={item.review ? "review-quote" : "review-empty"}>{item.review ? `“${item.review}”` : t("ยังไม่ได้รีวิว")}</p></> : <p className="review-empty">{t("ยังไม่ได้รีวิว")}</p>}
                </article>
              );
            })}
          </div>
        )}
        {error && <p className="login-error">{t(error)}</p>}
      </section>
    </div>
  );
}

function CollaboratorsSheet({
  trip,
  close,
  onChanged,
  confirmRemove,
  notify,
  requestLeave,
}: {
  trip: Trip;
  close: () => void;
  onChanged: () => void;
  confirmRemove: (confirmation: Confirmation) => void;
  notify: (message: string) => void;
  requestLeave: () => void;
}) {
  const t = useT();
  const canManage = trip.access_role === "owner";
  const canInvite = trip.access_role === "owner" || trip.access_role === "admin";
  const [participantMode, setParticipantMode] = useState<ParticipantModeValue>("email");
  const [inviteAccess, setInviteAccess] = useState<"view" | "admin">(canManage ? "admin" : "view");
  const [items, setItems] = useState<Collaborator[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("sheet-open");
    return () => root.classList.remove("sheet-open");
  }, []);
  useEffect(() => {
    Promise.all([
      fetch(`/api/trips/${trip.id}/collaborators`),
      fetch("/api/collaborators/recent"),
    ])
      .then(async ([membersResponse, recentResponse]) => {
        const members = await membersResponse.json();
        const contacts = await recentResponse.json();
        if (!membersResponse.ok) throw new Error(members.error);
        setItems(members);
        setRecent(
          Array.isArray(contacts)
            ? contacts.map((contact) => contact.email)
            : [],
        );
      })
      .catch((reason) =>
        setError(
          reason instanceof Error ? reason.message : "โหลดผู้ร่วมทริปไม่สำเร็จ",
        ),
      )
      .finally(() => setLoading(false));
  }, [trip.id]);
  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !isValidInvitationEmail(email)) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/trips/${trip.id}/collaborators`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, accessLevel: inviteAccess }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setItems((old) => [...old.filter((item) => item.id !== data.id), data]);
      setRecent((old) => [
        data.email,
        ...old.filter((value) => value !== data.email),
      ]);
      setEmail("");
      onChanged();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "เพิ่มผู้ร่วมทริปไม่สำเร็จ",
      );
    } finally {
      setSaving(false);
    }
  }
  async function remove(item: Collaborator) {
    setError("");
    const response = await fetch(
      `/api/trips/${trip.id}/collaborators/${item.id}`,
      { method: "DELETE" },
    );
    const data = await response.json();
    if (!response.ok) {
      const message = data.error || "ลบผู้ร่วมทริปไม่สำเร็จ";
      setError(message);
      throw new Error(message);
    }
    setItems((old) => old.filter((row) => row.id !== item.id));
    onChanged();
    notify("ลบผู้ร่วมทริปสำเร็จแล้ว");
  }
  async function updateAccess(item: Collaborator, accessLevel: "view" | "admin") {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        `/api/trips/${trip.id}/collaborators/${item.id}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ accessLevel }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setItems((current) =>
        current.map((member) =>
          member.id === item.id
            ? { ...member, access_level: accessLevel }
            : member,
        ),
      );
      onChanged();
      notify(accessLevel === "admin" ? "เปลี่ยนสิทธิ์เป็น Admin แล้ว" : "เปลี่ยนสิทธิ์เป็น View แล้ว");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "เปลี่ยนสิทธิ์ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }
  function askRemove(item: Collaborator) {
    confirmRemove({
      title: `ลบผู้ร่วมทริป “${item.email}”?`,
      description: "ผู้ร่วมทริปคนนี้จะไม่สามารถเข้าถึงหรือแก้ไขทริปนี้ได้อีก",
      confirmLabel: "ลบผู้ร่วมทริป",
      onConfirm: () => remove(item),
    });
  }
  const suggestions = recent.filter(
    (value) => !items.some((item) => item.email === value),
  );
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section className="modal collaborators-sheet">
        <div className="modal-head">
          <div>
            <h2>{t("ผู้ร่วมทริป")}</h2>
            <p>
              {t(
                canManage
                  ? "กำหนด View สำหรับเพิ่มและแก้ไข หรือ Admin สำหรับลบข้อมูลได้ด้วย"
                  : canInvite
                    ? "เชิญผู้ร่วมทริปเพิ่ม หรือเลือกออกจากทริปนี้"
                    : "ดูสมาชิกในทริป หรือเลือกออกจากทริปนี้",
              )}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={close}
            aria-label={t("ยกเลิก")}
          >
            <X size={18} />
          </button>
        </div>
        {canInvite && <ParticipantMode value={participantMode} onChange={setParticipantMode}/>}
        <TripCompanions id={trip.id} editable={canInvite} mode={participantMode === "email" ? null : participantMode} onChanged={onChanged}/>
        {canInvite && participantMode === "email" && (
          <form className="collaborator-form" onSubmit={add}>
            <div className="field">
              <label>{t("อีเมลผู้ร่วมทริป")}</label>
              <input
                name="email"
                type="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="friend@gmail.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <ParticipantInviteActions value={inviteAccess} onChange={setInviteAccess} allowAdmin={canManage} busy={saving} disabled={!isValidInvitationEmail(email)}/>
            {suggestions.length > 0 && (
              <div className="recent-collaborators">
                <small>{t("เลือกจากคนที่เพิ่มล่าสุด")}</small>
                <div>
                  {suggestions.map((value) => (
                    <button
                      type="button"
                      key={value}
                      onClick={() => setEmail(value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        )}
        {error && <p className="login-error">{t(error)}</p>}
        <div className="collaborator-list">
          {loading ? (
            <CollaboratorsSkeleton count={trip.collaborator_count ?? (trip.members || []).filter(member => member.role !== "owner").length} label={t("กำลังโหลด…")} />
          ) : items.length ? (
            items.map((item) => (
              <div
                className={`collaborator-row ${canManage ? "" : "is-readonly"}`}
                key={item.id}
              >
                <CollaboratorAvatar item={item} />
                <div className="collaborator-copy">
                  <strong>{item.display_name || item.email}</strong>
                  <small>
                    {item.display_name
                      ? item.email
                      : t(item.joined ? "เข้าร่วมแล้ว" : "รอการตอบรับ")}
                  </small>
                </div>
                {canManage ? (
                  <ParticipantAccess value={item.access_level || "view"} onChange={access => void updateAccess(item, access)} disabled={saving} label={t(`กำหนดสิทธิ์ ${item.email}`)}/>
                ) : (
                  <span className={`collaborator-access-badge is-${item.access_level}`}>
                    {item.access_level === "admin" ? "Admin" : "View"}
                  </span>
                )}
                {canManage && (
                  <button
                    type="button"
                    className="delete-record-btn"
                    onClick={() => askRemove(item)}
                    aria-label={t("นำผู้ร่วมทริปออก")}
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </div>
            ))
          ) : (
            <p className="collaborator-empty">{t("ยังไม่ได้เชิญผู้ร่วมทริปด้วยอีเมล")}</p>
          )}
        </div>
        {trip.access_role !== "owner" && (
          <button
            type="button"
            className="primary-btn collaborator-leave-btn"
            onClick={requestLeave}
          >
            <LogOut size={17} />
            {t("ออกจากทริป")}
          </button>
        )}
      </section>
    </div>
  );
}

function CostSheet({
  modal,
  trip,
  items,
  cards,
  close,
  saveCost,
  deleteCost,
  canDelete,
  notify,
  onChanged,
}: {
  modal: Extract<NonNullable<Modal>, { type: "cost" }>;
  trip: Trip;
  items: Itinerary[];
  cards: PaymentCard[];
  close: () => void;
  saveCost: (
    source: Itinerary | undefined,
    index: number | undefined,
    target: Itinerary,
    cost: CostItem,
  ) => Promise<void>;
  deleteCost: (item: Itinerary, index: number) => Promise<void>;
  canDelete: boolean;
  notify: (message: string) => void;
  onChanged: () => void | Promise<void>;
}) {
  const t = useT();
  const existing =
    modal.item && modal.costIndex !== undefined
      ? modal.item.cost_items[modal.costIndex]
      : undefined;
  const availableDays = Array.from(
    new Set(items.map((item) => item.day_number)),
  ).sort((a, b) => a - b);
  const requestedDay = modal.item?.day_number || modal.defaultDay;
  const initialDay =
    requestedDay && availableDays.includes(requestedDay)
      ? requestedDay
      : availableDays[0] || 1;
  const [selectedDay, setSelectedDay] = useState(initialDay);
  const dayItems = items
    .filter((item) => item.day_number === selectedDay)
    .sort((a, b) =>
      (a.start_time || "99:99").localeCompare(b.start_time || "99:99"),
    );
  const [targetId, setTargetId] = useState(
    modal.item?.id || dayItems[0]?.id || "",
  );
  const [currency, setCurrency] = useState(existing?.currency || "THB");
  const [costCategory,setCostCategory]=useState(existing?.category || (modal.item?.accommodation_id ? "ที่พัก" : "อาหาร"));
  const dayDate = (day: number) =>
    addDays(localDate(trip.outbound_departure_at, trip.start_date), day - 1);
  const [exchangeRate, setExchangeRate] = useState(
    String(existing?.exchangeRate ?? 1),
  );
  const [rateDate, setRateDate] = useState(
    existing?.rateDate || dayDate(initialDay),
  );
  const [rateLoading, setRateLoading] = useState(false);
  const [rateEstimated, setRateEstimated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { guests: expenseGuests, setGuests: setExpenseGuests } =
    useExpenseGuests(trip.id);
  const [guestName, setGuestName] = useState("");
  const [addingGuest, setAddingGuest] = useState(false);
  const [deletingGuestId, setDeletingGuestId] = useState<string | null>(null);
  const [guestDeleteTarget, setGuestDeleteTarget] = useState<{
    guest: ExpenseGuest;
    affectedCosts: number;
    affectedTotal: number;
    reassignedToOwner: number;
  } | null>(null);
  const splitMembers = ownerLastTripMembers(trip.members || []);
  const allSplitMemberIds = splitMembers.map((member) => member.id);
  const existingSplitMemberIds = (existing?.splitMemberIds || []).filter(
    (id) => allSplitMemberIds.includes(id),
  );
  const [payerKey, setPayerKey] = useState<string[]>((existing?.paidBy ? (Array.isArray(existing.paidBy) ? existing.paidBy : [existing.paidBy]).map(p => `${p.type}:${p.id}`) : [`member:${splitMembers.find(member=>member.role === "owner")?.id || splitMembers[0]?.id || ""}`]));
  const [splitMemberIds, setSplitMemberIds] = useState<string[]>(
    existing && Array.isArray(existing.splitMemberIds)
      ? existingSplitMemberIds
      : allSplitMemberIds,
  );
  const [splitGuestIds, setSplitGuestIds] = useState<string[]>(
    existing?.splitGuestIds || [],
  );
  const initializedGuestSelection = useRef(Boolean(existing));
  useEffect(() => {
    if (initializedGuestSelection.current || !expenseGuests.length) return;
    initializedGuestSelection.current = true;
    setSplitGuestIds(expenseGuests.map((guest) => guest.id));
  }, [expenseGuests]);
  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const splitPickerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!splitPickerOpen) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (document.querySelector(".confirm-backdrop")) return;
      if (
        event.target instanceof Node &&
        !(event.target instanceof Element && event.target.closest('.expense-people-backdrop')) &&
        !splitPickerRef.current?.contains(event.target)
      )
        setSplitPickerOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(".confirm-backdrop")) setSplitPickerOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [splitPickerOpen]);
  const { formRef, checkForChanges } = useFormDirty(
    `${modal.item?.id || "new"}:${modal.costIndex ?? "cost"}`,
  );
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("sheet-open");
    return () => root.classList.remove("sheet-open");
  }, []);
  async function loadRate(nextCurrency: string, date: string) {
    setCurrency(nextCurrency);
    setRateDate(date);
    if (nextCurrency === "THB") {
      setExchangeRate("1");
      setRateEstimated(false);
      return;
    }
    setRateLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/exchange-rate?currency=${nextCurrency}&date=${date}`,
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setExchangeRate(String(data.rate));
      setRateDate(data.date);
      setRateEstimated(Boolean(data.estimated));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "โหลดอัตราแลกเปลี่ยนไม่สำเร็จ",
      );
    } finally {
      setRateLoading(false);
    }
  }
  async function addExpenseGuest() {
    const name = guestName.trim();
    if (!name || addingGuest) return;
    setAddingGuest(true);
    setError("");
    try {
      const response = await fetch(`/api/trips/${trip.id}/expense-guests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "เพิ่มคนนอกทริปไม่สำเร็จ");
      const guest = data as ExpenseGuest;
      notify(response.status === 201 ? `เพิ่ม ${guest.name} แล้ว` : `เลือก ${guest.name} แล้ว`);
      setExpenseGuests((current) =>
        current.some((item) => item.id === guest.id)
          ? current
          : [...current, guest],
      );
      setSplitGuestIds((current) => [...new Set([...current, guest.id])]);
      setGuestName("");
      window.dispatchEvent(
        new CustomEvent(EXPENSE_GUESTS_CHANGED_EVENT, {
          detail: { tripId: trip.id },
        }),
      );
      return { guest, created: response.status === 201 };
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "เพิ่มคนนอกทริปไม่สำเร็จ",
      );
    } finally {
      setAddingGuest(false);
    }
  }
  function requestDeleteExpenseGuest(guest: ExpenseGuest) {
    const linkedCosts = items
      .flatMap((item) => item.cost_items || [])
      .filter((cost) => cost.splitGuestIds?.includes(guest.id));
    setGuestDeleteTarget({
      guest,
      affectedCosts: linkedCosts.length,
      affectedTotal: linkedCosts.reduce(
        (sum, cost) => sum + Number(cost.value || 0),
        0,
      ),
      reassignedToOwner: linkedCosts.filter(
        (cost) =>
          (cost.splitMemberIds?.length || 0) +
            (cost.splitGuestIds?.length || 0) ===
          1,
      ).length,
    });
  }
  async function deleteExpenseGuest(guest: ExpenseGuest) {
    if (deletingGuestId) return;
    setDeletingGuestId(guest.id);
    setError("");
    try {
      const response = await fetch(
        `/api/trips/${trip.id}/expense-guests/${guest.id}`,
        { method: "DELETE" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ลบคนนอกทริปไม่สำเร็จ");
      setExpenseGuests((current) =>
        current.filter((item) => item.id !== guest.id),
      );
      setSplitGuestIds((current) => current.filter((id) => id !== guest.id));
      setPayerKey(current => current.filter(key => key !== `guest:${guest.id}`));
      window.dispatchEvent(
        new CustomEvent(EXPENSE_GUESTS_CHANGED_EVENT, {
          detail: { tripId: trip.id },
        }),
      );
      await onChanged();
      notify(
        data.affectedCosts
          ? `ลบ ${guest.name} แล้ว · คำนวณค่าใช้จ่ายใหม่ ${data.affectedCosts} รายการ`
          : `ลบ ${guest.name} แล้ว`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "ลบคนนอกทริปไม่สำเร็จ");
      throw err;
    } finally {
      setDeletingGuestId(null);
    }
  }
  async function handle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const target = items.find((item) => item.id === targetId);
    if (!target) {
      setError("กรุณาเลือกจุดใน Timeline");
      return;
    }
    const foreignAmount = Number(
      String(form.get("foreignAmount") || "0").replace(/,/g, ""),
    );
    const rate = Number(exchangeRate || 1);
    if (!Number.isFinite(foreignAmount) || foreignAmount < 0) {
      setError("กรุณากรอกยอดเงินให้ถูกต้อง");
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setError("กรุณากรอกอัตราแลกเปลี่ยนให้ถูกต้อง");
      return;
    }
    if (splitMemberIds.length + splitGuestIds.length < 1) {
      setError("กรุณาเลือกอย่างน้อย 1 คนสำหรับหารค่าใช้จ่าย");
      return;
    }
    const availablePayers = payerKey.map(key => { const [type, id] = key.split(":"); return type === "member" && allSplitMemberIds.includes(id) ? { type: "member" as const, id } : type === "guest" && expenseGuests.some(guest => guest.id === id) ? { type: "guest" as const, id } : null; }).filter((payer): payer is ExpensePayer => Boolean(payer));
    const paidBy = availablePayers.length === 1 ? availablePayers[0] : availablePayers;
    if (!availablePayers.length) { setError("กรุณาเลือกผู้จ่ายรายการนี้"); return; }
    const paymentSource = String(form.get("paymentSource") || "cash");
    const selectedCard = cards.find((card) => card.id === paymentSource);
    const cost: CostItem = {
      paidBy,
      id: existing?.id || crypto.randomUUID(),
      key: String(form.get("title") || "").trim(),
      category: String(form.get("category") || "อื่น ๆ"),
      currency,
      foreignAmount,
      exchangeRate: rate,
      rateDate,
      paymentMethod: selectedCard
        ? tripCardPaymentLabel(selectedCard)
        : "เงินสด",
      creditCardId: selectedCard?.id,
      paymentOwnerName: selectedCard?.owner_name,
      splitMemberIds,
      splitGuestIds,
      value: Math.round(foreignAmount * rate * 100) / 100,
    };
    setSaving(true);
    setError("");
    try {
      await saveCost(modal.item, modal.costIndex, target, cost);
      await onChanged();
      notify(modal.costIndex !== undefined ? "แก้ไขค่าใช้จ่ายแล้ว" : "เพิ่มค่าใช้จ่ายใน Timeline แล้ว");
      close();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "บันทึกค่าใช้จ่ายไม่สำเร็จ",
      );
      setSaving(false);
    }
  }
  const existingCard = findPaymentCard(cards, existing);
  const selectedPaymentSource = existingCard?.id || "cash";
  const categories = [
    "อาหาร",
    "เดินทาง",
    "ค่าตั๋วเครื่องบิน",
    "ที่พัก",
    "Shopping",
    "กิจกรรม",
    "ของฝาก",
    "อื่น ๆ",
  ];
  return (
    <>
      <BottomSheet
        title={t(existing ? "แก้ไขค่าใช้จ่าย" : "เพิ่มค่าใช้จ่าย")}
        subtitle={t(
          existing
            ? "แก้ไขหรือย้ายรายการไปยัง Timeline อื่นได้"
            : "เลือกรายการในแพลนที่ค่าใช้จ่ายนี้เกิดขึ้น",
        )}
        closeLabel={t("ยกเลิก")}
        onClose={close}
        onSubmit={handle}
        formRef={formRef}
        onChange={checkForChanges}
        busy={saving}
        className="cost-sheet"
        submitLabel={t(saving ? "กำลังบันทึก…" : "บันทึกค่าใช้จ่าย")}
        submitDisabled={saving || rateLoading}
        onDelete={canDelete && existing && modal.item && modal.costIndex !== undefined && !isLinkedExpense(modal.item, existing) ? () => setConfirmDelete(true) : undefined}
        deleteDisabled={saving}
        deleteLabel={t("ลบค่าใช้จ่ายนี้")}
      >
        <div className="form-grid">
          <div className="form-row">
            <div className="field">
              <label>{t("วันที่")}</label>
              <select
                name="dayNumber"
                value={selectedDay}
                onChange={(event) => {
                  const nextDay = Number(event.target.value);
                  const date = dayDate(nextDay);
                  setSelectedDay(nextDay);
                  setTargetId(
                    items.find((item) => item.day_number === nextDay)?.id || "",
                  );
                  void loadRate(currency, date);
                }}
              >
                {availableDays.map((day) => (
                  <option key={day} value={day}>
                    Day {displayTripDay(trip, day)} ·{" "}
                    {tripDayLabel(
                      localDate(trip.outbound_departure_at, trip.start_date),
                      day,
                    )}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>{t("จุดใน Timeline")}</label>
              <select
                name="targetId"
                value={targetId}
                onChange={(event) => setTargetId(event.target.value)}
                required
                disabled={!dayItems.length}
              >
                <option value="">
                  {t(
                    dayItems.length
                      ? "เลือก Timeline"
                      : "วันนี้ยังไม่มี Timeline",
                  )}
                </option>
                {dayItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.start_time?.slice(0, 5) || "--:--"} ·{" "}
                    {item.place_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="expense-title-row">
          <div className="field">
            <label>{t("รายการ")}</label>
            <input
              name="title"
              required
              defaultValue={existing?.key}
              placeholder={t("เช่น ค่าอาหารเย็น")}
            />
          </div>
          <div className="field">
            <label>{t("หมวดหมู่")}</label>
            <select
              name="category"
              value={costCategory}
              onChange={event=>{
                const next=event.target.value;
                if(!existing&&isPersonalExpense(next)&&!isPersonalExpense(costCategory)){
                  const mine=trip.budget_user_id||trip.owner_id;
                  if(mine&&allSplitMemberIds.includes(mine)){
                    initializedGuestSelection.current=true;
                    setSplitMemberIds([mine]);setSplitGuestIds([]);setPayerKey([`member:${mine}`]);
                  }
                }
                setCostCategory(next);
              }}
            >
              {categories.map((category) => (
                <option key={category} value={category}>
                  {t(category)}
                </option>
              ))}
            </select>
          </div>
          </div>
          <ExpensePeopleFields t={t} splitPickerRef={splitPickerRef} splitPickerOpen={splitPickerOpen} setSplitPickerOpen={setSplitPickerOpen} splitMemberIds={splitMemberIds} setSplitMemberIds={setSplitMemberIds} splitGuestIds={splitGuestIds} setSplitGuestIds={setSplitGuestIds} splitMembers={splitMembers} expenseGuests={expenseGuests} guestName={guestName} setGuestName={setGuestName} addingGuest={addingGuest} addExpenseGuest={addExpenseGuest} requestDeleteExpenseGuest={requestDeleteExpenseGuest} deletingGuestId={deletingGuestId} payerKey={payerKey} setPayerKey={setPayerKey} />
          <div className="form-row money-currency-row">
            <div className="field">
              <label>{t("ยอดเงิน")}</label>
              <MoneyInput
                name="foreignAmount"
                required
                defaultValue={existing?.foreignAmount ?? existing?.value}
              />
            </div>
            <div className="field">
              <label>{t("สกุลเงิน")}</label>
              <select
                name="currency"
                value={currency}
                onChange={(event) =>
                  void loadRate(event.target.value, dayDate(selectedDay))
                }
              >
                {CURRENCY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.label)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {currency !== "THB" && (
            <p className={`exchange-rate-note ${rateLoading ? "loading" : ""}`}>
              {rateLoading
                ? t("กำลังโหลดอัตราแลกเปลี่ยน…")
                : `1 ${currency} = ${exchangeRate} THB · ${t(rateEstimated ? "เรตล่าสุดสำหรับวันในอนาคต" : "เรตประจำวันที่")} ${rateDate}`}
            </p>
          )}
          <fieldset className="expense-payment-picker">
            <legend>{t("ช่องทางชำระ")}</legend>
            <label>
              <input
                type="radio"
                name="paymentSource"
                value="cash"
                defaultChecked={selectedPaymentSource === "cash"}
              />
              <span className="expense-payment-option">
                <CashPaymentIcon className="payment-cash-icon" />
                <span>
                  <b>{t("เงินสด")}</b>
                  <small>{t("ใช้ร่วมกันในทริป")}</small>
                </span>
              </span>
            </label>
            {cards.map((card) => (
              <label key={card.id}>
                <input
                  type="radio"
                  name="paymentSource"
                  value={card.id}
                  defaultChecked={selectedPaymentSource === card.id}
                />
                <span className="expense-payment-option">
                  <CardBrandLogo brand={card.brand} />
                  <span>
                    <b>{card.nickname}</b>
                    <small>
                      {card.owner_name || card.owner_email} · x-{card.last_four}
                    </small>
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        </div>
      </BottomSheet>
      {error && <FormErrorDialog title={t("ตรวจสอบข้อมูลค่าใช้จ่าย")} description={t(error)} onClose={() => setError("")} />}
      {canDelete &&
        !isLinkedExpense(modal.item, existing) &&
        confirmDelete &&
        modal.item &&
        modal.costIndex !== undefined && (
          <ConfirmDialog
            confirmation={{
              title: `ลบ “${existing?.key}”?`,
              description: "ค่าใช้จ่ายนี้จะถูกลบออกจาก Timeline และหน้าสรุป",
              confirmLabel: "ลบค่าใช้จ่าย",
              onConfirm: async () => {
                await deleteCost(modal.item!, modal.costIndex!);
                await onChanged();
                notify("ลบค่าใช้จ่ายแล้ว");
                setConfirmDelete(false);
                close();
              },
            }}
            close={() => setConfirmDelete(false)}
          />
        )}
      {guestDeleteTarget && (
        <ConfirmDialog
          confirmation={{
            title: `ลบ “${guestDeleteTarget.guest.name}” ออกจากทริป?`,
            description: (guestDeleteTarget.affectedCosts > 0
                ? `ชื่อนี้จะหายจากผู้หาร ${guestDeleteTarget.affectedCosts} รายการ รวมยอด ฿${bahtFormat(guestDeleteTarget.affectedTotal)} และระบบจะคำนวณส่วนหารใหม่ทั้งหมด การเชื่อมโยงชื่อจะหายไปแต่รายการค่าใช้จ่ายยังอยู่${guestDeleteTarget.reassignedToOwner > 0 ? ` โดย ${guestDeleteTarget.reassignedToOwner} รายการที่มีชื่อนี้เป็นผู้หารคนเดียวจะย้ายยอดให้เจ้าของทริป` : ""}`
                : "") + " " + GUEST_REMOVAL_DESCRIPTION,
            confirmLabel: "ลบและคำนวณใหม่",
            busyLabel: "กำลังลบและคำนวณ…",
            onConfirm: () => deleteExpenseGuest(guestDeleteTarget.guest),
          }}
          close={() => setGuestDeleteTarget(null)}
        />
      )}
    </>
  );
}

function TripLocationInput({
  items,
  currentItem,
  onSelectPlace,
  onAddressChange,
}: {
  items: Itinerary[];
  currentItem?: Itinerary;
  onSelectPlace: (item: Itinerary) => void;
  onAddressChange?: () => void;
}) {
  const t = useT();
  const [value, setValue] = useState(currentItem?.address || "");
  const [open, setOpen] = useState(false);
  const query = value.trim().toLocaleLowerCase();
  const seen = new Set<string>();
  const suggestions = [...items]
    .sort(
      (a, b) =>
        b.day_number - a.day_number ||
        (b.start_time || "").localeCompare(a.start_time || ""),
    )
    .filter((item) => Boolean(item.address?.trim()))
    .filter((item) => {
      const key = item.address!.trim().toLocaleLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .filter((item) => {
      const address = item.address!.trim().toLocaleLowerCase();
      const name = item.place_name.trim().toLocaleLowerCase();
      return (
        Boolean(query) &&
        address !== query &&
        (address.includes(query) || name.includes(query))
      );
    })
    .slice(0, 6);
  const showSuggestions = open && suggestions.length > 0;
  const selectSuggestion = (item: Itinerary) => {
    setValue(item.address!.trim());
    onSelectPlace(item);
    setOpen(false);
  };
  return (
    <div className="field trip-location-field">
      <label htmlFor="trip-location-input">{t("สถานที่ / ที่อยู่")}</label>
      <input
        id="trip-location-input"
        name="address"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
          onAddressChange?.();
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showSuggestions}
        aria-controls="trip-location-suggestions"
      />
      {showSuggestions && (
        <div
          id="trip-location-suggestions"
          className="trip-location-suggestions"
          role="listbox"
          aria-label={t("สถานที่ที่เคยใช้ในทริปนี้")}
        >
          {suggestions.map((item) => (
            <button
              key={item.address!.trim().toLocaleLowerCase()}
              type="button"
              role="option"
              aria-selected="false"
              onPointerDown={(event) => {
                event.preventDefault();
                selectSuggestion(item);
              }}
              onClick={() => selectSuggestion(item)}
            >
              <MapPin size={15} />
              <span>
                <strong>{item.address!.trim()}</strong>
                {item.place_name.trim() !== item.address!.trim() && (
                  <small>{item.place_name}</small>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TripCountryPicker({ selected, onChange }: { selected: string[]; onChange: (codes: string[]) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const id = useId();
  const options = TRIP_COUNTRIES.filter(country => !selected.includes(country.code) && [country.nameTh, country.nameEn, country.code].some(value => value.toLowerCase().includes(query.trim().toLowerCase())));
  return <div className="field trip-destination-picker trip-country-multi">
    <label htmlFor={id}>ประเทศที่ไป</label>
    <input type="hidden" name="countryCode" value={selected[0] || ""}/>
    {selected.map(code => <input key={code} type="hidden" name="countryCodes" value={code}/>)}
    <div className="trip-destination-control">
      <div className="trip-destination-chips">{selected.map(code => <span key={code}><CountryFlagImage code={code} label={countryByCode(code)?.nameTh || code}/><b>{countryByCode(code)?.nameTh}</b><button type="button" disabled={selected.length === 1} aria-label={`นำประเทศ ${countryByCode(code)?.nameTh} ออก`} onClick={() => onChange(selected.filter(item => item !== code))}><X size={12}/></button></span>)}</div>
      <div className="trip-destination-search"><Search size={16}/><input id={id} type="search" value={query} placeholder="ค้นหาและเพิ่มประเทศ" autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`${id}-options`} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if(event.key === 'Enter') event.preventDefault(); if(event.key === 'Escape') setOpen(false); }}/></div>
      {open && <div id={`${id}-options`} className="trip-destination-options" role="listbox">{options.map(country => <button type="button" key={country.code} role="option" aria-selected="false" onPointerDown={event => event.preventDefault()} onClick={() => { onChange([...selected, country.code]); setQuery(""); }}><CountryFlagImage code={country.code} label={country.nameTh}/><span><strong>{country.nameTh}</strong><small>{country.nameEn}</small></span><Plus size={14}/></button>)}{!options.length && <p>ไม่พบประเทศ</p>}</div>}
    </div>
    <small>เลือกได้หลายประเทศ · เลือกเมืองอย่างน้อย 1 แห่งต่อประเทศ · เวลาเริ่มต้น: {countryByCode(selected[0])?.timezone}</small>
  </div>;
}

export function TripDestinationPicker({
  countryCode,
  countryCodes,
  selected,
  onChange,
}: {
  countryCode: string;
  countryCodes?: string[];
  selected: TripDestinationOption[];
  onChange: (items: TripDestinationOption[]) => void;
}) {
  const t = useT();
  const lang = useContext(LanguageContext);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const options = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return TRIP_DESTINATION_OPTIONS.filter((option) =>
      (countryCodes || [countryCode]).includes(option.countryCode) &&
      !selected.some((item) => item.id === option.id) &&
      (!normalized || [option.nameTh, option.nameEn, ...option.searchTerms].some((term) => term.toLowerCase().includes(normalized)))
    ).slice(0, 12);
  }, [countryCode, countryCodes, query, selected]);
  const matchesQuery = (option: TripDestinationOption, value: string) =>
    [option.nameTh, option.nameEn, ...option.searchTerms].some(
      (term) => term.trim().toLowerCase() === value.trim().toLowerCase(),
    );
  const add = (option: TripDestinationOption) => {
    if (!selected.some((item) => item.id === option.id)) onChange([...selected, option]);
    setQuery("");
    setFocused(true);
  };
  const commitQuery = (customCountry = countryCode) => {
    const normalized = query.trim().replace(/\s+/g, " ");
    if (!normalized) return;
    const alreadySelected = selected.find((option) => matchesQuery(option, normalized));
    if (alreadySelected) {
      setQuery("");
      setFocused(true);
      return;
    }
    const exact = options.find((option) =>
      matchesQuery(option, normalized),
    );
    if (!exact && (countryCodes?.length || 1) > 1 && !customCountry) return;
    const custom = exact || createCustomTripDestination(customCountry, normalized);
    if (custom) add(custom);
  };
  const canAddCustom = Boolean(query.trim()) && !options.some((option) =>
    [option.nameTh, option.nameEn, ...option.searchTerms].some(
      (term) => term.trim().toLowerCase() === query.trim().toLowerCase(),
    ),
  );
  return (
    <div className="field trip-destination-picker">
      <label>{t("เมือง / จังหวัดที่ไป")}</label>
      {selected.map((option) => <input key={`hidden-${option.id}`} type="hidden" name="locationIds" value={option.id} />)}
      <div className="trip-destination-control">
        {selected.length > 0 && (
          <div className="trip-destination-chips">
            {selected.map((option) => (
              <span key={option.id}>
                {(countryCodes?.length || 1) > 1 && <CountryFlagImage code={option.countryCode} label={countryByCode(option.countryCode)?.nameTh || option.countryCode}/>}
                <b>{lang === "EN" ? option.nameEn : option.nameTh}</b>
                <button type="button" onClick={() => onChange(selected.filter((item) => item.id !== option.id))} aria-label={`${t("ลบ")} ${option.nameTh}`}><X size={12} /></button>
              </span>
            ))}
          </div>
        )}
        <div className="trip-destination-search">
          <Search size={16} />
          <input
            value={query}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            onFocus={() => {
              if (selected.some((option) => matchesQuery(option, query))) setQuery("");
              setFocused(true);
            }}
            onBlur={() => {
              window.setTimeout(() => setFocused(false), 120);
            }}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && query.trim()) {
                event.preventDefault();
                if ((countryCodes?.length || 1) === 1 || options.some(option => matchesQuery(option, query))) commitQuery();
              }
            }}
            maxLength={80}
            placeholder={t("ค้นหาเมืองหรือจังหวัด")}
            role="combobox"
            aria-expanded={focused}
            aria-controls="trip-destination-options"
          />
        </div>
        {focused && (
          <div id="trip-destination-options" className="trip-destination-options" role="listbox">
            {options.map((option) => (
              <button type="button" role="option" aria-selected="false" key={option.id} onPointerDown={(event) => event.preventDefault()} onClick={() => add(option)}>
                {(countryCodes?.length || 1) > 1 ? <CountryFlagImage code={option.countryCode} label={countryByCode(option.countryCode)?.nameTh || option.countryCode}/> : <MapPin size={14} />}
                <span><strong>{lang === "EN" ? option.nameEn : option.nameTh}</strong><small>{lang === "EN" ? option.nameTh : option.nameEn}</small></span>
                <Plus size={14} />
              </button>
            ))}
            {canAddCustom ? (countryCodes || [countryCode]).map(code => (
              <button key={code} type="button" role="option" aria-selected="false" className="trip-destination-custom-option" onPointerDown={(event) => event.preventDefault()} onClick={() => commitQuery(code)}>
                <Plus size={14} />
                <span><strong>เพิ่ม “{query.trim()}”</strong><small>ใน{countryByCode(code)?.nameTh}</small></span>
              </button>
            )) : !options.length ? <p>{t("ไม่พบเมืองในรายการ")}</p> : null}
          </div>
        )}
      </div>
      <small>{t("เลือกจากรายการ หรือพิมพ์ชื่อใหม่เพื่อผูกเมืองนั้นกับประเทศที่เลือก")}</small>
    </div>
  );
}

type PendingTimelineDocument = {
  id: string;
  title: string;
  file: File;
};

async function uploadTimelineDocument(tripId:string,itineraryId:string,item:PendingTimelineDocument){
  const file=await prepareDocumentFile(item.file);
  const payload=new FormData();
  payload.set("title",item.title);
  payload.set("file",file);
  payload.set("itineraryId",itineraryId);
  const response=await fetch(`/api/trips/${tripId}/documents`,{method:"POST",body:payload});
  const body=await response.json().catch(()=>({}));
  if(response.ok)return body as TimelineDocument;
  if(response.status!==400||body.error!=="กรุณาอัปโหลดผ่าน Client Upload")throw new Error(body.error||"อัปโหลดเอกสารไม่สำเร็จ");
  const extension=file.name.split(".").pop()?.replace(/[^a-z0-9]/gi,"")||"bin";
  const pathname=`documents/${tripId}/doc-${crypto.randomUUID()}.${extension}`;
  const blob=await uploadPrivateDocument({tripId,pathname,file});
  const finalized=await fetch(`/api/trips/${tripId}/documents`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({title:item.title,originalFilename:file.name,mimeType:file.type,size:file.size,blobUrl:blob.url,pathname:blob.pathname,itineraryId})});
  const saved=await finalized.json().catch(()=>({}));
  if(!finalized.ok)throw new Error(saved.error||"อัปโหลดเอกสารไม่สำเร็จ");
  return saved as TimelineDocument;
}

function ModalForm({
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
  const [coverDrafts, setCoverDrafts] = useState<CoverDraft[]>(() => modal.type === "trip" && (modal.trip || modal.preset) ? tripCovers({cover_image_url:modal.trip?.cover_image_url || modal.preset?.coverImageUrl,cover_image_urls:modal.trip?.cover_image_urls || modal.preset?.coverImageUrls}).filter(url=>url!==DEFAULT_TRIP_COVER) : []);
  const [coversChanged,setCoversChanged] = useState(false);
  const [summaryImageFile, setSummaryImageFile] = useState<File | null>(null);
  const [summaryImageRemoved, setSummaryImageRemoved] = useState(false);
  const [timelineImageFile, setTimelineImageFile] = useState<File | null>(null);
  const [timelineImageRemoved, setTimelineImageRemoved] = useState(false);
  const [selectedLocationImage, setSelectedLocationImage] = useState<
    string | null | undefined
  >(undefined);
  const [locationAddressEdited, setLocationAddressEdited] = useState(false);
  const [timelineDocuments, setTimelineDocuments] = useState<TimelineDocument[]>([]);
  const [documentTitleDrafts, setDocumentTitleDrafts] = useState<Record<string,string>>({});
  const renamedDocuments = timelineDocuments.filter(document => documentTitleDrafts[document.id] !== undefined && documentTitleDrafts[document.id].trim() !== document.title);
  const [pendingTimelineDocuments, setPendingTimelineDocuments] = useState<PendingTimelineDocument[]>([]);
  const [documentTitle, setDocumentTitle] = useState("");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentsLoading, setDocumentsLoading] = useState(modal.type==="place"&&Boolean(modal.item));
  const [documentDeletingId, setDocumentDeletingId] = useState<string | null>(null);
  const [persistedNewPlaceId, setPersistedNewPlaceId] = useState<string | null>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [confirmDisableFlights, setConfirmDisableFlights] = useState(false);
  const [fileRemovalConfirmation,setFileRemovalConfirmation]=useState<Confirmation|null>(null);
  const [mediaPreview,setMediaPreview]=useState<AttachmentMediaPreview|null>(null);
  const flightDisableConfirmed = useRef(false);
  const modalBackdropRef = useRef<HTMLDivElement>(null);
  const focusedTripFieldRef = useRef<HTMLElement | null>(null);
  const focusVisibilityTimerRef = useRef<number | null>(null);
  const canDeleteCurrent =
    modal.type === "trip" ? modal.trip?.access_role === "owner" || modal.trip?.access_role === "admin" : canDelete;
  const formDirtyKey =
    modal.type === "trip"
      ? `trip:${modal.trip?.id || "new"}`
      : `place:${modal.item?.id || "new"}`;
  const { formRef, hasChanges, checkForChanges } = useFormDirty(formDirtyKey);
  useEffect(()=>{
    if(modal.type!=="place"||!modal.item||!trip)return;
    let active=true;
    fetch(`/api/trips/${trip.id}/documents?itineraryId=${encodeURIComponent(modal.item.id)}`)
      .then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.error||"โหลดเอกสารไม่สำเร็จ");if(active)setTimelineDocuments(Array.isArray(body)?body:[])})
      .catch(reason=>{if(active)setError(reason instanceof Error?reason.message:"โหลดเอกสารไม่สำเร็จ")})
      .finally(()=>{if(active)setDocumentsLoading(false)});
    return()=>{active=false};
  },[modal,trip]);
  const initialCountry =
    modal.type === "trip"
      ? countryByCode(modal.trip?.country_code) ||
        countryByCode(modal.preset?.countryCode) ||
        countryByCode(TRIP_DESTINATION_OPTIONS.find((option) => {
          const destination = (modal.preset?.destination || "").trim().toLowerCase();
          return [option.nameTh, option.nameEn, ...option.searchTerms].some((term) => term.trim().toLowerCase() === destination);
        })?.countryCode) ||
        inferTripCountry(modal.trip?.destination, modal.trip?.timezone)
      : TRIP_COUNTRIES[0];
  const [countryCodes, setCountryCodes] = useState(() => [...new Set([initialCountry.code, ...(modal.type === "trip" ? (modal.trip?.trip_destinations || modal.preset?.tripDestinations || []).map(item => item.countryCode) : [])])]);
  const countryCode = countryCodes[0];
  const [tripDestinations, setTripDestinations] = useState<TripDestinationOption[]>(() => {
    if (modal.type !== "trip") return [];
    if (!modal.trip && modal.preset) {
      if (modal.preset.tripDestinations?.length) {
        return modal.preset.tripDestinations;
      }
      if (modal.preset.locationIds?.length) {
        return modal.preset.locationIds.flatMap((id) => {
          const candidate = TRIP_DESTINATION_OPTIONS.find((option) => option.id === id);
          return candidate ? [candidate] : [];
        });
      }
      const destination = modal.preset.destination.trim().toLowerCase();
      const option = TRIP_DESTINATION_OPTIONS.find((candidate) =>
        [candidate.nameTh, candidate.nameEn, ...candidate.searchTerms].some((term) => term.trim().toLowerCase() === destination),
      );
      return option ? [option] : [];
    }
    const saved = modal.trip?.trip_destinations || [];
    const resolved = saved.flatMap((destination) => {
      const option = TRIP_DESTINATION_OPTIONS.find((candidate) => candidate.id === destination.id);
      return option ? [option] : destination.nameTh || destination.nameEn ? [{...destination,searchTerms:[destination.nameTh,destination.nameEn].filter(Boolean)} as TripDestinationOption] : [];
    });
    if (resolved.length) return resolved;
    const legacy = `${modal.trip?.destination || ""} ${modal.trip?.country_name || ""}`.toLowerCase();
    return TRIP_DESTINATION_OPTIONS.filter((option) =>
      option.countryCode === initialCountry.code &&
      [option.nameTh, option.nameEn, ...option.searchTerms].some((term) => {
        const normalized = term.trim().toLowerCase();
        return normalized.length >= 3 && legacy.includes(normalized);
      }),
    );
  });
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("sheet-open");
    return () => root.classList.remove("sheet-open");
  }, []);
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
      backdrop.style.setProperty("--modal-viewport-height", `${viewport.height}px`);
      backdrop.style.setProperty("--modal-viewport-top", `${viewport.offsetTop}px`);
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
  const inheritedImageUrl = selectedLocationImage !== undefined
    ? selectedLocationImage
    : locationAddressEdited
      ? null
      : placeSource?.location_image_url || placeSource?.accommodation_image_url || null;
  const inheritedImageSource = inheritedImageUrl
    ? items.find((item) => item.accommodation_id && item.accommodation_image_url === inheritedImageUrl)
      || items.find((item) => item.image_url === inheritedImageUrl)
      || items.find((item) => item.accommodation_image_url === inheritedImageUrl)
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
  function selectSummaryImage(file:File|null){
    setSummaryImageFile(file);
    setSummaryImageRemoved(file === null);
    checkForChanges();
  }
  function closeMediaPreview(){
    setMediaPreview(current=>{if(current?.temporary)URL.revokeObjectURL(current.url);return null});
  }
  function openStoredDocument(document:TimelineDocument){
    if(!trip)return;
    setMediaPreview({url:`/api/trips/${trip.id}/documents/${document.id}/file`,title:document.title,mimeType:document.mime_type,temporary:false});
  }
  function openPendingDocument(document:PendingTimelineDocument){
    setMediaPreview({url:URL.createObjectURL(document.file),title:document.title,mimeType:document.file.type,temporary:true});
  }
  function askRemovePendingDocument(document:PendingTimelineDocument){
    setFileRemovalConfirmation({title:`นำ “${document.title}” ออกจากลิสต์?`,description:"ไฟล์นี้จะไม่ถูกอัปโหลดเมื่อกดบันทึก",confirmLabel:"นำออก",onConfirm:()=>setPendingTimelineDocuments(current=>current.filter(item=>item.id!==document.id))});
  }
  function askRemoveExistingDocument(document:TimelineDocument){
    setFileRemovalConfirmation({title:`ลบ “${document.title}”?`,description:"ไฟล์นี้จะถูกลบออกจากรายการอย่างถาวร",confirmLabel:"ลบไฟล์",onConfirm:()=>removeExistingDocument(document.id)});
  }
  function addPendingDocument(){
    const title=documentTitle.trim();
    if(!title||!documentFile){setError("กรุณาตั้งชื่อและเลือกเอกสาร");return}
    setPendingTimelineDocuments(current=>[...current,{id:crypto.randomUUID(),title,file:documentFile}]);
    setDocumentTitle("");
    setDocumentFile(null);
    if(documentInputRef.current)documentInputRef.current.value="";
    setError("");
    checkForChanges();
  }
  async function removeExistingDocument(documentId:string){
    if(!trip)return;
    setDocumentDeletingId(documentId);
    try{
      const response=await fetch(`/api/trips/${trip.id}/documents/${documentId}`,{method:"DELETE"});
      const body=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(body.error||"ลบเอกสารไม่สำเร็จ");
      setTimelineDocuments(current=>current.filter(document=>document.id!==documentId));
      invalidateClientResourcesContaining(`trip:${trip.id}:`);
      await onDocumentsChanged();
    }catch(reason){setError(reason instanceof Error?reason.message:"ลบเอกสารไม่สำเร็จ")}
    finally{setDocumentDeletingId(null)}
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
        if (!tripDestinations.length) throw new Error("กรุณาเลือกเมืองหรือจังหวัดอย่างน้อย 1 แห่ง");
        const missingCountry = countryCodes.find(code => !tripDestinations.some(place => place.countryCode === code));
        if (missingCountry) throw new Error(`กรุณาเลือกเมืองใน${countryByCode(missingCountry)?.nameTh}อย่างน้อย 1 แห่ง หรือเอาประเทศนี้ออก`);
        const coverImageUrls = await uploadTripCovers(coverDrafts);
        const coverImageUrl = coverImageUrls[0];
        let summaryImageUrl=summaryImageRemoved?null:modal.trip?.summary_image_url||null;
        if(summaryImageFile){
          const upload=new FormData();upload.set("file",summaryImageFile);upload.set("purpose","trip-plan");
          const response=await fetch("/api/uploads",{method:"POST",body:upload});
          const result=await response.json();
          if(!response.ok)throw new Error(result.error||"อัปโหลดรูป Plan ไม่สำเร็จ");
          summaryImageUrl=result.url;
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
        if(renamedDocuments.some(document=>!documentTitleDrafts[document.id].trim()))throw new Error("กรุณาตั้งชื่อเอกสาร");
        let imageUrl=timelineImageRemoved?null:modal.item?.image_url||null;
        if(timelineImageFile){
          const upload=new FormData();upload.set("file",timelineImageFile);
          const response=await fetch("/api/uploads",{method:"POST",body:upload});
          const result=await response.json();
          if(!response.ok)throw new Error(result.error||"อัปโหลดรูปสถานที่ไม่สำเร็จ");
          if(typeof result.url!=="string"||!result.url)throw new Error("ไม่พบ URL ของรูปที่อัปโหลด");
          imageUrl=result.url;
        }
        const stagedTimelineDocuments=[...pendingTimelineDocuments];
        if(documentFile){
          const title=documentTitle.trim();
          if(!title)throw new Error("กรุณาตั้งชื่อเอกสาร");
          stagedTimelineDocuments.push({id:crypto.randomUUID(),title,file:documentFile});
        }
        const startTime = String(f.get("startTime"));
        const hour = Number(startTime.slice(0, 2));
        const timeSlot =
          hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
        const saved=modal.item||!persistedNewPlaceId?await submit({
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
          }) as Itinerary:null;
        const itineraryId=saved?.id||persistedNewPlaceId||modal.item?.id;
        if(!modal.item&&saved?.id)setPersistedNewPlaceId(saved.id);
        if(trip && renamedDocuments.length){
          for(const document of renamedDocuments){
            const title=documentTitleDrafts[document.id].trim();
            const response=await fetch(`/api/trips/${trip.id}/documents/${document.id}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({title})});
            const body=await response.json();
            if(!response.ok)throw new Error(body.error||"แก้ชื่อเอกสารไม่สำเร็จ");
            setTimelineDocuments(current=>current.map(item=>item.id===document.id?{...item,title}:item));
          }
          invalidateClientResourcesContaining(`trip:${trip.id}:`);
          await onDocumentsChanged();
        }
        if(trip&&itineraryId&&stagedTimelineDocuments.length){
          for(const document of stagedTimelineDocuments){
            await uploadTimelineDocument(trip.id,itineraryId,document);
            setPendingTimelineDocuments(current=>current.filter(item=>item.id!==document.id));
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
        subtitle={t(modal.type === "trip" ? "จัดการข้อมูลและรายละเอียดของทริป" : "จัดการรายละเอียดของรายการใน Timeline")}
        closeLabel={t("ยกเลิก")}
        onClose={() => close()}
        onSubmit={handle}
        formRef={formRef}
        onChange={checkForChanges}
        busy={saving}
        backdropClassName="trip-modal-backdrop"
        backdropRef={modalBackdropRef}
        submitLabel={t(saving ? "กำลังบันทึก…" : "บันทึก")}
        submitDisabled={saving || (!hasChanges && !coversChanged && !summaryImageFile && !summaryImageRemoved && !timelineImageFile && !timelineImageRemoved && !documentFile && pendingTimelineDocuments.length===0 && renamedDocuments.length===0)}
        onDelete={canDeleteCurrent && ((modal.type === "place" && modal.item) || (modal.type === "trip" && modal.trip)) ? () => setPendingDelete(true) : undefined}
        deleteDisabled={saving}
        deleteLabel={t(modal.type === "trip" ? "ลบทริป" : "ลบรายการ")}
      >
        <div className="form-grid">
          {modal.type === "trip" && (
            <>
              <TripCoverPicker value={coverDrafts} onChange={(value) => { setCoverDrafts(value); setCoversChanged(true); }} />
              <div className="field">
                <label>{t("ชื่อทริป")}</label>
                <TripNameInput defaultValue={modal.trip?.name || modal.preset?.destination} />
              </div>
              <TripCountryPicker
                selected={countryCodes}
                onChange={(nextCountryCodes) => {
                  setCountryCodes(nextCountryCodes);
                  setTripDestinations(current => current.filter(item => nextCountryCodes.includes(item.countryCode)));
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
              <TripNoteField defaultValue={modal.trip?.note || modal.preset?.note || ""} />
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
                  <input name="hasFlights" type="checkbox" value="true" defaultChecked={Boolean(modal.trip?.has_flights)} />
                  <span className="split-checkmark" aria-hidden="true" />
                  <span className="trip-flight-option-icon" aria-hidden="true"><Plane size={23} /></span>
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
                      setReturnDate(value);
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
                    defaultValue={modal.trip ? localTime(modal.trip.outbound_departure_at, "08:00") : "08:00"}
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
                  <div><strong>{t("รูป Plan รวม")}</strong><small>{t("ไม่บังคับ · เพิ่มได้หนึ่งรูป และเปลี่ยนหรือลบได้ภายหลัง")}</small></div>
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
                onChange={(file)=>{
                  setTimelineImageFile(file);
                  setTimelineImageRemoved(file === null);
                  checkForChanges();
                }}
              />
              {(placeSource || selectedLocationImage !== undefined || timelineImageFile) && (
                <p
                  className={`timeline-location-image-status ${hasOwnTimelineImage ? "is-own-image" : inheritedImageUrl ? "has-image" : "uses-default"}`}
                  role="status"
                >
                  {hasOwnTimelineImage || inheritedImageUrl ? <Images size={15} /> : <ImagePlus size={15} />}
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
                  setLocationAddressEdited(Boolean(
                    placeSource &&
                    item.address?.trim().toLocaleLowerCase().replace(/\s+/g, " ") !==
                      placeSource.address?.trim().toLocaleLowerCase().replace(/\s+/g, " "),
                  ));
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
                <div className="timeline-document-heading"><div><strong>{t("เอกสารแนบ")}</strong><small>{t("เพิ่มรูปหรือ PDF พร้อมตั้งชื่อไฟล์")}</small></div></div>
                {documentsLoading?<FetchSkeleton rows={2} label={t("กำลังโหลดเอกสาร…")} />:null}
                {(timelineDocuments.length>0||pendingTimelineDocuments.length>0)&&<div className="timeline-document-list">
                  {timelineDocuments.map(document=><div className="timeline-document-row" key={document.id}><TimelineDocumentThumbnail url={`/api/trips/${trip?.id}/documents/${document.id}/file`} title={document.title} mimeType={document.mime_type} onClick={()=>openStoredDocument(document)}/><label className="timeline-document-name"><span className="sr-only">{t("ชื่อไฟล์")}</span><input aria-label={`${t("ชื่อไฟล์")} ${document.original_filename}`} value={documentTitleDrafts[document.id]??document.title} onChange={event=>setDocumentTitleDrafts(current=>({...current,[document.id]:event.target.value}))} readOnly={!canDeleteCurrent} maxLength={180} required /></label>{canDeleteCurrent?<button type="button" disabled={documentDeletingId===document.id} onClick={()=>askRemoveExistingDocument(document)} aria-label={t("ลบเอกสาร")}><Trash2 size={15}/></button>:null}</div>)}
                  {pendingTimelineDocuments.map(document=><div className="timeline-document-row is-pending" key={document.id}><PendingTimelineDocumentThumbnail document={document} onClick={()=>openPendingDocument(document)}/><button type="button" className="timeline-document-open" onClick={()=>openPendingDocument(document)}><strong>{document.title}</strong><small>{t("พร้อมอัปโหลดเมื่อกดบันทึก")}</small></button><button type="button" onClick={()=>askRemovePendingDocument(document)} aria-label={t("นำออกจากลิสต์")}><Trash2 size={15}/></button></div>)}
                </div>}
                <div className="field"><label>{t("ชื่อไฟล์")}</label><input value={documentTitle} onChange={event=>setDocumentTitle(event.target.value)} maxLength={180} placeholder={t("เช่น ใบจองโรงแรม")}/></div>
                <DocumentFilePicker fileName={documentFile?.name||""} inputRef={documentInputRef} onFileChange={file=>{setDocumentFile(file);if(file&&!documentTitle.trim())setDocumentTitle(file.name.replace(/\.[^.]+$/,"").slice(0,180))}} selectedNote={t("พร้อมอัปโหลดเมื่อกดบันทึก")}/>
                <button className="secondary-btn timeline-document-add" type="button" onClick={addPendingDocument} disabled={!documentFile||!documentTitle.trim()}><Plus size={16}/>{t("เพิ่มในลิสต์")}</button>
              </section>
            </>
          )}
        </div>
      </BottomSheet>
      {error && (
        <FormErrorDialog
          title={modal.type === "trip" ? "บันทึกการแก้ไขทริปไม่สำเร็จ" : "ดำเนินการไม่สำเร็จ"}
          description={error}
          onClose={() => setError("")}
        />
      )}
      {canDeleteCurrent && pendingDelete && modal.type === "place" && modal.item && (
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
      {canDeleteCurrent && pendingDelete && modal.type === "trip" && modal.trip && (
        <ConfirmDialog
          confirmation={{
            title: `ลบทริป “${modal.trip.name}”?`,
            description:
              "แผนเที่ยว ค่าใช้จ่าย และข้อมูลทั้งหมดในทริปนี้จะถูกลบถาวร",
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
      {fileRemovalConfirmation&&<ConfirmDialog confirmation={fileRemovalConfirmation} close={()=>setFileRemovalConfirmation(null)}/>}
      {mediaPreview&&<AttachmentPreviewOverlay preview={mediaPreview} onClose={closeMediaPreview}/>}
    </>
  );
}

export function BNTripApp({
  authenticated = false,
  demo = false,
  storageAdmin = false,
  page = "dashboard",
  tripId,
  returnTo,
  authError,
  workspaceTab,
  tripView,
  accommodationId,
  initialDashboard,
  initialAnalytics,
  initialBadges,
  initialAlbumTrips,
  initialTrip,
  initialItineraries,
  initialTripCards,
  initialTripFilters = {
    status: "",
    type: "",
    year: "",
    q: "",
    sort: "",
    focus: "",
    loaded: "",
  },
  initialTripDirectory,
  initialTripPreset,
}: {
  authenticated?: boolean;
  demo?: boolean;
  storageAdmin?: boolean;
  page?: Screen;
  tripId?: string;
  returnTo?: string;
  authError?: string;
  workspaceTab?: WorkspaceTab;
  tripView?: "flights" | "insurance" | "stays";
  accommodationId?: string;
  initialDashboard?: {
    ongoing: Trip[];
    upcoming: Trip[];
    past: Trip[];
    favoriteTrips?: Trip[];
    favoriteAccommodations: FavoriteAccommodation[];
    tripIdeas: TripIdea[];
    counts: DashboardCounts;
    countryHighlights: CountryHighlight[];
  };
  initialAnalytics?: TravelAnalyticsCollection;
  initialBadges?: TravelBadgeCollection;
  initialAlbumTrips?: Trip[];
  initialTrip?: Trip | null;
  initialItineraries?: Itinerary[];
  initialTripCards?: PaymentCard[];
  initialTripFilters?: TripFilters;
  initialTripDirectory?: { items: Trip[]; total: number; years: number[]; filterMembers?: TripFilterMember[]; hasMore: boolean; statusCounts?: Record<TripStatus,number> };
  initialTripPreset?: TripCreationPreset | null;
}) {
  const initialDashboardTrips = initialDashboard
    ? applyCachedTripReviewSummaries([
        ...initialDashboard.ongoing,
        ...initialDashboard.upcoming,
        ...initialDashboard.past,
      ])
    : null;
  const cachedDashboardSnapshot =
    page === "dashboard" ? dashboardSnapshotCache : null;
  // Client-side navigation can reuse an older RSC payload for a trip route.
  // Prefer the client snapshot because it is updated immediately after edits;
  // a hard reload still starts from `initialTrip` because the module cache is
  // empty in that case.
  const initialSelected = tripId
    ? tripListCache?.find((trip) => trip.id === tripId) || initialTrip || null
    : null;
  const cachedSelected = initialSelected
    ? applyCachedTripReviewSummary(initialSelected)
    : null;
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const analyticsRefreshRef = useRef<(() => Promise<void>) | null>(null);
  const [refreshingAnalytics, setRefreshingAnalytics] = useState(false);
  const lang: Lang = "TH";
  const [trips, setTrips] = useState<Trip[]>(() =>
    cachedDashboardSnapshot?.trips ||
      initialDashboardTrips ||
      (cachedSelected ? [cachedSelected] : tripListCache || []),
  );
  const [selected, setSelected] = useState<Trip | null>(cachedSelected);
  useEffect(() => {
    const changed = (event: Event) => {
      const { tripId: changedId, allocation } = (event as CustomEvent<{ tripId: string; allocation: BudgetAllocation | null }>).detail;
      setSelected(current => current?.id === changedId ? { ...current, budget_allocation: allocation } : current);
      setTrips(current => current.map(trip => trip.id === changedId ? { ...trip, budget_allocation: allocation } : trip));
    };
    window.addEventListener("bn-trip:budget-allocation-changed", changed);
    return () => window.removeEventListener("bn-trip:budget-allocation-changed", changed);
  }, []);
  useEffect(()=>{
    const changed=(event:Event)=>{
      const {tripId:changedId,budget}=(event as CustomEvent<{tripId:string;budget:number}>).detail;
      setSelected(current=>current?.id===changedId?{...current,shopping_budget_thb:String(budget)}:current);
      setTrips(current=>current.map(trip=>trip.id===changedId?{...trip,shopping_budget_thb:String(budget)}:trip));
    };
    window.addEventListener("bn-trip:shopping-budget-changed",changed);
    return()=>window.removeEventListener("bn-trip:shopping-budget-changed",changed);
  },[]);
  const [itineraries, setItineraries] = useState<Itinerary[]>(() =>
    initialItineraries || (tripId ? itineraryCache.get(tripId) || [] : []),
  );
  const [cards, setCards] = useState<PaymentCard[]>([]);
  const [tripCards, setTripCards] = useState<PaymentCard[]>(
    initialTripCards || [],
  );
  const [modal, setModal] = useState<Modal>(() =>
    page === "dashboard" && initialTripPreset && !demo
      ? { type: "trip", preset: initialTripPreset }
      : null,
  );
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(
    (page === "dashboard" && !initialDashboard) ||
      (["trip", "timeline", "expenses"].includes(page) && !cachedSelected),
  );
  const [activeDay, setActiveDay] = useState(1);
  const [dashboardCounts, setDashboardCounts] = useState<DashboardCounts>(
    cachedDashboardSnapshot?.counts ||
      initialDashboard?.counts || { total: 0, ongoing: 0, upcoming: 0, past: 0 },
  );
  const [dashboardCountryHighlights, setDashboardCountryHighlights] = useState<
    CountryHighlight[]
  >(
    cachedDashboardSnapshot?.countryHighlights ||
      initialDashboard?.countryHighlights ||
      [],
  );
  const [dashboardFavoriteTrips, setDashboardFavoriteTrips] = useState<Trip[]>(cachedDashboardSnapshot?.favoriteTrips || initialDashboard?.favoriteTrips || []);
  const [tripFavoriteBusy, setTripFavoriteBusy] = useState(false);
  const [dashboardFavoriteAccommodations, setDashboardFavoriteAccommodations] = useState<FavoriteAccommodation[]>(
    cachedDashboardSnapshot?.favoriteAccommodations ||
      initialDashboard?.favoriteAccommodations ||
      [],
  );
  const [dashboardTripIdeas, setDashboardTripIdeas] = useState<TripIdea[]>(
    cachedDashboardSnapshot?.tripIdeas || initialDashboard?.tripIdeas || [],
  );
  const [tripRevision, setTripRevision] = useState(0);
  const [dashboardRefreshToken, setDashboardRefreshToken] = useState(0);
  const [refreshingDashboard, setRefreshingDashboard] = useState(false);
  const dashboardRefreshRequestRef = useRef(0);
  const [tripDirectoryRefreshToken, setTripDirectoryRefreshToken] = useState(0);
  const [refreshingTripDirectory, setRefreshingTripDirectory] = useState(false);
  const tripDirectoryRefreshRequestedRef = useRef(false);
  const finishTripDirectoryRefresh = useCallback(
    () => {
      setRefreshingTripDirectory(false);
      if (!tripDirectoryRefreshRequestedRef.current) return;
      tripDirectoryRefreshRequestedRef.current = false;
      setToast("อัปเดตหน้ารวมทริปแล้ว");
      window.setTimeout(() => setToast(""), 1800);
    },
    [],
  );
  useEffect(() => {
    const changed = () => {
      tripListCache = null;
      dashboardSnapshotCache = null;
      setTripRevision(value => value + 1);
      router.refresh();
    };
    window.addEventListener(ACCOUNT_UPDATED_EVENT, changed);
    return () => window.removeEventListener(ACCOUNT_UPDATED_EVENT, changed);
  }, [router]);
  useEffect(() => {
    if (initialDashboard) {
      setDashboardFavoriteTrips(dashboardSnapshotCache?.favoriteTrips || initialDashboard.favoriteTrips || []);
      setDashboardFavoriteAccommodations(
        dashboardSnapshotCache?.favoriteAccommodations || initialDashboard.favoriteAccommodations || [],
      );
      setDashboardTripIdeas(dashboardSnapshotCache?.tripIdeas || initialDashboard.tripIdeas || []);
    }
    if (initialDashboard && !dashboardSnapshotCache) {
      const initialTrips = applyCachedTripReviewSummaries([
        ...initialDashboard.ongoing,
        ...initialDashboard.upcoming,
        ...initialDashboard.past,
      ]);
      tripListCache = initialTrips;
      dashboardSnapshotCache = {
        trips: initialTrips,
        favoriteTrips: initialDashboard.favoriteTrips || [],
        favoriteAccommodations: initialDashboard.favoriteAccommodations || [],
        tripIdeas: initialDashboard.tripIdeas || [],
        counts: initialDashboard.counts,
        countryHighlights: initialDashboard.countryHighlights,
      };
    }
    if (tripId && initialTrip) {
      const nextInitialTrip =
        tripListCache?.find((trip) => trip.id === tripId) ||
        applyCachedTripReviewSummary(initialTrip);
      tripListCache = [
        nextInitialTrip,
        ...(tripListCache || []).filter((trip) => trip.id !== initialTrip.id),
      ];
    }
    if (tripId && initialItineraries)
      itineraryCache.set(tripId, initialItineraries);
  }, [initialDashboard, initialItineraries, initialTrip, tripId]);
  useEffect(() => {
    const syncCachedReviews = () => {
      setTrips((current) => applyCachedTripReviewSummaries(current));
      setSelected((current) =>
        current ? applyCachedTripReviewSummary(current) : current,
      );
    };
    window.addEventListener("pageshow", syncCachedReviews);
    window.addEventListener("popstate", syncCachedReviews);
    syncCachedReviews();
    return () => {
      window.removeEventListener("pageshow", syncCachedReviews);
      window.removeEventListener("popstate", syncCachedReviews);
    };
  }, []);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setDark(document.documentElement.classList.contains("dark"));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const message = sessionStorage.getItem(NAVIGATION_TOAST_KEY);
    if (!message) return;
    sessionStorage.removeItem(NAVIGATION_TOAST_KEY);
    const frame = requestAnimationFrame(() => setToast(message));
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    activeLang = "TH";
    document.documentElement.lang = "th";
    localStorage.removeItem("bn-lang");
  }, []);
  useEffect(() => {
    if (!authenticated || page !== "settings") return;
    let active = true;
    fetch("/api/cards")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (active) setCards(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setCards([]);
      });
    return () => {
      active = false;
    };
  }, [authenticated, page]);
  useEffect(() => {
    if (!authenticated || !selected || initialTripCards) {
      return;
    }
    const controller = new AbortController();
    void fetch(`/api/trips/${selected.id}/cards`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setTripCards(Array.isArray(data) ? data : []);
      })
      .catch((error) => {
        if ((error as Error).name !== "AbortError") setTripCards([]);
      });
    return () => controller.abort();
  }, [authenticated, initialTripCards, selected]);
  useEffect(() => {
    if (!authenticated || page === "settings" || page === "trips") return;
    // Server-rendered routes already provide a complete first snapshot. Toggling
    // loading here after hydration briefly replaces that UI with the loading
    // card when navigating back to Home/Plan, which presents as a one-frame
    // flash even though there is nothing left to fetch.
    if (page === "dashboard" && initialDashboard) return;
    if (
      page !== "dashboard" &&
      tripId &&
      initialTrip &&
      tripRevision === 0
    )
      return;
    const controller = new AbortController();
    void (async () => {
      setLoading(true);
      try {
        if (page === "dashboard") {
          const response = await fetch("/api/trips?mode=dashboard", {
            signal: controller.signal,
          });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          const rows: Trip[] = [
            ...(data.ongoing || []),
            ...(data.upcoming || []),
            ...(data.past || []),
          ];
          tripListCache = rows;
          setTrips(rows);
          setDashboardCounts(
            data.counts || {
              total: rows.length,
              ongoing: 0,
              upcoming: 0,
              past: 0,
            },
          );
          setDashboardCountryHighlights(data.countryHighlights || []);
          setDashboardFavoriteTrips(data.favoriteTrips || []);
          setDashboardFavoriteAccommodations(data.favoriteAccommodations || []);
          setDashboardTripIdeas(data.tripIdeas || []);
        } else if (tripId) {
          const cached = tripListCache?.find((trip) => trip.id === tripId);
          if (cached) {
            setSelected(cached);
          } else {
            const response = await fetch(`/api/trips/${tripId}`, {
              signal: controller.signal,
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);
            tripListCache = [
              data,
              ...(tripListCache || []).filter((trip) => trip.id !== data.id),
            ];
            setTrips(tripListCache);
            setSelected(data);
          }
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError" && page !== "dashboard")
          setSelected(null);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [authenticated, initialDashboard, initialTrip, page, tripId, tripRevision]);
  useEffect(() => {
    if (!selected || itineraryCache.has(selected.id)) return;
    let active = true;
    void (async () => {
      const response = await fetch(`/api/trips/${selected.id}/itineraries`);
      const data = await response.json();
      const rows: Itinerary[] = Array.isArray(data) ? data : [];
      itineraryCache.set(selected.id, rows);
      if (active) setItineraries(rows);
    })().catch(() => {
      if (active) setItineraries([]);
    });
    return () => {
      active = false;
    };
  }, [selected]);
  async function refreshDashboard({
    announce = true,
    force = false,
  }: { announce?: boolean; force?: boolean } = {}) {
    if (refreshingDashboard && !force) return false;
    const requestId = ++dashboardRefreshRequestRef.current;
    setRefreshingDashboard(true);
    if (announce) clearCurrentAccount();
    try {
      const snapshot = await fetchFreshDashboardSnapshot();
      if (requestId !== dashboardRefreshRequestRef.current) return false;
      tripListCache = snapshot.trips;
      dashboardSnapshotCache = snapshot;
      startTransition(() => {
        setTrips(snapshot.trips);
        setDashboardCounts(snapshot.counts);
        setDashboardCountryHighlights(snapshot.countryHighlights);
        setDashboardFavoriteTrips(snapshot.favoriteTrips);
        setDashboardFavoriteAccommodations(snapshot.favoriteAccommodations);
        setDashboardTripIdeas(snapshot.tripIdeas);
        setDashboardRefreshToken((value) => value + 1);
      });
      if (announce) {
        setToast("อัปเดตหน้าแรกแล้ว");
        window.setTimeout(() => setToast(""), 1800);
      }
      return true;
    } catch {
      if (requestId !== dashboardRefreshRequestRef.current) return false;
      if (announce) {
        setToast("รีเฟรชไม่สำเร็จ กรุณาลองอีกครั้ง");
        window.setTimeout(() => setToast(""), 2400);
      }
      return false;
    } finally {
      if (requestId === dashboardRefreshRequestRef.current) setRefreshingDashboard(false);
    }
  }
  useEffect(() => {
    if (!authenticated || (page !== "dashboard" && page !== "trips")) return;
    if (sessionStorage.getItem("invitation:accepted:trip") !== "1") return;
    const timer = window.setTimeout(() => {
      setTripRevision((value) => value + 1);
      void refreshDashboard({ announce: false, force: true }).then((refreshed) => {
        if (refreshed) sessionStorage.removeItem("invitation:accepted:trip");
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authenticated, page]);
  useEffect(() => {
    if (page !== "dashboard") return;
    if (sessionStorage.getItem("bn-trip-favorites-changed") !== "1") return;
    sessionStorage.removeItem("bn-trip-favorites-changed");
    void refreshDashboard({ announce: false });
  }, [page]);
  if (!authenticated)
    return (
      <LanguageContext.Provider value={lang}>
        <LoginScreen authError={authError} />
      </LanguageContext.Provider>
    );
  const requireLogin = () => {
    void fetch("/api/auth/logout", { method: "POST" }).finally(() => {
      location.href = "/?authError=demo_login_required";
    });
  };
  const flash = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(""), 2400);
  };
  async function toggleSelectedFavorite() {
    if (!selected || tripFavoriteBusy) return;
    const trip = selected;
    const favorite = !trip.is_favorite;
    setTripFavoriteBusy(true);
    try {
      const response = await fetch(`/api/trips/${trip.id}/favorite`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ favorite }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "บันทึกรายการโปรดไม่สำเร็จ");
      const update = (item: Trip) => item.id === trip.id ? { ...item, is_favorite: favorite } : item;
      setSelected(current => current ? update(current) : current);
      setTrips(current => current.map(update));
      if (tripListCache) tripListCache = tripListCache.map(update);
      if (dashboardSnapshotCache) dashboardSnapshotCache = { ...dashboardSnapshotCache, trips: dashboardSnapshotCache.trips.map(update) };
      sessionStorage.setItem("bn-trip-favorites-changed", "1");
      flash(favorite ? "เพิ่มทริปในรายการโปรดแล้ว" : "นำทริปออกจากรายการโปรดแล้ว");
    } catch (error) { flash(error instanceof Error ? error.message : "บันทึกรายการโปรดไม่สำเร็จ"); }
    finally { setTripFavoriteBusy(false); }
  }
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("bn-theme", next ? "dark" : "light");
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", next ? "#000000" : "#f2f2f7");
  };
  const request = async (url: string, options?: RequestInit) => {
    if (demo && options?.method && options.method !== "GET") {
      requireLogin();
      throw new Error("เข้าสู่ระบบเพื่อเพิ่ม แก้ไข หรือลบข้อมูล");
    }
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) {
      if (data.loginRequired) requireLogin();
      throw new Error(data.error || "บันทึกไม่สำเร็จ");
    }
    return data;
  };
  const fetchFreshItineraries = async (id: string) => {
    const data = await request(`/api/trips/${id}/itineraries`, {
      cache: "no-store",
    });
    return Array.isArray(data) ? (data as Itinerary[]) : [];
  };
  async function saveModal(data: Record<string, unknown>) {
    if (!modal) return;
    if (modal.type === "trip") {
      const response = await request(
        modal.trip ? `/api/trips/${modal.trip.id}` : "/api/trips",
        {
          method: modal.trip ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            !modal.trip && modal.preset?.sourceIdeaId
              ? { ...data, sourceIdeaId: modal.preset.sourceIdeaId }
              : data,
          ),
        },
      );
      // Use the URL returned by the upload immediately. Apart from making the
      // UI deterministic, this prevents a stale API snapshot from restoring
      // the previous cover while the edit sheet is closing.
      const requestedCoverImageUrl =
        typeof data.coverImageUrl === "string" && data.coverImageUrl
          ? data.coverImageUrl
          : response.cover_image_url;
      const saved: Trip = {
        ...response,
        cover_image_url: requestedCoverImageUrl,
        members: response.members ?? modal.trip?.members ?? [],
      };
      const cachedTrips = tripListCache || trips;
      tripListCache = modal.trip
        ? cachedTrips.map((trip) => (trip.id === saved.id ? saved : trip))
        : [saved, ...cachedTrips.filter((trip) => trip.id !== saved.id)];
      if (dashboardSnapshotCache) {
        dashboardSnapshotCache = {
          ...dashboardSnapshotCache,
          trips: modal.trip
            ? dashboardSnapshotCache.trips.map((trip) =>
                trip.id === saved.id ? saved : trip,
              )
            : [
                saved,
                ...dashboardSnapshotCache.trips.filter(
                  (trip) => trip.id !== saved.id,
                ),
              ],
        };
      }
      setTrips((old) => {
        const next: Trip[] = modal.trip
          ? old.map((t) => (t.id === saved.id ? saved : t))
          : [saved, ...old];
        return next;
      });
      setTripRevision((value) => value + 1);
      invalidateClientResource(workspaceResourceKey(saved.id, "documents"));
      if (!modal.trip) itineraryCache.set(saved.id, []);
      // Clear prefetched route data so badges reflect added/removed trip cities.
      router.refresh();
      if (modal.trip && data.hasFlights === false) {
        itineraryCache.delete(saved.id);
        invalidateClientResourcesContaining(`trip:${saved.id}:`);
        window.dispatchEvent(
          new CustomEvent("trip-flights-disabled", {
            detail: { tripId: saved.id },
          }),
        );
        window.dispatchEvent(
          new CustomEvent("trip-completion-changed", {
            detail: { tripId: saved.id },
          }),
        );
        router.replace(`/trips/${saved.id}`);
      }
      setSelected(saved);
      if (!modal.trip && page === "dashboard") {
        await refreshDashboard({ announce: false });
      }
      flash(
        modal.trip
          ? "แก้ไขทริปแล้ว"
          : "สร้างทริปแล้ว เลือกสิ่งที่ต้องการจัดการได้เลย",
      );
      const origin =
        page === "trips"
          ? `${window.location.pathname}${window.location.search}`
          : returnTo;
      if (!modal.trip)
        router.push(
          `/trips/${saved.id}${origin ? `?returnTo=${encodeURIComponent(origin)}` : ""}`,
        );
      return saved;
    }
    if (modal.type === "place" && selected) {
      const editing = modal.item;
      const saved = await request(
        editing
          ? `/api/itineraries/${editing.id}`
          : `/api/trips/${selected.id}/itineraries`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      const refreshed = await fetchFreshItineraries(selected.id).catch(
        () => null,
      );
      setItineraries((old) => {
        const next: Itinerary[] = refreshed ||
          (editing
            ? old.map((item) => (item.id === saved.id ? saved : item))
            : [...old, saved]
          ).sort(
            (a, b) =>
              a.day_number - b.day_number ||
              (a.start_time || "99:99").localeCompare(b.start_time || "99:99"),
          );
        const normalized = withoutFirstTransport(next);
        itineraryCache.set(selected.id, normalized);
        return normalized;
      });
      setActiveDay(saved.day_number);
      flash(
        editing
          ? "บันทึกสำเร็จ"
          : "เพิ่มแผนเที่ยวและเรียง Timeline แล้ว",
      );
      return saved;
    }
  }
  async function removeItinerary(item: Itinerary) {
    await request(`/api/itineraries/${item.id}`, { method: "DELETE" });
    const refreshed = selected
      ? await fetchFreshItineraries(selected.id).catch(() => null)
      : null;
    setItineraries((old) => {
      const next = withoutFirstTransport(
        refreshed || old.filter((row) => row.id !== item.id),
      );
      if (selected) itineraryCache.set(selected.id, next);
      return next;
    });
    flash("ลบรายการออกจาก Timeline แล้ว");
  }
  async function updateItineraryCosts(item: Itinerary, costItems: CostItem[]) {
    const startTime = item.start_time?.slice(0, 5) || "09:00";
    const hour = Number(startTime.slice(0, 2));
    const timeSlot =
      hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
    const saved = await request(`/api/itineraries/${item.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        dayNumber: item.day_number,
        timeSlot,
        startTime,
        placeName: item.place_name,
        address: item.address || "",
        transportMode: item.transport_mode || undefined,
        transportNote: item.transport_note || "",
        costItems,
      }),
    });
    setItineraries((old) => {
      const next = withoutFirstTransport(
        old.map((row) => (row.id === saved.id ? saved : row)),
      );
      if (selected) itineraryCache.set(selected.id, next);
      return next;
    });
    return saved as Itinerary;
  }
  async function saveCost(
    source: Itinerary | undefined,
    index: number | undefined,
    target: Itinerary,
    cost: CostItem,
  ) {
    if (source && index !== undefined && source.id !== target.id) {
      await updateItineraryCosts(target, [...(target.cost_items || []), cost]);
      await updateItineraryCosts(
        source,
        (source.cost_items || []).filter((_, costIndex) => costIndex !== index),
      );
    } else {
      const costs = [...(target.cost_items || [])];
      if (index !== undefined) costs[index] = cost;
      else costs.push(cost);
      await updateItineraryCosts(target, costs);
    }
  }
  async function deleteCost(item: Itinerary, index: number) {
    if (isLinkedExpense(item, item.cost_items[index])) {
      throw new Error("ค่าใช้จ่ายนี้ลิงก์กับที่พักหรือเที่ยวบิน กรุณาจัดการจากหน้าต้นทาง");
    }
    await updateItineraryCosts(
      item,
      (item.cost_items || []).filter((_, costIndex) => costIndex !== index),
    );
  }
  async function removeTrip(trip: Trip) {
    await request(`/api/trips/${trip.id}`, { method: "DELETE" });
    forgetTripFromDashboardCache(trip.id);
    setTrips((old) => old.filter((item) => item.id !== trip.id));
    setDashboardFavoriteAccommodations((old) => old.filter((hotel) => hotel.trip_id !== trip.id));
    setTripRevision((value) => value + 1);
    itineraryCache.delete(trip.id);
    if (selected?.id === trip.id) setSelected(null);
    await refreshDashboard({ announce: false, force: true });
    if (page !== "trips") {
      sessionStorage.setItem(NAVIGATION_TOAST_KEY, "ลบทริปสำเร็จแล้ว");
      router.push("/");
    } else {
      flash("ลบทริปสำเร็จแล้ว");
    }
  }
  function confirmLeaveTrip(trip: Trip) {
    setConfirmation({
      title: `ออกจากทริป “${trip.name}”?`,
      description:
        "เมื่อออกแล้ว ทริปนี้จะหายจากรายการของคุณและจะไม่สามารถเปิดหรือแก้ไขได้อีก",
      confirmLabel: "ออกจากทริปนี้",
      busyLabel: "กำลังออกจากทริป…",
      onConfirm: async () => {
        await request(`/api/trips/${trip.id}/collaborators`, {
          method: "DELETE",
        });
        forgetTripFromDashboardCache(trip.id);
        setTrips((old) => old.filter((item) => item.id !== trip.id));
        setDashboardFavoriteAccommodations((old) => old.filter((hotel) => hotel.trip_id !== trip.id));
        itineraryCache.delete(trip.id);
        setTripCards([]);
        if (selected?.id === trip.id) setSelected(null);
        setTripRevision((value) => value + 1);
        await refreshDashboard({ announce: false, force: true });
        if (page === "trips") {
          flash("ออกจากทริปสำเร็จแล้ว");
        } else {
          sessionStorage.setItem(NAVIGATION_TOAST_KEY, "ออกจากทริปสำเร็จแล้ว");
          router.push(returnTo || "/trips");
        }
      },
    });
  }
  async function saveCard(
    card: PaymentCard | undefined,
    nickname: string,
    brand: CardBrand,
    lastFour: string,
  ) {
    if (!card) {
      const saved: PaymentCard = await request("/api/cards", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nickname, brand, lastFour }),
      });
      setCards((old) => [saved, ...old]);
      flash("เพิ่มบัตรแล้ว");
      return;
    }
    const saved: PaymentCard = await request(`/api/cards/${card.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nickname, brand, lastFour }),
    });
    setCards((old) => old.map((item) => (item.id === saved.id ? saved : item)));
    flash("แก้ไขบัตรแล้ว");
  }
  async function removeCard(card: PaymentCard) {
    await request(`/api/cards/${card.id}`, { method: "DELETE" });
    setCards((old) => old.filter((item) => item.id !== card.id));
    flash("ลบบัตรแล้ว");
  }
  async function reorderCards(nextCards: PaymentCard[]) {
    const previous = cards;
    setCards(nextCards);
    try {
      const saved: PaymentCard[] = await request("/api/cards", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderedIds: nextCards.map((card) => card.id) }),
        signal: AbortSignal.timeout(15000),
      });
      setCards(saved);
    } catch (error) {
      setCards(previous);
      throw error;
    }
  }
  async function refreshActiveTrip(id: string) {
    const [freshValue, itineraryResponse] = await Promise.all([
      request(`/api/trips/${id}`, { cache: "no-store" }),
      fetch(`/api/trips/${id}/itineraries`, { cache: "no-store" }),
    ]);
    const fresh = freshValue as Trip;
    const itineraryBody = await itineraryResponse.json();
    if (!itineraryResponse.ok)
      throw new Error(itineraryBody.error || "โหลด Timeline ไม่สำเร็จ");
    const rows: Itinerary[] = Array.isArray(itineraryBody)
      ? itineraryBody
      : [];
    setSelected((current) => (current?.id === id ? fresh : current));
    setTrips((old) => {
      const next = old.map((trip) => (trip.id === id ? fresh : trip));
      tripListCache = (tripListCache || next).map((trip) =>
        trip.id === id ? fresh : trip,
      );
      return next;
    });
    itineraryCache.set(id, rows);
    setItineraries(rows);
  }
  function updateTripReviewSummary(id: string, average: number, count: number) {
    tripReviewSummaryCache.set(id, { average, count });
    const update = (trip: Trip) =>
      trip.id === id
        ? { ...trip, review_average: average, review_count: count }
        : trip;
    if (tripListCache) tripListCache = tripListCache.map(update);
    setSelected((current) => (current ? update(current) : current));
    setTrips((old) => old.map(update));
  }
  const selectTrip = (trip: Trip, origin?: string) =>
    router.push(
      `/trips/${trip.id}${origin ? `?returnTo=${encodeURIComponent(origin)}` : ""}`,
    );
  const logout = async () => {
    await clearPrivateOfflineData();
    clearCurrentAccount();
    await fetch("/api/auth/logout", { method: "POST" });
    tripListCache = null;
    dashboardSnapshotCache = null;
    tripInvitationsCache = null;
    nearbyFlightsCache = null;
    itineraryCache.clear();
    location.href = "/";
  };
  const openCost = (
    item?: Itinerary,
    index?: number,
    defaultDay?: number,
    returnToExpenseList?: () => void,
  ) => setModal({
    type: "cost",
    item,
    costIndex: index,
    defaultDay,
    returnToExpenseList,
  });
  const protect =
    <T extends unknown[]>(action: (...args: T) => void) =>
    (...args: T) => {
      if (demo) {
        requireLogin();
        return;
      }
      action(...args);
    };
  // Directory routes own their request/error UI; unrelated page loading must
  // never prevent their component (and its recovery effect) from mounting.
  const content = (loading && page !== "trips" && page !== "album") || (page === "dashboard" && refreshingDashboard) ? (
    page === "dashboard" ? <HomeLoading /> : page === "trip" || page === "timeline" ? <TimelineSkeleton /> : <FetchSkeleton rows={4} />
  ) : page === "dashboard" ? (
    <Dashboard
      trips={trips}
      favoriteTrips={dashboardFavoriteTrips}
      favoriteAccommodations={dashboardFavoriteAccommodations}
      tripIdeas={dashboardTripIdeas}
      counts={dashboardCounts}
      countryHighlights={dashboardCountryHighlights}
      revision={tripRevision + dashboardRefreshToken}
      selectTrip={selectTrip}
      manageCollaborators={protect((trip) =>
        setModal({ type: "collaborators", trip }),
      )}
      openFlightTrip={(id) => router.push(`/trips/${id}?view=flights`)}
      createTrip={protect(() => setModal({ type: "trip" }))}
      viewAll={(status) =>
        router.push(status === "all" ? "/trips" : `/trips?status=${status}`)
      }
      viewAnalytics={() => router.push("/analytics")}
      viewBadges={() => router.push("/analytics#travel-badges")}
      viewTripIdeas={() => router.push("/trip-ideas")}
      notify={flash}
    />
  ) : page === "analytics" && initialAnalytics && initialBadges ? (
    <TravelAnalyticsDashboard datasets={initialAnalytics} badges={initialBadges} refreshRequestRef={analyticsRefreshRef} notify={flash} createTrip={protect(() => setModal({ type: "trip" }))} />
  ) : page === "album" ? (
    <TripsDirectory
      notify={flash}
      initialFilters={{
        status: "past",
        type: "",
        year: "",
        q: "",
        sort: "latest",
        focus: "",
        loaded: "",
      }}
      initialData={{
        items: initialAlbumTrips || [],
        total: initialAlbumTrips?.length || 0,
        years: [
          ...new Set(
            (initialAlbumTrips || []).map((trip) =>
              Number(trip.start_date.slice(0, 4)),
            ),
          ),
        ].filter(Boolean).sort((a, b) => b - a),
        hasMore: false,
      }}
      revision={tripRevision}
      selectTrip={selectTrip}
      manageCollaborators={protect((trip) =>
        setModal({ type: "collaborators", trip }),
      )}
      createTrip={protect(() => setModal({ type: "trip" }))}
    />
  ) : page === "trips" ? (
    <TripsDirectory
      notify={flash}
      initialFilters={initialTripFilters}
      initialData={initialTripDirectory}
      revision={tripRevision + tripDirectoryRefreshToken}
      selectTrip={selectTrip}
      manageCollaborators={protect((trip) =>
        setModal({ type: "collaborators", trip }),
      )}
      createTrip={protect(() => setModal({ type: "trip" }))}
      onRefreshComplete={finishTripDirectoryRefresh}
    />
  ) : page === "trip" && selected ? (
    <TripHub
      trip={selected}
      toggleFavorite={protect(() => void toggleSelectedFavorite())}
      favoriteBusy={tripFavoriteBusy}
      items={itineraries}
      cards={tripCards}
      day={activeDay}
      setDay={setActiveDay}
      openReviews={() => setModal({ type: "reviews", trip: selected })}
      manageCollaborators={protect(() =>
        setModal({ type: "collaborators", trip: selected }),
      )}
      leaveTrip={protect(() =>
        setModal({ type: "collaborators", trip: selected }),
      )}
      editTrip={protect(() => setModal({ type: "trip", trip: selected }))}
      addPlace={protect((day, defaultTime?: string) => {
        setActiveDay(day);
        setModal({ type: "place", defaultDay: day, defaultTime });
      })}
      editPlace={protect((item) => {
        setActiveDay(item.day_number);
        setModal({ type: "place", item });
      })}
      openCost={protect(openCost)}
      onFlightChanged={async () => {
        const response = await fetch(`/api/trips/${selected.id}/itineraries`, {
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "โหลด Timeline ไม่สำเร็จ");
        const rows: Itinerary[] = Array.isArray(data) ? data : [];
        itineraryCache.set(selected.id, rows);
        setItineraries(rows);
      }}
      notify={flash}
      initialWorkspaceTab={workspaceTab}
      initialView={tripView}
      initialAccommodationId={accommodationId}
      backHref={returnTo || "/"}
    />
  ) : page === "timeline" && selected ? (
    <TimelineScreen
      toggleFavorite={protect(() => void toggleSelectedFavorite())}
      favoriteBusy={tripFavoriteBusy}
      trip={selected}
      items={itineraries}
      cards={tripCards}
      day={activeDay}
      setDay={setActiveDay}
      addPlace={protect((day, defaultTime?: string) => {
        setActiveDay(day);
        setModal({ type: "place", defaultDay: day, defaultTime });
      })}
      editTrip={protect(() => setModal({ type: "trip", trip: selected }))}
      notify={flash}
      onChanged={() => refreshActiveTrip(selected.id)}
      backHref={returnTo || "/"}
    />
  ) : page === "expenses" && selected ? (
    <ExpensesScreen
      trip={selected}
      items={itineraries}
      cards={tripCards}
      openCost={protect(openCost)}
      editTrip={protect(() => setModal({ type: "trip", trip: selected }))}
      backHref={returnTo || "/"}
    />
  ) : page === "settings" ? (
    <SettingsScreen
      dark={dark}
      toggleTheme={toggleTheme}
      lang={lang}
      notify={flash}
      logout={() => setConfirmation({
        title: "ออกจากระบบ?",
        description: "คุณต้องการออกจากระบบใช่ไหม? สามารถเข้าสู่ระบบอีกครั้งเพื่อดูทริปของคุณได้",
        confirmLabel: "ออกจากระบบ",
        busyLabel: "กำลังออกจากระบบ…",
        onConfirm: logout,
      })}
      cards={cards}
      saveCard={saveCard}
      deleteCard={removeCard}
      reorderCards={reorderCards}
      clearAllOfflineDocuments={() =>
        setConfirmation({
          title: "เคลียร์เอกสารออฟไลน์ทั้งหมด?",
          description:
            "เอกสารที่ดาวน์โหลดไว้จากทุกทริปจะถูกลบออกจากอุปกรณ์นี้ แต่ไฟล์ต้นฉบับบนระบบจะไม่ถูกลบ",
          confirmLabel: "เคลียร์ทั้งหมด",
          busyLabel: "กำลังเคลียร์…",
          onConfirm: async () => {
            await clearOfflineDocuments();
            flash("เคลียร์เอกสารออฟไลน์ทั้งหมดแล้ว");
          },
        })
      }
      demo={demo}
      demoAction={requireLogin}
      storageAdmin={storageAdmin}
    />
  ) : (
    <EmptyState
      title="ไม่พบทริปนี้"
      description="ทริปอาจถูกลบหรือไม่ได้อยู่ในบัญชีนี้"
      action="กลับไปเลือกทริป"
      onClick={() => router.push("/")}
    />
  );
  const modalContent = !modal ? null : modal.type === "reviews" ? (
    <ReviewsSheet
      trip={modal.trip}
      close={() => setModal(null)}
      notify={flash}
      loginRequired={requireLogin}
      onSaved={(average, count) =>
        updateTripReviewSummary(modal.trip.id, average, count)
      }
    />
  ) : modal.type === "collaborators" ? (
    <CollaboratorsSheet
      trip={modal.trip}
      close={() => setModal(null)}
      onChanged={() => {
        invalidateClientResourcesContaining(`trip:${modal.trip.id}:`);
        tripReviewSummaryCache.delete(modal.trip.id);
        void Promise.all([
          refreshActiveTrip(modal.trip.id),
          request(`/api/trips/${modal.trip.id}/cards`, { cache: "no-store" }) as Promise<PaymentCard[]>,
        ]).then(([, freshCards]) => {
          setTripCards(freshCards);
          setTripRevision((value) => value + 1);
        });
      }}
      confirmRemove={setConfirmation}
      notify={flash}
      requestLeave={() => {
        setModal(null);
        confirmLeaveTrip(modal.trip);
      }}
    />
  ) : modal.type === "cost" ? (
    selected ? (
      <CostSheet
        modal={modal}
        trip={selected}
        items={itineraries}
        cards={tripCards}
        close={() => {
          const returnToExpenseList = modal.returnToExpenseList;
          setModal(null);
          if (returnToExpenseList) {
            window.requestAnimationFrame(returnToExpenseList);
          }
        }}
        saveCost={saveCost}
        deleteCost={deleteCost}
        canDelete={selected.access_role !== "view"}
        notify={flash}
        onChanged={() => refreshActiveTrip(selected.id)}
      />
    ) : null
  ) : (
    <ModalForm
      modal={modal}
      trip={selected}
      day={activeDay}
      items={itineraries}
      close={(reason) => {
        const returnToIdeas = reason !== "saved" && modal.type === "trip" && !modal.trip && Boolean(modal.preset?.sourceIdeaId);
        const scrollTimelineToTop = reason === "saved" && (page === "trip" || page === "timeline") && !(modal.type === "place" && modal.item);
        setModal(null);
        if (scrollTimelineToTop) scrollPageToTopAfterOverlay();
        if (returnToIdeas) router.push("/trip-ideas");
      }}
      submit={saveModal}
      deleteItem={removeItinerary}
      deleteTrip={removeTrip}
      canDelete={selected?.access_role !== "view"}
      onDocumentsChanged={() => selected ? refreshActiveTrip(selected.id) : Promise.resolve()}
    />
  );
  const label = (value: string) => value;
  const mainNavigationPage = page === "dashboard" || page === "trips" || page === "analytics" || page === "settings";
  const tripNavigationPage =
    Boolean(selected) && ["trip", "timeline", "expenses"].includes(page);
  const refreshingMainPage =
    page === "dashboard"
      ? refreshingDashboard
      : page === "trips"
        ? refreshingTripDirectory
        : false;
  return (
    <LanguageContext.Provider value={lang}>
      <div
        className={`app-shell flow-shell ${page === "dashboard" ? "dashboard-page-shell" : ""} ${mainNavigationPage ? "main-nav-page-shell" : ""} ${page === "trip" || page === "expenses" ? "trip-page-shell" : ""} ${page === "timeline" ? "timeline-page-shell" : ""} ${demo ? "demo-mode" : ""}`}
      >
        {toast && typeof document !== "undefined" && createPortal(
          <div className="toast toast-success" role="status">
            <CheckCircle2 size={17} />
            {toast}
          </div>,
          document.body,
        )}
        <main>
          {!tripNavigationPage && (
            <header className="mobile-head flow-header">
              <>
                <Brand />
                <nav
                  className="mobile-actions"
                  aria-label="เมนูหลัก"
                >
                  {!mainNavigationPage && (
                    <button className="icon-btn" onClick={() => router.push("/")} aria-label="หน้าแรก" title="หน้าแรก">
                      <House size={18} />
                    </button>
                  )}
                  {mainNavigationPage && (
                    <>
                      {page !== "settings" ? <button className="icon-btn home-refresh-btn" type="button" onClick={() => {
                        if (page === "dashboard") void refreshDashboard();
                        else if (page === "trips") {
                          if (refreshingTripDirectory) return;
                          tripDirectoryRefreshRequestedRef.current = true;
                          setRefreshingTripDirectory(true);
                          setTripDirectoryRefreshToken((value) => value + 1);
                        } else if (page === "analytics") {
                          if (refreshingAnalytics || !analyticsRefreshRef.current) return;
                          setRefreshingAnalytics(true);
                          void analyticsRefreshRef.current().finally(() => setRefreshingAnalytics(false));
                        } else router.refresh();
                      }} disabled={refreshingMainPage || refreshingAnalytics} aria-label={label(refreshingMainPage || refreshingAnalytics ? "กำลังอัปเดต…" : "รีเฟรช")} title={label(refreshingMainPage || refreshingAnalytics ? "กำลังอัปเดต…" : "รีเฟรช")}>
                        <RefreshCw className={refreshingMainPage || refreshingAnalytics ? "analytics-refresh-spinning" : ""} size={24} />
                      </button> : null}
                      <InvitationNotifications onChanged={async(result)=>{
                        if(result.invitation_type!=="trip"){
                          router.refresh();
                          flash("ตอบรับคำเชิญแล้ว");
                          return;
                        }
                        tripListCache=null;
                        dashboardSnapshotCache=null;
                        setTripRevision(value=>value+1);
                        const refreshed=await refreshDashboard({announce:false,force:true});
                        if(refreshed) sessionStorage.removeItem("invitation:accepted:trip");
                        router.refresh();
                        flash(refreshed?"เพิ่มทริปจากคำเชิญแล้ว":"รับคำเชิญแล้ว แต่โหลดรายการไม่สำเร็จ กรุณาลองรีเฟรช");
                      }}/>
                    </>
                  )}
                  {!mainNavigationPage && (
                    <button className="icon-btn" onClick={() => router.push("/settings")} aria-label="ตั้งค่า" title="ตั้งค่า">
                      <Settings2 size={18} />
                    </button>
                  )}
                </nav>
              </>
            </header>
          )}
          {demo && (
            <aside className="demo-banner" role="status">
              <div>
                <Sparkles size={16} />
                <span>
                  <strong>{label("กำลังทดลองใช้งาน")}</strong>
                  <small>
                    {label(
                      "ดูข้อมูลได้เต็มที่ · การเพิ่ม แก้ไข และลบ ต้องเข้าสู่ระบบ",
                    )}
                  </small>
                </span>
              </div>
              <button type="button" onClick={requireLogin}>
                {label("เข้าสู่ระบบ")}
                <ArrowRight size={14} />
              </button>
            </aside>
          )}
          <div className="route-content">
            {content}
          </div>
        </main>
        {modalContent}
        {confirmation && (
          <ConfirmDialog
            confirmation={confirmation}
            close={() => setConfirmation(null)}
          />
        )}
      </div>
    </LanguageContext.Provider>
  );
}
