"use client";
import "./trip-analytics.css";
import type {
  TravelAnalyticsPayload,
  TravelAnalyticsCollection,
  TravelAnalyticsScope,
} from "@/src/lib/trip-loaders";
import {
  useId,
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  type CSSProperties,
  useContext,
  useCallback,
} from "react";
import { CloseButton } from "@/src/components/ui/buttons";
import {
  CalendarDays,
  MapPin,
  Luggage,
  WalletCards,
  Clock,
  ChartNoAxesColumnIncreasing,
  Plane,
  Navigation,
  Globe2,
  ArrowUp,
  Moon,
} from "lucide-react";
import {
  type TravelBadgeCollection,
  badgesHrefForScope,
} from "@/src/lib/travel-badges";
import { useRouter } from "next/navigation";
import { useOfflineFilterReset } from "@/src/components/online-controls";
import {
  type TripFilterOption,
  TripSegmentedFilter,
} from "@/src/components/trip-segmented-filter";
import { PageIntro } from "@/src/components/page-intro";
import { NavIcon } from "@/src/components/nav-icon";
import { countryByCode } from "@/src/lib/countries";
import {
  useT,
  LanguageContext,
  bahtFormat,
  TravelBadgesPage,
  TravelBadgeProgressCard,
  EmptyState,
  CountryFlagImage,
} from "./bn-trip-app";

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
      // The painted bar stays narrow inside its full touch target.
      const target = parseFloat(getComputedStyle(chart).getPropertyValue("--control-size")) || 44;
      const slots = Math.max(1, Math.floor((width - target * 0.3) / (target + 8)));
      const gap = (width - (slots + 0.3) * target) / slots;
      setBarLayout((previous) =>
        previous.slots === slots && previous.gap === gap
          ? previous
          : { slots, gap },
      );
    });
    observer.observe(chart);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const closePopover = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.closest(".analytics-year-popover")
      )
        return;
      chartRef.current
        ?.querySelectorAll<HTMLElement>(".analytics-year-popover:popover-open")
        .forEach((popover) => popover.hidePopover());
    };
    window.addEventListener("scroll", closePopover, {
      passive: true,
      capture: true,
    });
    window.addEventListener("resize", closePopover);
    return () => {
      window.removeEventListener("scroll", closePopover, true);
      window.removeEventListener("resize", closePopover);
    };
  }, []);
  const chronological = [...years].sort((a, b) => a.year - b.year);
  const yearDataKey = chronological
    .map((point) => `${point.year}:${point.trips}:${point.destinations}`)
    .join("|");
  useLayoutEffect(() => {
    const bars = chartRef.current?.querySelector<HTMLDivElement>(
      ".analytics-year-bars",
    );
    if (bars) bars.scrollLeft = bars.scrollWidth - bars.clientWidth;
  }, [yearDataKey, barLayout.gap, barLayout.slots]);
  const maxTrips = Math.max(1, ...chronological.map((item) => item.trips));
  return (
    <div ref={chartRef} className="analytics-year-chart">
      <div
        className={`analytics-year-bars${chronological.length > barLayout.slots ? " has-scroll-peek" : ""}`}
        style={{ "--year-bar-gap": `${barLayout.gap}px` } as CSSProperties}
        tabIndex={chronological.length > barLayout.slots ? 0 : undefined}
        aria-label={t("การเดินทางในแต่ละปี")}
      >
        {chronological.map((point) => (
          <div className="analytics-year-column" key={point.year}>
            <button
              type="button"
              className="analytics-year-bar"
              popoverTarget={`${chartId}-${point.year}`}
              aria-label={`${point.year}: ${point.trips} ${tripLabel}, ${point.destinations} ${t("จุดหมาย")}`}
              onClick={(event) => {
                event.preventDefault();
                const popover = document.getElementById(
                  `${chartId}-${point.year}`,
                );
                if (!popover) return;
                if (popover.matches(":popover-open")) {
                  popover.hidePopover();
                  return;
                }
                popover.showPopover();
                const anchor = (
                  event.currentTarget.querySelector(
                    ".analytics-year-bar-fill",
                  ) || event.currentTarget
                ).getBoundingClientRect();
                const box = popover.getBoundingClientRect();
                const left = Math.max(
                  12,
                  Math.min(
                    window.innerWidth - box.width - 12,
                    anchor.left + anchor.width / 2 - box.width / 2,
                  ),
                );
                const above = anchor.top - box.height - 10;
                const top = Math.max(
                  12,
                  Math.min(
                    window.innerHeight - box.height - 12,
                    above >= 12 ? above : anchor.bottom + 10,
                  ),
                );
                popover.style.left = `${left}px`;
                popover.style.top = `${top}px`;
                popover.dataset.side = above >= 12 ? "above" : "below";
                popover.style.setProperty(
                  "--popover-arrow-x",
                  `${Math.max(18, Math.min(box.width - 18, anchor.left + anchor.width / 2 - left))}px`,
                );
              }}
            >
              <span
                className="analytics-year-bar-fill"
                style={{
                  height: `${Math.max(4, (point.trips / maxTrips) * 100)}%`,
                }}
              >
                <b>{point.trips}</b>
              </span>
              <strong>{point.year}</strong>
            </button>
            <div
              id={`${chartId}-${point.year}`}
              popover="auto"
              className="analytics-year-popover"
            >
              <CloseButton
                type="button"
                popoverTarget={`${chartId}-${point.year}`}
                popoverTargetAction="hide"
                aria-label={t("ปิด")}
              />
              <div className="analytics-year-popover-content">
                <h3>
                  <CalendarDays size={18} />
                  {point.year}
                </h3>
                <p className="is-mint">
                  <i>
                    <MapPin size={17} />
                  </i>
                  <span>{t("จุดหมายที่ไป")}</span>
                  <b>
                    {point.destinations} {t("ที่")}
                  </b>
                </p>
                <p className="is-blue">
                  <i>
                    <Luggage size={17} />
                  </i>
                  <span>{t("การเดินทาง")}</span>
                  <b>
                    {point.trips} {tripLabel}
                  </b>
                </p>
                <p className="is-orange">
                  <i>
                    <WalletCards size={17} />
                  </i>
                  <span>{t("ค่าใช้จ่ายรวม")}</span>
                  <b>{money(point.totalExpense)}</b>
                </p>
                <small>{t("นับจุดหมายไม่ซ้ำภายในปี จากเมืองหรือจังหวัดของทริป")}</small>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TravelAnalyticsDashboard({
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
  const [expanded, setExpanded] = useState(false);
  useOfflineFilterReset(() => { setScope("all"); setExpanded(false); });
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
      notify(
        t(error instanceof Error ? error.message : "รีเฟรชไม่สำเร็จ กรุณาลองอีกครั้ง"),
      );
    } finally {
      setRefreshing(false);
    }
  }, [notify, refreshing, t]);
  useEffect(() => {
    refreshRequestRef.current = refreshAnalytics;
    return () => {
      if (refreshRequestRef.current === refreshAnalytics)
        refreshRequestRef.current = null;
    };
  }, [refreshAnalytics, refreshRequestRef]);
  const money = (value: number) => `฿${bahtFormat(value)}`;
  const rankedCountries = data.countries.filter(
    (item) => scope === "all" || item.countryCode !== "TH",
  );
  const maxCountryTrips = Math.max(
    1,
    ...rankedCountries.map((item) => item.trips),
  );
  const maxDestinationTrips = Math.max(
    1,
    ...data.destinations.map((item) => item.trips),
  );
  const flightInsights = data.flights;
  const ranking =
    scope === "domestic" ? data.destinations : rankedCountries;
  const topAirline = flightInsights.airlines[0];
  const topPeriod = flightInsights.periods
    .filter((period) => period.flights > 0)
    .sort((a, b) => b.flights - a.flights)[0];
  const topRoute = flightInsights.routes[0];
  const topMonth = [...flightInsights.months].sort(
    (a, b) => b.flights - a.flights || a.month - b.month,
  )[0];
  const topCabin = [...flightInsights.cabins].sort(
    (a, b) => b.flights - a.flights,
  )[0];
  const peakYear = [...data.years].sort(
    (a, b) => b.trips - a.trips || b.year - a.year,
  )[0];
  const firstTravelYear = [...data.years].sort((a, b) => a.year - b.year)[0];
  const favoriteDestination = [...data.destinations].sort(
    (a, b) => b.trips - a.trips || a.nameTh.localeCompare(b.nameTh, "th"),
  )[0];
  const monthLabel = topMonth
    ? new Intl.DateTimeFormat(lang === "EN" ? "en" : "th", {
        month: "long",
      }).format(new Date(2020, topMonth.month - 1, 1))
    : t("ยังไม่มีข้อมูล");
  const moreInsights = [
    {
      label: "เดือนที่บินบ่อย",
      value: monthLabel,
      detail: topMonth ? `${topMonth.flights} ${t("เที่ยว")}` : "—",
      Icon: CalendarDays,
      tone: "orange",
    },
    {
      label: "ชั้นโดยสารที่ใช้บ่อย",
      value: topCabin?.name || t("ยังไม่มีข้อมูล"),
      detail: topCabin ? `${topCabin.flights} ${t("เที่ยว")}` : "—",
      Icon: Luggage,
      tone: "blue",
    },
    {
      label: "เวลาบินเฉลี่ย",
      value:
        flightInsights.totals.averageDurationHours > 0
          ? `${flightInsights.totals.averageDurationHours.toFixed(1)} ${lang === "EN" ? "hrs" : "ชม."}`
          : "—",
      detail: lang === "EN" ? "Per flight segment" : "ต่อช่วงบินที่มีข้อมูล",
      Icon: Clock,
      tone: "mint",
    },
    {
      label: "ปีที่เที่ยวมากที่สุด",
      value: peakYear ? String(peakYear.year) : "—",
      detail: peakYear ? `${peakYear.trips} ${t("ทริป")}` : "—",
      Icon: CalendarDays,
      tone: "orange",
    },
    {
      label: "ทริปเฉลี่ยต่อปี",
      value: data.years.length
        ? (data.totals.trips / data.years.length).toFixed(1)
        : "—",
      detail: lang === "EN" ? "Across active travel years" : "เฉพาะปีที่มีทริป",
      Icon: ChartNoAxesColumnIncreasing,
      tone: "blue",
    },
    {
      label: "ช็อปปิ้งเฉลี่ยต่อทริป",
      value: money(data.totals.averageShoppingExpense),
      detail: lang === "EN" ? "Your share" : "เฉพาะส่วนของเรา",
      Icon: WalletCards,
      tone: "mint",
    },
    {
      label: "ค่าเที่ยวเฉลี่ยต่อทริป",
      value: money(data.totals.averageTravelExpense),
      detail:
        lang === "EN"
          ? "Your share, excluding shopping"
          : "ส่วนของเรา ไม่รวมช็อปปิ้ง",
      Icon: MapPin,
      tone: "orange",
    },
    {
      label: "เมืองที่กลับไปบ่อย",
      value: favoriteDestination
        ? lang === "EN"
          ? favoriteDestination.nameEn
          : favoriteDestination.nameTh
        : "—",
      detail: favoriteDestination
        ? `${favoriteDestination.trips} ${t("ทริป")}`
        : t("ยังไม่มีข้อมูล"),
      Icon: MapPin,
      tone: "blue",
    },
    {
      label: "ปีแรกที่มีทริป",
      value: firstTravelYear ? String(firstTravelYear.year) : "—",
      detail: lang === "EN" ? "From your recorded trips" : "จากทริปที่บันทึกไว้",
      Icon: CalendarDays,
      tone: "mint",
    },
    {
      label: "สายการบินที่เคยใช้",
      value: String(
        flightInsights.airlines.filter((airline) => airline.name !== "ไม่ระบุ")
          .length,
      ),
      detail: lang === "EN" ? "Distinct recorded airlines" : "สายการบินไม่ซ้ำกัน",
      Icon: Plane,
      tone: "orange",
    },
    {
      label: "เส้นทางบินที่เคยไป",
      value: String(flightInsights.routes.length),
      detail: lang === "EN" ? "Distinct recorded routes" : "เส้นทางที่บันทึก ไม่ซ้ำกัน",
      Icon: Navigation,
      tone: "blue",
    },
    {
      label: "ทริปที่มีเที่ยวบิน",
      value: data.totals.trips
        ? `${Math.round((flightInsights.totals.trips / data.totals.trips) * 100)}%`
        : "—",
      detail: `${flightInsights.totals.trips} / ${data.totals.trips} ${t("ทริป")}`,
      Icon: Luggage,
      tone: "mint",
    },
    {
      label: "สัดส่วนช็อปปิ้ง",
      value:
        data.totals.expense > 0
          ? `${Math.round((data.totals.shoppingExpense / data.totals.expense) * 100)}%`
          : "—",
      detail:
        lang === "EN" ? "Of your recorded spending" : "จากค่าใช้จ่ายส่วนของเรา",
      Icon: WalletCards,
      tone: "orange",
    },
  ];
  const locationCount =
    scope === "domestic" ? data.totals.destinations : data.totals.countries;
  const scopeOptions: TripFilterOption<TravelAnalyticsScope>[] = [
    {
      value: "all",
      label: t("ทั้งหมด"),
      Icon: Luggage,
      count: analytics.all.totals.trips,
      tone: "all",
    },
    {
      value: "domestic",
      label: t("ในประเทศ"),
      Icon: MapPin,
      count: analytics.domestic.totals.trips,
      tone: "domestic",
    },
    {
      value: "international",
      label: t("ต่างประเทศ"),
      Icon: Globe2,
      count: analytics.international.totals.trips,
      tone: "international",
    },
  ];
  const scopeFilter = (
    <TripSegmentedFilter
      value={scope}
      options={scopeOptions}
      onChange={value => { setScope(value); setExpanded(false); }}
      ariaLabel={t("กรองสถิติการเดินทาง")}
      tripLabel={t("ทริป")}
      className="analytics-type-options"
    />
  );
  const badgeSection = (
    <TravelBadgesPage
      collection={badges}
      embedded
      highlightScope={scope}
      progressCard={
        <TravelBadgeProgressCard
          unlocked={badges.badges.filter((badge) => badge.unlocked).length}
          total={badges.badges.length}
          onClick={() => router.push(badgesHrefForScope(scope))}
        />
      }
    />
  );
  const analyticsHero = (
    <PageIntro
      title={t("ความทรงจำของเรา")}
      titleIcon={
        <NavIcon
          name="stats"
          filled
          width={22}
          height={22}
          aria-hidden="true"
        />
      }
      subtitle={t("เก็บทุกการเดินทาง ให้เป็นเรื่องราวที่สวยงามเสมอ")}
    />
  );

  if (!data.totals.trips)
    return (
      <div className="screen analytics-screen analytics-redesign">
        {analyticsHero}
        {scopeFilter}
        {badgeSection}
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

      <section className="analytics-memory-kpis" aria-label={t("สถิติการเดินทาง")}>
        <article className="is-orange">
          <i>
            <Luggage size={24} />
          </i>
          <div>
            <strong>{data.totals.trips}</strong>
            <b>{t("ทริปทั้งหมด")}</b>
          </div>
        </article>
        <article className="is-mint">
          <i>
            <Globe2 size={24} />
          </i>
          <div>
            <strong>{locationCount}</strong>
            <b>{t(scope === "domestic" ? "จังหวัดที่เคยไป" : "ประเทศที่เคยไป")}</b>
          </div>
        </article>
        <article className="is-pink">
          <i>
            <MapPin size={24} />
          </i>
          <div>
            <strong>{data.totals.destinations}</strong>
            <b>{lang === "EN" ? "Destinations" : "จุดหมาย"}</b>
          </div>
        </article>
        <article className="is-blue">
          <i>
            <WalletCards size={24} />
          </i>
          <div>
            <strong title={money(data.totals.averageExpense)}>
              {money(data.totals.averageExpense)}
            </strong>
            <b title={t("ค่าใช้จ่ายเฉลี่ยต่อทริป")}>
              {lang === "EN" ? "Avg. / trip" : "เฉลี่ยต่อทริป"}
            </b>
          </div>
        </article>
      </section>

      {badgeSection}
      <div className="analytics-memory-grid">
        <details className="analytics-ranking-card" key={scope} open>
          <summary className="analytics-memory-section-head">
            <h2>
              <ChartNoAxesColumnIncreasing size={18} />
              {scope === "domestic"
                ? lang === "EN"
                  ? "Most visited provinces"
                  : "จังหวัดที่ไปบ่อยที่สุด"
                : t("ประเทศที่เราไปบ่อยที่สุด")}
            </h2>
          </summary>
          <div className="analytics-ranking-list" id="visit-ranking">
            {!ranking.length && <p className="page-sub">{t("ยังไม่มีข้อมูล")}</p>}
            {(expanded ? ranking : ranking.slice(0, 5)).map((item, index) => {
              const domestic = "nameTh" in item;
              const label = domestic
                ? lang === "EN"
                  ? item.nameEn
                  : item.nameTh
                : item.country;
              const count = item.trips;
              const maximum = domestic ? maxDestinationTrips : maxCountryTrips;
              return (
                <div className={domestic ? "province-rank" : undefined} key={domestic ? item.id : item.country}>
                  <b>{index + 1}</b>
                  {!domestic && <i>
                    {countryByCode(item.countryCode) ? (
                      <CountryFlagImage code={item.countryCode} label={label} />
                    ) : (
                      "🌍"
                    )}
                  </i>}
                  <span>
                    <strong>{label}</strong>
                    <em>
                      <u style={{ width: `${(count / maximum) * 100}%` }} />
                    </em>
                  </span>
                  <small>
                    {count} {t("ทริป")}
                  </small>
                </div>
              );
            })}
          </div>
          {ranking.length > 5 && (
            <button type="button" className="ranking-toggle" aria-controls="visit-ranking"
              aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
              {expanded ? (lang === "EN" ? "Show less" : "ย่อ")
                : (lang === "EN" ? "Show all" : "ดูทั้งหมด") + " (" + ranking.length + ")"}
              
            </button>
          )}
        </details>

        <section className="analytics-year-card">
          <div className="analytics-memory-section-head">
            <h2>
              <ArrowUp size={18} />
              {t("การเดินทางในแต่ละปี")}
            </h2>
          </div>
          <AnalyticsYearTrend
            key={scope}
            years={data.years}
            money={money}
            tripLabel={t("ทริป")}
          />
          <div className="analytics-year-summary">
            <span>
              <i>
                <Plane size={18} />
              </i>
              <b>{flightInsights.totals.segments}</b>
              <small>{t("ช่วงบินทั้งหมด")}</small>
            </span>
            <span>
              <i>
                <CalendarDays size={18} />
              </i>
              <b>{data.years.length}</b>
              <small>{t("ปีที่มีทริป")}</small>
            </span>
          </div>
        </section>
      </div>

      <details className="ux-details travel-insights">
        <summary><span>{t("อินไซต์การเดินทางของเรา")}</span></summary>
      <section className="analytics-insights">
        <div>
          <article className="is-orange">
            <i>
              <Plane size={20} />
            </i>
            <span>
              <small>{t("สายการบินที่ใช้บ่อย")}</small>
              <strong>{topAirline?.name || t("ยังไม่มีข้อมูล")}</strong>
              <em>{topAirline ? `${topAirline.flights} ${t("เที่ยว")}` : "—"}</em>
            </span>
          </article>
          <article className="is-blue">
            <i>
              <Moon size={20} />
            </i>
            <span>
              <small>{t("ช่วงเวลาที่บินบ่อย")}</small>
              <strong>{topPeriod ? t(topPeriod.label) : t("ยังไม่มีข้อมูล")}</strong>
              <em>{topPeriod ? `${topPeriod.flights} ${t("เที่ยว")}` : "—"}</em>
            </span>
          </article>
          <article className="is-mint">
            <i>
              <Navigation size={20} />
            </i>
            <span>
              <small>{t("เส้นทางที่บินบ่อย")}</small>
              <strong>{topRoute?.route || t("ยังไม่มีข้อมูล")}</strong>
              <em>{topRoute ? `${topRoute.flights} ${t("เที่ยว")}` : "—"}</em>
            </span>
          </article>
          {moreInsights.map(({ label, value, detail, Icon, tone }) => (
            <article className={`is-${tone}`} key={label}>
              <i>
                <Icon size={20} />
              </i>
              <span>
                <small title={t(label)}>{t(label)}</small>
                <strong title={value}>{value}</strong>
                <em title={detail}>{detail}</em>
              </span>
            </article>
          ))}
        </div>
      </section></details>
    </div>
  );
}
