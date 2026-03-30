import { NextRequest, NextResponse } from "next/server";
import { createSession, validateOAuthState } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { exchangeCodeForToken, fetchMicrosoftProfile } from "@/lib/graph";

export async function GET(request: NextRequest) {
  const env = getEnv();
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");

  if (!code || !state) {
    return NextResponse.redirect(new URL("/?error=oauth", env.APP_URL));
  }

  try {
    await validateOAuthState(state);
    const token = await exchangeCodeForToken(code);
    const profile = await fetchMicrosoftProfile(token.access_token);

    const user = await prisma.user.upsert({
      where: { email: profile.email },
      update: {
        name: profile.name ?? undefined
      },
      create: {
        email: profile.email,
        name: profile.name,
        timezone: env.APP_TIMEZONE
      }
    });

    await prisma.microsoftAccount.upsert({
      where: { userId: user.id },
      update: {
        tenantId: env.MICROSOFT_TENANT_ID,
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        expiresAt: token.expires_in
          ? new Date(Date.now() + token.expires_in * 1000)
          : undefined,
        scope: token.scope
      },
      create: {
        userId: user.id,
        tenantId: env.MICROSOFT_TENANT_ID,
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        expiresAt: token.expires_in
          ? new Date(Date.now() + token.expires_in * 1000)
          : undefined,
        scope: token.scope
      }
    });

    await createSession(user.id);
    return NextResponse.redirect(new URL("/", env.APP_URL));
  } catch {
    return NextResponse.redirect(new URL("/?error=oauth_callback", env.APP_URL));
  }
}
