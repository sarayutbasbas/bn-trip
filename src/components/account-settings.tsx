"use client";
import { useState, type ReactNode, useEffect } from "react";
import { useFormDirty } from "@/src/components/use-form-dirty";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { FormErrorDialog } from "@/src/components/form-error-dialog";
import { LiquiGlass } from "@liqui-design/glass";
import { ArtPicker } from "./ui/art-picker";
import { ProfileAvatarEditor } from "./profile-avatar-editor";
import {
  AppButton,
  CloseButton,
  EditButton,
  AddButton,
} from "@/src/components/ui/buttons";
import {
  Check,
  Gem,
  Moon,
  Sun,
  ClipboardList,
  ChevronRight,
  GripVertical,
  ChevronUp,
  ChevronDown,
  FolderOpen,
  LogOut,
} from "lucide-react";
import Link from "next/link";
import { useReopenDraft, useEditorDraft } from "./editor-draft";
import { useCardReorder } from "@/src/components/use-card-reorder";
import { SettingLabel } from "@/src/components/ui/setting-label";
import { createPortal } from "react-dom";
import { TripImportSettings } from "@/src/components/trip-import-settings";
import { OfflineDocumentUsage } from "@/src/components/offline-document-usage";
import {
  getCurrentAccount,
  updateCurrentAccount,
} from "@/src/lib/client-account";
import { PageIntro } from "@/src/components/page-intro";
import {
  type PaymentCard,
  type CardBrand,
  useT,
  CardBrandLogo,
  ConfirmDialog,
  type AccountProfile,
  type Lang,
  translateUiText,
  AccountAvatar,
  clearImportedTripsCache,
} from "./bn-trip-app";

