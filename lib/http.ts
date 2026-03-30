import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function badRequest(message: string, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status: 400 });
}

export function handleRouteError(error: unknown) {
  if (error instanceof ZodError) {
    return badRequest("Invalid payload", error.flatten());
  }

  if (error instanceof Error) {
    return badRequest(error.message);
  }

  return badRequest("Unexpected error");
}
