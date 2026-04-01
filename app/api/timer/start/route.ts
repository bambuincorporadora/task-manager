import { TimeEntryType } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";

const startTimerSchema = z.object({
  taskId: z.string().cuid().nullable().optional(),
  label: z.string().min(1),
  type: z.nativeEnum(TimeEntryType).default("TASK")
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const payload = startTimerSchema.parse(await request.json());

    await prisma.activeTimer.deleteMany({
      where: { userId: user.id }
    });

    const activeTimer = await prisma.activeTimer.create({
      data: {
        userId: user.id,
        taskId: payload.taskId,
        label: payload.label,
        type: payload.type,
        startedAt: new Date()
      },
      include: {
        task: {
          select: {
            title: true
          }
        }
      }
    });

    return ok(activeTimer);
  } catch (error) {
    return handleRouteError(error);
  }
}
