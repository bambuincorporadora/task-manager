import { TimeEntryType } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";
import { getOrCreateSchedule } from "@/lib/planner";
import { minuteToDate, parseDateParam } from "@/lib/time";

const quickEntrySchema = z.object({
  date: z.string(),
  startMinute: z.number().int().min(0).max(1439),
  durationMinutes: z.number().int().min(1),
  label: z.string().min(1),
  note: z.string().nullable().optional(),
  taskId: z.string().cuid().nullable().optional(),
  type: z.nativeEnum(TimeEntryType).default("AWAY")
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const payload = quickEntrySchema.parse(await request.json());
    const schedule = await getOrCreateSchedule(user.id);
    const date = parseDateParam(payload.date);
    const startAt = minuteToDate(date, payload.startMinute, schedule.timezone);
    const endedAt = new Date(startAt.getTime() + payload.durationMinutes * 60000);

    if (payload.taskId) {
      const task = await prisma.task.findFirst({
        where: {
          id: payload.taskId,
          userId: user.id
        }
      });

      if (!task) {
        throw new Error("Task not found for quick entry");
      }
    }

    const entry = await prisma.timeEntry.create({
      data: {
        userId: user.id,
        taskId: payload.taskId,
        type: payload.type,
        label: payload.label,
        note: payload.note,
        startedAt: startAt,
        endedAt,
        durationMinutes: payload.durationMinutes
      },
      include: {
        task: {
          select: {
            title: true
          }
        }
      }
    });

    return ok(entry, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
