import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { endOfDay, startOfDay } from "@/lib/time";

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
  start: { dateTime: string };
  end: { dateTime: string };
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

export async function fetchOutlookBusySlots(userId: string, date: string) {
  const account = await prisma.microsoftAccount.findUnique({
    where: { userId }
  });

  if (!account) {
    return [];
  }

  const response = await fetch(
    `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${encodeURIComponent(startOfDay(date).toISOString())}&endDateTime=${encodeURIComponent(endOfDay(date).toISOString())}&$select=id,subject,start,end,isAllDay`,
    {
      headers: {
        Authorization: `Bearer ${account.accessToken}`,
        Prefer: 'outlook.timezone="E. South America Standard Time"'
      },
      cache: "no-store"
    }
  );

  if (!response.ok) {
    throw new Error("Failed to fetch Outlook events");
  }

  const payload = (await response.json()) as { value: GraphEvent[] };
  const slots = payload.value.map((event) => ({
    userId,
    externalId: event.id,
    title: event.subject || "Evento sem titulo",
    startAt: new Date(event.start.dateTime),
    endAt: new Date(event.end.dateTime),
    isAllDay: event.isAllDay
  }));

  await prisma.$transaction([
    prisma.calendarBusySlot.deleteMany({
      where: {
        userId,
        startAt: {
          gte: startOfDay(date),
          lte: endOfDay(date)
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
        gte: startOfDay(date),
        lte: endOfDay(date)
      }
    },
    orderBy: { startAt: "asc" }
  });
}
