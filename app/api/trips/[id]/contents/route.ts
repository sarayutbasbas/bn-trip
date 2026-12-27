import { isDemoTrip } from "@/src/lib/demo-data";
import { NextResponse } from "next/server";
import { getSession } from "@/src/lib/auth";
import { ensureLatestDatabaseSchema } from "@/src/lib/database-migrations";
import { query } from "@/src/lib/db";
import { canManageTripContent, getTripRole } from "@/src/lib/trip-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Shot = { timeSeconds: number; label: string; imageUrl: string };
type ContentInput = { title: string; description: string; contentUrl: string; imageUrls: string[]; storyboard: Shot[] };

function parseInput(value: unknown): ContentInput | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "";
  const description = typeof body.description === "string" ? body.description.trim().slice(0, 4000) : "";
  const contentUrl = typeof body.contentUrl === "string" ? body.contentUrl.trim().slice(0, 2000) : "";
  const isSafeUrl = (input: string) => {
    if (!input) return true;
    try { return ["http:", "https:"].includes(new URL(input).protocol); } catch { return false; }
  };
  if (!title || !isSafeUrl(contentUrl)) return null;
  const imageUrls = Array.isArray(body.imageUrls)
    ? body.imageUrls.filter((url): url is string => typeof url === "string" && url.startsWith("/api/uploads/")).slice(0, 20)
    : [];
  const storyboard = Array.isArray(body.storyboard)
    ? body.storyboard.flatMap((shot): Shot[] => {
      if (!shot || typeof shot !== "object") return [];
      const row = shot as Record<string, unknown>;
      if (typeof row.imageUrl !== "string" || !row.imageUrl.startsWith("/api/uploads/")) return [];
      return [{
        timeSeconds: Number.isFinite(row.timeSeconds) ? Math.max(0, Math.round(Number(row.timeSeconds))) : 0,
        label: typeof row.label === "string" ? row.label.trim().slice(0, 120) : "",
        imageUrl: row.imageUrl,
      }];
    }).slice(0, 12)
    : [];
  return { title, description, contentUrl, imageUrls, storyboard };
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  try {
    const { id } = await params;
    if (session.isDemo) return isDemoTrip(id)
      ? NextResponse.json({ items: [] })
      : NextResponse.json({ error: "ไม่พบทริปนี้" }, { status: 404 });
    await ensureLatestDatabaseSchema();
    if (!await getTripRole(id, session.userId)) return NextResponse.json({ error: "ไม่พบทริปนี้" }, { status: 404 });
    const result = await query(
      `SELECT id,trip_id,title,description,content_url,image_urls,storyboard,sort_order,created_at,updated_at
       FROM trip_contents WHERE trip_id=$1 ORDER BY sort_order,created_at,id`,
      [id],
    );
    return NextResponse.json({ items: result.rows });
  } catch (error) {
    console.error("Load trip contents failed", error);
    return NextResponse.json({ error: "โหลด Contents ไม่สำเร็จ" }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  try {
    await ensureLatestDatabaseSchema();
    const { id } = await params;
    if (!canManageTripContent(await getTripRole(id, session.userId))) return NextResponse.json({ error: "ไม่มีสิทธิ์แก้ไข Contents" }, { status: 403 });
    const input = parseInput(await request.json().catch(() => null));
    if (!input) return NextResponse.json({ error: "กรุณาตรวจสอบชื่อและลิงก์คอนเทนต์" }, { status: 400 });
    const result = await query(
      `INSERT INTO trip_contents(trip_id,title,description,content_url,image_urls,storyboard,sort_order,created_by)
       VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,COALESCE((SELECT max(sort_order)+1 FROM trip_contents WHERE trip_id=$1),0),$7)
       RETURNING id,trip_id,title,description,content_url,image_urls,storyboard,sort_order,created_at,updated_at`,
      [id,input.title,input.description,input.contentUrl,JSON.stringify(input.imageUrls),JSON.stringify(input.storyboard),session.userId],
    );
    return NextResponse.json({ item: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Create trip content failed", error);
    return NextResponse.json({ error: "เพิ่ม Content ไม่สำเร็จ" }, { status: 500 });
  }
}
