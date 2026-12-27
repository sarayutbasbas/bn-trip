"use client";
import "./checklist-master-page.css";
import { SearchField } from "./ui/search-field";
import { Toast } from "./ui/toast";
import { AddButton, BackButton, ClearButton, MoreButton } from "@/src/components/ui/buttons";
import { DecisionDialog } from "@/src/components/decision-dialog";
import { useOfflineFilterReset } from "@/src/components/online-controls";
import {useEditorDraft,useReopenDraft} from "./editor-draft";
import { ChecklistBulkDelete, ChecklistSelectionBox, useChecklistSelection } from "@/src/components/checklist-bulk-delete";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useFormDirty } from "@/src/components/use-form-dirty";
import { BottomSheet } from "@/src/components/bottom-sheet";
import { TripSectionHeading } from "@/src/components/trip-section-heading";
import {
  invalidateClientResourcesContaining,
  loadClientResource,
  MASTER_CHECKLIST_RESOURCE_KEY,
  peekClientResource,
} from "@/src/lib/client-resource-cache";
import {
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertTriangle, Check, ChevronRight, ListChecks } from "lucide-react";
import { ChecklistCategoryIcon, ChecklistCategoryIconPicker } from "@/src/components/checklist-category-icon";
import { ChecklistActionPopover } from "@/src/components/checklist-action-popover";
import { FormErrorDialog } from "@/src/components/form-error-dialog";
import { normalizeChecklistCategoryIcon, type ChecklistCategoryIconKey } from "@/src/lib/checklist-category-icons";
import { scrollPageToTopAfterOverlay } from "@/src/lib/client-scroll";

type Category = { id: string; name: string; icon_key: string | null; sort_order: number };
type Item = {
  id: string;
  category_id: string;
  title: string;
  sort_order: number;
};
type DeleteTarget = {
  kind: "category" | "item";
  id: string;
  name: string;
} | null;

