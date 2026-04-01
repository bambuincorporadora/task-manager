import { type MicrosoftAccount } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { zonedDayRange } from "@/lib/time";

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope: string;
};

type GraphEvent = {
  id: string;
  subject: string;
  isAllDay: boolean;
  start: { dateTime: string; timeZone?: string };
  end: { dateTime: string; timeZone?: string };
};

export function createMicrosoftAuthUrl(state: string) {
  const env = getEnv();
  const url = new URL(
    `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/authorize`
  );
  url.searchParams.set("client_id", env.MICROSOFT_CLIENT_ID);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", `${env.APP_URL}/api/auth/microsoft/callback`);
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", env.MICROSOFT_SCOPE);
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeCodeForToken(code: string) {
  const env = getEnv();
  const body = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    client_secret: env.MICROSOFT_CLIENT_SECRET,
    code,
    redirect_uri: `${env.APP_URL}/api/auth/microsoft/callback`,
    grant_type: "authorization_code",
    scope: env.MICROSOFT_SCOPE
  });

  const response = await fetch(
    `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    }
  );

  if (!response.ok) {
    throw new Error("Failed to exchange authorization code");
  }

  return (await response.json()) as TokenResponse;
}

export async function fetchMicrosoftProfile(accessToken: string) {
  const response = await fetch("https://graph.microsoft.com/v1.0/me", {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!response.ok) {
    throw new Error("Failed to fetch Microsoft profile");
  }

  const profile = await response.json();
  return {
    email: profile.mail || profile.userPrincipalName,
    name: profile.displayName ?? null
  };
}

export async function fetchOutlookBusySlots(
  userId: string,
  date: string,
  timeZone: string
) {
  const account = await prisma.microsoftAccount.findUnique({
    where: { userId }
  });

  if (!account) {
    return [];
  }

  const accessToken = await ensureMicrosoftAccessToken(account);
  const range = zonedDayRange(date, timeZone);

  try {
    return await syncBusySlots(userId, date, timeZone, accessToken, range.start, range.end);
  } catch (error) {
    if (isAuthError(error) && account.refreshToken) {
      const refreshed = await refreshMicrosoftAccessToken(account);
      return syncBusySlots(userId, date, timeZone, refreshed.accessToken, range.start, range.end);
    }

    throw error;
  }
}

async function syncBusySlots(
  userId: string,
  date: string,
  timeZone: string,
  accessToken: string,
  start: Date,
  end: Date
) {
  const response = await fetch(
    `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${encodeURIComponent(start.toISOString())}&endDateTime=${encodeURIComponent(end.toISOString())}&$select=id,subject,start,end,isAllDay`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Prefer: 'outlook.timezone="UTC"'
      },
      cache: "no-store"
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch Outlook events (${response.status})`);
  }

  const payload = (await response.json()) as { value: GraphEvent[] };
  const slots = payload.value.map((event) => ({
    userId,
    externalId: event.id,
    title: event.subject || "Evento sem titulo",
    startAt: parseGraphDateTime(event.start.dateTime),
    endAt: parseGraphDateTime(event.end.dateTime),
    isAllDay: event.isAllDay
  }));

  await prisma.$transaction([
    prisma.calendarBusySlot.deleteMany({
      where: {
        userId,
        startAt: {
          gte: start,
          lte: end
        }
      }
    }),
    ...(slots.length > 0
      ? [
          prisma.calendarBusySlot.createMany({
            data: slots
          })
        ]
      : [])
  ]);

  return prisma.calendarBusySlot.findMany({
    where: {
      userId,
      startAt: {
        gte: start,
        lte: end
      }
    },
    orderBy: { startAt: "asc" }
  });
}

async function ensureMicrosoftAccessToken(account: MicrosoftAccount) {
  if (!account.expiresAt || account.expiresAt.getTime() > Date.now() + 60_000) {
    return account.accessToken;
  }

  if (!account.refreshToken) {
    return account.accessToken;
  }

  const refreshed = await refreshMicrosoftAccessToken(account);
  return refreshed.accessToken;
}

async function refreshMicrosoftAccessToken(account: MicrosoftAccount) {
  const env = getEnv();
  if (!account.refreshToken) {
    throw new Error("Missing Microsoft refresh token");
  }

  const body = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    client_secret: env.MICROSOFT_CLIENT_SECRET,
    refresh_token: account.refreshToken,
    grant_type: "refresh_token",
    scope: env.MICROSOFT_SCOPE
  });

  const response = await fetch(
    `https://login.microsoftonline.com/${env.MICROSOFT_TENANT_ID}/oauth2/v2.0/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    }
  );

  if (!response.ok) {
    throw new Error("Failed to refresh Microsoft access token");
  }

  const token = (await response.json()) as TokenResponse;
  const updated = await prisma.microsoftAccount.update({
    where: { userId: account.userId },
    data: {
      accessToken: token.access_token,
      refreshToken: token.refresh_token ?? account.refreshToken,
      expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
      scope: token.scope
    }
  });

  return updated;
}

function parseGraphDateTime(dateTime: string) {
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(dateTime)) {
    return new Date(dateTime);
  }

  return new Date(`${dateTime}Z`);
}

function isAuthError(error: unknown) {
  return error instanceof Error && /\(401\)|\(403\)/.test(error.message);
}
