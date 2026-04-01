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

    const entry = await prisma.$transaction(async (tx) => {
      const createdEntry = await tx.timeEntry.create({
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

      if (activeTimer.taskId && activeTimer.type === "TASK") {
        const task = await tx.task.findUnique({
          where: { id: activeTimer.taskId },
          select: { remainingMinutes: true }
        });

        if (task) {
          const nextRemaining = Math.max(task.remainingMinutes - durationMinutes, 0);
          await tx.task.update({
            where: { id: activeTimer.taskId },
            data: {
              remainingMinutes: nextRemaining,
              status: nextRemaining === 0 ? "COMPLETED" : "IN_PROGRESS",
              completedAt: nextRemaining === 0 ? endedAt : null
            }
          });
        }
      }

      await tx.activeTimer.delete({
        where: { userId: user.id }
      });

      return createdEntry;
    });

    return ok(entry);
  } catch (error) {
    return handleRouteError(error);
  }
}
