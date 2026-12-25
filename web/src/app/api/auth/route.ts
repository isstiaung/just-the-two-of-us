import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, sessionCookieOptions } from "@/lib/auth";
import { verifyPassword } from "@/lib/passwords";
import { clientAddress, isLockedOut, recordFailure, clearFailures } from "@/lib/loginLimit";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const password = body?.password;

  if (!password || typeof password !== "string") {
    return NextResponse.json(
      { error: "Password is required" },
      { status: 400 },
    );
  }

  // Too many wrong guesses lately: refuse without even checking this one.
  const address = clientAddress(request.headers);
  if (await isLockedOut(address)) {
    return NextResponse.json({ error: "Too many tries" }, { status: 429 });
  }

  const role = verifyPassword(password);

  if (!role) {
    await recordFailure(address);
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  await clearFailures(address);
  const token = await createSessionToken(role);
  const response = NextResponse.json({ role });
  response.cookies.set(sessionCookieOptions(token));
  return response;
}
