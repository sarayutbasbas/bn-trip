"use client";
import { PdfThumbnail } from "./ui/pdf-thumbnail";
import { AnimalAvatar } from "./ui/animal-avatar";
import "./master-picker.css";

import { ToolbarLink } from "./ui/buttons";
import { SearchField } from "./ui/search-field";
import { Toast } from "./ui/toast";
import { AddButton, AppButton, CompactDeleteButton, EditButton, MoreButton } from "@/src/components/ui/buttons";
import { DecisionDialog } from "@/src/components/decision-dialog";
import { useOnline,useOfflineFilterReset, OnlineButton } from "@/src/components/online-controls";
import { DOCUMENT_QUOTA_BYTES } from "@/src/lib/document-storage";

import {
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { ChecklistBulkDelete, ChecklistSelectionBox, useChecklistSelection } from "@/src/components/checklist-bulk-delete";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useFormDirty } from "@/src/components/use-form-dirty";
import { DocumentFilePicker } from "@/src/components/document-file-picker";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { ChecklistActionPopover } from "@/src/components/checklist-action-popover";
import { FormErrorDialog } from "@/src/components/form-error-dialog";
import { ChecklistCategoryIcon } from "@/src/components/checklist-category-icon";
import { TripSectionHeading } from "@/src/components/trip-section-heading";
import { TripSectionEmpty } from "@/src/components/trip-section-empty";
import { TripSectionSkeleton } from "@/src/components/trip-section-skeleton";
import {
  AttachmentPreviewOverlay,
  type AttachmentMediaPreview,
} from "@/src/components/attachment-preview-overlay";
import { prepareDocumentFile } from "@/src/lib/client-image-compression";
import { uploadPrivateDocument } from "@/src/lib/client-blob-upload";
import { scrollPageToTopAfterOverlay } from "@/src/lib/client-scroll";
import {
  flightResourceKey,
  insuranceResourceKey,
  invalidateClientResource,
  loadClientResource,
  MASTER_CHECKLIST_RESOURCE_KEY,
  peekClientResource,
  workspaceResourceKey,
} from "@/src/lib/client-resource-cache";
import { AlertTriangle, Check, ChevronRight, Circle, Download, FileText, FolderOpen, Images, ListChecks, Pencil, Plus, Upload, UserPlus } from "lucide-react";

type Member = {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_url: string | null;
  role: "owner" | "collaborator";
};
type MasterCategory = {
  id: string;
  name: string;
  icon_key: string | null;
  sort_order: number;
};
type MasterItem = {
  id: string;
  category_id: string;
  title: string;
  sort_order: number;
};
type Checklist = {
  id: string;
  title: string;
  master_item_id: string | null;
  category_name: string;
  category_icon_key: string | null;
  assigned_user_id: string | null;
  assigned_name: string | null;
  assigned_avatar_url: string | null;
  completed_at: string | null;
  created_by: string;
  created_by_name: string | null;
};
type DocumentItem = {
  updated_at?:string;
  id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  file_size: number | null;
  file_url?: string;
  source?: "trip-plan";
  created_at: string;
  uploaded_by_name: string | null;
};
type Activity = {
  id: string;
  entity_type: string;
  action: string;
  summary: string;
  created_at: string;
  undone_at: string | null;
  actor_name: string | null;
  can_undo: boolean;
};
type Workspace = {
  checklist: Checklist[];
  masterCategories: MasterCategory[];
  masterItems: MasterItem[];
  documents: DocumentItem[];
  activities: Activity[];
  members: Member[];
  currentUserId: string;
  role: "owner" | "admin" | "view";
  documentUploadMode: "client" | "server";
  documentQuotaBytes: number;
  documentUsageBytes: number;
};
type WorkspaceDeleteTarget =
  | { kind: "item"; item: Checklist }
  | { kind: "category"; category: string; items: Checklist[] }
  | { kind: "document"; item: DocumentItem };

const EMPTY: Workspace = {
  checklist: [],
  masterCategories: [],
  masterItems: [],
  documents: [],
  activities: [],
  members: [],
  currentUserId: "",
  role: "view",
  documentUploadMode: "server",
  documentQuotaBytes: DOCUMENT_QUOTA_BYTES,
  documentUsageBytes: 0,
};
import {docPath,keepDocument,markSaved,staging} from "../../frontend/media";
import { documentVersion,OFFLINE_DOCUMENT_CACHE, OFFLINE_DOCUMENTS_CHANGED } from "@/src/lib/offline-document-usage";
const tripCategoryValue = (name: string) => `trip:${name}`;
const checklistCategoryPayload = (value: string) =>
  value.startsWith("trip:")
    ? { categoryName: value.slice(5) }
    : { categoryId: value };
const defaultChecklistCategory = (workspace: Workspace) =>
  workspace.masterCategories[0]?.id ||
  (workspace.checklist[0]?.category_name
    ? tripCategoryValue(workspace.checklist[0].category_name)
    : "");
const ownerLast = (members: Member[]) =>
  [...members].sort(
    (left, right) => Number(left.role === "owner") - Number(right.role === "owner"),
  );

function storageSize(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let unit = 0;
  while (bytes >= 1024 && unit < units.length - 1) {
    bytes /= 1024;
    unit++;
  }
  return `${Number(bytes.toFixed(unit ? 2 : 0))} ${units[unit]}`;
}

function DocumentStorage({ documents, label }: {
  documents: DocumentItem[];
  label: (value: string) => string;
}) {
  const groups = {
    pdf: { title: "PDF", Icon: FileText, count: 0, bytes: 0 },
    image: { title: label("รูปภาพ"), Icon: Images, count: 0, bytes: 0 },
    other: { title: label("อื่นๆ"), Icon: FolderOpen, count: 0, bytes: 0 },
  };
  let total = 0;
  let count = 0;
  for (const file of documents) {
    if (file.source === "trip-plan") continue;
    const group = file.mime_type === "application/pdf" ? groups.pdf
      : file.mime_type.startsWith("image/") ? groups.image : groups.other;
    const bytes = Number(file.file_size) || 0;
    group.count++;
    group.bytes += bytes;
    count++;
    total += bytes;
  }
  return (
    <section className="document-quota" aria-label={label("พื้นที่เอกสาร")}>
      <div className="document-storage-hero">
        <span><FolderOpen size={17} aria-hidden />{label("พื้นที่เอกสาร")}</span>
        <small>{count} {label("ไฟล์")}</small>
        <strong>{storageSize(total)}</strong>
      </div>
      <div className="document-storage-breakdown">
        {Object.values(groups).map(({ title, Icon, count, bytes }) =>
          count > 0 && (
            <div key={title}>
              <span><Icon size={15} aria-hidden />{title} · {count}</span>
              <b>{storageSize(bytes)}</b>
            </div>
          )
        )}
      </div>
    </section>
  );
}

