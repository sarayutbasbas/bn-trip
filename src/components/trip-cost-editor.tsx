"use client";
import { CashOption, PaymentOption } from "./ui/payment-option";
import { useState, useRef, useEffect } from "react";
import {
  useExpenseGuests,
  EXPENSE_GUESTS_CHANGED_EVENT,
} from "./use-expense-guests";
import { useFormDirty } from "@/src/components/use-form-dirty";
import { type ExpensePayer } from "@/src/lib/expense-settlement";
import { useEditorDraft } from "./editor-draft";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { isPersonalExpense } from "@/src/lib/personal-expenses";
import { ExpensePeopleFields } from "./expense-people-fields";
import { FormErrorDialog } from "@/src/components/form-error-dialog";
import { GUEST_REMOVAL_DESCRIPTION } from "./guest-removal";
import {
  type Modal,
  type Trip,
  type Itinerary,
  type PaymentCard,
  type CostItem,
  useT,
  addDays,
  localDate,
  type ExpenseGuest,
  ownerLastTripMembers,
  tripCardPaymentLabel,
  costDraftId,
  findPaymentCard,
  isLinkedExpense,
  displayTripDay,
  tripDayLabel,
  MoneyInput,
  CURRENCY_OPTIONS,
  ConfirmDialog,
  bahtFormat,
} from "./bn-trip-app";

