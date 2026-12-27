"use client";

import "./trip-contents-page.css";
import "./trip-contents.css";
import { DecisionDialog } from "./decision-dialog";
import { TripSectionEmpty } from "./trip-section-empty";
import {
  AppButton,
  AddButton,
  BackButton,
  ClearButton,
  CompactDeleteButton,
  EditButton,
} from "@/src/components/ui/buttons";
import { useOnline, OnlineAnchor } from "@/src/components/online-controls";
import { BottomSheet } from "./bottom-sheet";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  Clapperboard,
  ExternalLink,
  FileVideo2,
  ImagePlus,
  Link2,
  LoaderCircle,
  Check,
  Play,
  Trash2,
  Camera,
  ChevronDown,
  Bookmark,
} from "lucide-react";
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
type TripSummary = {
  id: string;
  name: string;
  destination: string;
  access_role?: string | null;
};
type CapturedFrame = { timeSeconds: number; label: string; dataUrl: string };

function fileFromDataUrl(dataUrl: string, name: string) {
  const [header, data] = dataUrl.split(",");
  const mime = header.match(/data:([^;]+)/)?.[1] || "image/jpeg";
  const bytes = Uint8Array.from(atob(data), (character) =>
    character.charCodeAt(0),
  );
  return new File([bytes], name, { type: mime });
}