function WalletDetails({brand, nickname, lastFour}: {brand: CardBrand | null; nickname: string; lastFour: string}) {
  return <>
    <CardBrandLogo brand={brand} className="saved-card-icon" />
    <span><strong>{nickname}</strong><small>•••• {lastFour}</small></span>
  </>;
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
  const [preview, setPreview] = useState({
    nickname: card?.nickname || "", brand: card?.brand || "visa", lastFour: card?.last_four || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { formRef, checkForChanges } = useFormDirty(card?.id || "new-card");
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
    <>
      <BottomSheet
        className="card-sheet"
        title={t(card ? "แก้ไขบัตร" : "เพิ่มบัตร")}
        onClose={close}
        closeLabel={t("ยกเลิก")}
        busy={saving}
        formRef={formRef}
        onChange={checkForChanges}
        onSubmit={submit}
        submitLabel={t(saving ? "กำลังบันทึกบัตร…" : "บันทึกบัตร")}
        submitDisabled={saving}
        onDelete={card ? () => setConfirmDelete(true) : undefined}
        deleteDisabled={saving}
        deleteLabel={t("ลบบัตรนี้")}
      >
        <div className="form-grid" onChange={event => {
          const field = event.target;
          if (field instanceof HTMLInputElement && ["brand","nickname","lastFour"].includes(field.name)) {
            const {name, value} = field;
            setPreview(previous => ({...previous, [name]: value}));
          }
        }}>
          <div className="wallet-face wallet-preview" aria-hidden="true">
            <WalletDetails brand={preview.brand} nickname={preview.nickname.trim() || t("ชื่อบัตร")} lastFour={preview.lastFour.padEnd(4,"•")} />
          </div>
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
            {(
              ["visa", "mastercard", "jcb", "unionpay", "amex"] as CardBrand[]
            ).map((brand) => (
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
                      : brand === "unionpay"
                        ? "UnionPay"
                        : brand.toUpperCase()}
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
      </BottomSheet>
      {error && (
        <FormErrorDialog
          title={t("ตรวจสอบข้อมูลบัตร")}
          description={error}
          onClose={() => setError("")}
        />
      )}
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
    </>
  );
}

function SettingsGlass({
  children,
  dragging = false,
}: {
  children: ReactNode;
  dragging?: boolean;
}) {
  return (
    <LiquiGlass
      className="settings-liquid-glass"
      contentClassName="settings-liquid-glass-content"
      material={dragging ? "clear" : "auto"}
      radius={18}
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
        <ProfileAvatarEditor save={saveAvatar} imageUrl={profile?.avatar_url}>
          <AccountAvatar profile={profile} size="large" />
        </ProfileAvatarEditor>
        <div className="account-settings-copy">
          <form className="account-name-editor" onSubmit={submit}>
            {editing ? (
              <input
                aria-label={t("ชื่อที่แสดง")}
                value={name}
                disabled={saving}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={120}
                autoFocus
                required
              />
            ) : (
              <strong className="account-name-display" title={name}>
                {name || t("กำลังโหลด…")}
              </strong>
            )}
            <div className="account-name-row">
              {editing ? (
                <>
                  <AppButton
                    onlineOnly
                    variant="compact"
                    type="submit"
                    className="account-name-save"
                    aria-label={t(saving ? "กำลังบันทึก…" : "บันทึก")}
                    disabled={saving || !name.trim()}
                  >
                    <Check size={18} />
                  </AppButton>
                  <CloseButton
                    type="button"
                    className="account-name-cancel"
                    aria-label={t("ยกเลิก")}
                    onClick={cancel}
                    disabled={saving}
                  />
                </>
              ) : (
                <>
                  <EditButton
                    onlineOnly
                    key="edit"
                    type="button"
                    disabled={!profile}
                    onClick={(event) => {
                      event.preventDefault();
                      setEditing(true);
                    }}
                    aria-label={t("แก้ไขชื่อที่แสดง")}
                  />
                  {storageAdmin && (
                    <Link
                      className="storage-toggle"
                      href="/settings/system"
                      aria-label={t("ภาพรวมระบบ")}
                      title={t("ภาพรวมระบบ")}
                    >
                      <Gem size={22} />
                    </Link>
                  )}
                </>
              )}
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
  offlineSettings,
  updateSettings,
}: {
  offlineSettings?: (english: boolean) => ReactNode;
  updateSettings?: (english: boolean) => ReactNode;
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
  const draftCard = cardSheet ? cardSheet.card?.id || "new" : undefined;
  useReopenDraft("card", draftCard, (id) => {
    const card = cards.find((c) => c.id === id);
    if (!card && id !== "new") return false;
    setCardSheet({ card });
    return true;
  });
  useEditorDraft("card", draftCard, "form.card-sheet", {}, () => {});
  const [cardsExpanded, setCardsExpanded] = useState(false);
  const cardDrag = useCardReorder(cards, reorderCards);
  const savingOrder = cardDrag.saving;
  const orderedCards = cardDrag.ordered;
  const visibleCards =
    cardsExpanded || cardDrag.selectedId
      ? orderedCards
      : orderedCards.slice(0, 6);
  const draggedCard = cards.find((card) => card.id === cardDrag.drag?.id);
  return (
    <div className="screen">
      <div className="settings-list">
        <SettingsGlass>
          <Link
            className="card master-settings-link"
            href="/settings/checklists?returnTo=%2Fsettings"
          >
            <SettingLabel
              icon={ClipboardList}
              tone="settings-checklist-icon"
              title={t("Master Checklist")}
            >
              <small>{t("จัดหมวดหมู่และรายการสำหรับใช้ซ้ำในทุกทริป")}</small>
            </SettingLabel>
            <ChevronRight size={18} />
          </Link>
        </SettingsGlass>
        <section className="payment-settings-card">
            <div className="section-head">
              <div>
                <h2 className="saved-cards-title">
                  {t("บัตรที่บันทึกไว้")}{" "}
                  <span>
                    ({cards.length} {lang === "EN" ? "cards" : "บัตร"})
                  </span>
                </h2>
              </div>
              <div className="card-section-actions">
                <AddButton
                  className="card-add-btn"
                  onClick={() => setCardSheet({})}
                  aria-label={t("เพิ่มบัตร")}
                  title={t("เพิ่มบัตร")}
                />
              </div>
            </div>
            {cards.length > 1 && (
              <small className="saved-card-drag-hint" role="status">
                {t(cardDrag.message || "กดค้างที่ไอคอน แล้วลากเพื่อเรียงบัตร")}
              </small>
            )}
            {cardDrag.selectedId && !cardDrag.drag && (
              <button
                className="text-btn card-move-cancel"
                type="button"
                onClick={cardDrag.cancel}
              >
                {t("ยกเลิกการย้าย")}
              </button>
            )}
            {cards.length > 0 && (
              <div
                ref={cardDrag.gridRef}
                className={`saved-card-list ${cardDrag.drag ? "is-dragging" : ""}`}
              >
                {visibleCards.map((card) => (
                  <div
                    className={`saved-card-row ${cardDrag.selectedId === card.id ? (cardDrag.drag ? "is-drag-placeholder" : "is-move-source") : ""}`}
                    style={cardDrag.rowStyle(card.id)}
                    key={card.id}
                    data-card-id={card.id}
                  >
                    <button
                      type="button"
                      className="saved-card-main wallet-face"
                      onClick={() => {
                        if (cardDrag.canClick()) {
                          if (cardDrag.selectedId) cardDrag.place(card.id);
                          else setCardSheet({ card });
                        }
                      }}
                      disabled={savingOrder}
                      aria-label={`${t(cardDrag.selectedId ? "ย้ายมาที่บัตร" : "แก้ไขบัตร")} ${card.nickname}`}
                    >
                      <WalletDetails brand={card.brand} nickname={card.nickname} lastFour={card.last_four} />
                    </button>
                    {cards.length > 1 && (
                      <button
                        type="button"
                        className="saved-card-drag-handle"
                        disabled={savingOrder}
                        aria-label={`${t("กดค้างเพื่อย้ายบัตร")} ${card.nickname}`}
                        aria-pressed={cardDrag.selectedId === card.id}
                        title={t("กดค้างแล้วลากเพื่อย้ายบัตร")}
                        onPointerDown={(event) =>
                          cardDrag.pointerDown(event, card.id)
                        }
                        onClick={(event) => {
                          event.preventDefault();
                          if (event.detail === 0 && cardDrag.canClick())
                            cardDrag.select(card.id);
                        }}
                        onContextMenu={(event) => event.preventDefault()}
                      >
                        <GripVertical size={18} />
                      </button>
                    )}
                  </div>
                ))}
                {cards.length > 6 && !cardDrag.selectedId && (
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
          </section>
        {cardDrag.drag &&
          draggedCard &&
          createPortal(
            <div
              ref={cardDrag.ghostRef}
              className="saved-card-drag-ghost"
              aria-hidden="true"
              style={{
                left: 0,
                top: 0,
                width: cardDrag.drag.width,
                height: cardDrag.drag.height,
                transform: `translate3d(${cardDrag.drag.x}px,${cardDrag.drag.y}px,0)`,
              }}
            >
              <div className="wallet-face">
                <WalletDetails brand={draggedCard.brand} nickname={draggedCard.nickname} lastFour={draggedCard.last_four} />
              </div>
              <span className="saved-card-drag-handle"><GripVertical size={18} /></span>
            </div>,
            document.body,
          )}
        <h2 className="ux-heading">{lang==="EN"?"Appearance":"การแสดงผล"}</h2>
        <SettingsGlass>
          <article className="card appearance-setting">
            <div className="setting-row">
              <SettingLabel
                icon={dark ? Moon : Sun}
                tone={`settings-theme-icon ${dark ? "is-dark" : "is-light"}`}
                title={t("ธีมการแสดงผล")}
              >
                <small>{t("สลับ Light / Dark mode")}</small>
              </SettingLabel>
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
            <ArtPicker english={lang === "EN"} />
          </article>
        </SettingsGlass>
        <h2 className="ux-heading">{lang==="EN"?"Data & offline":"ข้อมูลและออฟไลน์"}</h2>
        <SettingsGlass>
          <TripImportSettings onImported={clearImportedTripsCache} />
        </SettingsGlass>
        {offlineSettings && (
          <SettingsGlass>{offlineSettings(lang === "EN")}</SettingsGlass>
        )}
        <SettingsGlass>
          <article className="card offline-documents-setting">
            <div className="setting-row">
              <SettingLabel
                icon={FolderOpen}
                tone="settings-documents-icon"
                title={t("เอกสารออฟไลน์")}
              >
                <OfflineDocumentUsage english={lang === "EN"} />
                <small>{t("ลบเอกสารที่ดาวน์โหลดไว้จากทุกทริปบนอุปกรณ์นี้")}</small>
              </SettingLabel>
              <AppButton
                variant="setting"
                type="button"
                onClick={clearAllOfflineDocuments}
              >
                {t("เคลียร์ทั้งหมด")}
              </AppButton>
            </div>
          </article>
        </SettingsGlass>
        <h2 className="ux-heading">{lang==="EN"?"System":"ระบบ"}</h2>
        {updateSettings && (
          <SettingsGlass>{updateSettings(lang === "EN")}</SettingsGlass>
        )}
        <SettingsGlass>
          <article className="card logout-setting">
            <div className="setting-row">
              <SettingLabel
                icon={LogOut}
                tone="settings-logout-icon"
                title={t("ออกจากระบบ")}
              >
                <small>{t("ออกจากบัญชีบนอุปกรณ์นี้")}</small>
              </SettingLabel>
              <AppButton
                onlineOnly
                variant="setting"
                type="button"
                className="settings-logout-btn"
                onClick={logout}
              >
                {t("ออกจากระบบ")}
              </AppButton>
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

export function SettingsScreen(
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
    if (props.demo) {
      props.demoAction?.();
      throw new Error("กรุณาเข้าสู่ระบบเพื่อเปลี่ยนรูปโปรไฟล์");
    }
    const form = new FormData();
    form.set("file", file);
    const response = await fetch("/api/me/avatar", {
      method: "POST",
      body: form,
    });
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
        <h2 className="ux-heading">{props.lang==="EN"?"Account":"บัญชี"}</h2>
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
