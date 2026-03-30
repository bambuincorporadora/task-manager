import { prisma } from "@/lib/db";
import { getPlanForDate, getOrCreateSchedule } from "@/lib/planner";
import { parseDateParam } from "@/lib/time";
import type { DashboardData } from "@/lib/types";

export async function getDashboardData(userId: string, dateParam?: string): Promise<DashboardData> {
  const date = parseDateParam(dateParam);
  const [schedule, tasks, plan] = await Promise.all([
    getOrCreateSchedule(userId),
    prisma.task.findMany({
      where: {
        userId,
        status: {
          not: "COMPLETED"
        }
      },
      orderBy: [{ createdAt: "desc" }]
    }),
    getPlanForDate(userId, date)
  ]);

  return {
    date,
    schedule,
    tasks,
    busySlots: plan.busySlots,
    plan,
    timeline: plan.timeline
  };
}
