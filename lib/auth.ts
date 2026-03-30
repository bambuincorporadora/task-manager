import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";

const SESSION_COOKIE = "planner_session";
const OAUTH_STATE_COOKIE = "planner_oauth_state";

export async function createOAuthState() {
  const state = crypto.randomBytes(24).toString("hex");
  const jar = await cookies();
  jar.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600
  });
  return state;
}

export async function validateOAuthState(expected: string) {
  const jar = await cookies();
  const current = jar.get(OAUTH_STATE_COOKIE)?.value;

  if (!current || current !== expected) {
    throw new Error("Invalid OAuth state");
  }

  jar.delete(OAUTH_STATE_COOKIE);
}

export async function createSession(userId: string) {
  const sessionToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

  await prisma.session.create({
    data: {
      userId,
      sessionToken,
      expiresAt
    }
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt
  });
}

export async function destroySession() {
  const jar = await cookies();
  const sessionToken = jar.get(SESSION_COOKIE)?.value;

  if (sessionToken) {
    await prisma.session.deleteMany({ where: { sessionToken } });
  }

  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser(
  cookieStore?: { get(name: string): { value: string } | undefined }
) {
  const jar = cookieStore ?? (await cookies());
  const sessionToken = jar.get(SESSION_COOKIE)?.value;

  if (!sessionToken) {
    return null;
  }

  const session = await prisma.session.findFirst({
    where: {
      sessionToken,
      expiresAt: { gt: new Date() }
    },
    include: { user: true }
  });

  return session?.user ?? null;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/");
  }
  return user;
}
