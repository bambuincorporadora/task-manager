import { IntervalKind } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getOrCreateSchedule } from "@/lib/planner";
import { handleRouteError, ok } from "@/lib/http";

const intervalSchema = z.object({
  label: z.string().min(1),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
  kind: z.nativeEnum(IntervalKind)
});

const updateScheduleSchema = z.object({
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
  timezone: z.string().min(1),
  intervals: z.array(intervalSchema)
});

export async function GET() {
  const user = await requireUser();
  const schedule = await getOrCreateSchedule(user.id);
  return ok(schedule);
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    const payload = updateScheduleSchema.parse(await request.json());

    if (payload.startMinute >= payload.endMinute) {
      throw new Error("Invalid workday range");
    }

    const normalizedIntervals = [...payload.intervals].sort(
      (left, right) => left.startMinute - right.startMinute
    );

    for (const interval of normalizedIntervals) {
      if (interval.startMinute >= interval.endMinute) {
        throw new Error("Invalid interval range");
      }

      if (
        interval.startMinute < payload.startMinute ||
        interval.endMinute > payload.endMinute
      ) {
        throw new Error("Intervals must be inside the workday");
      }
    }

    for (let index = 1; index < normalizedIntervals.length; index += 1) {
      const previous = normalizedIntervals[index - 1];
      const current = normalizedIntervals[index];
      if (current.startMinute < previous.endMinute) {
        throw new Error("Intervals cannot overlap");
      }
    }

    const schedule = await getOrCreateSchedule(user.id);
    const updated = await prisma.workSchedule.update({
      where: { id: schedule.id },
      data: {
        startMinute: payload.startMinute,
        endMinute: payload.endMinute,
        timezone: payload.timezone,
        intervals: {
          deleteMany: {},
          create: normalizedIntervals
        }
      },
      include: { intervals: true }
    });

    return ok(updated);
  } catch (error) {
    return handleRouteError(error);
  }
}