const NEW_CATEGORY = "__new_category__";
type MasterPayload = { categories: Category[]; items: Item[] };
export function ChecklistMasterPage({
  demo = false,
  returnTo = "/settings",
}: {
  demo?: boolean;
  returnTo?: string;
}) {
  const router = useRouter();
  const selection = useChecklistSelection();
  const cachedMaster = peekClientResource<MasterPayload>(
    MASTER_CHECKLIST_RESOURCE_KEY,
  );
  const [categories, setCategories] = useState<Category[]>(
    () => cachedMaster?.categories || [],
  );
  const [items, setItems] = useState<Item[]>(
    () => cachedMaster?.items || [],
  );
  const [open, setOpen] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  useOfflineFilterReset(() => {
    setSearch("");
  });
  const [editingCategory, setEditingCategory] = useState<{
    id: string;
    value: string;
    iconKey: ChecklistCategoryIconKey;
  } | null>(null);
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemTitle, setItemTitle] = useState("");
  const [itemCategoryId, setItemCategoryId] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryIcon, setNewCategoryIcon] = useState<ChecklistCategoryIconKey>("help");
  const [openActionMenu, setOpenActionMenu] = useState<string | null>(null);
  const [actionMenuAnchor, setActionMenuAnchor] =
    useState<HTMLElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const {
    formRef: itemFormRef,
    checkForChanges: checkItemChanges,
  } = useFormDirty(
    `${itemSheetOpen}:${editingItemId || "new"}`,
  );

  async function api(url: string, options?: RequestInit) {
    const response = await fetch(url, {
      ...options,
      headers: {
        "content-type": "application/json",
        ...(options?.headers || {}),
      },
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "บันทึกไม่สำเร็จ");
    return body;
  }

  async function load(force = true) {
    const data = await loadClientResource<MasterPayload>(
      MASTER_CHECKLIST_RESOURCE_KEY,
      () => api("/api/checklist-master") as Promise<MasterPayload>,
      force,
    );
    const nextCategories = (data.categories || []) as Category[];
    setCategories(nextCategories);
    setItems(data.items || []);
    const categoryIds = new Set(nextCategories.map(({ id }) => id));
    setOpen((current) => current.filter((id) => categoryIds.has(id)));
  }

  useEffect(() => {
    let active = true;
    void loadClientResource<MasterPayload>(
      MASTER_CHECKLIST_RESOURCE_KEY,
      () => api("/api/checklist-master") as Promise<MasterPayload>,
    )
      .then((data) => {
        if (!active) return;
        const nextCategories = (data.categories || []) as Category[];
        setCategories(nextCategories);
        setItems(data.items || []);
        setOpen([]);
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error ? reason.message : "โหลดข้อมูลไม่สำเร็จ",
          );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!openActionMenu) return;
    const close = (event: PointerEvent) => {
      if (
        !(event.target as HTMLElement).closest(
          ".checklist-action-menu-wrap, .checklist-action-popover",
        )
      ) {
        setOpenActionMenu(null);
        setActionMenuAnchor(null);
      }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [openActionMenu]);

  const [undo,setUndo]=useState<Item|null>(null);
  const restoring=useRef(false);
  async function restoreItem(item:Item){
    if(restoring.current)return;
    restoring.current=true;
    try{
      await api("/api/checklist-master",{method:"POST",body:JSON.stringify({kind:"item",categoryId:item.category_id,title:item.title})});
      invalidateClientResourcesContaining(":workspace:checklist");
      notify("คืนรายการแล้ว");
      await load();
    } catch(reason){
      setError(reason instanceof Error ? reason.message : "คืนรายการไม่สำเร็จ");
    } finally {restoring.current=false;}
  }
  function notify(value: string, removed?: Item) {
    setUndo(removed??null);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(value);
    toastTimer.current = setTimeout(() => {
      setToast("");
      toastTimer.current = null;
    }, removed ? 6000 : 2200);
  }

  function closeItemSheet() {
    setItemSheetOpen(false);
    setEditingItemId(null);
    setItemTitle("");
    setNewCategoryName("");
    setNewCategoryIcon("help");
    setError("");
  }

  useReopenDraft("category",editingCategory?.id,id=>{
    const category=categories.find(c=>c.id===id);
    if(demo||!category)return false;
    setEditingCategory({id,value:category.name,iconKey:normalizeChecklistCategoryIcon(category.icon_key,category.name)});
    return true;
  });
  useEditorDraft("category",editingCategory?.id,".master-category-name-input",{editingCategory},saved=>setEditingCategory(saved.editingCategory));
  const draftItem=itemSheetOpen?editingItemId||"new":undefined;
  useReopenDraft("master",draftItem,id=>{
    if(demo)return false;
    const item=items.find(x=>x.id===id);
    if(id==="new")openNewItem();else if(item)openEditItem(item);else return false;
    return true;
  });
  useEditorDraft("master",draftItem,"form.master-item-sheet",{itemTitle,itemCategoryId,newCategoryName,newCategoryIcon},saved=>{setItemTitle(saved.itemTitle);setItemCategoryId(saved.itemCategoryId);setNewCategoryName(saved.newCategoryName);setNewCategoryIcon(saved.newCategoryIcon);});
  function openNewItem() {
    setEditingItemId(null);
    setItemTitle("");
    setItemCategoryId(categories[0]?.id || NEW_CATEGORY);
    setNewCategoryName("");
    setNewCategoryIcon("help");
    setError("");
    setItemSheetOpen(true);
  }

  function openEditItem(item: Item) {
    setEditingItemId(item.id);
    setItemTitle(item.title);
    setItemCategoryId(item.category_id);
    setNewCategoryName("");
    setNewCategoryIcon("help");
    setError("");
    setItemSheetOpen(true);
  }

  async function saveItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = itemTitle.trim();
    if (!title || !itemCategoryId || (itemCategoryId === NEW_CATEGORY && !newCategoryName.trim())) {
      setError(!title ? "กรุณากรอกชื่อ Checklist" : !itemCategoryId ? "กรุณาเลือกหมวดหมู่" : "กรุณากรอกชื่อหมวดหมู่ใหม่");
      return;
    }
    if (demo) {
      router.push("/?authError=demo_login_required");
      return;
    }
    const busyKey = editingItemId || "master-item";
    setBusy(busyKey);
    setError("");
    try {
      let categoryId = itemCategoryId;
      if (categoryId === NEW_CATEGORY) {
        const category = (await api("/api/checklist-master", {
          method: "POST",
          body: JSON.stringify({
            kind: "category",
            name: newCategoryName.trim(),
            iconKey: newCategoryIcon,
          }),
        })) as Category;
        categoryId = category.id;
      }
      await api(
        editingItemId
          ? `/api/checklist-master/items/${editingItemId}`
          : "/api/checklist-master",
        {
          method: editingItemId ? "PATCH" : "POST",
          body: JSON.stringify(
            editingItemId
              ? { title, categoryId }
              : { kind: "item", categoryId, title },
          ),
        },
      );
      invalidateClientResourcesContaining(":workspace:checklist");
      const wasEditing = Boolean(editingItemId);
      closeItemSheet();
      scrollPageToTopAfterOverlay();
      setOpen((current) =>
        current.includes(categoryId) ? current : [...current, categoryId],
      );
      await load();
      notify(wasEditing ? "แก้ไข Checklist แล้ว" : "เพิ่ม Checklist แล้ว");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }

  async function saveCategory() {
    if (!editingCategory?.value.trim()) return;
    setBusy(editingCategory.id);
    setError("");
    try {
      await api(`/api/checklist-master/categories/${editingCategory.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: editingCategory.value.trim(), iconKey: editingCategory.iconKey }),
      });
      invalidateClientResourcesContaining(":workspace:checklist");
      setEditingCategory(null);
      await load();
      notify("แก้ไขหมวดหมู่แล้ว");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }

  async function remove() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusy(target.id);
    setError("");
    try {
      await api(
        target.kind === "category"
          ? `/api/checklist-master/categories/${target.id}`
          : `/api/checklist-master/items/${target.id}`,
        { method: "DELETE" },
      );
      invalidateClientResourcesContaining(":workspace:checklist");
      setDeleteTarget(null);
      if (target.kind === "item" && editingItemId === target.id)
        closeItemSheet();
      if (target.kind === "category" && editingCategory?.id === target.id)
        setEditingCategory(null);
      await load();
      notify(target.kind === "category" ? "ลบหมวดหมู่แล้ว" : "ลบ Checklist แล้ว",target.kind==="item"?items.find(item=>item.id===target.id):undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy("");
    }
  }

  const deferredSearch = useDeferredValue(search);
  const keyword = deferredSearch.trim().toLocaleLowerCase("th");
  const itemsByCategory = useMemo(() => {
    const grouped = new Map<string, Item[]>();
    for (const item of items) {
      const categoryItems = grouped.get(item.category_id);
      if (categoryItems) categoryItems.push(item);
      else grouped.set(item.category_id, [item]);
    }
    return grouped;
  }, [items]);
  const masterView = useMemo(() => {
    const visibleItems = new Map<string, Item[]>();
    const visibleCategories: Category[] = [];
    for (const category of categories) {
      const categoryItems = itemsByCategory.get(category.id) || [];
      const categoryMatches = category.name
        .toLocaleLowerCase("th")
        .includes(keyword);
      const matches = keyword
        ? categoryMatches
          ? categoryItems
          : categoryItems.filter((item) =>
              item.title.toLocaleLowerCase("th").includes(keyword),
            )
        : categoryItems;
      if (!keyword || categoryMatches || matches.length) {
        visibleCategories.push(category);
        visibleItems.set(category.id, matches);
      }
    }
    return { categories: visibleCategories, items: visibleItems };
  }, [categories, itemsByCategory, keyword]);

  return (
    <div className="app-shell flow-shell dashboard-page-shell master-page-shell">
      {toast && <Toast onUndo={undo?()=>void restoreItem(undo):undefined}>{toast}</Toast>}
      <main>
        <div className="screen master-screen">
          <BackButton className="master-detail-back" href={returnTo} aria-label="กลับหน้าก่อนหน้า" title="กลับหน้าก่อนหน้า" />
          <TripSectionHeading
            className="master-detail-heading"
            title="Checklist"
            subtitle="เตรียมสิ่งที่ต้องทำและของที่ต้องใช้ให้พร้อมก่อนเดินทาง"
            actions={
              <AddButton type="button" onClick={openNewItem} aria-label="เพิ่ม Checklist" title="เพิ่ม Checklist"><span>เพิ่ม Checklist</span></AddButton>
            }
          />
          {error && !itemSheetOpen && (
            <p className="workspace-error">{error}</p>
          )}
          <SearchField className="master-search" value={search} onChange={setSearch} placeholder="ค้นหาหมวดหมู่หรือรายการ" />
          {!demo && <ChecklistBulkDelete selection={selection} scope="master" allIds={items.map(item => item.id)} visibleIds={[...masterView.items.values()].flat().map(item => item.id)} itemUrl={id => `/api/checklist-master/items/${id}`} onStart={() => { setOpenActionMenu(null); setEditingCategory(null); }} onDeleted={ids => {
            setItems(current => current.filter(item => !ids.includes(item.id)));
            invalidateClientResourcesContaining(MASTER_CHECKLIST_RESOURCE_KEY);
            invalidateClientResourcesContaining(":workspace:checklist");
            notify(`ลบ Checklist แล้ว ${ids.length} รายการ`);
          }}/>}
          <div className={`checklist-groups master-checklist-groups ${selection.active ? "checklist-selecting" : ""}`}>
            {masterView.categories.map((category, categoryIndex) => {
                const categoryItems = masterView.items.get(category.id) || [];
                const expanded = selection.active || Boolean(keyword) || open.includes(category.id);
                const isEditingCategory = editingCategory?.id === category.id;
                return (
                  <section
                    className={`checklist-tone-${categoryIndex % 4}${expanded ? "" : " collapsed"}`}
                    key={category.id}
                  >
                    <div className="checklist-category-head">
                      {isEditingCategory ? (
                        <input
                          className="master-category-name-input"
                          value={editingCategory.value}
                          onChange={(event) =>
                            setEditingCategory({
                              ...editingCategory,
                              value: event.target.value,
                            })
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") void saveCategory();
                            if (event.key === "Escape")
                              setEditingCategory(null);
                          }}
                          autoFocus
                        />
                      ) : (
                        <button
                          type="button"
                          className="checklist-category-toggle"
                          onClick={() =>
                            startTransition(() =>
                              setOpen((current) =>
                                current.includes(category.id)
                                  ? current.filter((id) => id !== category.id)
                                  : [...current, category.id],
                              ),
                            )
                          }
                          aria-expanded={expanded}
                        >
                          <i className="checklist-category-icon" aria-hidden="true">
                            <ChecklistCategoryIcon iconKey={category.icon_key} categoryName={category.name} size={20} />
                          </i>
                          <span>
                            <ChevronRight size={14} />
                            <strong>{category.name}</strong>
                          </span>
                          <small>
                            {
                              (itemsByCategory.get(category.id) || []).length
                            }{" "}
                            รายการ
                          </small>
                        </button>
                      )}
                      {isEditingCategory ? (
                        <>
                          <button type="button" className="checklist-edit master-category-action" onClick={() => void saveCategory()} disabled={busy === category.id} aria-label="บันทึกหมวด"><Check size={15} /></button>
                          <ClearButton type="button" className="checklist-category-delete" onClick={() => setEditingCategory(null)} aria-label="ยกเลิก" />
                        </>
                      ) : (
                        <div className="checklist-action-menu-wrap">
                          <MoreButton type="button" onClick={(event) => {
                              const menuId = `category:${category.id}`;
                              const isClosing = openActionMenu === menuId;
                              setOpenActionMenu(isClosing ? null : menuId);
                              setActionMenuAnchor(isClosing ? null : event.currentTarget);
                            }} aria-label={`เมนู ${category.name}`} aria-expanded={openActionMenu === `category:${category.id}`} />
                          {openActionMenu === `category:${category.id}` && (
                            <ChecklistActionPopover anchor={actionMenuAnchor} onEdit={() => { setEditingCategory({ id:category.id,value:category.name,iconKey:normalizeChecklistCategoryIcon(category.icon_key,category.name) });setOpenActionMenu(null);setActionMenuAnchor(null); }} onDelete={() => { setDeleteTarget({kind:"category",id:category.id,name:category.name});setOpenActionMenu(null);setActionMenuAnchor(null); }} />
                          )}
                        </div>
                      )}
                    </div>
                    {isEditingCategory && <div className="master-category-icon-editor"><span>เลือกไอคอนหมวดหมู่</span><ChecklistCategoryIconPicker value={editingCategory.iconKey} onChange={(iconKey) => setEditingCategory({...editingCategory,iconKey})} /></div>}
                    {expanded && (
                      <div className="checklist-list master-checklist-items">
                        {categoryItems.map((item) => (
                          <article key={item.id}>
                            {selection.active ? <label className="checklist-select-label"><ChecklistSelectionBox selection={selection} id={item.id} title={item.title}/><strong>{item.title}</strong></label> : <strong>{item.title}</strong>}
                            <div className="checklist-action-menu-wrap">
                              <MoreButton type="button" onClick={(event) => {
                                  const menuId = `item:${item.id}`;
                                  const isClosing = openActionMenu === menuId;
                                  setOpenActionMenu(isClosing ? null : menuId);
                                  setActionMenuAnchor(isClosing ? null : event.currentTarget);
                                }} aria-label={`เมนู ${item.title}`} aria-expanded={openActionMenu === `item:${item.id}`} />
                              {openActionMenu === `item:${item.id}` && (
                                <ChecklistActionPopover anchor={actionMenuAnchor} onEdit={() => { openEditItem(item);setOpenActionMenu(null);setActionMenuAnchor(null); }} onDelete={() => { setDeleteTarget({kind:"item",id:item.id,name:item.title});setOpenActionMenu(null);setActionMenuAnchor(null); }} />
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            {!categories.length && (
              <div className="master-empty">
                <ListChecks size={28} />
                <p>ยังไม่มี Master Checklist</p>
              </div>
            )}
          </div>
        </div>
      </main>

      {itemSheetOpen && (
        <BottomSheet
          className="checklist-add-sheet master-item-sheet"
          title={editingItemId ? "แก้ไข Checklist" : "เพิ่ม Checklist"}
          titleId="master-item-sheet-title"
          subtitle="จัดเก็บรายการไว้เลือกใช้ซ้ำในทุกทริป"
          onClose={closeItemSheet}
          closeLabel="ปิด"
          busy={Boolean(busy)}
          formRef={itemFormRef}
          onChange={checkItemChanges}
          onSubmit={saveItem}
          submitLabel={busy ? "กำลังบันทึก…" : "บันทึก Checklist"}
          submitDisabled={Boolean(busy)}
          onDelete={
            editingItemId
              ? () => {
                  const item = items.find(({ id }) => id === editingItemId);
                  if (item)
                    setDeleteTarget({
                      kind: "item",
                      id: item.id,
                      name: item.title,
                    });
                }
              : undefined
          }
          deleteDisabled={Boolean(busy)}
          deleteLabel="ลบ Checklist นี้"
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="master-item-title">ชื่อ Checklist</label>
              <input
                id="master-item-title"
                name="title"
                value={itemTitle}
                onChange={(event) => setItemTitle(event.target.value)}
                placeholder="พิมพ์ Checklist"
                maxLength={240}
                required
              />
            </div>
            <div className={itemCategoryId === NEW_CATEGORY ? "form-row master-new-category-row" : ""}>
              <div className="field">
                <label htmlFor="master-item-category">หมวดหมู่</label>
                <select
                  id="master-item-category"
                  name="categoryId"
                  value={itemCategoryId}
                  onChange={(event) => {
                    setItemCategoryId(event.target.value);
                    if (event.target.value !== NEW_CATEGORY) {
                      setNewCategoryName("");
                      setNewCategoryIcon("help");
                    }
                  }}
                  required
                >
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                  <option value={NEW_CATEGORY}>อื่นๆ โปรดระบุ</option>
                </select>
              </div>
              {itemCategoryId === NEW_CATEGORY && (
                <div className="field master-new-category-fields">
                  <label htmlFor="master-new-category">ชื่อหมวดหมู่ใหม่</label>
                  <input
                    id="master-new-category"
                    name="newCategoryName"
                    value={newCategoryName}
                    onChange={(event) => setNewCategoryName(event.target.value)}
                    placeholder="เช่น เอกสารสำคัญ"
                    maxLength={120}
                    required
                  />
                </div>
              )}
              {itemCategoryId === NEW_CATEGORY && (
                <div className="field master-new-category-icon-field">
                  <span className="checklist-icon-picker-label">เลือกไอคอน</span>
                  <ChecklistCategoryIconPicker value={newCategoryIcon} onChange={setNewCategoryIcon} />
                </div>
              )}
            </div>
          </div>
          {error && <p className="login-error">{error}</p>}
        </BottomSheet>
      )}

      {itemSheetOpen && error && <FormErrorDialog title="ตรวจสอบข้อมูล Checklist" description={error} onClose={() => setError("")} />}

      {deleteTarget && createPortal(
        <DecisionDialog
          heading="ยืนยันการลบ"
          description={
            deleteTarget.kind === "category"
              ? `ลบหมวด “${deleteTarget.name}” และรายการทั้งหมดในหมวดนี้?`
              : `ลบ “${deleteTarget.name}” ออกจาก Master?`
          }
          icon={<AlertTriangle size={22} />}
          titleId="master-delete-title"
          cancelLabel="ยกเลิก"
          onCancel={() => setDeleteTarget(null)}
          confirmLabel="ลบ"
          onConfirm={() => void remove()}
          disabled={Boolean(busy)}
        />,
        document.body,
      )}
    </div>
  );
}
