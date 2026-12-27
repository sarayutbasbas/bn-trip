"use client";
import { useState, useEffect } from "react";
import {
  type ParticipantModeValue,
  ParticipantMode,
  TripCompanions,
} from "./trip-companions";
import { isValidInvitationEmail } from "@/src/lib/invitation-email";
import { BottomSheet } from "@/src/components/bottom-sheet";
import {
  ParticipantInviteActions,
  ParticipantAccess,
} from "./participant-access";
import { CollaboratorsSkeleton } from "@/src/components/collaborators-skeleton";
import { DeleteButton, AppButton } from "@/src/components/ui/buttons";
import { LogOut } from "lucide-react";
import {
  type Trip,
  type Confirmation,
  useT,
  type Collaborator,
  CollaboratorAvatar,
} from "./bn-trip-app";

export function CollaboratorsSheet({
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
  const canInvite =
    trip.access_role === "owner" || trip.access_role === "admin";
  const [participantMode, setParticipantMode] =
    useState<ParticipantModeValue>("email");
  const [inviteAccess, setInviteAccess] = useState<"view" | "admin">(
    canManage ? "admin" : "view",
  );
  const [items, setItems] = useState<Collaborator[]>([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch(`/api/trips/${trip.id}/collaborators`)
      .then(async response => {
        const members = await response.json();
        if (!response.ok) throw new Error(members.error);
        setItems(members);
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
      setEmail("");
      onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "เพิ่มผู้ร่วมทริปไม่สำเร็จ");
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
  async function updateAccess(
    item: Collaborator,
    accessLevel: "view" | "admin",
  ) {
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
      notify(
        accessLevel === "admin"
          ? "เปลี่ยนสิทธิ์เป็น Admin แล้ว"
          : "เปลี่ยนสิทธิ์เป็น View แล้ว",
      );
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
  return (
    <BottomSheet
      className="collaborators-sheet"
      title={t("ผู้ร่วมทริป")}
      subtitle={t(
        canManage
          ? "กำหนด View สำหรับเพิ่มและแก้ไข หรือ Admin สำหรับลบข้อมูลได้ด้วย"
          : canInvite
            ? "เชิญผู้ร่วมทริปเพิ่ม หรือเลือกออกจากทริปนี้"
            : "ดูสมาชิกในทริป หรือเลือกออกจากทริปนี้",
      )}
      onClose={close}
      closeLabel={t("ยกเลิก")}
    >
      {canInvite && (
        <ParticipantMode
          value={participantMode}
          onChange={setParticipantMode}
        />
      )}
      <TripCompanions
        id={trip.id}
        editable={canInvite}
        mode={participantMode === "email" ? null : participantMode}
        onChanged={onChanged}
      />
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
          <ParticipantInviteActions
            value={inviteAccess}
            onChange={setInviteAccess}
            allowAdmin={canManage}
            busy={saving}
            disabled={!isValidInvitationEmail(email)}
          />
        </form>
      )}
      {error && <p className="login-error">{t(error)}</p>}
      <div className="collaborator-list">
        {loading ? (
          <CollaboratorsSkeleton
            count={
              trip.collaborator_count ??
              (trip.members || []).filter((member) => member.role !== "owner")
                .length
            }
            label={t("กำลังโหลด…")}
          />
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
                <ParticipantAccess
                  value={item.access_level || "view"}
                  onChange={(access) => void updateAccess(item, access)}
                  disabled={saving}
                  label={t(`กำหนดสิทธิ์ ${item.email}`)}
                />
              ) : (
                <span
                  className={`collaborator-access-badge is-${item.access_level}`}
                >
                  {item.access_level === "admin" ? "Admin" : "View"}
                </span>
              )}
              {canManage && (
                <DeleteButton
                  onlineOnly
                  type="button"
                  onClick={() => askRemove(item)}
                  aria-label={t("นำผู้ร่วมทริปออก")}
                />
              )}
            </div>
          ))
        ) : (
          <p className="collaborator-empty">{t("ยังไม่ได้เชิญผู้ร่วมทริปด้วยอีเมล")}</p>
        )}
      </div>
      {trip.access_role !== "owner" && (
        <AppButton
          onlineOnly
          variant="primary"
          type="button"
          className="collaborator-leave-btn"
          onClick={requestLeave}
        >
          <LogOut size={17} />
          {t("ออกจากทริป")}
        </AppButton>
      )}
    </BottomSheet>
  );
}
