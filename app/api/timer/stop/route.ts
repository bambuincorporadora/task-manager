import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";

export async function POST() {
  try {
    const user = await requireUser();
    const activeTimer = await prisma.activeTimer.findUnique({
      where: { userId: user.id }
    });

    if (!activeTimer) {
      throw new Error("No active timer");
    }

    const endedAt = new Date();
    const durationMinutes = Math.max(
      1,
      Math.round((endedAt.getTime() - activeTimer.startedAt.getTime()) / 60000)
    );

    const entry = await prisma.timeEntry.create({
      data: {
        userId: user.id,
        taskId: activeTimer.taskId,
        type: activeTimer.type,
        label: activeTimer.label,
        startedAt: activeTimer.startedAt,
        endedAt,
        durationMinutes
      },
      include: {
        task: {
          select: {
            title: true
          }
        }
      }
    });

    await prisma.activeTimer.delete({
      where: { userId: user.id }
    });

    if (activeTimer.taskId) {
      await prisma.task.update({
        where: { id: activeTimer.taskId },
        data: {
          remainingMinutes: {
            decrement: Math.min(durationMinutes, 1000000)
          },
          status: "IN_PROGRESS"
        }
      }).catch(() => undefined);

      const task = await prisma.task.findUnique({
        where: { id: activeTimer.taskId },
        select: { remainingMinutes: true }
      });

      if (task && task.remainingMinutes < 0) {
        await prisma.task.update({
          where: { id: activeTimer.taskId },
          data: { remainingMinutes: 0 }
        });
      }
    }

    return ok(entry);
  } catch (error) {
    return handleRouteError(error);
  }
}
