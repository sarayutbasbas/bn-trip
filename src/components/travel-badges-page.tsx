"use client";

import { SearchField } from "./ui/search-field";
import "./travel-badges-page.css";
import { BackButton } from "@/src/components/ui/buttons";
import { useOfflineFilterReset, OnlineButton } from "@/src/components/online-controls";
import Image from "next/image";
import Link from "next/link";
import { badgeMatchesCategory, badgesHrefForScope, canRemoveManualBadgeVisit, latestTripBadges } from "@/src/lib/travel-badges";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Toast } from "./ui/toast";
import { AttachmentPreviewOverlay } from "./attachment-preview-overlay";
import { ArrowRight, Download, CheckCircle2, Search, Globe2, Grid2X2, LockKeyhole, Plus, Map as MapIcon, Maximize2, Trophy, ZoomIn, ZoomOut } from "lucide-react";
import type {
  TravelBadge,
  TravelBadgeCategory,
  TravelBadgeCollection,
} from "@/src/lib/travel-badges";
import { exportTravelMap } from "@/src/lib/export-travel-map";
import { matchMapBadge } from "@/src/lib/badge-map-match";
type BadgeFilter = "all" | TravelBadgeCategory;

const CATEGORY_META: Record<TravelBadgeCategory, { label: string; eyebrow: string }> = {
  thailand: { label: "ไทย", eyebrow: "77 PROVINCES" },
  japan: { label: "ญี่ปุ่น", eyebrow: "47 PREFECTURES" },
  international: { label: "นานาชาติ", eyebrow: "SUPPORTED COUNTRIES" },
};

type MapGeometry = { type: "Polygon" | "MultiPolygon"; coordinates: unknown };
type MapFeature = { properties: { shapeName?: string; shapeISO?: string }; geometry: MapGeometry };
type MapCollection = { features: MapFeature[] };
type MapViewport = { zoom: number; centerX: number; centerY: number };

const MIN_MAP_ZOOM = 1;
const MAX_MAP_ZOOM = 4;

function geometryRings(geometry: MapGeometry): number[][][][] {
  return geometry.type === "Polygon"
    ? [geometry.coordinates as number[][][]]
    : geometry.coordinates as number[][][][];
}

function normalizedViewport(viewport: MapViewport, width: number, height: number): MapViewport {
  const zoom = Number.isFinite(viewport.zoom)
    ? Math.min(MAX_MAP_ZOOM, Math.max(MIN_MAP_ZOOM, viewport.zoom))
    : MIN_MAP_ZOOM;
  const viewWidth = width / zoom;
  const viewHeight = height / zoom;
  const clampCenter = (center: number, size: number, viewSize: number) => {
    const fallback = size / 2;
    const safeCenter = Number.isFinite(center) ? center : fallback;
    return Math.min(size - viewSize / 2, Math.max(viewSize / 2, safeCenter));
  };
  return {
    zoom,
    centerX: clampCenter(viewport.centerX, width, viewWidth),
    centerY: clampCenter(viewport.centerY, height, viewHeight),
  };
}

