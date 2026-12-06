import { NextResponse } from "next/server";
import {
  attachAdminCookie,
  clearAdminCookie,
  createAdminSessionToken,
  isAdminAuthenticated,
  timingSafeEqualStr,
} from "@/lib/adminAuth";

export async function GET() {
  const authed = await isAdminAuthenticated();
  return NextResponse.json({ authed });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const expected = (process.env.ADMIN_PIN || "2018").trim();
    const provided = String(body?.pin ?? "").trim();

    if (provided && timingSafeEqualStr(provided, expected)) {
      const token = createAdminSessionToken();
      const res = NextResponse.json({ ok: true, authed: true });
      return attachAdminCookie(res, token);
    }

    return NextResponse.json(
      { ok: false, error: "Invalid Admin PIN" },
      { status: 401 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Bad request" },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true, authed: false });
  return clearAdminCookie(res);
}
