import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";
import { getEnv } from "@/lib/env";

export async function GET() {
  const env = getEnv();
  await destroySession();
  return NextResponse.redirect(new URL("/", env.APP_URL));
}