function AdministrativeMap({
  category,
  badges,
  selectedId,
  selectBadge,
}: {
  category: BadgeFilter;
  badges: TravelBadge[];
  selectedId?: string;
  selectBadge: (id: string) => void;
}) {
  const [features, setFeatures] = useState<MapFeature[]>([]);
  const isWorld = category === "all" || category === "international";
  const mapWidth = category === "thailand" ? 520 : 900;
  const mapHeight = isWorld ? 450 : category === "thailand" ? 720 : 620;
  const [viewport, setViewport] = useState<MapViewport>({ zoom: MIN_MAP_ZOOM, centerX: mapWidth / 2, centerY: mapHeight / 2 });
  const drag = useRef<{ pointerId: number; pointerX: number; pointerY: number; centerX: number; centerY: number; unitsPerPixel: number; zoom: number } | null>(null);
  const panFrame = useRef<number | null>(null);
  const pendingPan = useRef<MapViewport | null>(null);
  const dragged = useRef(false);
  useEffect(() => () => { if (panFrame.current !== null) cancelAnimationFrame(panFrame.current); }, []);
  useEffect(() => {
    let active = true;
    fetch(isWorld ? "/maps/world-countries.geojson" : `/maps/${category === "thailand" ? "thailand" : "japan"}-adm1.geojson`)
      .then((response) => response.json() as Promise<MapCollection>)
      .then((collection) => { if (active) setFeatures(collection.features); })
      .catch(() => { if (active) setFeatures([]); });
    return () => { active = false; };
  }, [category, isWorld]);

  const projected = useMemo(() => {
    const width = mapWidth;
    const height = mapHeight;
    const coordinates = features.flatMap((feature) => geometryRings(feature.geometry).flat(2));
    if (!coordinates.length) return { width, height, markers: [] as Array<{ badge: TravelBadge; x: number; y: number }>, paths: [] as Array<{ feature: MapFeature; path: string }> };
    let minLng = Infinity; let maxLng = -Infinity;
    let minLat = Infinity; let maxLat = -Infinity;
    for (const point of coordinates) {
      minLng = Math.min(minLng, point[0]); maxLng = Math.max(maxLng, point[0]);
      minLat = Math.min(minLat, point[1]); maxLat = Math.max(maxLat, point[1]);
    }
    const padding = 26;
    const scale = Math.min((width - padding * 2) / (maxLng - minLng), (height - padding * 2) / (maxLat - minLat));
    const contentWidth = (maxLng - minLng) * scale;
    const contentHeight = (maxLat - minLat) * scale;
    const offsetX = (width - contentWidth) / 2;
    const offsetY = (height - contentHeight) / 2;
    const point = ([lng, lat]: number[]) => `${(offsetX + (lng - minLng) * scale).toFixed(1)},${(offsetY + (maxLat - lat) * scale).toFixed(1)}`;
    return {
      width,
      height,
      markers: badges.map(badge => ({ badge, x: offsetX + (badge.longitude - minLng) * scale, y: offsetY + (maxLat - badge.latitude) * scale })),
      paths: features.map((feature) => ({
        feature,
        path: geometryRings(feature.geometry).map((polygon) => polygon.map((ring) => `M${ring.map(point).join("L")}Z`).join(" ")).join(" "),
      })),
    };
  }, [features, mapHeight, mapWidth, badges]);

  const safeViewport = normalizedViewport(viewport, projected.width, projected.height);
  const viewWidth = projected.width / safeViewport.zoom;
  const viewHeight = projected.height / safeViewport.zoom;
  const viewBox = `${safeViewport.centerX - viewWidth / 2} ${safeViewport.centerY - viewHeight / 2} ${viewWidth} ${viewHeight}`;

  function changeZoom(nextZoom: number) {
    drag.current = null;
    pendingPan.current = null;
    if (panFrame.current !== null) cancelAnimationFrame(panFrame.current);
    panFrame.current = null;
    setViewport((current) => normalizedViewport({ ...current, zoom: nextZoom }, projected.width, projected.height));
  }

  const mappedPaths = useMemo(() => {
    return projected.paths.map(item => {
      const badge = matchMapBadge(item.feature.properties.shapeName || "", badges);
      return {...item, badge};
    });
  }, [projected.paths, badges]);

  return (
    <div className={`administrative-map administrative-map-${category}`}>
      <div className="administrative-map-controls" aria-label="เครื่องมือซูมแผนที่">
        <button type="button" onClick={() => changeZoom(safeViewport.zoom + .5)} disabled={safeViewport.zoom >= MAX_MAP_ZOOM} aria-label="ซูมเข้า"><ZoomIn size={16} /></button>
        <button type="button" onClick={() => changeZoom(safeViewport.zoom - .5)} disabled={safeViewport.zoom <= MIN_MAP_ZOOM} aria-label="ซูมออก"><ZoomOut size={16} /></button>
        <button type="button" onClick={() => changeZoom(MIN_MAP_ZOOM)} disabled={safeViewport.zoom === MIN_MAP_ZOOM} aria-label="แสดงแผนที่ทั้งหมด"><Maximize2 size={15} /></button>
      </div>
      {features.length ? (
        <svg
          data-export-viewbox={`0 0 ${mapWidth} ${mapHeight}`}
          viewBox={viewBox}
          className={safeViewport.zoom > MIN_MAP_ZOOM ? "is-zoomed" : ""}
          role="img"
          aria-label={isWorld ? "แผนที่จุดหมายทั่วโลก" : category === "thailand" ? "แผนที่จังหวัดประเทศไทย" : "แผนที่จังหวัดประเทศญี่ปุ่น"}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0 || drag.current) return;
            dragged.current = false;
            if (safeViewport.zoom <= MIN_MAP_ZOOM) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            // Keep the click targeted at the tapped province while capturing pans.
            (event.target as Element).setPointerCapture(event.pointerId);
            drag.current = { pointerId: event.pointerId, pointerX: event.clientX, pointerY: event.clientY, centerX: safeViewport.centerX, centerY: safeViewport.centerY, zoom: safeViewport.zoom, unitsPerPixel: Math.max(viewWidth / rect.width, viewHeight / rect.height) };
            dragged.current = false;
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            if (!start || start.pointerId !== event.pointerId) return;
            const deltaX = (event.clientX - start.pointerX) * start.unitsPerPixel;
            const deltaY = (event.clientY - start.pointerY) * start.unitsPerPixel;
            if (Math.hypot(event.clientX - start.pointerX, event.clientY - start.pointerY) > 5) dragged.current = true;
            if (!dragged.current) return;
            pendingPan.current = normalizedViewport({zoom: start.zoom, centerX: start.centerX - deltaX, centerY: start.centerY - deltaY}, projected.width, projected.height);
            if (panFrame.current === null) panFrame.current = requestAnimationFrame(() => {
              panFrame.current = null;
              const next = pendingPan.current;
              pendingPan.current = null;
              if (next) setViewport(next);
            });
          }}
          onPointerUp={event => { if (drag.current?.pointerId === event.pointerId) drag.current = null; }}
          onPointerCancel={event => { if (drag.current?.pointerId === event.pointerId) { drag.current = null; dragged.current = true; } }}
          onLostPointerCapture={event => { if (drag.current?.pointerId === event.pointerId) drag.current = null; }}
        >
          {mappedPaths.map(({ feature, path, badge }) => {
            return (
              <path
                key={`${feature.properties.shapeISO || ""}:${feature.properties.shapeName}`}
                d={path}
                data-map-region={feature.properties.shapeName}
                data-map-badge={badge?.id}
                className={`${badge?.unlocked ? "is-visited" : ""} ${badge?.id === selectedId ? "is-selected" : ""}`}
                onClick={(event) => {
                  if (badge && !dragged.current) selectBadge(badge.id);
                  if (event.detail > 0) event.currentTarget.blur();
                }}
                tabIndex={badge ? 0 : undefined}
                role={badge ? "button" : undefined}
                aria-label={badge ? `${badge.nameTh} · ${badge.unlocked ? "ไปมาแล้ว" : "ยังไม่ได้ไป"}` : feature.properties.shapeName}
                onKeyDown={(event) => { if (badge && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); selectBadge(badge.id); } }}
              />
            );
          })}
          {isWorld ? projected.markers.map(({ badge, x, y }) => <circle key={badge.id}
            cx={x} cy={y} r={(badge.id === selectedId ? 7 : 5) / safeViewport.zoom}
            className={`badge-world-point ${badge.unlocked ? "is-visited" : ""}`}
            role="button" tabIndex={0} aria-label={`${badge.nameTh} · ${badge.visits.length} ทริป`}
            onClick={() => { if (!dragged.current) selectBadge(badge.id); }}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectBadge(badge.id); } }}
          ><title>{badge.nameTh}</title></circle>) : null}
        </svg>
      ) : <div className="administrative-map-loading">กำลังโหลดแผนที่…</div>}
      <small>Boundary data: Natural Earth (public domain) · OpenStreetMap contributors · geoBoundaries</small>
    </div>
  );
}