function secondsLabel(seconds: number) {
  const value = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

async function captureVideoFrames(
  file: File,
  count = 6,
): Promise<CapturedFrame[]> {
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
    if (
      !Number.isFinite(video.duration) ||
      video.duration <= 0 ||
      !video.videoWidth ||
      !video.videoHeight
    )
      throw new Error("ไม่พบภาพในวิดีโอ");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / video.videoWidth, 900 / video.videoHeight);
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("เตรียมพื้นที่สร้างภาพไม่สำเร็จ");
    const frames: CapturedFrame[] = [];
    for (let index = 0; index < count; index += 1) {
      const timeSeconds =
        video.duration < 1
          ? 0
          : Math.min(
              video.duration - 0.05,
              video.duration * ((index + 0.5) / count),
            );
      await new Promise<void>((resolve, reject) => {
        video.onseeked = () => resolve();
        video.onerror = () => reject(new Error("อ่านภาพจากวิดีโอไม่สำเร็จ"));
        video.currentTime = timeSeconds;
      });
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push({
        timeSeconds,
        label: `ช็อต ${index + 1}`,
        dataUrl: canvas.toDataURL("image/jpeg", 0.82),
      });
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
  const response = await fetch("/api/uploads", {
    method: "POST",
    body: formData,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "อัปโหลดรูปไม่สำเร็จ");
  return data.url as string;
}

// A portable checklist line in the existing shared note keeps older clients readable.
const completed = "[✓ ถ่ายแล้ว]";
const isDone = (item: ContentItem) =>
  item.description === completed ||
  item.description?.startsWith(completed + "\n");
const note = (item: ContentItem) =>
  isDone(item)
    ? item.description.slice(completed.length + 1)
    : item.description || "";
const withStatus = (text: string, done: boolean) =>
  [done ? completed : "", text.trim()].filter(Boolean).join("\n");

function clipInfo(value: string) {
  const input = value.trim();
  if (!input) return null;
  try {
    const url = new URL(
      /^https?:\/\//i.test(input) ? input : "https://" + input,
    );
    if (
      !url.hostname.includes(".") ||
      url.username ||
      url.password ||
      url.href.length > 2000
    )
      return null;
    const host = url.hostname.replace(/^www\./, "");
    const matches = (domain: string) =>
      host === domain || host.endsWith("." + domain);
    const [label, tone] =
      matches("instagram.com") || matches("instagr.am")
        ? ["Instagram", "ig"]
        : matches("facebook.com") || matches("fb.watch") || matches("fb.com")
          ? ["Facebook", "fb"]
          : matches("tiktok.com")
            ? ["TikTok", "tt"]
            : matches("youtube.com") || matches("youtu.be")
              ? ["YouTube", "yt"]
              : [host, "web"];
    const slug = url.pathname.split("/").filter(Boolean).pop();
    const hint =
      url.searchParams.get("v") || slug || url.searchParams.get("id");
    return {
      label,
      tone,
      href: url.href,
      thumbnail: tone==="yt" && hint && /^[a-zA-Z0-9_-]{11}$/.test(hint) ? "https://i.ytimg.com/vi/"+hint+"/mqdefault.jpg" : "",
      title: (`คลิป ${label}` + (hint ? " · " + hint : "")).slice(0, 160),
    };
  } catch {
    return null;
  }
}

function ClipFlags({storageKey}:{storageKey:string}){
  const [flags,setFlags]=useState(()=>{try{return Number(localStorage.getItem(storageKey))||0}catch{return 0}});
  const [failed,setFailed]=useState(false);
  return <div className="ux-row" aria-label="สถานะส่วนตัวในเครื่อง">
    {["ดูแล้ว","นำไปสร้างแผนแล้ว"].map((title,index)=>{
      const bit=1<<index;
      return <button type="button" key={title} aria-pressed={Boolean(flags&bit)} onClick={()=>{
        const value=flags^bit;
        try{localStorage.setItem(storageKey,String(value));setFlags(value);setFailed(false)}catch{setFailed(true)}
      }}>{flags&bit?"✓ ":""}{title}</button>
    })}
    {failed && <small role="alert">บันทึกในเครื่องไม่ได้</small>}
  </div>
}
export function TripContentsPage({
  accountId,
  trip,
  demo = false,
  initialItems,
}: {
  accountId?: string;
  trip: TripSummary;
  demo?: boolean;
  initialItems?: ContentItem[];
}) {
  const editable = !demo && trip.access_role !== "view";
  const [items, setItems] = useState<ContentItem[]>(initialItems ?? []);
  const [loading, setLoading] = useState(!initialItems);
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");
  const [done, setDone] = useState(false);
  const [remove, setRemove] = useState<ContentItem | null>(null);
  const revision = useRef(0);
  const finished = items.filter(isDone).length;
  const visible = items
    .filter(
      (item) =>
        filter === "all" || Boolean(isDone(item)) === (filter === "done"),
    )
    .sort(
      (a, b) =>
        Number(Boolean(isDone(a))) - Number(Boolean(isDone(b))) ||
        b.sort_order - a.sort_order,
    );
  const online = useOnline();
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
  const [preview, setPreview] = useState<{ url: string; title: string } | null>(
    null,
  );
  const imageInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const apiUrl = `/api/trips/${trip.id}/contents`;

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const before = revision.current;
    async function read() {
      try {
        const response = await fetch(apiUrl, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await response.json();
        if (controller.signal.aborted || before !== revision.current) return;
        if (!response.ok) {
          if ([403, 404].includes(response.status)) setItems([]);
          throw Error(data.error || "โหลดคอนเทนต์ไม่สำเร็จ");
        }
        setItems(data.items ?? []);
        setError("");
      } catch (e) {
        if (!controller.signal.aborted && before === revision.current)
          setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void read();
    return () => controller.abort();
  }, [apiUrl, online, retry]);

  const changeStatus = async (item: ContentItem) => {
    const description = withStatus(note(item), !isDone(item));
    if (description.length > 4000) {
      setError("กรุณาย่อโน้ตก่อนเปลี่ยนสถานะ");
      return;
    }
    revision.current++;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(apiUrl + "/" + item.id, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: item.title,
          description,
          contentUrl: item.content_url,
          imageUrls: item.image_urls,
          storyboard: item.storyboard,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "เปลี่ยนสถานะไม่สำเร็จ");
      setItems((old) =>
        old.map((entry) => (entry.id === item.id ? data.item : entry)),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const resetEditor = () => {
    setDone(false);
    setEditorOpen(false);
    setEditingId(null);
    setTitle("");
    setDescription("");
    setContentUrl("");
    setImageUrls([]);
    setImageFiles([]);
    setStoryboard([]);
    setCapturedFrames([]);
    setVideoFile(null);
    setError("");
  };

  const openNew = () => {
    resetEditor();
    setEditorOpen(true);
  };
  const openEdit = (item: ContentItem) => {
    setError("");
    setEditingId(item.id);
    setTitle(item.title);
    setDone(Boolean(isDone(item)));
    setDescription(note(item));
    setContentUrl(item.content_url || "");
    setImageUrls(item.image_urls || []);
    setImageFiles([]);
    setStoryboard(item.storyboard || []);
    setCapturedFrames([]);
    setVideoFile(null);
    setEditorOpen(true);
  };

  const makeStoryboard = async () => {
    if (!videoFile) return;
    setCapturing(true);
    setError("");
    try {
      const frames = await captureVideoFrames(videoFile);
      setCapturedFrames(frames);
      setStoryboard(
        frames.map(({ timeSeconds, label }) => ({
          timeSeconds,
          label,
          imageUrl: "",
        })),
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "สร้างภาพตัวอย่างจากวิดีโอไม่สำเร็จ",
      );
    } finally {
      setCapturing(false);
    }
  };

  const saveContent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clip = clipInfo(contentUrl);
    if (contentUrl.trim() && !clip) {
      setError("ตรวจสอบลิงก์คลิปอีกครั้ง");
      return;
    }
    if (!title.trim() && !clip) {
      setError("วางลิงก์หรือตั้งชื่อไอเดียก่อนบันทึก");
      return;
    }
    if (withStatus(description, done).length > 4000) {
      setError("กรุณาย่อโน้ตก่อนบันทึก");
      return;
    }
    if (imageUrls.length + imageFiles.length > 20) {
      setError("เพิ่มรูปได้ไม่เกิน 20 รูป");
      return;
    }
    revision.current++;
    setBusy(true);
    setError("");
    try {
      const uploadedImages = await Promise.all(imageFiles.map(uploadImage));
      const finalImages = [...imageUrls, ...uploadedImages];
      const finalStoryboard: ShotFrame[] = [];
      let capturedIndex = 0;
      for (const shot of storyboard) {
        if (shot.imageUrl) finalStoryboard.push(shot);
        else {
          const captured = capturedFrames[capturedIndex++];
          if (captured)
            finalStoryboard.push({
              timeSeconds: captured.timeSeconds,
              label: shot.label || captured.label,
              imageUrl: await uploadImage(
                fileFromDataUrl(captured.dataUrl, `shot-${capturedIndex}.jpg`),
              ),
            });
        }
      }
      const endpoint = editingId ? `${apiUrl}/${editingId}` : apiUrl;
      const response = await fetch(endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || clip?.title,
          description: withStatus(description, done),
          contentUrl: clip?.href || "",
          imageUrls: finalImages,
          storyboard: finalStoryboard,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "บันทึกไม่สำเร็จ");
      if (editingId)
        setItems((current) =>
          current.map((item) => (item.id === editingId ? data.item : item)),
        );
      else setItems((current) => [...current, data.item]);
      if (filter !== "all") setFilter(done ? "done" : "todo");
      resetEditor();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const deleteContent = async (item: ContentItem) => {
    revision.current++;
    setRemove(null);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${apiUrl}/${item.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "ลบไม่สำเร็จ");
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      if (editingId === item.id) resetEditor();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const previews = useMemo(
    () => imageFiles.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [imageFiles],
  );
  useEffect(
    () => () => previews.forEach((preview) => URL.revokeObjectURL(preview.url)),
    [previews],
  );

  const poster = imageUrls[0] || previews[0]?.url || storyboard[0]?.imageUrl || capturedFrames[0]?.dataUrl;
  const clip = clipInfo(contentUrl);
  return (
    <main className="trip-contents-page clip-library">
      <header className="trip-contents-header">
        <BackButton
          href={`/trips/${trip.id}`}
          className="trip-contents-back"
          aria-label="กลับไปที่ทริป"
        />
        <div className="trip-contents-heading">
          <small>{trip.name || trip.destination}</small>
          <h1>คอนเทนต์</h1>
        </div>
        {editable && (
          <AddButton
            onlineOnly
            disabled={busy || loading}
            className="trip-contents-add"
            aria-label="เพิ่มคอนเทนต์"
            onClick={openNew}
          />
        )}
      </header>
      <section className="clip-plan trip-panel-art">
        <div>
          <Camera size={20} />
          <strong>
            {items.length
              ? finished === items.length
                ? "ถ่ายครบแล้ว"
                : `ยังต้องถ่าย ${items.length - finished} คลิป`
              : "ไอเดียที่อยากถ่าย"}
          </strong>
          <small>
            {finished} / {items.length}
          </small>
        </div>
        <progress
          aria-label="ถ่ายแล้ว"
          max={items.length || 1}
          value={finished}
        />
        <p>
          {!online
            ? "ออฟไลน์ · ต่ออินเทอร์เน็ตเพื่อดูคลิปหรือแก้ไข"
            : !items.length
              ? "เก็บลิงก์จาก Instagram, Facebook หรือ TikTok พร้อมจดมุมที่อยากถ่าย"
              : finished === items.length
                ? "เพิ่มไอเดียใหม่ได้จากปุ่มบวก"
                : "แตะรูปเพื่อดูต้นฉบับ แล้วเช็กเมื่อถ่ายเสร็จ"}
        </p>
      </section>
      {!!items.length && (
        <div className="clip-filters" role="group" aria-label="สถานะการถ่าย">
          {(["all", "todo", "done"] as const).map((key, i) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {["ทั้งหมด", "ต้องถ่าย", "ถ่ายแล้ว"][i]}{" "}
              <b>{[items.length, items.length - finished, finished][i]}</b>
            </button>
          ))}
        </div>
      )}
      {error && !editorOpen && (
        <p className="trip-contents-error" role="alert">
          {error}{" "}
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            disabled={!online}
          >
            ลองโหลดใหม่
          </button>
        </p>
      )}
      {loading ? (
        <div className="trip-contents-loading">
          <LoaderCircle size={22} className="trip-contents-spin" />
          กำลังเปิดคลังคลิป…
        </div>
      ) : !visible.length ? (
        <TripSectionEmpty
          icon={<Clapperboard size={25} />}
          title={
            items.length
              ? filter === "todo"
                ? "ถ่ายครบแล้ว"
                : "ยังไม่มีคลิปที่ถ่ายแล้ว"
              : "เก็บคลิปแรกของทริป"
          }
          description={
            items.length
              ? "เลือกทั้งหมดเพื่อดูไอเดียในทริป"
              : "คัดลอกลิงก์จากปุ่มแชร์ของคลิป แล้ววางที่นี่"
          }
          onlineOnly
          action={editable ? "เพิ่มคอนเทนต์" : undefined}
          onClick={openNew}
        />
      ) : (
        <div className="clip-list">
          {visible.map((item) => {
            const expanded = expandedId === item.id;
            const cover =
              item.image_urls?.[0] || item.storyboard?.[0]?.imageUrl;
            const source = clipInfo(item.content_url);
            const art = cover ? (
              <img loading="lazy" src={cover} alt="" />
            ) : source?.thumbnail && online ? (
              <img key={source.thumbnail} loading="lazy" referrerPolicy="no-referrer" src={source.thumbnail} alt="" onError={e=>{e.currentTarget.hidden=true}}/>
            ) : (
              <Clapperboard size={36} />
            );
            return (
              <article
                className="clip-card"
                key={item.id}
                data-tone={source?.tone || "web"}
              >
                <div className="clip-main">
                  {source ? (
                    <OnlineAnchor
                      className="clip-art"
                      href={source.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={"เปิดคลิป " + item.title}
                    >
                      {art}
                      <i>
                        <Play size={18} fill="currentColor" />
                      </i>
                    </OnlineAnchor>
                  ) : (
                    <button
                      className="clip-art"
                      disabled={!cover && (!editable || !online || busy)}
                      onClick={() =>
                        cover
                          ? setPreview({ url: cover, title: item.title })
                          : openEdit(item)
                      }
                      aria-label="ดูไอเดีย"
                    >
                      {art}
                    </button>
                  )}
                  <div className="clip-copy">
                    <div className="clip-source">
                      <span>{source?.label || "ไอเดีย"}</span>
                      {editable && (
                        <EditButton
                          onlineOnly
                          disabled={busy}
                          onClick={() => openEdit(item)}
                          aria-label="แก้ไขคอนเทนต์"
                        />
                      )}
                    </div>
                    <h2>{item.title}</h2>
                    {note(item) && <p>{note(item)}</p>}
                    {source && (
                      <OnlineAnchor
                        className="clip-open"
                        href={source.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        ดูคลิป <ExternalLink size={15} />
                      </OnlineAnchor>
                    )}
                  </div>
                </div>
                <ClipFlags storageKey={["clip",accountId,trip.id,item.id].join(":")}/>
                <div className="clip-tools">
                  <AppButton
                    onlineOnly
                    variant="quiet"
                    className="clip-check"
                    disabled={busy || !editable}
                    aria-pressed={!!isDone(item)}
                    onClick={() => void changeStatus(item)}
                  >
                    {isDone(item) ? (
                      <Check size={16} />
                    ) : (
                      <Bookmark size={16} />
                    )}
                    {isDone(item) ? "ถ่ายแล้ว" : "ต้องถ่าย"}
                  </AppButton>
                  {cover && (
                    <button
                      type="button"
                      className="clip-more"
                      aria-expanded={expanded}
                      onClick={() => setExpandedId(expanded ? null : item.id)}
                    >
                      ภาพและช็อต <ChevronDown size={14} />
                    </button>
                  )}
                  {editable && (
                    <CompactDeleteButton
                      onlineOnly
                      disabled={busy}
                      onClick={() => setRemove(item)}
                      aria-label="ลบคอนเทนต์"
                    />
                  )}
                </div>
                {expanded && (
                  <>
                    {(item.image_urls?.length > 0 ||
                      item.storyboard?.length > 0) && (
                      <div className="trip-content-media-grid">
                        {[
                          ...item.image_urls.map((url, index) => ({
                            imageUrl: url,
                            label: `รูปอ้างอิง ${index + 1}`,
                            timeSeconds: -1,
                          })),
                          ...item.storyboard.map((shot) => ({
                            ...shot,
                            label:
                              shot.label ||
                              `ช็อต ${secondsLabel(shot.timeSeconds)}`,
                          })),
                        ].map((shot, index) => (
                          <div
                            className="trip-content-shot"
                            key={`${shot.imageUrl}-${index}`}
                          >
                            <button
                              type="button"
                              className="trip-content-shot-zoom"
                              onClick={() =>
                                setPreview({
                                  url: shot.imageUrl,
                                  title: shot.label,
                                })
                              }
                              aria-label={`ขยายภาพ ${shot.label}`}
                            >
                              <img src={shot.imageUrl} alt={shot.label} />
                            </button>
                            <span>
                              {shot.timeSeconds < 0
                                ? shot.label
                                : `${secondsLabel(shot.timeSeconds)} · ${shot.label}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
      {remove && (
        <DecisionDialog
          heading="ลบคอนเทนต์?"
          description={remove.title}
          icon={<Trash2 />}
          confirmLabel="ลบ"
          cancelLabel="ยกเลิก"
          onCancel={() => setRemove(null)}
          onConfirm={() => void deleteContent(remove)}
        />
      )}
      {editorOpen && (
        <BottomSheet
          title={editingId ? "แก้ไขคอนเทนต์" : "เพิ่มคอนเทนต์"}
          subtitle={trip.name}
          busy={busy || capturing}
          onClose={resetEditor}
          onSubmit={saveContent}
          deleteLabel="ลบคอนเทนต์"
          deleteDisabled={!online || busy || capturing}
          onDelete={editable && editingId ? () => setRemove(items.find(item=>item.id===editingId) ?? null) : undefined}
          submitDisabled={!online || busy || capturing}
          submitLabel={busy ? "กำลังบันทึก…" : "บันทึกคอนเทนต์"}
        >
          <div className="trip-content-modal clip-form">
            <div className="clip-link-panel">
              <label htmlFor="clip-link"><Link2 size={18}/>ลิงก์คลิป
                {clip && <span><Check size={14}/>{clip.label}</span>}
              </label>
              <div className="trip-content-url-input">
                <input
                  id="clip-link"
                  aria-describedby="clip-link-help"
                  enterKeyHint="next"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={contentUrl}
                  onChange={(event) => setContentUrl(event.target.value)}
                  onPaste={(event) => {
                    const url = event.clipboardData
                      .getData("text")
                      .match(/https?:\/\/[^\s<>"']+/i)?.[0];
                    if (url) {
                      event.preventDefault();
                      setContentUrl(url);
                    }
                  }}
                  placeholder="วางลิงก์จากปุ่มแชร์"
                />
                {contentUrl && <ClearButton type="button" aria-label="ล้างลิงก์" onClick={() => setContentUrl("")}/>}
              </div>
              <small id="clip-link-help">{clip ? "ใช้ชื่อคลิปอัตโนมัติได้ หรือพิมพ์ชื่อเองด้านล่าง" : "วางลิงก์เพื่อบันทึก หรือจดไอเดียด้วยชื่ออย่างเดียว"}</small>
            </div>
            {clip &&
              items.some(
                (item) =>
                  item.id !== editingId &&
                  clipInfo(item.content_url)?.href === clip.href,
              ) && (
                <p className="trip-contents-error" role="status">
                  เคยเก็บคลิปนี้ไว้แล้วในทริป
                </p>
              )}
            <label className="trip-content-field">
              <span>ชื่อไอเดีย{clip ? " (ไม่บังคับ)" : ""}</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={160}
                placeholder={clip?.title || "เช่น เปลี่ยนชุดบนรถไฟ"}
              />
            </label>
            <label className="trip-content-field">
              <span>ต้องทำอะไรต่อ</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                maxLength={4000}
                placeholder="เช่น ถ่ายมุมกว้างตอนรถไฟเข้าชานชาลา"
              />
            </label>
            <label className="clip-done">
              <input
                type="checkbox"
                checked={done}
                onChange={(e) => setDone(e.target.checked)}
              />
              <span>ถ่ายแล้ว</span>
            </label>
            <div className="trip-content-upload-row">
              <button
                type="button"
                className="trip-content-upload"
                onClick={() => imageInput.current?.click()}
              >
                <ImagePlus size={18} />
                <span>เพิ่มรูป</span>
                <small>หลายรูปได้</small>
              </button>
              <input
                ref={imageInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                hidden
                onChange={(event) => {
                  const files = Array.from(event.currentTarget.files || []);
                  event.currentTarget.value = "";
                  setImageFiles(current => [...current, ...files]);
                }}
              />
              <button
                type="button"
                className="trip-content-upload"
                onClick={() => videoInput.current?.click()}
              >
                <FileVideo2 size={18} />
                <span>เลือกวิดีโอ</span>
                <small>ตัดภาพตัวอย่าง 6 ช็อต</small>
              </button>
              <input
                ref={videoInput}
                type="file"
                accept="video/*"
                hidden
                onChange={(event) => {
                  setVideoFile(event.target.files?.[0] || null);
                  setCapturedFrames([]);
                  event.target.value = "";
                }}
              />
            </div>
            {videoFile && (
              <div className="trip-content-video-selected">
                <FileVideo2 size={16} />
                <span>{videoFile.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setVideoFile(null);
                    setCapturedFrames([]);
                    setStoryboard((current) =>
                      current.filter((shot) => shot.imageUrl),
                    );
                  }}
                >
                  ล้าง
                </button>
              </div>
            )}
            {videoFile && (
              <button
                type="button"
                className="trip-content-extract"
                onClick={() => void makeStoryboard()}
                disabled={capturing || busy}
              >
                {capturing ? (
                  <>
                    <LoaderCircle className="trip-contents-spin" size={16} />
                    กำลังแยกภาพ…
                  </>
                ) : (
                  <>
                    <Clapperboard size={16} />
                    ตัดภาพตัวอย่างจากวิดีโอ
                  </>
                )}
              </button>
            )}
            <p className="trip-content-hint">
              ระบบเก็บเฉพาะภาพตัวอย่างจากวิดีโอ ไฟล์วิดีโอจะอยู่ในเครื่อง
            </p>
            {poster && (
              <div className="clip-form-preview">
                <div className="clip-art">
                  <img src={poster} alt="ตัวอย่างปกคลิป" />
                  {clip && <i><Play size={18} fill="currentColor" /></i>}
                </div>
                <div><strong>ตัวอย่างปกคลิป</strong><small>ใช้ภาพแรกเป็นปกแนวนอน 16:9</small></div>
              </div>
            )}
            {(imageUrls.length > 0 || previews.length > 0) && (
              <div className="trip-content-pending-images">
                {imageUrls.map((url, index) => (
                  <div key={url}>
                    <img src={url} alt="รูปเดิม" />
                    <ClearButton
                      type="button"
                      onClick={() =>
                        setImageUrls((current) =>
                          current.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                      aria-label="เอารูปออก"
                    />
                  </div>
                ))}
                {previews.map(({ file, url }, index) => (
                  <div key={`${file.name}-${index}`}>
                    <img src={url} alt={file.name} />
                    <ClearButton
                      type="button"
                      onClick={() =>
                        setImageFiles((current) =>
                          current.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                      aria-label="เอารูปออก"
                    />
                  </div>
                ))}
              </div>
            )}
            {storyboard.length > 0 && (
              <div className="trip-content-storyboard">
                <div className="trip-content-storyboard-heading">
                  <strong>ภาพตัวอย่างช็อต</strong>
                  <span>{storyboard.length} ภาพ · แตะเพื่อขยาย</span>
                </div>
                <div className="trip-content-storyboard-grid">
                  {storyboard.map((shot, index) => {
                    const imageUrl =
                      shot.imageUrl || capturedFrames[index]?.dataUrl || "";
                    return (
                      <div
                        className="trip-content-shot-edit"
                        key={`${shot.imageUrl}-${shot.timeSeconds}-${index}`}
                      >
                        <button
                          type="button"
                          className="trip-content-shot-zoom"
                          onClick={() =>
                            imageUrl &&
                            setPreview({
                              url: imageUrl,
                              title: shot.label || `ช็อต ${index + 1}`,
                            })
                          }
                          aria-label={`ขยายภาพช็อต ${index + 1}`}
                        >
                          <img src={imageUrl} alt={`ช็อต ${index + 1}`} />
                        </button>
                        <span>{secondsLabel(shot.timeSeconds)}</span>
                        <input
                          value={shot.label}
                          onChange={(event) =>
                            setStoryboard((current) =>
                              current.map((row, rowIndex) =>
                                rowIndex === index
                                  ? { ...row, label: event.target.value }
                                  : row,
                              ),
                            )
                          }
                          aria-label={`ชื่อช็อต ${index + 1}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {error && (
              <p className="trip-contents-error" role="alert">
                {error}
              </p>
            )}
          </div>
        </BottomSheet>
      )}
      {preview && (
        <AttachmentPreviewOverlay
          preview={{
            url: preview.url,
            title: preview.title,
            mimeType: "image/jpeg",
          }}
          onClose={() => setPreview(null)}
          closeLabel="ปิดภาพ"
        />
      )}
    </main>
  );
}
