import { NextResponse } from "next/server";
import { createSession, SESSION_COOKIE } from "@/src/lib/auth";
import { query } from "@/src/lib/db";
import { ensureLatestDatabaseSchema } from "@/src/lib/database-migrations";

// Only the loopback-bound development stack enables this sandbox account.
export async function POST(request: Request) {
  const origin = "http://localhost:8011";
  if (
    process.env.ROUTERAO_LOCAL_ACCOUNT !== "1" ||
    process.env.APP_URL !== origin ||
    process.env.VERCEL ||
    request.headers.get("origin") !== origin
  )
    return new Response(null, { status: 404 });
  await ensureLatestDatabaseSchema();
  const email = "offline-dev@routerao.invalid";
  const result = await query<{ id: string }>(
    `INSERT INTO users(email,display_name) VALUES ($1,'Docker Dev')
    ON CONFLICT (lower(email)) WHERE email IS NOT NULL DO UPDATE SET email=excluded.email RETURNING id`,
    [email],
  );
  const token = await createSession({
    userId: result.rows[0].id,
    email,
    displayName: "Docker Dev",
    avatarUrl: null,
  });
  const response = NextResponse.redirect(origin + "/", 303);
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 86400 * 30,
  });
  return response;
}