function BadgeArtwork({
  badge,
  size = 104,
  width = size,
}: {
  badge: TravelBadge;
  size?: number;
  width?: number;
}) {
  return (
    <span
      className="travel-badge-artwork"
      style={{ width, height: size }}
      role="img"
      aria-label={`เข็มกลัด ${badge.nameTh}${badge.unlocked ? " ปลดล็อกแล้ว" : " ยังไม่ปลดล็อก"}`}
    >
      <Image className="travel-badge-image" src={badge.image} alt="" fill sizes={`${size}px`} />
      <span className="travel-badge-lock"><LockKeyhole size={Math.max(17, Math.round(size * .22))} /></span>
    </span>
  );
}

function BadgePreviewDialog({ badge, close, removeManualVisit }: { badge: TravelBadge; close: () => void; removeManualVisit: () => Promise<void> }) {
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const removalLock = useRef(false);
  function requestClose() {
    if (!removalLock.current) close();
  }
  async function removeVisit() {
    if (removalLock.current || !canRemoveManualBadgeVisit(badge)) return;
    removalLock.current = true;
    setRemoving(true);
    setError("");
    try {
      await removeManualVisit();
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ยกเลิกไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      removalLock.current = false;
      setRemoving(false);
    }
  }
  return <AttachmentPreviewOverlay
    preview={{url:badge.image,title:badge.nameTh,mimeType:"image/png"}}
    onClose={requestClose} closeLabel="ปิดรูปเข็มกลัด" busy={removing}
    footer={<div className="badge-preview-copy">
      <p>{badge.nameEn}</p>
          {canRemoveManualBadgeVisit(badge) ? <div className="badge-manual-removal">
            {confirmRemoval ? <>
              <p>ยกเลิกสถานะเคยไปแล้วที่กดรับเองใช่ไหม?</p>
              <div>
                <button type="button" disabled={removing} onClick={() => { setConfirmRemoval(false); setError(""); }}>เก็บไว้</button>
                <OnlineButton type="button" disabled={removing} onClick={removeVisit}>{removing ? "กำลังยกเลิก…" : "ยืนยันยกเลิก"}</OnlineButton>
              </div>
            </> : <OnlineButton type="button" onClick={() => setConfirmRemoval(true)}>ยกเลิกเคยไปแล้ว</OnlineButton>}
            {error ? <p role="alert">{error}</p> : null}
          </div> : null}
    </div>}
  />;
}

