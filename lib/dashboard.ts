import { prisma } from "@/lib/db";
import { getPlanForDate, getOrCreateSchedule } from "@/lib/planner";
import { currentDateInTimeZone, parseDateParam, startOfDay, zonedDayRange } from "@/lib/time";
import type { DashboardData, ProjectSummary, TaskSummary, TimeEntrySummary } from "@/lib/types";

export async function getDashboardData(userId: string, dateParam?: string): Promise<DashboardData> {
  const schedule = await getOrCreateSchedule(userId);
  const date = dateParam ? parseDateParam(dateParam) : currentDateInTimeZone(schedule.timezone);
  const dayRange = zonedDayRange(date, schedule.timezone);

  const [tasks, projects, myDayItems, timeEntries, activeTimer, plan] = await Promise.all([
    prisma.task.findMany({
      where: { userId },
      include: {
        project: {
          select: {
            id: true,
            name: true
          }
        }
      },
      orderBy: [{ status: "asc" }, { priority: "asc" }, { createdAt: "desc" }]
    }),
    prisma.project.findMany({
      where: { userId },
      include: {
        tasks: {
          select: {
            id: true,
            status: true,
            remainingMinutes: true
          }
        }
      },
      orderBy: [{ createdAt: "desc" }]
    }),
    prisma.myDayItem.findMany({
      where: {
        userId,
        date: startOfDay(date)
      },
      include: {
        task: {
          include: {
            project: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
    }),
    prisma.timeEntry.findMany({
      where: {
        userId,
        startedAt: {
          gte: dayRange.start,
          lte: dayRange.end
        }
      },
      include: {
        task: {
          select: {
            title: true
          }
        }
      },
      orderBy: [{ startedAt: "desc" }]
    }),
    prisma.activeTimer.findUnique({
      where: { userId },
      include: {
        task: {
          select: {
            title: true
          }
        }
      }
    }),
    getPlanForDate(userId, date)
  ]);

  return {
    date,
    schedule,
    tasks: tasks.map(mapTask),
    projects: projects.map<ProjectSummary>((project) => ({
      id: project.id,
      name: project.name,
      description: project.description,
      taskCount: project.tasks.length,
      openTaskCount: project.tasks.filter((task) => task.status !== "COMPLETED").length,
      totalRemainingMinutes: project.tasks.reduce((sum, task) => sum + task.remainingMinutes, 0)
    })),
    myDayItems: myDayItems.map((item) => ({
      id: item.id,
      date,
      targetMinutes: item.targetMinutes,
      notes: item.notes,
      sortOrder: item.sortOrder,
      task: mapTask(item.task)
    })),
    busySlots: plan.busySlots,
    awayEntries: plan.awayEntries,
    timeEntries: timeEntries.map(mapTimeEntry),
    activeTimer: activeTimer
      ? {
          id: activeTimer.id,
          taskId: activeTimer.taskId,
          type: activeTimer.type,
          label: activeTimer.label,
          startedAt: activeTimer.startedAt.toISOString(),
          taskTitle: activeTimer.task?.title ?? null
        }
      : null,
    plan,
    timeline: plan.timeline
  };
}

function mapTask(task: {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  remainingMinutes: number;
  priority: "HIGH" | "MEDIUM" | "LOW";
  splittable: boolean;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  isImportant: boolean;
  isUrgent: boolean;
  projectId: string | null;
  projectPhase: string | null;
  project?: { id: string; name: string } | null;
}) {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    durationMinutes: task.durationMinutes,
    remainingMinutes: task.remainingMinutes,
    priority: task.priority,
    splittable: task.splittable,
    status: task.status,
    isImportant: task.isImportant,
    isUrgent: task.isUrgent,
    projectId: task.projectId,
    projectPhase: task.projectPhase,
    projectName: task.project?.name ?? null
  } satisfies TaskSummary;
}

function mapTimeEntry(entry: {
  id: string;
  taskId: string | null;
  type: "TASK" | "AWAY";
  label: string;
  note: string | null;
  startedAt: Date;
  endedAt: Date;
  durationMinutes: number;
  task: { title: string } | null;
}) {
  return {
    id: entry.id,
    taskId: entry.taskId,
    type: entry.type,
    label: entry.label,
    note: entry.note,
    startedAt: entry.startedAt.toISOString(),
    endedAt: entry.endedAt.toISOString(),
    durationMinutes: entry.durationMinutes,
    taskTitle: entry.task?.title ?? null
  } satisfies TimeEntrySummary;
}
