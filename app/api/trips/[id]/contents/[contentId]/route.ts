import { NextResponse } from "next/server";
import { getSession } from "@/src/lib/auth";
import { ensureLatestDatabaseSchema } from "@/src/lib/database-migrations";
import { query } from "@/src/lib/db";
import { canManageTripContent, getTripRole } from "@/src/lib/trip-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseInput(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 4000) : "";
  const contentUrl = typeof body.contentUrl === "string" ? body.contentUrl.trim().slice(0, 2000) : "";
  try { if (contentUrl && !["http:", "https:"].includes(new URL(contentUrl).protocol)) return null; } catch { return null; }
  if (!title) return null;
  const imageUrls = Array.isArray(body.imageUrls)
    ? body.imageUrls.filter((url): url is string => typeof url === "string" && url.startsWith("/api/uploads/")).slice(0, 20)
    : [];
  const storyboard = Array.isArray(body.storyboard)
    ? body.storyboard.flatMap((shot) => {
      if (!shot || typeof shot !== "object") return [];
      const row = shot as Record<string, unknown>;
      if (typeof row.imageUrl !== "string" || !row.imageUrl.startsWith("/api/uploads/")) return [];
      return [{ timeSeconds: Number.isFinite(row.timeSeconds) ? Math.max(0, Math.round(Number(row.timeSeconds))) : 0, label: typeof row.label === "string" ? row.label.trim().slice(0, 120) : "", imageUrl: row.imageUrl }];
    }).slice(0, 12)
    : [];
  return { title, description, contentUrl, imageUrls, storyboard };
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; contentId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  try {
    await ensureLatestDatabaseSchema();
    const { id, contentId } = await params;
    if (!canManageTripContent(await getTripRole(id, session.userId))) return NextResponse.json({ error: "ไม่มีสิทธิ์แก้ไข Contents" }, { status: 403 });
    const input = parseInput(await request.json().catch(() => null));
    if (!input) return NextResponse.json({ error: "กรุณาตรวจสอบชื่อและลิงก์คอนเทนต์" }, { status: 400 });
    const result = await query(
      `UPDATE trip_contents SET title=$3,description=$4,content_url=$5,image_urls=$6::jsonb,storyboard=$7::jsonb,updated_at=now()
       WHERE trip_id=$1 AND id=$2 RETURNING id,trip_id,title,description,content_url,image_urls,storyboard,sort_order,created_at,updated_at`,
      [id,contentId,input.title,input.description,input.contentUrl,JSON.stringify(input.imageUrls),JSON.stringify(input.storyboard)],
    );
    if (!result.rowCount) return NextResponse.json({ error: "ไม่พบ Content นี้" }, { status: 404 });
    return NextResponse.json({ item: result.rows[0] });
  } catch (error) {
    console.error("Update trip content failed", error);
    return NextResponse.json({ error: "บันทึก Content ไม่สำเร็จ" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; contentId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  try {
    await ensureLatestDatabaseSchema();
    const { id, contentId } = await params;
    if (!canManageTripContent(await getTripRole(id, session.userId))) return NextResponse.json({ error: "ไม่มีสิทธิ์แก้ไข Contents" }, { status: 403 });
    const result = await query("DELETE FROM trip_contents WHERE trip_id=$1 AND id=$2", [id,contentId]);
    if (!result.rowCount) return NextResponse.json({ error: "ไม่พบ Content นี้" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete trip content failed", error);
    return NextResponse.json({ error: "ลบ Content ไม่สำเร็จ" }, { status: 500 });
  }
}