type VisitProps = {
  badge: TravelBadge;
  saving: boolean;
  onVisit: (badge: TravelBadge) => void;
  previewBadge: (badge: TravelBadge) => void;
};

function VisitAction({badge, saving, onVisit, previewBadge}: VisitProps) {
  if (saving) return <button type="button" className="visit-action" disabled>กำลังบันทึก…</button>;
  if (badge.unlocked) return <button type="button" className="visit-action is-earned"
    aria-label={`ดูเข็มกลัด ${badge.nameTh}`} onClick={() => previewBadge(badge)}>
    <CheckCircle2 size={14}/>{badge.visits.length ? `${badge.visits.length} ทริป` : "ไปมาแล้ว"}
  </button>;
  return <OnlineButton type="button" className="visit-action"
    aria-label={`เคยไปแล้ว ${badge.nameTh}`} onClick={() => onVisit(badge)}>
    <Plus size={14}/>เคยไปแล้ว
  </OnlineButton>;
}

const BadgeGridCard = memo(function BadgeGridCard({
  selected, selectBadge, ...props
}: VisitProps & { selected: boolean; selectBadge: (id:string)=>void }) {
  const {badge, previewBadge, saving} = props;
  return <article tabIndex={-1} data-travel-badge-card={badge.id} className={`travel-badge-card ${badge.unlocked ? "is-unlocked" : "is-locked"} ${selected ? "is-selected" : ""}`}>
    <button type="button" className="travel-badge-card-main" aria-pressed={selected}
      aria-label={`${badge.unlocked ? "ดูรูปเข็มกลัด" : "เลือก"} ${badge.nameTh}`}
      onClick={() => { selectBadge(badge.id); if (badge.unlocked && !saving) previewBadge(badge); }}>
      <BadgeArtwork badge={badge} size={102} width={96}/>
      <strong>{badge.nameTh}</strong>
      <small>{badge.nameEn}</small>
    </button>
    <VisitAction {...props}/>
  </article>;
});

