"use client";
import { AnimalAvatar } from "./ui/animal-avatar";
import "./trip-expense-list.css";
import {
  expenseCategoryTone,
  expenseCategoryColor,
} from "@/src/lib/expense-category";
import {
  Utensils,
  CarFront,
  BedDouble,
  Plane,
  Ticket,
  ShoppingBag,
  ReceiptText,
  WalletCards,
  ChartNoAxesColumnIncreasing,
  UserRound,
  ChevronDown,
  CalendarDays,
  Plus,
  X,
} from "lucide-react";
import { type CSSProperties, useState, useEffect, useMemo } from "react";
import {
  type BudgetAllocation,
  effectiveAllocation,
  expenseShares,
} from "@/src/lib/budget-allocation";
import { expenseSettlement } from "@/src/lib/expense-settlement";
import {
  isPersonalExpense,
  memberExpenseValue,
  isSouvenirExpense,
} from "@/src/lib/personal-expenses";
import { isExpenseUnpaid } from "@/src/lib/expense-payment";
import { useRouter } from "next/navigation";
import { useBangkokDate } from "./use-bangkok-date";
import { getCurrentAccount } from "@/src/lib/client-account";
import { useExpenseGuests } from "./use-expense-guests";
import {
  useOfflineFilterReset,
  OnlineButton,
} from "@/src/components/online-controls";
import { TripSectionHeading } from "@/src/components/trip-section-heading";
import { AppButton, AddButton } from "@/src/components/ui/buttons";
import { PersonalShoppingSummary } from "./personal-shopping-summary";
import { ExpenseCategoryBar } from "./expense-category-bar";
import { BudgetAllocationSheet } from "./budget-allocation-sheet";
import { Toast } from "./ui/toast";
import { createPortal } from "react-dom";
import {
  type Trip,
  useT,
  bahtFormat,
  type CostItem,
  type TripMember,
  type ExpenseGuest,
  ownerLastTripMembers,
  type Itinerary,
  type PaymentCard,
  cacheTripBudget,
  tripDayLabel,
  localDate,
  displayTripDay,
  costSplitLabel,
  costSourceLabel,
} from "./bn-trip-app";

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
    <i
      className={`expense-category-icon is-${tone}`}
      style={
        {
          "--expense-icon-color": expenseCategoryColor(category),
        } as CSSProperties
      }
      aria-hidden="true"
    >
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
    <section
      className={`expense-overview ${remaining < 0 ? "is-over-budget" : ""}`}
    >
      <div className="expense-overview-stats">
        <article className="is-budget">
          <header>
            <WalletCards size={14} />
            <span>{t("งบหลักรวม")}</span>
          </header>
          <strong>฿{bahtFormat(totalBudget)}</strong>
        </article>
        <article className="is-spent">
          <header>
            <WalletCards size={14} />
            <span>{t("ใช้ไปแล้ว")}</span>
          </header>
          <strong>฿{bahtFormat(totalSpent)}</strong>
          <small>{totalPercent.toFixed(0)}%</small>
        </article>
        <article className="is-remaining">
          <header>
            <ChartNoAxesColumnIncreasing size={14} />
            <span>{t(remaining < 0 ? "เกินงบ" : "คงเหลือ")}</span>
          </header>
          <strong>฿{bahtFormat(Math.abs(remaining))}</strong>
          <small>
            {totalBudget > 0 ? Math.abs(100 - totalPercent).toFixed(0) : "0"}%
          </small>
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
  const memberGuestIds = guests
    .filter((guest) => guest.participant_type === "member")
    .map((guest) => guest.id);
  const settlement = expenseSettlement(
    costs.filter((cost) => !isPersonalExpense(cost.category)),
    orderedMembers.map((member) => member.id),
    guests.map((guest) => guest.id),
    allocation,
    memberGuestIds,
    today,
  );
  const weights = effectiveAllocation(allocation, [
    ...members.map((member) => `member:${member.id}`),
    ...memberGuestIds.map((id) => `guest:${id}`),
  ]);
  const budgets = effectiveAllocation(
    allocation,
    Object.keys(weights),
    Math.max(0, Math.round(budget * 100)),
  );
  const memberTotals = new Map(
    orderedMembers.map((member) => [member.id, { trip: 0, shopping: 0 }]),
  );
  const guestTotals = new Map(
    guests.map((guest) => [guest.id, { trip: 0, shopping: 0 }]),
  );
  for (const cost of costs) {
    if (isExpenseUnpaid(cost, today)) continue;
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
    const shares = expenseShares(
      cost,
      [...memberIds],
      [...guestIds],
      allocation,
      memberGuestIds,
    );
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
      <summary className="expense-member-summary-head">
        <h3>
          <UserRound size={18} />
          {t("สรุป")}
        </h3>
        <ChevronDown size={17} />
      </summary>
      {settlement.scheduledCount > 0 && (
        <p className="expense-main-budget-note">
          ไม่รวมค่าที่พักรอชำระ {settlement.scheduledCount}{" "}
          รายการในยอดจ่ายแล้วและยอดเคลียร์เงิน
        </p>
      )}
      {settlement.pendingCount > 0 && (
        <p className="expense-member-pending" role="status">
          ยังสรุปไม่ครบ: {settlement.pendingCount} รายการ (฿
          {bahtFormat(settlement.pendingAmount / 100)}) ยังไม่ระบุผู้จ่ายหรือผู้หารไม่ครบ
          ยอดเคลียร์เงินด้านล่างคิดเฉพาะรายการที่ข้อมูลครบแล้ว
        </p>
      )}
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
                  {!row.avatarUrl && <AnimalAvatar id={row.id} />}
                </span>
                <div className="expense-member-copy">
                  <strong>{row.label}</strong>
                  <small>
                    {t(
                      row.guest
                        ? row.offlineMember
                          ? "สมาชิกไม่มีอีเมล · รวมในค่าใช้จ่ายสมาชิก"
                          : "ผู้ร่วมทริปแบบเพิ่มชื่อ"
                        : "รวมที่ต้องรับผิดชอบ",
                    )}
                  </small>
                </div>
                <div className="expense-member-totals">
                  {allocation && row.id in weights && (
                    <span>
                      งบ {weights[row.id] / 100}%{" "}
                      <b>฿{bahtFormat(budgets[row.id] / 100)}</b>
                    </span>
                  )}
                  <span>
                    {t("ค่าใช้จ่ายทริป")} <b>฿{bahtFormat(row.total.trip)}</b>
                  </span>
                  <span>
                    {t("Shopping / ของฝาก")}{" "}
                    <b>฿{bahtFormat(row.total.shopping)}</b>
                  </span>
                </div>
              </div>
              <div className="expense-member-clearing">
                <div>
                  <span>
                    {t("จ่ายแล้ว")} <b>฿{bahtFormat(balance.paid / 100)}</b>
                  </span>
                  <span title={t("ส่วนหารที่สรุปแล้ว")}>
                    {t("ส่วนหาร")} <b>฿{bahtFormat(balance.share / 100)}</b>
                  </span>
                  <span
                    className={
                      balance.balance > 0
                        ? "is-receivable"
                        : balance.balance < 0
                          ? "is-payable"
                          : "is-balanced"
                    }
                  >
                    {t(
                      balance.balance > 0
                        ? "รับคืน"
                        : balance.balance < 0
                          ? "จ่ายเพิ่ม"
                          : settlement.pendingCount
                            ? "สุทธิ"
                            : "พอดี",
                    )}
                    <b>฿{bahtFormat(Math.abs(balance.balance) / 100)}</b>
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

export function PlanExpensesContent({
  trip,
  items,
  openCost,
}: {
  trip: Trip;
  items: Itinerary[];
  cards: PaymentCard[];
  openCost: (item?: Itinerary, index?: number, defaultDay?: number, returnToList?:()=>void, quickCategory?:string) => void;
}) {
  const t = useT();
  const router = useRouter();
  const paymentToday = useBangkokDate();
  const [allocation, setAllocation] = useState(trip.budget_allocation);
  const [personalBudget, setPersonalBudget] = useState(
    Number(trip.shopping_budget_thb || 0),
  );
  const [viewerId, setViewerId] = useState(trip.budget_user_id || "");
  useEffect(() => {
    setPersonalBudget(Number(trip.shopping_budget_thb || 0));
  }, [trip.id, trip.shopping_budget_thb]);
  useEffect(() => {
    let active = true;
    if (trip.budget_user_id) {
      setViewerId(trip.budget_user_id);
      return;
    }
    void getCurrentAccount()
      .then((account) => {
        if (active) setViewerId(account.id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [trip.id, trip.budget_user_id]);
  const [budgetSheet, setBudgetSheet] = useState(false);
  const [budgetToast, setBudgetToast] = useState("");
  useEffect(() => {
    setAllocation(trip.budget_allocation);
  }, [trip.id, trip.budget_allocation]);
  useEffect(() => {
    if (!budgetToast) return;
    const timer = setTimeout(() => setBudgetToast(""), 3500);
    return () => clearTimeout(timer);
  }, [budgetToast]);
  const { guests: expenseGuests, loaded: budgetPeopleLoaded } =
    useExpenseGuests(trip.id);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  useOfflineFilterReset(() => setSelectedCategories([]));
  const [collapsedDays, setCollapsedDays] = useState<Set<number>>(
    () => new Set(),
  );
  const { allCosts, days, availableDays } = useMemo(() => {
    const days = new Map<number, Itinerary[]>();
    for (const item of items) {
      const group = days.get(item.day_number);
      if (group) group.push(item);
      else days.set(item.day_number, [item]);
    }
    for (const group of days.values()) {
      group.sort((a,b) => (a.start_time || "99:99").localeCompare(b.start_time || "99:99"));
    }
    return { days, availableDays: [...days.keys()].sort((a,b) => a-b),
      allCosts: items.flatMap(item => item.cost_items || []) };
  }, [items]);
  const budgetMemberIds = trip.members?.length
    ? trip.members.map((member) => member.id)
    : [trip.owner_id || "owner"];
  const budgetGuestIds = expenseGuests
    .filter((guest) => guest.participant_type === "member")
    .map((guest) => guest.id);
  const budgetPeople = [
    ...(trip.members || []).map((member) => ({
      key: `member:${member.id}`,
      name: member.display_name || member.email || "สมาชิก",
      avatar: member.avatar_url,
    })),
    ...expenseGuests
      .filter((guest) => guest.participant_type === "member")
      .map((guest) => ({
        key: `guest:${guest.id}`,
        name: guest.name,
        avatar: null,
      })),
  ];
  const canSplitBudget = budgetPeopleLoaded && budgetPeople.length > 1;
  const budgetValue = (cost: CostItem) =>
    memberExpenseValue(cost, budgetMemberIds, budgetGuestIds);
  const isShopping = (cost: CostItem) => isPersonalExpense(cost.category);
  const personalValue = (cost: CostItem) =>
    viewerId
      ? (expenseShares(
          cost,
          budgetMemberIds,
          expenseGuests.map((guest) => guest.id),
        ).get(`member:${viewerId}`) || 0) / 100
      : 0;
  const tripCosts = allCosts.filter(
    (cost) => !isShopping(cost) && !isExpenseUnpaid(cost, paymentToday),
  );
  const scheduledCosts = allCosts.filter((cost) =>
    isExpenseUnpaid(cost, paymentToday),
  );
  const scheduledTotal = scheduledCosts.reduce(
    (sum, cost) => sum + budgetValue(cost),
    0,
  );
  const shoppingCosts = allCosts.filter(isShopping);
  const tripTotal = tripCosts.reduce((sum, cost) => sum + budgetValue(cost), 0);
  const shoppingTotal = shoppingCosts
    .filter((cost) => !isSouvenirExpense(cost.category))
    .reduce((sum, cost) => sum + personalValue(cost), 0);
  const souvenirTotal = shoppingCosts
    .filter((cost) => isSouvenirExpense(cost.category))
    .reduce((sum, cost) => sum + personalValue(cost), 0);
  const personalSettlement = expenseSettlement(
    shoppingCosts.filter(
      (cost) =>
        personalValue(cost) > 0 ||
        (Array.isArray(cost.paidBy)
          ? cost.paidBy.some(
              (payer) => payer.type === "member" && payer.id === viewerId,
            )
          : cost.paidBy?.type === "member" && cost.paidBy.id === viewerId),
    ),
    budgetMemberIds,
    expenseGuests.map((guest) => guest.id),
  );
  const personalBalance =
    (personalSettlement.rows.get(`member:${viewerId}`)?.balance || 0) / 100;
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

  const todayNumber=1+Math.round((Date.parse(paymentToday)-Date.parse(localDate(trip.outbound_departure_at,trip.start_date)))/86400000);
  const firstAvailableDay = availableDays.includes(todayNumber)?todayNumber:availableDays[0];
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
        className="expense-page-heading trip-panel-art"
        title={t("ค่าใช้จ่าย")}
        subtitle={t("ยอดเทียบงบนับสมาชิกบัญชีและสมาชิกไม่มีอีเมล ไม่รวมผู้ร่วมทริปแบบเพิ่มชื่อ")}
        actions={
          <>
            {canSplitBudget && (
              <AppButton
                onlineOnly
                variant="section"
                type="button"
                className="budget-allocation-open"
                aria-label="ตั้งงบรายคน"
                title="ตั้งงบรายคน"
                disabled={
                  trip.access_role !== "owner" && trip.access_role !== "admin"
                }
                onClick={() => setBudgetSheet(true)}
              >
                <UserRound size={21} />
                <span>งบรายคน</span>
              </AppButton>
            )}
            <AddButton
              type="button"
              disabled={!firstAvailableDay}
              title={t(
                firstAvailableDay ? "เพิ่มค่าใช้จ่าย" : "ต้องเพิ่ม Timeline ก่อน",
              )}
              aria-label={t(
                firstAvailableDay ? "เพิ่มค่าใช้จ่าย" : "ต้องเพิ่ม Timeline ก่อน",
              )}
              onClick={() =>
                firstAvailableDay &&
                openCost(undefined, undefined, firstAvailableDay)
              }
            >
              <span>{t("เพิ่มค่าใช้จ่าย")}</span>
            </AddButton>
          </>
        }
      />
      <ExpenseSplitSummary trip={trip} tripTotal={tripTotal} />
      {scheduledTotal > 0 && (
        <p className="expense-scheduled-notice" role="status">
          รอชำระ <b>฿{bahtFormat(scheduledTotal)}</b>
          {Number(trip.budget_thb)>0 && <strong style={{display:"block"}}>งบหลังหักยอดค้าง ฿{bahtFormat(Number(trip.budget_thb)-tripTotal-scheduledTotal)}</strong>}
          ยังไม่รวมในใช้ไปแล้วหรือยอดเคลียร์เงิน ระบบจะนับเมื่อถึงวันชำระตามเวลาไทย
        </p>
      )}
      {viewerId && (
        <PersonalShoppingSummary
          tripId={trip.id}
          budget={personalBudget}
          shopping={shoppingTotal}
          souvenirs={souvenirTotal}
          balance={personalBalance}
          pending={personalSettlement.pendingCount}
          onSaved={(budget) => {
            setPersonalBudget(budget);
            setBudgetToast("บันทึกงบ Shopping ของฉันแล้ว");
            cacheTripBudget({ ...trip, shopping_budget_thb: String(budget) });
            window.dispatchEvent(
              new CustomEvent("bn-trip:shopping-budget-changed", {
                detail: { tripId: trip.id, budget },
              }),
            );
            router.refresh();
          }}
        />
      )}
      <ExpenseCategoryBar
        t={t}
        categories={categories}
        total={grandTotal}
        selectedCategories={selectedCategories}
        onSelectedCategoriesChange={setSelectedCategories}
      />
      <ExpenseMemberSummary
        costs={allCosts}
        members={trip.members || []}
        guests={expenseGuests}
        allocation={allocation}
        budget={Number(trip.budget_thb)}
        today={paymentToday}
      />
      {budgetSheet && canSplitBudget && (
        <BudgetAllocationSheet
          tripId={trip.id}
          saved={allocation}
          budget={Number(trip.budget_thb)}
          people={budgetPeople}
          onClose={() => setBudgetSheet(false)}
          onSave={(value) => {
            setAllocation(value);
            setBudgetSheet(false);
            setBudgetToast("บันทึกสัดส่วนและคำนวณค่าใช้จ่ายใหม่แล้ว");
            cacheTripBudget({ ...trip, budget_allocation: value });
            window.dispatchEvent(
              new CustomEvent("bn-trip:budget-allocation-changed", {
                detail: { tripId: trip.id, allocation: value },
              }),
            );
            router.refresh();
          }}
        />
      )}
      {budgetToast && <Toast>{budgetToast}</Toast>}
      <div className="expense-list-heading">
        <span>
          <CalendarDays size={18} />
        </span>
        <h2>{t("รายการค่าใช้จ่าย")}</h2>
      </div>
      <div className="expense-days">
        {Array.from({ length: trip.total_days }, (_, index) => index + 1).map(
          (dayNumber) => {
            const dayItems = days.get(dayNumber) || [];
            const dayCosts = dayItems.flatMap((item) => item.cost_items || []);
            const visibleDayCosts = selectedCategories.length
              ? dayCosts.filter((cost) =>
                  selectedCategories.includes(cost.category || "อื่น ๆ"),
                )
              : dayCosts;
            const dayTotal = visibleDayCosts.reduce((sum, cost) => {
              if (isExpenseUnpaid(cost, paymentToday)) return sum;
              if (isShopping(cost))
                return selectedCategories.length ? sum + personalValue(cost) : sum;
              return sum + budgetValue(cost);
            }, 0);
            const count = visibleDayCosts.length;
            const isCollapsed = collapsedDays.has(dayNumber);
            return (
              <section
                className={`expense-day-card ${dayItems.length ? "" : "without-timeline"} ${isCollapsed ? "is-collapsed" : ""}`}
                key={dayNumber}
              >
                <div
                  className="expense-day-head expense-day-head-interactive"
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
                    <span>
                      {tripDayLabel(
                        localDate(trip.outbound_departure_at, trip.start_date),
                        dayNumber,
                      )}
                    </span>
                    <small>
                      DAY {displayTripDay(trip, dayNumber)} ·{" "}
                      {t(`${count} รายการ`)}
                    </small>
                  </button>
                  <div className="expense-day-actions">
                    <strong className="day-split-total">฿{bahtFormat(dayTotal)}</strong>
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
                  </div>
                </div>
                {!isCollapsed &&
                  (count === 0 ? (
                    <p className="expense-day-empty">
                      {t(
                        selectedCategories.length
                          ? `${t("วันนี้ไม่มีค่าใช้จ่ายหมวด")} ${selectedCategories.map((category) => t(category)).join(", ")}`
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
                            !selectedCategories.includes(
                              cost.category || "อื่น ๆ",
                            )
                          )
                            return null;
                          const isBaht = (cost.currency || "THB") === "THB";

                          const splitLabel = costSplitLabel(
                            cost,
                            trip.traveller_count,
                          );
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
                                  {item.place_name} ·{" "}
                                  {item.start_time?.slice(0, 5) || "--:--"}
                                </small>
                                {isExpenseUnpaid(cost, paymentToday) && (
                                  <small className="expense-payment-pending">
                                    รอชำระ
                                    {cost.accommodationPaymentDate
                                      ? ` · ${new Date(`${cost.accommodationPaymentDate}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" })}`
                                      : ""}
                                  </small>
                                )}
                              </div>
                              <small
                                className={`expense-category-pill is-${expenseCategoryTone(cost.category)}`}
                              >
                                {t(cost.category || "อื่น ๆ")}
                              </small>
                              <span className="expense-plan-amount">
                                <b>
                                  {isBaht ? "" : "≈ "}฿{bahtFormat(cost.value)}
                                </b>
                                {Math.abs(
                                  budgetValue(cost) - Number(cost.value || 0),
                                ) > 0.001 && (
                                  <small>
                                    {t("ส่วนสมาชิก")} ฿
                                    {bahtFormat(budgetValue(cost))}
                                  </small>
                                )}
                                {!isBaht && (
                                  <small>{costSourceLabel(cost)}</small>
                                )}
                                {splitLabel ? (
                                  <small className="expense-row-split">
                                    {splitLabel}
                                  </small>
                                ) : null}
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
      {selectedCategories.length > 0 &&
        typeof document !== "undefined" &&
        createPortal(
          <OnlineButton
            type="button"
            className="expense-filter-fab"
            onClick={() => setSelectedCategories([])}
            title={t("กดเพื่อแสดงทั้งหมด")}
            aria-label={`${selectedCategories.map((category) => t(category)).join(", ")} ฿${bahtFormat(selectedCategoryTotal)} — ${t("กดเพื่อแสดงทั้งหมด")}`}
          >
            <span className="expense-filter-fab-copy">
              <strong>
                {selectedCategories.map((category) => t(category)).join(", ")}
              </strong>
              <b>฿{bahtFormat(selectedCategoryTotal)}</b>
            </span>
            <X size={16} aria-hidden="true" />
          </OnlineButton>,
          document.body,
        )}
    </div>
  );
}
