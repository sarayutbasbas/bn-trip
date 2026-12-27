import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/src/lib/auth";
import { LAST_TAB_COOKIE } from "@/src/lib/main-tabs";

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(LAST_TAB_COOKIE);
  return response;
}