export function TripWorkspace({
  tripId,
  label,
  initialTab = "checklist",
  onDocumentsChanged,
}: {
  tripId: string;
  label: (value: string) => string;
  initialTab?: "checklist" | "documents";
  onDocumentsChanged?: () => void | Promise<void>;
}) {
  const pathname = usePathname();
  const selection = useChecklistSelection();
  const searchParams = useSearchParams();
  const workspaceReturnTo = `${pathname}${searchParams.size ? `?${searchParams.toString()}` : ""}`;
  const initialCachedWorkspace = peekClientResource<Partial<Workspace>>(
    workspaceResourceKey(tripId, initialTab),
  );
  const [data, setData] = useState<Workspace>(() => ({
    ...EMPTY,
    ...(initialCachedWorkspace || {}),
  }));
  const orderedMembers = ownerLast(data.members);
  const [tab, setTab] = useState<"checklist" | "documents">(initialTab);
  const [loading, setLoading] = useState(!initialCachedWorkspace);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [assignee, setAssignee] = useState("");
  const [busy, setBusy] = useState("");
  const online=useOnline();
  const [staleIds,setStaleIds]=useState<string[]>([]);
  const [stagedIds,setStagedIds]=useState<string[]>([]);
  const [offlineIds, setOfflineIds] = useState<string[]>([]);
  const [masterOpen, setMasterOpen] = useState(false);
  const [checklistSheetOpen, setChecklistSheetOpen] = useState(false);
  const [documentSheetOpen, setDocumentSheetOpen] = useState(false);
  const [checklistSearch, setChecklistSearch] = useState("");
  const [documentSearch, setDocumentSearch] = useState("");
  useOfflineFilterReset(() => {
    setDocumentSearch(""); setChecklistSearch("");
  });
  const [documentTitle, setDocumentTitle] = useState("");
  const [documentFileName, setDocumentFileName] = useState("");
  const [editingDocument, setEditingDocument] = useState<DocumentItem | null>(
    null,
  );
  const [editingDocumentTitle, setEditingDocumentTitle] = useState("");
  const [editingDocumentFileName, setEditingDocumentFileName] = useState("");
  const [documentPreview, setDocumentPreview] =
    useState<AttachmentMediaPreview | null>(null);
  const [assigningItemId, setAssigningItemId] = useState<string | null>(null);
  const [assigningCategory, setAssigningCategory] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [openChecklistActionMenu, setOpenChecklistActionMenu] = useState<
    string | null
  >(null);
  const [checklistActionAnchor, setChecklistActionAnchor] =
    useState<HTMLElement | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<WorkspaceDeleteTarget | null>(null);
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(
    () => new Set(),
  );
  const [collapsedMasterCategories, setCollapsedMasterCategories] = useState<
    Set<string>
  >(() => new Set());
  const [selectedMaster, setSelectedMaster] = useState<string[]>([]);
  const assignmentTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const editDocumentFileRef = useRef<HTMLInputElement>(null);
  const {
    formRef: checklistFormRef,
    checkForChanges: checkChecklistChanges,
  } = useFormDirty(
    `${checklistSheetOpen}:${editingItemId || "new"}`,
  );
  const {
    formRef: documentEditFormRef,
    checkForChanges: checkDocumentEditChanges,
  } = useFormDirty(
    `document-edit:${editingDocument?.id || "closed"}`,
  );
  const {
    formRef: documentCreateFormRef,
    checkForChanges: checkDocumentCreateChanges,
  } = useFormDirty(
    `document-create:${documentSheetOpen}`,
  );
  function notify(value: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(value);
    toastTimer.current = setTimeout(() => {
      setToast("");
      toastTimer.current = null;
    }, 2200);
  }
  function signalCompletionChanged() {
    window.dispatchEvent(
      new CustomEvent("trip-completion-changed", { detail: { tripId } }),
    );
  }
  async function syncDocumentConsumers() {
    signalCompletionChanged();
    try {
      await onDocumentsChanged?.();
    } catch {
      // The document is already saved. A later trip refresh will retry the
      // supplemental Timeline sync without showing a false save error.
    }
  }
  function invalidateWorkspaceTabs(
    ...tabs: Array<"checklist" | "documents" | "history">
  ) {
    invalidateClientResource(
      ...tabs.map((targetTab) => workspaceResourceKey(tripId, targetTab)),
    );
  }
  function syncCollapsedChecklistCategories(workspace: Workspace) {
    const totals = new Map<string, number>();
    const completed = new Map<string, number>();
    workspace.checklist.forEach((item) => {
      const category = item.category_name || "อื่น ๆ";
      totals.set(category, (totals.get(category) || 0) + 1);
      if (item.completed_at)
        completed.set(category, (completed.get(category) || 0) + 1);
    });
    setCollapsedCategories(
      new Set(
        [...totals.keys()].filter(
          (category) => completed.get(category) === totals.get(category),
        ),
      ),
    );
  }
  async function load(
    targetTab: "checklist" | "documents" | "history" = tab,
    force = true,
  ) {
    const resourceKey = workspaceResourceKey(tripId, targetTab);
    const cached = peekClientResource<Partial<Workspace>>(resourceKey);
    if (!cached && (!force || targetTab !== tab)) setLoading(true);
    setError("");
    try {
      const body = await loadClientResource<Partial<Workspace>>(
        resourceKey,
        async () => {
          const response = await fetch(
            `/api/trips/${tripId}/workspace?tab=${targetTab}`,
          );
          const result = await response.json();
          if (!response.ok) throw new Error(result.error);
          return result as Partial<Workspace>;
        },
        force,
      );
      if (targetTab === "checklist") {
        syncCollapsedChecklistCategories({ ...EMPTY, ...body } as Workspace);
        setCategoryId(
          (current) =>
            current || defaultChecklistCategory({ ...EMPTY, ...body } as Workspace),
        );
      }
      setData((current) => ({ ...current, ...body }) as Workspace);

    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "โหลดข้อมูลไม่สำเร็จ",
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setTab(initialTab);
      const cached = peekClientResource<Partial<Workspace>>(
        workspaceResourceKey(tripId, initialTab),
      );
      setData({ ...EMPTY, ...(cached || {}) });
      setLoading(!cached);
      void load(initialTab, false);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId, initialTab]);
  async function json(url: string, options: RequestInit) {
    const response = await fetch(url, {
      ...options,
      headers: {
        "content-type": "application/json",
        ...(options.headers || {}),
      },
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "บันทึกไม่สำเร็จ");
    return body;
  }
  async function addChecklist(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || !categoryId) {
      setError(!title.trim() ? "กรุณากรอกชื่อ Checklist" : "กรุณาเลือกหมวดหมู่ Checklist");
      return;
    }
    const editingItem = data.checklist.find(
      (item) => item.id === editingItemId,
    );
    const busyKey = editingItem?.id || "checklist";
    setBusy(busyKey);
    setError("");
    try {
      await json(
        editingItem
          ? `/api/trips/${tripId}/checklist/${editingItem.id}`
          : `/api/trips/${tripId}/checklist`,
        {
          method: editingItem ? "PATCH" : "POST",
          body: JSON.stringify({
            title: title.trim(),
            ...checklistCategoryPayload(categoryId),
            assignedUserId: assignee || null,
          }),
        },
      );
      setTitle("");
      setAssignee("");
      setEditingItemId(null);
      setChecklistSheetOpen(false);
      scrollPageToTopAfterOverlay();
      invalidateWorkspaceTabs("history");
      invalidateClientResource(MASTER_CHECKLIST_RESOURCE_KEY);
      await load("checklist");
      signalCompletionChanged();
      if (editingItem) notify("แก้ไข Checklist แล้ว");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  async function importMaster() {
    if (!selectedMaster.length) return;
    setBusy("master");
    setError("");
    try {
      await json(`/api/trips/${tripId}/checklist`, {
        method: "POST",
        body: JSON.stringify({ masterItemIds: selectedMaster }),
      });
      setSelectedMaster([]);
      setMasterOpen(false);
      scrollPageToTopAfterOverlay();
      invalidateWorkspaceTabs("history");
      await load("checklist");
      signalCompletionChanged();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "นำเข้ารายการไม่สำเร็จ",
      );
    } finally {
      setBusy("");
    }
  }
  async function patchChecklist(
    item: Checklist,
    input: Record<string, unknown>,
  ) {
    setBusy(item.id);
    setError("");
    const optimisticCompleted =
      typeof input.completed === "boolean"
        ? input.completed
          ? new Date().toISOString()
          : null
        : item.completed_at;
    startTransition(() =>
      setData((current) => ({
        ...current,
        checklist: current.checklist.map((entry) =>
          entry.id === item.id
            ? { ...entry, completed_at: optimisticCompleted }
            : entry,
        ),
      })),
    );
    try {
      await json(`/api/trips/${tripId}/checklist/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
      invalidateWorkspaceTabs("checklist", "history");
      if ("title" in input || "categoryId" in input || "categoryName" in input)
        invalidateClientResource(MASTER_CHECKLIST_RESOURCE_KEY);
      if ("completed" in input) signalCompletionChanged();
    } catch (reason) {
      setData((current) => ({
        ...current,
        checklist: current.checklist.map((entry) =>
          entry.id === item.id ? item : entry,
        ),
      }));
      setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  function assignChecklist(item: Checklist, member: Member | null) {
    const previous = item;
    const assignedUserId = member?.id || null;
    startTransition(() =>
      setData((current) => ({
        ...current,
        checklist: current.checklist.map((entry) =>
          entry.id === item.id
            ? {
                ...entry,
                assigned_user_id: assignedUserId,
                assigned_name: member?.display_name || member?.email || null,
                assigned_avatar_url: member?.avatar_url || null,
              }
            : entry,
        ),
      })),
    );
    setAssigningItemId(null);
    const existingTimer = assignmentTimers.current.get(item.id);
    if (existingTimer) clearTimeout(existingTimer);
    const timer = setTimeout(async () => {
      assignmentTimers.current.delete(item.id);
      try {
        await json(`/api/trips/${tripId}/checklist/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify({ assignedUserId }),
        });
        invalidateWorkspaceTabs("checklist", "history");
      } catch (reason) {
        setData((current) => ({
          ...current,
          checklist: current.checklist.map((entry) =>
            entry.id === item.id ? previous : entry,
          ),
        }));
        setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ");
      }
    }, 450);
    assignmentTimers.current.set(item.id, timer);
  }
  async function assignChecklistCategory(category: string, member: Member | null) {
    const categoryItems = data.checklist.filter((item) => item.category_name === category);
    if (!categoryItems.length) return;
    const previous = categoryItems;
    const assignedUserId = member?.id || null;
    categoryItems.forEach((item) => {
      const timer = assignmentTimers.current.get(item.id);
      if (timer) clearTimeout(timer);
      assignmentTimers.current.delete(item.id);
    });
    setBusy(`assign-category:${category}`);
    setError("");
    setData((current) => ({
      ...current,
      checklist: current.checklist.map((item) => item.category_name === category ? {
        ...item,
        assigned_user_id: assignedUserId,
        assigned_name: member?.display_name || member?.email || null,
        assigned_avatar_url: member?.avatar_url || null,
      } : item),
    }));
    setAssigningCategory(null);
    try {
      await json(`/api/trips/${tripId}/checklist`, {
        method: "PATCH",
        body: JSON.stringify({ categoryName: category, assignedUserId }),
      });
      invalidateWorkspaceTabs("checklist", "history");
      notify(assignedUserId ? "มอบหมายทั้งหมวดแล้ว" : "ยกเลิกผู้รับผิดชอบทั้งหมวดแล้ว");
    } catch (reason) {
      const previousById = new Map(previous.map((item) => [item.id, item]));
      setData((current) => ({
        ...current,
        checklist: current.checklist.map((item) => previousById.get(item.id) || item),
      }));
      setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  async function deleteChecklist(item: Checklist) {
    setBusy(item.id);
    setError("");
    const originalIndex = data.checklist.findIndex(
      (entry) => entry.id === item.id,
    );
    setData((current) => ({
      ...current,
      checklist: current.checklist.filter((entry) => entry.id !== item.id),
    }));
    try {
      await json(`/api/trips/${tripId}/checklist/${item.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      setEditingItemId(null);
      setChecklistSheetOpen(false);
      setTitle("");
      setAssignee("");
      invalidateWorkspaceTabs("checklist", "history");
      signalCompletionChanged();
      notify("ลบ Checklist แล้ว");
    } catch (reason) {
      setData((current) => {
        if (current.checklist.some((entry) => entry.id === item.id))
          return current;
        const checklist = [...current.checklist];
        checklist.splice(
          Math.max(0, Math.min(originalIndex, checklist.length)),
          0,
          item,
        );
        return { ...current, checklist };
      });
      setError(reason instanceof Error ? reason.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  async function deleteChecklistCategory(
    category: string,
    categoryItems: Checklist[],
  ) {
    if (!categoryItems.length) return;
    setBusy(`category:${category}`);
    setError("");
    const removedIds = new Set(categoryItems.map((item) => item.id));
    setData((current) => ({
      ...current,
      checklist: current.checklist.filter((item) => !removedIds.has(item.id)),
    }));
    try {
      await json(`/api/trips/${tripId}/checklist`, {
        method: "DELETE",
        body: JSON.stringify({ categoryName: category }),
      });
      setDeleteTarget(null);
      invalidateWorkspaceTabs("checklist", "history");
      signalCompletionChanged();
      notify("ลบหมวด Checklist แล้ว");
    } catch (reason) {
      setData((current) => ({
        ...current,
        checklist: [...current.checklist, ...categoryItems].sort(
          (a, b) =>
            data.checklist.findIndex((item) => item.id === a.id) -
            data.checklist.findIndex((item) => item.id === b.id),
        ),
      }));
      setError(reason instanceof Error ? reason.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  async function uploadDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const sourceFile = fileRef.current?.files?.[0];
    const documentTitle = String(form.get("title") || "").trim();
    if (!sourceFile) {
      setError("กรุณาเลือกรูปหรือไฟล์ที่ต้องการอัปโหลด");
      return;
    }
    setBusy("document");
    setError("");
    try {
      const file = await prepareDocumentFile(sourceFile);
      form.set("file", file);
      if (data.documentUploadMode === "client") {
        const extension =
          file.name
            .split(".")
            .pop()
            ?.toLowerCase()
            .replace(/[^a-z0-9]/g, "") || "bin";
        const pathname = `documents/${tripId}/doc-${crypto.randomUUID()}.${extension}`;
        const blob = await uploadPrivateDocument({tripId,pathname,file});
        await json(`/api/trips/${tripId}/documents`, {
          method: "POST",
          body: JSON.stringify({
            title: documentTitle,
            originalFilename: file.name,
            mimeType: file.type,
            size: file.size,
            blobUrl: blob.url,
            pathname: blob.pathname,
          }),
        });
      } else {
        const response = await fetch(`/api/trips/${tripId}/documents`, {
          method: "POST",
          body: form,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
      }
      formElement.reset();
      setDocumentTitle("");
      setDocumentFileName("");
      setDocumentSheetOpen(false);
      scrollPageToTopAfterOverlay();
      invalidateWorkspaceTabs("history");
      invalidateClientResource(
        flightResourceKey(tripId),
        insuranceResourceKey(tripId),
      );
      await load("documents");
      await syncDocumentConsumers();
      notify("อัปโหลดไฟล์แล้ว");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "อัปโหลดไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  async function deleteDocument(item: DocumentItem) {
    setBusy(item.id);
    setError("");
    setData((current) => ({
      ...current,
      documents: current.documents.filter((entry) => entry.id !== item.id),
      documentUsageBytes: Math.max(
        0,
        current.documentUsageBytes - Number(item.file_size),
      ),
    }));
    try {
      await json(`/api/trips/${tripId}/documents/${item.id}`, {
        method: "DELETE",
      });
      await removeOffline(item);
      setDeleteTarget(null);
      setEditingDocument(null);
      invalidateWorkspaceTabs("documents", "history");
      invalidateClientResource(
        flightResourceKey(tripId),
        insuranceResourceKey(tripId),
      );
      await syncDocumentConsumers();
      notify("ลบไฟล์แล้ว");
    } catch (reason) {
      await load("documents");
      setError(reason instanceof Error ? reason.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  async function saveDocumentEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDocument) return;
    if (!editingDocumentTitle.trim()) {
      setError("กรุณากรอกชื่อไฟล์");
      return;
    }
    const sourceFile = editDocumentFileRef.current?.files?.[0];
    if (sourceFile) {
    }
    setBusy(`document:${editingDocument.id}`);
    setError("");
    try {
      const file = sourceFile
        ? await prepareDocumentFile(sourceFile)
        : undefined;
      if (file) {
      }
      if (file && data.documentUploadMode === "client") {
        const extension =
          file.name
            .split(".")
            .pop()
            ?.toLowerCase()
            .replace(/[^a-z0-9]/g, "") || "bin";
        const pathname = `documents/${tripId}/doc-${crypto.randomUUID()}.${extension}`;
        const blob = await uploadPrivateDocument({tripId,pathname,file,replaceDocumentId:editingDocument.id});
        await json(
          `/api/trips/${tripId}/documents/${editingDocument.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              title: editingDocumentTitle.trim(),
              originalFilename: file.name,
              mimeType: file.type,
              size: file.size,
              blobUrl: blob.url,
              pathname: blob.pathname,
            }),
          },
        );
      } else if (data.documentUploadMode === "server") {
        const form = new FormData();
        form.set("title", editingDocumentTitle.trim());
        if (file) form.set("file", file);
        const response = await fetch(
          `/api/trips/${tripId}/documents/${editingDocument.id}`,
          { method: "PATCH", body: form },
        );
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
      } else {
        await json(
          `/api/trips/${tripId}/documents/${editingDocument.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ title: editingDocumentTitle.trim() }),
          },
        );
      }
      if (file) await removeOffline(editingDocument);
      setEditingDocument(null);
      setEditingDocumentFileName("");
      scrollPageToTopAfterOverlay();
      invalidateWorkspaceTabs("history");
      invalidateClientResource(
        flightResourceKey(tripId),
        insuranceResourceKey(tripId),
      );
      await load("documents");
      await syncDocumentConsumers();
      notify("แก้ไขไฟล์แล้ว");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "แก้ไขเอกสารไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  const fileUrl = useCallback((item: DocumentItem) =>
    item.file_url || docPath(tripId, item.id), [tripId]);
  function previewUrl(item:DocumentItem){
    const url=fileUrl(item);
    return online && staleIds.includes(item.id) && !stagedIds.includes(item.id)
      ? url+"?offline-refresh=1" : url;
  }
  useEffect(()=>{
    if(tab!=="documents")return;
    let revision=0;
    async function scan(){
      const request=++revision;
      try{
        const [cache,staged]=await Promise.all([caches.open(OFFLINE_DOCUMENT_CACHE),caches.open(staging)]);
        const saved:string[]=[],pending:string[]=[],stale:string[]=[];
        const stagedPaths=new Set((await staged.keys()).map(key=>new URL(key.url).pathname));
        for(const item of data.documents){
          if(request!==revision)return;
          const url=fileUrl(item);
          if(stagedPaths.has(new URL(url,location.href).pathname)){
            pending.push(item.id);
            continue;
          }
          const response=await cache.match(url,{ignoreSearch:true,ignoreVary:true});
          if(!response?.ok)continue;
          const expected=item.source==="trip-plan"?null:documentVersion(item);
          if(expected&&response.headers.get("X-Document-Version")!==expected)stale.push(item.id);
          else saved.push(item.id);
        }
        if(request!==revision)return;
        setOfflineIds(saved);
        setStaleIds(stale);
        setStagedIds(pending);
      }catch{
        if(request===revision){setOfflineIds([]);setStagedIds([]);setStaleIds([])}
      }
    }
    let timer:number;
    function scheduleScan(){
      revision++;
      clearTimeout(timer);
      timer=window.setTimeout(scan,120);
    }
    void scan();
    window.addEventListener(OFFLINE_DOCUMENTS_CHANGED,scheduleScan);
    window.addEventListener("focus",scheduleScan);
    return ()=>{
      revision++;
      clearTimeout(timer);
      window.removeEventListener(OFFLINE_DOCUMENTS_CHANGED,scheduleScan);
      window.removeEventListener("focus",scheduleScan);
    };
  },[tab,fileUrl,data.documents]);
  async function saveOffline(item: DocumentItem) {
    setBusy(item.id);
    setError("");
    try {
      await keepDocument(fileUrl(item),item,AbortSignal.timeout(120000));
      setOfflineIds(ids=>[...new Set([...ids,item.id])]);
      setStaleIds(ids=>ids.filter(id=>id!==item.id));
      markSaved(tripId,item.id,true);
      notify("ดาวน์โหลดเอกสารออฟไลน์สำเร็จแล้ว");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ดาวน์โหลดไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }
  async function removeOffline(item: DocumentItem) {
    const cache = await caches.open(OFFLINE_DOCUMENT_CACHE);
    await cache.delete(fileUrl(item),{ignoreSearch:true,ignoreVary:true});
    setOfflineIds(ids=>ids.filter(id=>id!==item.id));
    setStaleIds(ids=>ids.filter(id=>id!==item.id));
    markSaved(tripId,item.id,false);
  }
  useEffect(
    () => () => {
      assignmentTimers.current.forEach((timer) => clearTimeout(timer));
      assignmentTimers.current.clear();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (!openChecklistActionMenu) return;
    const close = (event: PointerEvent) => {
      if (
        !(event.target as HTMLElement).closest(
          ".checklist-action-menu-wrap, .checklist-action-popover",
        )
      ) {
        setOpenChecklistActionMenu(null);
        setChecklistActionAnchor(null);
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [openChecklistActionMenu]);
  const deferredChecklistSearch = useDeferredValue(checklistSearch);
  const checklistKeyword = deferredChecklistSearch
    .trim()
    .toLocaleLowerCase("th");
  const selectedIds = useMemo(() => new Set(selection.selected), [selection.selected]);
  const checklistView = useMemo(() => {
    let doneCount = 0;
    const groups = new Map<string, Checklist[]>();
    const visibleGroups = new Map<string, Checklist[]>();
    const completed = new Map<string, number>();
    for (const item of data.checklist) {
      const category = item.category_name || "อื่น ๆ";
      const categoryItems = groups.get(category);
      if (categoryItems) categoryItems.push(item);
      else groups.set(category, [item]);
      if (item.completed_at) {
        doneCount++;
        completed.set(category, (completed.get(category) || 0) + 1);
      }
      if (
        !checklistKeyword ||
        `${item.title} ${category}`
          .toLocaleLowerCase("th")
          .includes(checklistKeyword)
      ) {
        const visibleItems = visibleGroups.get(category);
        if (visibleItems) visibleItems.push(item);
        else visibleGroups.set(category, [item]);
      }
    }
    return {
      doneCount,
      percent: Math.round(doneCount * 100 / (data.checklist.length || 1)),
      allIds: data.checklist.map(item => item.id),
      visibleIds: [...visibleGroups.values()].flatMap(group => group.map(item => item.id)),
      groups,
      visibleGroups,
      completed,
      categories: [...visibleGroups.keys()],
      allCategories: [...groups.keys()],
    };
  }, [checklistKeyword, data.checklist]);
  const personalCategoryNames = useMemo(
    () =>
      new Set(
        data.masterCategories.map((category) =>
          category.name.toLocaleLowerCase(),
        ),
      ),
    [data.masterCategories],
  );
  const sharedOnlyCategories = useMemo(
    () =>
      checklistView.allCategories.filter(
        (category) => !personalCategoryNames.has(category.toLocaleLowerCase()),
      ),
    [checklistView.allCategories, personalCategoryNames],
  );
  const masterCategoryIconByName = useMemo(
    () =>
      new Map(
        data.masterCategories.map((category) => [
          category.name.toLocaleLowerCase("th"),
          category.icon_key,
        ]),
      ),
    [data.masterCategories],
  );
  const importedIds = useMemo(
    () =>
      new Set(
        data.checklist.map((item) => item.master_item_id).filter(Boolean),
      ),
    [data.checklist],
  );
  const checklistById = useMemo(
    () => new Map(data.checklist.map((item) => [item.id, item])),
    [data.checklist],
  );
  const assigningItem = assigningItemId
    ? checklistById.get(assigningItemId)
    : undefined;
  const assigningCategoryItems = assigningCategory
    ? data.checklist.filter((item) => item.category_name === assigningCategory)
    : [];
  const editingItem = editingItemId
    ? checklistById.get(editingItemId)
    : undefined;
  const deferredDocumentSearch = useDeferredValue(documentSearch);
  const filteredDocuments = useMemo(() => {
    const keyword = deferredDocumentSearch.trim().toLocaleLowerCase();
    if (!keyword) return data.documents;
    return data.documents.filter((item) =>
      `${item.title} ${item.original_filename}`
        .toLocaleLowerCase()
        .includes(keyword),
    );
  }, [data.documents, deferredDocumentSearch]);
  const masterItemsByCategory = useMemo(() => {
    const grouped = new Map<string, MasterItem[]>();
    for (const item of data.masterItems) {
      const categoryItems = grouped.get(item.category_id);
      if (categoryItems) categoryItems.push(item);
      else grouped.set(item.category_id, [item]);
    }
    return grouped;
  }, [data.masterItems]);
  const availableMasterItemsByCategory = useMemo(() => {
    const available = new Map<string, MasterItem[]>();
    for (const [categoryId, categoryItems] of masterItemsByCategory) {
      const remaining = categoryItems.filter((item) => !importedIds.has(item.id));
      if (remaining.length) available.set(categoryId, remaining);
    }
    return available;
  }, [importedIds, masterItemsByCategory]);
  function toggleCategory(category: string) {
    startTransition(() =>
      setCollapsedCategories((current) => {
        const next = new Set(current);
        if (next.has(category)) next.delete(category);
        else next.add(category);
        return next;
      }),
    );
  }
  function toggleMasterCategory(categoryId: string) {
    startTransition(() =>
      setCollapsedMasterCategories((current) => {
        const next = new Set(current);
        if (next.has(categoryId)) next.delete(categoryId);
        else next.add(categoryId);
        return next;
      }),
    );
  }
  function openDocument(item: DocumentItem) {
    setDocumentPreview({
      url: previewUrl(item),
      title: item.title,
      filename: item.original_filename,
      mimeType: item.mime_type,
    });
  }
  function openMasterChecklist() {
    setError("");
    setChecklistSheetOpen(false);
    setCollapsedMasterCategories(
      new Set(data.masterCategories.map((category) => category.id)),
    );
    setMasterOpen(true);
  }

  return (
    <section className="trip-workspace">
      {toast &&
        <Toast>{label(toast)}</Toast>}
      <TripSectionHeading
        className={`trip-panel-art workspace-${tab}-heading`}
        title={label(tab === "checklist" ? "Checklist" : "เอกสารของทริป")}
        subtitle={label(
          tab === "checklist"
            ? "เตรียมสิ่งที่ต้องทำและของที่ต้องใช้ให้พร้อมก่อนเดินทาง"
            : "รวมเอกสารสำคัญของทริปไว้ในที่เดียว",
        )}
        actions={tab === "checklist" ? (
          <>
            <AppButton variant="section" type="button" disabled={loading} onClick={openMasterChecklist} aria-label={label("เลือกจาก Master Checklist")} title={label("เลือกจาก Master Checklist")}><ListChecks size={20} />
              <span>{label("เลือกจาก Master Checklist")}</span></AppButton>
            <AddButton type="button" disabled={loading} onClick={() => {
                setError("");
                setMasterOpen(false);
                setEditingItemId(null);
                setTitle("");
                setAssignee("");
                setChecklistSheetOpen(true);
              }} aria-label={label("เพิ่ม Checklist")} title={label("เพิ่ม Checklist")}><span>{label("เพิ่ม Checklist")}</span></AddButton>
          </>
        ) : (
          <AddButton type="button" onClick={() => {
              setError("");
              setDocumentSheetOpen(true);
            }} disabled={loading} aria-label={label("เพิ่มไฟล์")} title={label("เพิ่มไฟล์")}><span>{label("เพิ่มไฟล์")}</span></AddButton>
        )}
      />
      {error && <p className="workspace-error">{label(error)}</p>}
      {loading ? (
        <TripSectionSkeleton variant={tab === "checklist" ? "checklist" : "documents"} />
      ) : tab === "checklist" ? (
        !data.checklist.length ? (
          <TripSectionEmpty
            icon={<ListChecks size={25} />}
            title={label("Checklist ยังว่างอยู่")}
            description={label("เพิ่มรายการแรกเพื่อเตรียมสิ่งที่ต้องทำและของที่ต้องใช้ก่อนเดินทาง")}
            action={label("เพิ่ม Checklist")}
            onClick={() => {
              setError("");
              setMasterOpen(false);
              setEditingItemId(null);
              setTitle("");
              setAssignee("");
              setChecklistSheetOpen(true);
            }}
          />
        ) : (
        <div className="workspace-panel">
          <div className="checklist-master-actions">
            <SearchField className="document-search checklist-search" value={checklistSearch} onChange={setChecklistSearch} placeholder={label("ค้นหา Checklist")} clearLabel={label("ล้างการค้นหา")} />
          </div>
          <div className="packing-progress">
            <div><strong>{checklistView.doneCount} / {data.checklist.length}</strong> เสร็จแล้ว</div>
            <b>{checklistView.percent}%</b>
            <progress className="ux-meter" aria-label="ความคืบหน้า Checklist" value={checklistView.doneCount} max={data.checklist.length||1}/>
          </div>
          <ChecklistBulkDelete selection={selection} scope="trip" allIds={checklistView.allIds} visibleIds={checklistView.visibleIds} itemUrl={id => `/api/trips/${tripId}/checklist/${id}`} onStart={() => setOpenChecklistActionMenu(null)} onDeleted={ids => {
            setData(current => ({ ...current, checklist: current.checklist.filter(item => !ids.includes(item.id)) }));
            invalidateWorkspaceTabs("checklist", "history");
            signalCompletionChanged();
            notify(`ลบ Checklist แล้ว ${ids.length} รายการ`);
          }} onCompleted={ids => {
            const completedIds = new Set(ids);
            const completedAt = new Date().toISOString();
            setData(current => ({ ...current, checklist: current.checklist.map(item => completedIds.has(item.id) ? { ...item, completed_at: completedAt } : item) }));
            invalidateWorkspaceTabs("checklist", "history");
            signalCompletionChanged();
            notify(`check Checklist แล้ว ${ids.length} รายการ`);
          }} onUncompleted={ids => {
            const uncompletedIds = new Set(ids);
            setData(current => ({ ...current, checklist: current.checklist.map(item => uncompletedIds.has(item.id) ? { ...item, completed_at: null } : item) }));
            invalidateWorkspaceTabs("checklist", "history");
            signalCompletionChanged();
            notify(`uncheck Checklist แล้ว ${ids.length} รายการ`);
          }}/>
          <div className={`checklist-groups ${selection.active ? "checklist-selecting" : ""}`}>
            {checklistView.categories.map((category, categoryIndex) => {
              const categoryItems =
                checklistView.groups.get(category) || [];
              const visibleCategoryItems =
                checklistView.visibleGroups.get(category) || [];
              const collapsed = selection.active || checklistKeyword
                ? false
                : collapsedCategories.has(category);
              const completedCount = checklistView.completed.get(category) || 0;
              const progress = Math.round(
                (completedCount / categoryItems.length) * 100,
              );
              const categoryIcon =
                masterCategoryIconByName.get(
                  category.toLocaleLowerCase("th"),
                ) || categoryItems[0]?.category_icon_key;
              const categoryIds = selection.active ? categoryItems.map((item) => item.id) : [];
              const allCategorySelected = categoryIds.every((id) => selectedIds.has(id));
              return (
                <section
                  className={`checklist-category-card checklist-tone-${categoryIndex % 4} ${collapsed ? "collapsed" : ""}`}
                  key={category}
                >
                  <div className="checklist-category-head">
                    {selection.active && <button
                      type="button"
                      className={`checklist-category-select-all ${allCategorySelected ? "selected" : ""}`}
                      aria-pressed={allCategorySelected}
                      aria-label={label(`${allCategorySelected ? "ยกเลิกการเลือก" : "เลือกทั้งหมดในหมวด"} ${category}`)}
                      disabled={selection.busy}
                      onClick={() => selection.setSelected((current) => allCategorySelected
                        ? current.filter((id) => !categoryIds.includes(id))
                        : [...new Set([...current, ...categoryIds])])}
                    >
                      {allCategorySelected ? <Check size={16}/> : <Circle size={16}/>}
                    </button>}
                    <button
                      type="button"
                      className="checklist-category-toggle"
                      onClick={() => toggleCategory(category)}
                      aria-expanded={!collapsed}
                    >
                      <i className="checklist-category-icon" aria-hidden="true">
                        <ChecklistCategoryIcon
                          iconKey={categoryIcon}
                          categoryName={category}
                          size={23}
                        />
                      </i>
                      <div className="checklist-category-copy">
                        <strong>{category}</strong>
                        <small>
                          {label(
                            `${completedCount} จาก ${categoryItems.length} รายการ`,
                          )}
                        </small>
                      </div>
                      <div
                        className="checklist-progress-track"
                        aria-label={`${label("Progress")} ${progress}%`}
                      >
                        <span style={{ width: `${progress}%` }} />
                      </div>
                      <b className="checklist-progress-value">{progress}%</b>
                      <ChevronRight className="checklist-category-chevron" size={18} />
                    </button>
                    {!selection.active && <>
                      <button
                        type="button"
                        className="checklist-category-assignee"
                        onClick={() => setAssigningCategory(category)}
                        disabled={busy === `assign-category:${category}`}
                        aria-label={label(`มอบหมายทั้งหมวด ${category}`)}
                        title={label("มอบหมายทั้งหมวด")}
                      >
                        <UserPlus size={16}/>
                      </button>
                      <CompactDeleteButton type="button" className="checklist-category-delete" onClick={() => setDeleteTarget({ kind: "category", category, items: categoryItems })} disabled={busy === `category:${category}`} aria-label={label(`ลบทั้งหมวด ${category}`)} title={label("ลบทั้งหมวด")} />
                    </>}
                  </div>
                  {!collapsed && (
                    <div className="checklist-list">
                      {visibleCategoryItems.map((item) => (
                        <article
                          className={!selection.active && item.completed_at ? "done" : ""}
                          key={item.id}
                        >
                          {selection.active ? <ChecklistSelectionBox selection={selection} id={item.id} title={item.title}/> : <button
                            type="button"
                            className="check-toggle"
                            onClick={() =>
                              void patchChecklist(item, {
                                completed: !item.completed_at,
                              })
                            }
                            disabled={busy === item.id}
                          >
                            {item.completed_at ? (
                              <Check size={15} />
                            ) : (
                              <Circle size={15} />
                            )}
                          </button>}
                          <button
                            type="button"
                            className="checklist-title-toggle"
                            disabled={busy === item.id || selection.busy}
                            onClick={() =>
                              selection.active ? selection.toggle(item.id) : void patchChecklist(item, {
                                completed: !item.completed_at,
                              })
                            }
                            aria-pressed={selection.active ? selectedIds.has(item.id) : Boolean(item.completed_at)}
                            aria-label={label(
                              selection.active ? `เลือก ${item.title}` : item.completed_at
                                ? `ทำเครื่องหมาย ${item.title} ว่ายังไม่เสร็จ`
                                : `ทำเครื่องหมาย ${item.title} ว่าเสร็จแล้ว`,
                            )}
                          >
                            <strong>{item.title}</strong>
                            <small>
                              {label("เพิ่มโดย")}{" "}
                              {item.created_by_name || label("สมาชิกทริป")}
                            </small>
                          </button>
                          <button
                            type="button"
                            className={`checklist-assignee ${item.assigned_user_id ? "assigned" : ""}`}
                            onClick={() => setAssigningItemId(item.id)}
                            aria-label={label(
                              item.assigned_name
                                ? `มอบหมายให้ ${item.assigned_name}`
                                : "เลือกผู้รับผิดชอบ",
                            )}
                            title={
                              item.assigned_name || label("เลือกผู้รับผิดชอบ")
                            }
                          >
                            {item.assigned_avatar_url ? (
                              <Image
                                className="checklist-item-avatar-image"
                                src={item.assigned_avatar_url}
                                alt=""
                                width={32}
                                height={32}
                                unoptimized
                              />
                            ) : item.assigned_name ? (
                              <AnimalAvatar id={item.assigned_user_id || item.assigned_name} />
                            ) : (
                              <UserPlus size={15} />
                            )}
                          </button>
                          <div className="checklist-action-menu-wrap">
                            <MoreButton type="button" onClick={(event) => {
                                const isClosing =
                                  openChecklistActionMenu === item.id;
                                setOpenChecklistActionMenu(
                                  isClosing ? null : item.id,
                                );
                                setChecklistActionAnchor(
                                  isClosing ? null : event.currentTarget,
                                );
                              }} aria-label={label(`เมนู ${item.title}`)} aria-expanded={openChecklistActionMenu === item.id} />
                            {openChecklistActionMenu === item.id && (
                              <ChecklistActionPopover anchor={checklistActionAnchor} editLabel={label("แก้ไข")} deleteLabel={label("ลบ")} onEdit={() => {
                                    const itemCategory =
                                      data.masterCategories.find(
                                        (masterCategory) =>
                                          masterCategory.name.toLocaleLowerCase() ===
                                          item.category_name.toLocaleLowerCase(),
                                      );
                                    setError("");
                                    setTitle(item.title);
                                    setCategoryId(
                                      itemCategory?.id ||
                                        tripCategoryValue(item.category_name),
                                    );
                                    setAssignee(item.assigned_user_id || "");
                                    setEditingItemId(item.id);
                                    setChecklistSheetOpen(true);
                                    setOpenChecklistActionMenu(null);
                                    setChecklistActionAnchor(null);
                                  }} onDelete={() => {
                                    setDeleteTarget({ kind: "item", item });
                                    setOpenChecklistActionMenu(null);
                                    setChecklistActionAnchor(null);
                                  }} />
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
            {!checklistView.categories.length && (
              <p className="workspace-empty">
                {label(
                  checklistKeyword
                    ? "ไม่พบ Checklist ที่ค้นหา"
                    : "ยังไม่มี Checklist",
                )}
              </p>
            )}
          </div>
        </div>
        )
      ) : (
        !data.documents.length ? (
          <TripSectionEmpty
            icon={<FileText size={25} />}
            title={label("เอกสารยังว่างอยู่")}
            description={label("เพิ่มตั๋ว ใบจอง หรือเอกสารสำคัญ เพื่อเปิดเครื่องมือจัดการเอกสาร")}
            action={label("เพิ่มเอกสาร")}
            onClick={() => {
              setError("");
              setDocumentSheetOpen(true);
            }}
          />
        ) : (
        <div className="workspace-panel">
          <DocumentStorage documents={data.documents} label={label} />
          <SearchField className="document-search" value={documentSearch} onChange={setDocumentSearch} placeholder={label("ค้นหาเอกสารหรือชื่อไฟล์")} clearLabel={label("ล้างการค้นหา")} />
          <div className="document-list">
            {filteredDocuments.map((item) => (
              <article key={item.id}>
                <button type="button" className="document-thumbnail" onClick={() => openDocument(item)} aria-label={label(`ดูไฟล์ ${item.title}`)} title={label("ดูไฟล์")}>
                  {item.mime_type.startsWith("image/") ? <Image src={previewUrl(item)} alt={item.title} width={64} height={64} unoptimized /> : item.mime_type==="application/pdf" ? <PdfThumbnail key={item.id+":"+offlineIds.includes(item.id)+":"+online} url={previewUrl(item)} bytes={item.file_size}/> : <FileText size={28} />}
                </button>
                <div className="document-list-copy">
                  <strong>{item.title}</strong>
                  <small className="ux-document">{stagedIds.includes(item.id)?"ในเครื่อง · รอซิงก์":staleIds.includes(item.id)?(online?"ไฟล์ในเครื่องเป็นรุ่นเก่า · แตะดาวน์โหลดใหม่":"ออฟไลน์ · มีเฉพาะไฟล์รุ่นเก่า"):offlineIds.includes(item.id)?"✓ พร้อมออฟไลน์":"ยังไม่ได้เก็บออฟไลน์"} · {item.mime_type==="application/pdf"?"ดู PDF":"ดูตัวอย่าง"}</small>
                  <small>
                    {item.file_size === null ? label("ไม่ทราบขนาดไฟล์") : item.file_size < 1024 * 1024 ? `${(item.file_size / 1024).toFixed(1)} KB` : `${(item.file_size / 1024 / 1024).toFixed(2)} MB`} ·{" "}
                    {item.original_filename}
                  </small>
                  <small className="document-meta">
                    {item.source === "trip-plan" ? label("จากรูปแพลนรวม · แก้ไขได้ที่แก้ไขทริป · ไม่นับรวมโควตาเอกสาร") : <>{label("เพิ่มโดย")} {item.uploaded_by_name || label("สมาชิกทริป")}</>}
                  </small>
                  {item.source !== "trip-plan" && <small className="document-meta document-created-at">
                    {new Date(item.created_at).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </small>}
                </div>
                <OnlineButton disabled={stagedIds.includes(item.id)||busy===item.id} allowOffline={offlineIds.includes(item.id)}
                  type="button"
                  className={
                    offlineIds.includes(item.id) ? "offline-saved" : ""
                  }
                  onClick={() =>
                    void (offlineIds.includes(item.id)
                      ? removeOffline(item)
                      : saveOffline(item))
                  }
                  title={label(
                    offlineIds.includes(item.id)
                      ? "ลบออกจากออฟไลน์"
                      : staleIds.includes(item.id)?"ดาวน์โหลดไฟล์ล่าสุด":"เก็บไว้ออฟไลน์",
                  )}
                >
                  <Download size={16} />
                </OnlineButton>
                {item.source !== "trip-plan" && (data.role === "owner" || data.role === "admin") && (
                  <EditButton type="button" className="document-edit-button" onClick={() => {
                      setError("");
                      setEditingDocument(item);
                      setEditingDocumentTitle(item.title);
                      setEditingDocumentFileName("");
                    }} aria-label={label(`แก้ไข ${item.title}`)} />
                )}
              </article>
            ))}
            {!filteredDocuments.length && (
              <p className="workspace-empty">
                {label(
                  documentSearch
                    ? "ไม่พบเอกสารที่ค้นหา"
                    : "ยังไม่มีเอกสาร",
                )}
              </p>
            )}
          </div>
        </div>
        )
      )}
      {documentPreview && (
        <AttachmentPreviewOverlay
          preview={documentPreview}
          onClose={() => setDocumentPreview(null)}
          closeLabel={label("ปิดตัวอย่างเอกสาร")}
        />
      )}
      {(assigningItem || assigningCategory) && (
        <BottomSheet
          title={label(assigningCategory ? "เลือกผู้รับผิดชอบทั้งหมวด" : "เลือกผู้รับผิดชอบ")}
          subtitle={assigningCategory || assigningItem?.title}
          closeLabel={label("ยกเลิก")}
          onClose={() => {
            setAssigningItemId(null);
            setAssigningCategory(null);
          }}
          className="checklist-assignee-sheet"
        >
          <div className="assignee-member-list">
            <button
              type="button"
              className={assigningCategory
                ? assigningCategoryItems.every((item) => !item.assigned_user_id) ? "active" : ""
                : !assigningItem?.assigned_user_id ? "active" : ""}
              onClick={() => assigningCategory
                ? void assignChecklistCategory(assigningCategory, null)
                : assigningItem && assignChecklist(assigningItem, null)}
            >
              <span className="assignee-empty-avatar">
                <UserPlus size={17} />
              </span>
              <span>
                <strong>{label("ยังไม่มอบหมาย")}</strong>
                <small>{label("นำผู้รับผิดชอบออกจากรายการนี้")}</small>
              </span>
              {(assigningCategory
                ? assigningCategoryItems.every((item) => !item.assigned_user_id)
                : !assigningItem?.assigned_user_id) && <Check size={17} />}
            </button>
            {orderedMembers.map((member) => {
              const selected = assigningCategory
                ? assigningCategoryItems.length > 0 && assigningCategoryItems.every((item) => item.assigned_user_id === member.id)
                : assigningItem?.assigned_user_id === member.id;
              const memberName =
                member.display_name || member.email || "Member";
              return (
                <button
                  type="button"
                  className={selected ? "active" : ""}
                  key={member.id}
                  onClick={() => assigningCategory
                    ? void assignChecklistCategory(assigningCategory, member)
                    : assigningItem && assignChecklist(assigningItem, member)}
                >
                  <span
                    className="assignee-member-avatar"
                    style={
                      member.avatar_url
                        ? { backgroundImage: `url("${member.avatar_url}")` }
                        : undefined
                    }
                  >
                    {!member.avatar_url && <AnimalAvatar id={member.id} />}
                  </span>
                  <span>
                    <strong>{memberName}</strong>
                    <small>
                      {label(
                        member.role === "owner"
                          ? "เจ้าของทริป"
                          : "ผู้ร่วมทริป",
                      )}
                    </small>
                  </span>
                  {selected && <Check size={17} />}
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}
      {masterOpen && (
        <BottomSheet
          className="checklist-master-sheet"
          title={label("เลือกจาก Master")}
          titleId="master-sheet-title"
          subtitle={label("เลือกรายการที่ต้องการเพิ่มเข้าทริปนี้")}
          onClose={() => setMasterOpen(false)}
          closeLabel={label("ยกเลิก")}
          headerActions={
            <ToolbarLink
              href={`/settings/checklists?returnTo=${encodeURIComponent(workspaceReturnTo)}`}
              aria-label={label("จัดการ Master")}
              title={label("จัดการ Master")}
            >
              <Pencil size={17} />
            </ToolbarLink>
          }
          submitLabel={
            <>
              <Plus size={15} />
              {label(`เพิ่ม ${selectedMaster.length} รายการเข้าทริป`)}
            </>
          }
          submitDisabled={!selectedMaster.length || busy === "master"}
          busy={busy === "master"}
          onAction={importMaster}
        >
          <div className="master-picker">
            {data.masterCategories.map((category, categoryIndex) => {
              const available = availableMasterItemsByCategory.get(category.id) || [];
              if (!available.length) return null;
              const collapsed = collapsedMasterCategories.has(category.id);
              const availableIds = available.map((item) => item.id);
              const selectedCount = availableIds.filter((id) => selectedMaster.includes(id)).length;
              const allSelected = selectedCount === availableIds.length;
              return (
                <section
                  className={`master-picker-category checklist-tone-${categoryIndex % 4}`}
                  key={category.id}
                >
                  <button
                    type="button"
                    className="master-picker-toggle"
                    onClick={() => toggleMasterCategory(category.id)}
                    aria-expanded={!collapsed}
                  >
                    <i className="checklist-category-icon" aria-hidden="true">
                      <ChecklistCategoryIcon
                        iconKey={category.icon_key}
                        categoryName={category.name}
                        size={18}
                      />
                    </i>
                    <span>
                      <ChevronRight size={15} />
                      <strong>{category.name}</strong>
                    </span>
                    <small>{label(`${available.length} รายการ`)}</small>
                  </button>
                  {!collapsed && (
                    <div className="master-category-items">
                      <label className="master-select-all">
                        <input
                          className="checklist-checkbox"
                          type="checkbox"
                          checked={allSelected}
                          onChange={() =>
                            setSelectedMaster((current) => {
                              const next = new Set(current);
                              if (allSelected) availableIds.forEach((id) => next.delete(id));
                              else availableIds.forEach((id) => next.add(id));
                              return [...next];
                            })
                          }
                        />
                        <strong>{label("เลือกทั้งหมด")}</strong>
                        <small>
                          {selectedCount}/{available.length}
                        </small>
                      </label>
                      {available.map((item) => (
                        <label key={item.id}>
                          <input
                            className="checklist-checkbox"
                            type="checkbox"
                            checked={selectedMaster.includes(item.id)}
                            onChange={() =>
                              setSelectedMaster((current) =>
                                current.includes(item.id)
                                  ? current.filter((id) => id !== item.id)
                                  : [...current, item.id],
                              )
                            }
                          />
                          <span>{item.title}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
            {!availableMasterItemsByCategory.size && (
              <p className="workspace-empty">{label("เพิ่มรายการจาก Master ครบแล้ว")}</p>
            )}
          </div>
          {error && <p className="login-error">{label(error)}</p>}
        </BottomSheet>
      )}
      {checklistSheetOpen && (
        <BottomSheet
          className="checklist-add-sheet"
          title={label(editingItem ? "แก้ไข Checklist" : "เพิ่ม Checklist")}
          titleId="checklist-sheet-title"
          subtitle={label(
            editingItem ? "แก้ไขชื่อ หมวดหมู่ และผู้รับผิดชอบ" : "รายการที่เพิ่มเองจะบันทึกเข้า Master ของคุณด้วย",
          )}
          onClose={() => {
            setChecklistSheetOpen(false);
            setEditingItemId(null);
          }}
          closeLabel={label("ยกเลิก")}
          formRef={checklistFormRef}
          onChange={checkChecklistChanges}
          onSubmit={addChecklist}
          submitLabel={label(
            busy === (editingItem?.id || "checklist") ? "กำลังบันทึก…" : "บันทึก Checklist",
          )}
          submitDisabled={busy === (editingItem?.id || "checklist")}
          onDelete={
            editingItem ? () => setDeleteTarget({ kind: "item", item: editingItem }) : undefined
          }
          deleteDisabled={busy === editingItem?.id}
          deleteLabel={label("ลบ Checklist นี้")}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="trip-checklist-title">{label("ชื่อ Checklist")}</label>
              <input
                id="trip-checklist-title"
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={label("พิมพ์ Checklist เอง (จะบันทึกเข้า Master ด้วย)")}
                required
                maxLength={240}
              />
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="trip-checklist-category">{label("หมวดหมู่")}</label>
                <select
                  id="trip-checklist-category"
                  name="categoryId"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  required
                >
                  <option value="">{label("เลือกหมวดหมู่")}</option>
                  {data.masterCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                  {sharedOnlyCategories.map((category) => (
                    <option key={tripCategoryValue(category)} value={tripCategoryValue(category)}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>{label("มอบหมายให้")}</label>
                <div className="new-checklist-assignees">
                  <input type="hidden" name="assignee" value={assignee} />
                  <button
                    type="button"
                    className={!assignee ? "active" : ""}
                    onClick={() => {
                      setAssignee("");
                      checkChecklistChanges();
                    }}
                    aria-label={label("ยังไม่มอบหมาย")}
                    title={label("ยังไม่มอบหมาย")}
                  >
                    <UserPlus size={16} />
                  </button>
                  {orderedMembers.map((member) => {
                    const memberName = member.display_name || member.email || "Member";
                    return (
                      <button
                        type="button"
                        className={assignee === member.id ? "active" : ""}
                        key={member.id}
                        onClick={() => {
                          setAssignee(member.id);
                          checkChecklistChanges();
                        }}
                        aria-label={`${label("มอบหมายให้")} ${memberName}`}
                        title={memberName}
                        style={
                          member.avatar_url
                            ? {
                                backgroundImage: `url("${member.avatar_url}")`,
                              }
                            : undefined
                        }
                      >
                        {!member.avatar_url && <AnimalAvatar id={member.id} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          {error && <p className="login-error">{label(error)}</p>}
        </BottomSheet>
      )}
      {editingDocument && (
        <BottomSheet
          className="document-upload-sheet document-edit-sheet"
          title={label("แก้ไขไฟล์")}
          titleId="document-edit-title"
          subtitle={label("แก้ชื่อหรือเลือกไฟล์ใหม่เพื่อแทนไฟล์เดิม")}
          onClose={() => setEditingDocument(null)}
          closeLabel={label("ยกเลิก")}
          busy={busy === `document:${editingDocument.id}`}
          formRef={documentEditFormRef}
          onChange={checkDocumentEditChanges}
          onSubmit={saveDocumentEdit}
          submitLabel={label(busy === `document:${editingDocument.id}` ? "กำลังบันทึก…" : "บันทึก")}
          submitDisabled={busy === `document:${editingDocument.id}`}
          onDelete={() => setDeleteTarget({ kind: "document", item: editingDocument })}
          deleteDisabled={busy === `document:${editingDocument.id}`}
          deleteLabel={label("ลบไฟล์นี้")}
        >
          <DocumentFilePicker
            key={editingDocument.id}
            fileName={editingDocumentFileName}
            inputRef={editDocumentFileRef}
            onFileChange={(file) => setEditingDocumentFileName(file?.name || "")}
            existingFile={{
              url: previewUrl(editingDocument),
              name: editingDocument.original_filename,
              mimeType: editingDocument.mime_type,
            }}
          />
          <div className="field">
            <label htmlFor="document-edit-name">{label("ชื่อไฟล์")}</label>
            <input
              id="document-edit-name"
              name="title"
              value={editingDocumentTitle}
              onChange={(event) => setEditingDocumentTitle(event.target.value)}
              required
              maxLength={180}
            />
          </div>
          <small className="document-upload-note">
            {label("รูปจะถูกลดขนาดอัตโนมัติก่อนอัปโหลด · PDF หรือรูปภาพได้ทุกขนาด")}
          </small>
          {error && <p className="login-error">{label(error)}</p>}
        </BottomSheet>
      )}
      {documentSheetOpen && (
        <BottomSheet
          className="document-upload-sheet"
          title={label("เพิ่มไฟล์")}
          titleId="document-upload-title"
          subtitle={label("เก็บเอกสารสำคัญไว้ดูระหว่างทริป")}
          onClose={() => setDocumentSheetOpen(false)}
          closeLabel={label("ยกเลิก")}
          busy={busy === "document"}
          formRef={documentCreateFormRef}
          onChange={checkDocumentCreateChanges}
          onSubmit={uploadDocument}
          submitLabel={
            <>
              <Upload size={16} />
              {label(busy === "document" ? "กำลังอัปโหลด…" : "อัปโหลดไฟล์")}
            </>
          }
          submitDisabled={busy === "document"}
        >
          <DocumentFilePicker
            fileName={documentFileName}
            inputRef={fileRef}
            onFileChange={(file) => setDocumentFileName(file?.name || "")}
            required
          />
          <div className="field">
            <label htmlFor="document-title-input">{label("ชื่อไฟล์")}</label>
            <input
              id="document-title-input"
              name="title"
              value={documentTitle}
              onChange={(event) => setDocumentTitle(event.target.value)}
              placeholder={label("เช่น ใบจองโรงแรม")}
              required
              maxLength={160}
            />
          </div>
          <small className="document-upload-note">
            {label("รูปจะถูกลดขนาดอัตโนมัติก่อนอัปโหลด · PDF หรือรูปภาพได้ทุกขนาด · เลือกเก็บออฟไลน์ภายหลังได้")}
          </small>
          {error && <p className="login-error">{label(error)}</p>}
        </BottomSheet>
      )}
      {error && (checklistSheetOpen || documentSheetOpen || Boolean(editingDocument)) && (
        <FormErrorDialog
          title={documentSheetOpen || editingDocument ? label("ตรวจสอบข้อมูลเอกสาร") : label("ตรวจสอบข้อมูล Checklist")}
          description={label(error)}
          onClose={() => setError("")}
        />
      )}
      {deleteTarget && typeof document !== "undefined" && createPortal(
        <DecisionDialog
          heading={label("ยืนยันการลบ")}
          description={label(
            deleteTarget.kind === "item"
              ? `ลบ “${deleteTarget.item.title}” ออกจาก Checklist?`
              : deleteTarget.kind === "document"
                ? `ลบไฟล์ “${deleteTarget.item.title}” ออกจากทริปนี้?`
                : `ลบหมวด “${deleteTarget.category}” และ ${deleteTarget.items.length} รายการออกจากทริปนี้?`,
          )}
          icon={<AlertTriangle size={22} />}
          titleId="workspace-delete-title"
          cancelLabel={label("ยกเลิก")}
          onCancel={() => setDeleteTarget(null)}
          confirmLabel={label(busy ? "กำลังลบ…" : "ลบ")}
          onConfirm={() =>
            deleteTarget.kind === "item"
              ? void deleteChecklist(deleteTarget.item)
              : deleteTarget.kind === "document"
                ? void deleteDocument(deleteTarget.item)
                : void deleteChecklistCategory(deleteTarget.category, deleteTarget.items)
          }
          disabled={Boolean(busy)}
        />,
        document.body,
      )}
    </section>
  );
}
