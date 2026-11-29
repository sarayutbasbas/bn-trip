"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clapperboard, ExternalLink, FileVideo2, ImagePlus, Link2, LoaderCircle, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { AttachmentPreviewOverlay } from "@/src/components/attachment-preview-overlay";

type ShotFrame = { timeSeconds: number; label: string; imageUrl: string };
type ContentItem = {
  id: string;
  title: string;
  description: string;
  content_url: string;
  image_urls: string[];
  storyboard: ShotFrame[];
  sort_order: number;
};
type TripSummary = { id: string; name: string; destination: string; access_role?: string | null };
type CapturedFrame = { timeSeconds: number; label: string; dataUrl: string };

function fileFromDataUrl(dataUrl: string, name: string) {
  const [header, data] = dataUrl.split(",");
  const mime = header.match(/data:([^;]+)/)?.[1] || "image/jpeg";
  const bytes = Uint8Array.from(atob(data), character => character.charCodeAt(0));
  return new File([bytes], name, { type: mime });
}

function secondsLabel(seconds: number) {
  const value = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

async function captureVideoFrames(file: File, count = 6): Promise<CapturedFrame[]> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.src = objectUrl;
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("อ่านไฟล์วิดีโอนี้ไม่ได้"));
    });
    if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth || !video.videoHeight)
      throw new Error("ไม่พบภาพในวิดีโอ");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / video.videoWidth, 900 / video.videoHeight);
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("เตรียมพื้นที่สร้างภาพไม่สำเร็จ");
    const frames: CapturedFrame[] = [];
    for (let index = 0; index < count; index += 1) {
      const timeSeconds = video.duration < 1 ? 0 : Math.min(video.duration - 0.05, video.duration * ((index + 0.5) / count));
      await new Promise<void>((resolve, reject) => {
        video.onseeked = () => resolve();
        video.onerror = () => reject(new Error("อ่านภาพจากวิดีโอไม่สำเร็จ"));
        video.currentTime = timeSeconds;
      });
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push({ timeSeconds, label: `ช็อต ${index + 1}`, dataUrl: canvas.toDataURL("image/jpeg", 0.82) });
    }
    return frames;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

async function uploadImage(file: File) {
  const formData = new FormData();
  formData.set("file", file);
  const response = await fetch("/api/uploads", { method: "POST", body: formData });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "อัปโหลดรูปไม่สำเร็จ");
  return data.url as string;
}