function focusBadgeCard(id: string, smooth = true) {
  const card = document.querySelector<HTMLElement>(`[data-travel-badge-card="${CSS.escape(id)}"]`);
  if (!card) return;
  const sticky = document.querySelector<HTMLElement>(".badges-sticky-filter");
  const stickyTop = sticky ? parseFloat(getComputedStyle(sticky).top) || 0 : 0;
  card.style.scrollMarginTop = `${(sticky?.getBoundingClientRect().height || 0) + stickyTop + 12}px`;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.focus({preventScroll: true});
  card.scrollIntoView({block: "start", behavior: smooth && !reducedMotion ? "smooth" : "instant"});
  if (!reducedMotion) {
    card.getAnimations().forEach(animation => animation.cancel());
    card.animate([{boxShadow:"0 0 0 2px rgba(255,107,0,.7)"},{boxShadow:"0 0 0 6px rgba(255,107,0,.15)"},{boxShadow:"0 0 0 2px rgba(255,107,0,.7)"}], {duration:900,iterations:2});
  }
}

export function TravelBadgesPage({
  collection,
  embedded = false,
  highlightScope = "all",
  initialCategory = "all",
  initialFocus,
  progressCard,
}: {
  collection: TravelBadgeCollection;
  embedded?: boolean;
  progressCard?: ReactNode;
  highlightScope?: "all" | "domestic" | "international";
  initialCategory?: BadgeFilter;
  initialFocus?: string;
}) {
  const [category, setCategory] = useState<BadgeFilter>(initialCategory);
  useOfflineFilterReset(() => {
    setCategory("all");
  });
  const badgesHref = badgesHrefForScope(highlightScope);
  const [selectedId, setSelectedId] = useState<string | null>(initialFocus || null);
  const [badges, setBadges] = useState(collection.badges);
  const [sourceCollection, setSourceCollection] = useState(collection);
  if (sourceCollection !== collection) {
    setSourceCollection(collection);
    setBadges(collection.badges);
  }
  const filterAnchor = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  const savingIds = useRef(new Set<string>());
  const [feedback, setFeedback] = useState<{message:string; error?:boolean} | null>(null);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 2800);
    return () => clearTimeout(timer);
  }, [feedback]);
  const [previewBadge, setPreviewBadge] = useState<TravelBadge | null>(null);
  const mapSection = useRef<HTMLElement>(null);
  const [savingMap, setSavingMap] = useState(false);
  const [mapMessage, setMapMessage] = useState("");
  const [mapFile, setMapFile] = useState<{ key: string; file: File } | null>(null);
  const visibleBadges = useMemo(() => badges
    .filter((badge) => badgeMatchesCategory(badge, category))
    .sort((a, b) => a.nameTh.localeCompare(b.nameTh, "th") || a.id.localeCompare(b.id)), [badges, category]);
  const totals = useMemo(() => Object.fromEntries((Object.keys(CATEGORY_META) as TravelBadgeCategory[]).map((key) => {
    const items = badges.filter((badge) => badge.category === key);
    return [key, { unlocked: items.filter((badge) => badge.unlocked).length, total: items.length }];
  })) as TravelBadgeCollection["totals"], [badges]);
  const selected = badges.find((badge) => badge.id === selectedId && badgeMatchesCategory(badge, category));
  const term = query.trim().toLowerCase();
  const results = term ? visibleBadges.filter(b => (b.nameTh+" "+b.nameEn).toLowerCase().includes(term)) : visibleBadges;
  const allUnlocked = Object.values(totals).reduce((sum, item) => sum + item.unlocked, 0);
  const allBadges = badges.length;
  const filterTotals = {...totals, international: {
    unlocked: totals.international.unlocked + totals.japan.unlocked,
    total: totals.international.total + totals.japan.total,
  }};
  const recentBadges = embedded ? latestTripBadges(badges, highlightScope) : [];
  useEffect(() => {
    if (embedded || !initialFocus) return;
    let cancelled = false;
    let frame = 0;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { if (!cancelled) focusBadgeCard(initialFocus, false); }); });
    });
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [embedded, initialFocus]);

  const mutateManualVisit = useCallback(async (previous: TravelBadge, visitedOn?: string) => {
    const badgeId = previous.id;
    if (!visitedOn && (!previous || !canRemoveManualBadgeVisit(previous))) {
      throw new Error("ยกเลิกได้เฉพาะเข็มกลัดที่กดรับเองและไม่ได้เชื่อมกับทริป");
    }
    if (visitedOn) {
      setBadges((current) => current.map((badge) => badge.id === badgeId
        ? { ...badge, manualVisitDate: visitedOn, unlocked: true }
        : badge));
    }
    try {
      const response = await fetch(`/api/badges/${encodeURIComponent(badgeId)}`, {
        method: visitedOn ? "POST" : "DELETE",
        headers: visitedOn ? { "Content-Type": "application/json" } : undefined,
        body: visitedOn ? JSON.stringify({ visitedOn }) : undefined,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "บันทึกไม่สำเร็จ");
      if (!visitedOn) {
        setBadges((current) => current.map((badge) => badge.id === badgeId
          ? { ...badge, manualVisitDate: null, unlocked: badge.visits.length > 0 }
          : badge));
      }
    } catch (error) {
      if (previous) setBadges((current) => current.map((badge) => badge.id === badgeId ? previous : badge));
      throw error;
    }
  }, []);

  const markVisited = useCallback(async (badge: TravelBadge) => {
    if (badge.unlocked || savingIds.current.has(badge.id)) return;
    savingIds.current.add(badge.id);
    setPending(new Set(savingIds.current));
    setSelectedId(badge.id);
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
    try {
      await mutateManualVisit(badge, today);
      setFeedback({message:"บันทึกแล้ว · " + badge.nameTh});
    } catch (error) {
      setFeedback({message:error instanceof Error ? error.message : "บันทึกไม่สำเร็จ", error:true});
    } finally {
      savingIds.current.delete(badge.id);
      setPending(new Set(savingIds.current));
    }
  }, [mutateManualVisit]);

  function revealResults() {
    const anchor = filterAnchor.current;
    if (anchor && anchor.getBoundingClientRect().top < 0) {
      anchor.scrollIntoView({block:"start", behavior:"instant"});
    }
  }

  function changeCategory(next: BadgeFilter) {
    revealResults();
    setCategory(next);
    setSelectedId(null);
    setQuery("");
    setMapMessage("");
  }

  const mapCategory = category;
  const mapBadges = visibleBadges;
  const mapTitle = category === "japan" ? "แผนที่ญี่ปุ่น" : category === "thailand" ? "แผนที่ประเทศไทย" : "แผนที่จุดหมายทั่วโลก";
  const mapSummary = category === "all"
    ? [`ไปมาแล้ว ${allUnlocked} จาก ${allBadges} จุดหมาย`, `ไทย ${totals.thailand.unlocked}/${totals.thailand.total} จังหวัด · ญี่ปุ่น ${totals.japan.unlocked}/${totals.japan.total} จังหวัด`, `นานาชาติ ${totals.international.unlocked}/${totals.international.total} ประเทศ`]
    : [`ไปมาแล้ว ${totals[category].unlocked} จาก ${totals[category].total} ${category === "international" ? "ประเทศ" : "จังหวัด"}`];
  const showMap = !term && (category === "thailand" || category === "japan");
  const exportKey = JSON.stringify([category, mapTitle, mapSummary, visibleBadges.filter(badge => badge.unlocked).map(badge => badge.id)]);
  useEffect(() => {
    if (embedded || !showMap || !mapSection.current) return;
    let cancelled = false;
    let started = false;
    const [, title, summary] = JSON.parse(exportKey) as [string, string, string[], string[]];
    const prepare = () => {
      const svg = mapSection.current?.querySelector<SVGSVGElement>(".administrative-map > svg");
      if (!svg?.querySelector("path") || started) return;
      started = true;
      void exportTravelMap(svg, title, summary).then(file => {
        if (!cancelled) setMapFile({ key: exportKey, file });
      }).catch(() => {
        if (!cancelled) setMapMessage("เตรียมรูปไม่สำเร็จ กรุณาเลือกหมวดแผนที่อีกครั้ง");
      });
    };
    const observer = new MutationObserver(prepare);
    observer.observe(mapSection.current, { childList: true, subtree: true });
    const timer = setTimeout(prepare, 350);
    return () => { cancelled = true; clearTimeout(timer); observer.disconnect(); };
  }, [embedded, exportKey, showMap]);

  async function saveMap() {
    if (savingMap || mapFile?.key !== exportKey) return;
    setSavingMap(true);
    setMapMessage("");
    try {
      const files = [mapFile.file];
      if (navigator.canShare?.({ files })) {
        // File is prepared before tapping: Safari requires a live user gesture.
        await navigator.share({ files });
      } else {
        const url = URL.createObjectURL(mapFile.file);
        const link = document.createElement("a");
        link.href = url;
        link.download = mapFile.file.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        setMapMessage("ส่งรูปแผนที่ไปยังรายการดาวน์โหลดแล้ว");
      }
    }
    catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) setMapMessage(error instanceof Error ? error.message : "บันทึกรูปไม่สำเร็จ กรุณาลองอีกครั้ง"); }
    finally { setSavingMap(false); }
  }
  const filters: Array<{ key: BadgeFilter; label: string; Icon: typeof Trophy }> = [
    { key: "all", label: "ทั้งหมด", Icon: Grid2X2 },
    { key: "thailand", label: "ไทย", Icon: MapIcon },
    { key: "japan", label: "ญี่ปุ่น", Icon: Trophy },
    { key: "international", label: "นานาชาติ", Icon: Globe2 },
  ];
  const ContentRoot = embedded ? "section" : "main";

  return (
    <div className={embedded ? "badges-stats-embedded" : "app-shell flow-shell badges-page-shell badges-detail-page"}>
      <ContentRoot id={embedded ? "travel-badges" : undefined} className={embedded ? "analytics-badge-content" : undefined}>
        <div className="badges-screen badges-screen-redesign">
          <section className="badges-intro">
            {embedded ? <span className="badges-intro-icon"><Trophy size={20} /></span> : <BackButton href="/analytics#travel-badges" className="badges-back" aria-label="กลับหน้าสถิติ" />}
            <div>
              {embedded ? <h2>เข็มกลัดการเดินทาง</h2> : <h1>เข็มกลัดการเดินทาง</h1>}
              <p>เก็บทุกการเดินทาง ให้กลายเป็นความทรงจำ</p>
            </div>
            {embedded ? <Link className="badges-see-all" href={badgesHref}>ดูทั้งหมด <ArrowRight size={15} /></Link> : null}
          </section>

          {!embedded ? <>
          <div ref={filterAnchor} className="badge-results-anchor" aria-hidden="true" />
          <div className="badges-sticky-filter">
          <section className="badge-progress-grid" aria-label="ความคืบหน้าการสะสม">
            {filters.map(({ key, label, Icon }) => {
              const total = key === "all" ? { unlocked: allUnlocked, total: allBadges } : filterTotals[key];
              return (
                <OnlineButton type="button" key={key} className={category === key ? "is-active" : ""} onClick={() => changeCategory(key)} aria-pressed={category === key}>
                  <span className={`badge-stat-icon is-${key}`}><Icon size={18} /></span>
                  <span>{label}<small>{total.unlocked} / {total.total}</small></span>
                </OnlineButton>
              );
            })}
          </section>

            <SearchField className="badge-search" value={query} placeholder="ค้นหาจังหวัดหรือประเทศ" clearLabel="ล้างการค้นหา" onChange={value=>{revealResults();setQuery(value)}} />
          </div>
          {showMap ? <section ref={mapSection} className="badge-map-section badge-map-compact badge-map-expanded badge-region-map">
            <div className="badge-map-copy">
              <h2>{mapTitle}</h2>
              <div className="badge-map-counts">{mapSummary.map(line => <strong key={line}>{line}</strong>)}</div>
            </div>
            <progress className="ux-meter" aria-label="พื้นที่ที่เคยไป" value={mapBadges.filter(b=>b.unlocked).length} max={mapBadges.length||1}/>
            <select className="ux-area" aria-label="เลือกพื้นที่บนแผนที่" value={selected?.id||""} onChange={e=>setSelectedId(e.target.value||null)}>
              <option value="">เลือกพื้นที่บนแผนที่</option>
              {mapBadges.map(b=><option key={b.id} value={b.id}>{b.unlocked?"✓ ":""}{b.nameTh}</option>)}
            </select>
            <AdministrativeMap key={mapCategory} category={mapCategory} badges={mapBadges} selectedId={selected?.id} selectBadge={setSelectedId} />
            <div className="badge-map-footer">
              <div className="administrative-map-legend"><span className="is-visited" /> ไปมาแล้ว <span /> ยังไม่ได้ไป</div>
              <button type="button" className="badge-map-save" aria-label="บันทึกรูปแผนที่" title="บันทึกรูปแผนที่" disabled={savingMap || mapFile?.key !== exportKey} onClick={saveMap}><Download size={20} /></button>
            </div>
            <div className="region-selection" aria-live="polite">
              {selected ? <><strong>{selected.nameTh}</strong><VisitAction badge={selected} saving={pending.has(selected.id)} onVisit={markVisited} previewBadge={setPreviewBadge}/></> : <span>แตะจังหวัดบนแผนที่เพื่อบันทึกว่าเคยไป</span>}
            </div>
            {mapMessage ? <p className="badge-map-feedback" role="status">{mapMessage}</p> : null}
          </section> : null}
          </> : null}

          {embedded ? progressCard : null}
          {embedded && recentBadges.length ? <div className="badge-destination-highlight badge-recent-highlight">
            <Link href={badgesHref} className="badge-recent-copy" aria-label="ดูเข็มกลัดล่าสุดทั้งหมด">
              <strong>ล่าสุด</strong>
            </Link>
            <div className="badge-recent-list">
              {recentBadges.map(({ badge, source, earnedOn }) => <Link scroll={false} href={badgesHrefForScope(highlightScope, badge.id)} className="badge-recent-item" key={badge.id} title={`${badge.nameTh} · ${source} · ${earnedOn}`} aria-label={`ดูเข็มกลัด ${badge.nameTh}`}>
                <BadgeArtwork badge={badge} size={72} width={72} />
                <strong>{badge.nameTh}</strong>
                <small>{source}</small>
              </Link>)}
            </div>
          </div> : null}

          {embedded && !recentBadges.length ? <p className="badge-summary-empty">ยังไม่มีเข็มกลัดจากทริปที่เดินทางในหมวดนี้</p> : null}
          {!embedded ? <section className="badge-cabinet-section">
            <div className="badges-section-head badge-collection-heading">
              <div><h2>{category === "all" ? "คอลเลกชันของคุณ" : `เข็มกลัด · ${CATEGORY_META[category].label}`}</h2></div>
              <strong>{category === "all" ? allUnlocked : filterTotals[category].unlocked}/{category === "all" ? allBadges : filterTotals[category].total}</strong>
            </div>

            {!results.length && <p className="badge-summary-empty">ไม่พบจุดหมายที่ค้นหา</p>}
            <div className="badge-collection-grid">
              {results.map(badge => <BadgeGridCard key={badge.id} badge={badge}
                selected={selected?.id === badge.id} selectBadge={setSelectedId}
                previewBadge={setPreviewBadge} saving={pending.has(badge.id)} onVisit={markVisited}/>)}
            </div>
          </section> : null}
        </div>
      </ContentRoot>
      <Toast error={feedback?.error}>{feedback?.message}</Toast>
      {previewBadge ? <BadgePreviewDialog key={previewBadge.id} badge={previewBadge} close={() => setPreviewBadge(null)} removeManualVisit={() => mutateManualVisit(previewBadge)} /> : null}
    </div>
  );
}