export function CostSheet({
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
  const [costCategory, setCostCategory] = useState(
    existing?.category || modal.quickCategory || (modal.item?.accommodation_id ? "ที่พัก" : "อาหาร"),
  );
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
  const existingSplitMemberIds = (existing?.splitMemberIds || []).filter((id) =>
    allSplitMemberIds.includes(id),
  );
  const [payerKey, setPayerKey] = useState<string[]>(
    existing?.paidBy
      ? (Array.isArray(existing.paidBy)
          ? existing.paidBy
          : [existing.paidBy]
        ).map((p) => `${p.type}:${p.id}`)
      : [
          `member:${splitMembers.find((member) => member.role === "owner")?.id || splitMembers[0]?.id || ""}`,
        ],
  );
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
        !(
          event.target instanceof Element &&
          event.target.closest(".expense-people-backdrop")
        ) &&
        !splitPickerRef.current?.contains(event.target)
      )
        setSplitPickerOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !document.querySelector(".confirm-backdrop")
      )
        setSplitPickerOpen(false);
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
      setError(err instanceof Error ? err.message : "โหลดอัตราแลกเปลี่ยนไม่สำเร็จ");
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
      notify(
        response.status === 201
          ? `เพิ่ม ${guest.name} แล้ว`
          : `เลือก ${guest.name} แล้ว`,
      );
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
      setError(err instanceof Error ? err.message : "เพิ่มคนนอกทริปไม่สำเร็จ");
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
      setPayerKey((current) =>
        current.filter((key) => key !== `guest:${guest.id}`),
      );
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
    const availablePayers = payerKey
      .map((key) => {
        const [type, id] = key.split(":");
        return type === "member" && allSplitMemberIds.includes(id)
          ? { type: "member" as const, id }
          : type === "guest" && expenseGuests.some((guest) => guest.id === id)
            ? { type: "guest" as const, id }
            : null;
      })
      .filter((payer): payer is ExpensePayer => Boolean(payer));
    const paidBy =
      availablePayers.length === 1 ? availablePayers[0] : availablePayers;
    if (!availablePayers.length) {
      setError("กรุณาเลือกผู้จ่ายรายการนี้");
      return;
    }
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
      notify(
        modal.costIndex !== undefined
          ? "แก้ไขค่าใช้จ่ายแล้ว"
          : "เพิ่มค่าใช้จ่ายใน Timeline แล้ว",
      );
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกค่าใช้จ่ายไม่สำเร็จ");
      setSaving(false);
    }
  }
  useEditorDraft(
    "cost",
    costDraftId(modal),
    "form.expense-draft-sheet",
    {
      selectedDay,
      targetId,
      currency,
      costCategory,
      exchangeRate,
      rateDate,
      payerKey,
      splitMemberIds,
      splitGuestIds,
    },
    (saved) => {
      setSelectedDay(saved.selectedDay);
      setTargetId(saved.targetId);
      setCurrency(saved.currency);
      setCostCategory(saved.costCategory);
      setExchangeRate(saved.exchangeRate);
      setRateDate(saved.rateDate);
      setPayerKey(saved.payerKey);
      setSplitMemberIds(saved.splitMemberIds);
      setSplitGuestIds(saved.splitGuestIds);
    },
  );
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
        className="cost-sheet expense-draft-sheet"
        submitLabel={t(saving ? "กำลังบันทึก…" : "บันทึกค่าใช้จ่าย")}
        submitDisabled={saving || rateLoading}
        onDelete={
          canDelete &&
          existing &&
          modal.item &&
          modal.costIndex !== undefined &&
          !isLinkedExpense(modal.item, existing)
            ? () => setConfirmDelete(true)
            : undefined
        }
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
                  {t(dayItems.length ? "เลือก Timeline" : "วันนี้ยังไม่มี Timeline")}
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
                defaultValue={existing?.key ?? modal.quickCategory}
                placeholder={t("เช่น ค่าอาหารเย็น")}
              />
            </div>
            <div className="field">
              <label>{t("หมวดหมู่")}</label>
              <select
                name="category"
                value={costCategory}
                onChange={(event) => {
                  const next = event.target.value;
                  if (
                    !existing &&
                    isPersonalExpense(next) &&
                    !isPersonalExpense(costCategory)
                  ) {
                    const mine = trip.budget_user_id || trip.owner_id;
                    if (mine && allSplitMemberIds.includes(mine)) {
                      initializedGuestSelection.current = true;
                      setSplitMemberIds([mine]);
                      setSplitGuestIds([]);
                      setPayerKey([`member:${mine}`]);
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
          <ExpensePeopleFields
            t={t}
            splitPickerRef={splitPickerRef}
            splitPickerOpen={splitPickerOpen}
            setSplitPickerOpen={setSplitPickerOpen}
            splitMemberIds={splitMemberIds}
            setSplitMemberIds={setSplitMemberIds}
            splitGuestIds={splitGuestIds}
            setSplitGuestIds={setSplitGuestIds}
            splitMembers={splitMembers}
            expenseGuests={expenseGuests}
            guestName={guestName}
            setGuestName={setGuestName}
            addingGuest={addingGuest}
            addExpenseGuest={addExpenseGuest}
            requestDeleteExpenseGuest={requestDeleteExpenseGuest}
            deletingGuestId={deletingGuestId}
            payerKey={payerKey}
            setPayerKey={setPayerKey}
          />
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
              <CashOption title={t("เงินสด")} description={t("ใช้ร่วมกันในทริป")} />
            </label>
            {cards.map((card) => (
              <label key={card.id}>
                <input
                  type="radio"
                  name="paymentSource"
                  value={card.id}
                  defaultChecked={selectedPaymentSource === card.id}
                />
                <PaymentOption card={card} />
              </label>
            ))}
          </fieldset>
        </div>
      </BottomSheet>
      {error && (
        <FormErrorDialog
          title={t("ตรวจสอบข้อมูลค่าใช้จ่าย")}
          description={t(error)}
          onClose={() => setError("")}
        />
      )}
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
            description:
              (guestDeleteTarget.affectedCosts > 0
                ? `ชื่อนี้จะหายจากผู้หาร ${guestDeleteTarget.affectedCosts} รายการ รวมยอด ฿${bahtFormat(guestDeleteTarget.affectedTotal)} และระบบจะคำนวณส่วนหารใหม่ทั้งหมด การเชื่อมโยงชื่อจะหายไปแต่รายการค่าใช้จ่ายยังอยู่${guestDeleteTarget.reassignedToOwner > 0 ? ` โดย ${guestDeleteTarget.reassignedToOwner} รายการที่มีชื่อนี้เป็นผู้หารคนเดียวจะย้ายยอดให้เจ้าของทริป` : ""}`
                : "") +
              " " +
              GUEST_REMOVAL_DESCRIPTION,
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
