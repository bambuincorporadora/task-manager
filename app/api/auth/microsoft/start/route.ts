import { NextResponse } from "next/server";
import { createOAuthState } from "@/lib/auth";
import { createMicrosoftAuthUrl } from "@/lib/graph";

export async function GET() {
  const state = await createOAuthState();
  return NextResponse.redirect(createMicrosoftAuthUrl(state));
}
