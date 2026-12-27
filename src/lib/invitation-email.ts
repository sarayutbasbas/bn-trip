import { regexes } from "zod/v4/core";

// Match z.string().trim().email().max(320) without shipping the full schema builder.
export function isValidInvitationEmail(email: string): boolean {
  const value = email.trim();
  return value.length <= 320 && regexes.email.test(value);
}
