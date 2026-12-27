"use client";

import { EditButton } from "./ui/buttons";
import { OnlineButton } from "@/src/components/online-controls";
import { useRef, useState, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { SquareImageCropper } from "./square-image-cropper";
import { AttachmentPreviewOverlay } from "./attachment-preview-overlay";

export function ProfileAvatarEditor({ children, save, imageUrl }: { children: ReactNode; save: (file: File) => Promise<void>; imageUrl?: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [crop, setCrop] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);
  async function upload(file: File) {
    setCrop(null); setBusy(true); setError("");
    try { await save(file); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "บันทึกรูปไม่สำเร็จ"); }
    finally { setBusy(false); }
  }
  return <div className="profile-avatar-editor">
    <div style={{ position: "relative" }}>
    <OnlineButton type="button" className="profile-avatar-upload" onClick={() => setPreview(true)} disabled={!imageUrl || busy} aria-label="ดูรูปโปรไฟล์" aria-busy={busy}>
      {children}
      {busy && <span className="profile-avatar-loading" role="status" aria-label="กำลังบันทึกรูปโปรไฟล์"><LoaderCircle size={25} /></span>}
    </OnlineButton>
    <EditButton onlineOnly type="button" className="profile-avatar-pencil" onClick={() => input.current?.click()} disabled={busy} aria-label="เปลี่ยนรูปโปรไฟล์" aria-busy={busy} />
    </div>
    <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
      const file = event.target.files?.[0]; event.target.value = "";
      if (!file) return;
      setError("");
      if (!["image/jpeg","image/png","image/webp"].includes(file.type)) { setError("รองรับ JPG, PNG และ WebP"); return; }
      if (file.size > 20 * 1024 * 1024) { setError("กรุณาเลือกรูปขนาดไม่เกิน 20 MB"); return; }
      setCrop(file);
    }} />
    {error && <small role="alert">{error}</small>}
    {crop && <SquareImageCropper file={crop} circular onClose={() => setCrop(null)} onApply={file => void upload(file)} />}
    {preview && imageUrl && <AttachmentPreviewOverlay preview={{ url: imageUrl, title: "รูปโปรไฟล์", mimeType: "image/jpeg" }} onClose={() => setPreview(false)} closeLabel="ปิดรูป" />}
  </div>;
}