export function TripContentsPage({ trip, demo = false }: { trip: TripSummary; demo?: boolean }) {
  const editable = !demo && trip.access_role !== "view";
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [contentUrl, setContentUrl] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [storyboard, setStoryboard] = useState<ShotFrame[]>([]);
  const [capturedFrames, setCapturedFrames] = useState<CapturedFrame[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; title: string } | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const apiUrl = `/api/trips/${trip.id}/contents`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(apiUrl, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "โหลด Contents ไม่สำเร็จ");
      setItems(Array.isArray(data.items) ? data.items : []);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "โหลด Contents ไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => { void load(); }, [load]);

  const resetEditor = () => {
    setEditorOpen(false); setEditingId(null); setTitle(""); setDescription(""); setContentUrl("");
    setImageUrls([]); setImageFiles([]); setStoryboard([]); setCapturedFrames([]); setVideoFile(null); setError("");
  };

  const openNew = () => { resetEditor(); setEditorOpen(true); };
  const openEdit = (item: ContentItem) => {
    setError(""); setEditingId(item.id); setTitle(item.title); setDescription(item.description || "");
    setContentUrl(item.content_url || ""); setImageUrls(item.image_urls || []); setImageFiles([]);
    setStoryboard(item.storyboard || []); setCapturedFrames([]); setVideoFile(null); setEditorOpen(true);
  };

  const makeStoryboard = async () => {
    if (!videoFile) return;
    setCapturing(true); setError("");
    try {
      const frames = await captureVideoFrames(videoFile);
      setCapturedFrames(frames);
      setStoryboard(frames.map(({ timeSeconds, label }) => ({ timeSeconds, label, imageUrl: "" })));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "สร้างภาพตัวอย่างจากวิดีโอไม่สำเร็จ");
    } finally { setCapturing(false); }
  };

  const saveContent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim()) { setError("ใส่ชื่อคอนเทนต์ก่อนนะ"); return; }
    setBusy(true); setError("");
    try {
      const uploadedImages = await Promise.all(imageFiles.map(uploadImage));
      const finalImages = [...imageUrls, ...uploadedImages];
      const finalStoryboard: ShotFrame[] = [];
      let capturedIndex = 0;
      for (const shot of storyboard) {
        if (shot.imageUrl) finalStoryboard.push(shot);
        else {
          const captured = capturedFrames[capturedIndex++];
          if (captured) finalStoryboard.push({
            timeSeconds: captured.timeSeconds,
            label: shot.label || captured.label,
            imageUrl: await uploadImage(fileFromDataUrl(captured.dataUrl, `shot-${capturedIndex}.jpg`)),
          });
        }
      }
      const endpoint = editingId ? `${apiUrl}/${editingId}` : apiUrl;
      const response = await fetch(endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, description, contentUrl, imageUrls: finalImages, storyboard: finalStoryboard }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "บันทึกไม่สำเร็จ");
      if (editingId) setItems(current => current.map(item => item.id === editingId ? data.item : item));
      else setItems(current => [...current, data.item]);
      resetEditor();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ");
    } finally { setBusy(false); }
  };

  const deleteContent = async (item: ContentItem) => {
    if (!window.confirm(`ลบ “${item.title}” ใช่ไหม?`)) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`${apiUrl}/${item.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ลบไม่สำเร็จ");
      setItems(current => current.filter(entry => entry.id !== item.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ลบไม่สำเร็จ");
    } finally { setBusy(false); }
  };

  const previews = useMemo(() => imageFiles.map(file => ({ file, url: URL.createObjectURL(file) })), [imageFiles]);
  useEffect(() => () => previews.forEach(preview => URL.revokeObjectURL(preview.url)), [previews]);

  return <main className="trip-contents-page">
    <header className="trip-contents-header">
      <Link href={`/trips/${trip.id}`} className="trip-contents-back" aria-label="กลับไปที่ทริป"><ArrowLeft size={20} /></Link>
      <div className="trip-contents-heading"><small>{trip.name || trip.destination}</small><h1>Contents</h1></div>
      {editable && <button type="button" className="trip-contents-add" onClick={openNew}><Plus size={18} /><span>เพิ่ม Content</span></button>}
    </header>
    <section className="trip-contents-intro">
      <div className="trip-contents-intro-icon"><Clapperboard size={22} /></div>
      <div><h2>ไอเดียคอนเทนต์ของทริป</h2><p>รวมรูปอ้างอิง ลิงก์วิดีโอ และภาพตัวอย่างช็อตที่อยากถ่ายไว้ที่เดียว</p></div>
      <strong>{items.length} รายการ</strong>
    </section>

    {error && !editorOpen && <p className="trip-contents-error" role="alert">{error}</p>}
    {loading ? <div className="trip-contents-loading"><LoaderCircle size={22} className="trip-contents-spin" />กำลังโหลด Contents…</div>
      : items.length === 0 ? <div className="trip-contents-empty"><div><Clapperboard size={30} /></div><h2>ยังไม่มีไอเดียคอนเทนต์</h2><p>เพิ่มลิงก์วิดีโอหรือรูปตัวอย่าง แล้วรวบรวมช็อตที่อยากถ่ายไว้ได้เลย</p>{editable && <button type="button" onClick={openNew}><Plus size={17} />เริ่มเพิ่ม Content</button>}</div>
      : <div className="trip-contents-grid">{items.map(item => {
        const expanded = expandedId === item.id;
        const cover = item.image_urls?.[0] || item.storyboard?.[0]?.imageUrl;
        return <article className={`trip-content-card${expanded ? " is-expanded" : ""}`} key={item.id}>
          <button className="trip-content-card-cover" type="button" onClick={() => setExpandedId(expanded ? null : item.id)} aria-label={expanded ? "ย่อรายละเอียด" : "ดูรายละเอียด"}>
            {cover ? <img src={cover} alt="ภาพอ้างอิง" /> : <span><Clapperboard size={30} /></span>}
            {item.storyboard?.length > 0 && <i><Sparkles size={12} />{item.storyboard.length} ช็อต</i>}
          </button>
          <div className="trip-content-card-body">
            <div className="trip-content-card-title"><h3>{item.title}</h3>{editable && <div><button type="button" onClick={() => openEdit(item)} aria-label="แก้ไข"><Pencil size={15} /></button><button type="button" className="is-danger" onClick={() => void deleteContent(item)} aria-label="ลบ"><Trash2 size={15} /></button></div>}</div>
            {item.description && <p className={expanded ? "" : "is-clamped"}>{item.description}</p>}
            {item.content_url && <a className="trip-content-link" href={item.content_url} target="_blank" rel="noreferrer"><Link2 size={15} />เปิดคอนเทนต์อ้างอิง<ExternalLink size={13} /></a>}
            {expanded && <>
              {(item.image_urls?.length > 0 || item.storyboard?.length > 0) && <div className="trip-content-media-grid">{[
                ...item.image_urls.map((url, index) => ({ imageUrl: url, label: `รูปอ้างอิง ${index + 1}`, timeSeconds: -1 })),
                ...item.storyboard.map(shot => ({ ...shot, label: shot.label || `ช็อต ${secondsLabel(shot.timeSeconds)}` })),
              ].map((shot, index) => <div className="trip-content-shot" key={`${shot.imageUrl}-${index}`}><button type="button" className="trip-content-shot-zoom" onClick={() => setPreview({ url: shot.imageUrl, title: shot.label })} aria-label={`ขยายภาพ ${shot.label}`}><img src={shot.imageUrl} alt={shot.label} /></button><span>{shot.timeSeconds < 0 ? shot.label : `${secondsLabel(shot.timeSeconds)} · ${shot.label}`}</span></div>)}</div>}
              <button type="button" className="trip-content-collapse" onClick={() => setExpandedId(null)}>ย่อรายละเอียด</button>
            </>}
            {!expanded && (item.storyboard?.length > 0 || item.image_urls?.length > 1) && <button type="button" className="trip-content-more" onClick={() => setExpandedId(item.id)}>ดูภาพและรายการช็อต <span>›</span></button>}
          </div>
        </article>;
      })}</div>}

    {editorOpen && <div className="trip-content-modal-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && !busy && resetEditor()}>
      <section className="trip-content-modal" role="dialog" aria-modal="true" aria-labelledby="trip-content-modal-title">
        <header><div><small>{editingId ? "แก้ไขรายการ" : "ไอเดียใหม่"}</small><h2 id="trip-content-modal-title">{editingId ? "แก้ไข Content" : "เพิ่ม Content"}</h2></div><button type="button" onClick={resetEditor} disabled={busy} aria-label="ปิด"><X size={19} /></button></header>
        <form onSubmit={event => void saveContent(event)}>
          <label className="trip-content-field"><span>ชื่อคอนเทนต์ <b>*</b></span><input autoFocus value={title} onChange={event => setTitle(event.target.value)} maxLength={160} placeholder="เช่น เดินเล่น The Bund ตอนกลางคืน" /></label>
          <label className="trip-content-field"><span>โน้ต / รายละเอียด</span><textarea value={description} onChange={event => setDescription(event.target.value)} rows={3} maxLength={4000} placeholder="บรรยากาศ มุมกล้อง พร็อพ หรือรายละเอียดที่อยากจำ" /></label>
          <label className="trip-content-field"><span>ลิงก์คอนเทนต์อ้างอิง</span><div className="trip-content-url-input"><Link2 size={16} /><input type="url" value={contentUrl} onChange={event => setContentUrl(event.target.value)} placeholder="วางลิงก์ YouTube, TikTok, Instagram หรือเว็บอื่น" /></div></label>
          <div className="trip-content-upload-row">
            <button type="button" className="trip-content-upload" onClick={() => imageInput.current?.click()}><ImagePlus size={18} /><span>เพิ่มรูป</span><small>หลายรูปได้</small></button>
            <input ref={imageInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={event => { setImageFiles(current => [...current, ...Array.from(event.target.files || [])]); event.target.value = ""; }} />
            <button type="button" className="trip-content-upload" onClick={() => videoInput.current?.click()}><FileVideo2 size={18} /><span>เลือกวิดีโอ</span><small>ตัดภาพตัวอย่าง 6 ช็อต</small></button>
            <input ref={videoInput} type="file" accept="video/*" hidden onChange={event => { setVideoFile(event.target.files?.[0] || null); setCapturedFrames([]); event.target.value = ""; }} />
          </div>
          {videoFile && <div className="trip-content-video-selected"><FileVideo2 size={16} /><span>{videoFile.name}</span><button type="button" onClick={() => { setVideoFile(null); setCapturedFrames([]); setStoryboard(current => current.filter(shot => shot.imageUrl)); }}>ล้าง</button></div>}
          {videoFile && <button type="button" className="trip-content-extract" onClick={() => void makeStoryboard()} disabled={capturing || busy}>{capturing ? <><LoaderCircle className="trip-contents-spin" size={16} />กำลังแยกภาพ…</> : <><Sparkles size={16} />ตัดภาพตัวอย่างจากวิดีโอ</>}</button>}
          <p className="trip-content-hint">ลิงก์เก็บไว้เปิดดูได้ทุกแพลตฟอร์ม ส่วนการตัดภาพตัวอย่างให้เลือกไฟล์วิดีโอจากเครื่อง ระบบจะเก็บเฉพาะภาพที่ตัดได้ ไม่อัปโหลดวิดีโอ</p>
          {(imageUrls.length > 0 || previews.length > 0) && <div className="trip-content-pending-images">{imageUrls.map((url, index) => <div key={url}><img src={url} alt="รูปเดิม" /><button type="button" onClick={() => setImageUrls(current => current.filter((_, itemIndex) => itemIndex !== index))} aria-label="เอารูปออก"><X size={13} /></button></div>)}{previews.map(({ file, url }, index) => <div key={`${file.name}-${index}`}><img src={url} alt={file.name} /><button type="button" onClick={() => setImageFiles(current => current.filter((_, itemIndex) => itemIndex !== index))} aria-label="เอารูปออก"><X size={13} /></button></div>)}</div>}
          {storyboard.length > 0 && <div className="trip-content-storyboard"><div className="trip-content-storyboard-heading"><strong>ภาพตัวอย่างช็อต</strong><span>{storyboard.length} ภาพ · แตะเพื่อขยาย</span></div><div className="trip-content-storyboard-grid">{storyboard.map((shot, index) => { const imageUrl = shot.imageUrl || capturedFrames[index]?.dataUrl || ""; return <div className="trip-content-shot-edit" key={`${shot.imageUrl}-${shot.timeSeconds}-${index}`}><button type="button" className="trip-content-shot-zoom" onClick={() => imageUrl && setPreview({ url: imageUrl, title: shot.label || `ช็อต ${index + 1}` })} aria-label={`ขยายภาพช็อต ${index + 1}`}><img src={imageUrl} alt={`ช็อต ${index + 1}`} /></button><span>{secondsLabel(shot.timeSeconds)}</span><input value={shot.label} onChange={event => setStoryboard(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row))} aria-label={`ชื่อช็อต ${index + 1}`} /></div>; })}</div></div>}
          {error && <p className="trip-contents-error" role="alert">{error}</p>}
          <div className="trip-content-modal-actions"><button type="button" onClick={resetEditor} disabled={busy}>ยกเลิก</button><button type="submit" disabled={busy || capturing}>{busy ? <><LoaderCircle size={16} className="trip-contents-spin" />กำลังบันทึก…</> : editingId ? "บันทึกการแก้ไข" : "บันทึก Content"}</button></div>
        </form>
      </section>
    </div>}
    {preview && <AttachmentPreviewOverlay preview={{ url: preview.url, title: preview.title, mimeType: "image/jpeg" }} onClose={() => setPreview(null)} closeLabel="ปิดภาพ" />}
  </main>;
}
