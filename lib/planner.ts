import {
  Prisma,
  TaskPriority,
  type CalendarBusySlot,
  type WorkInterval,
  type WorkSchedule
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { dateToMinute, minuteToDate, nextBusinessDay, startOfDay } from "@/lib/time";

type ScheduleWithIntervals = WorkSchedule & { intervals: WorkInterval[] };
type PlannerTask = Prisma.TaskGetPayload<{
  select: {
    id: true;
    title: true;
    priority: true;
    remainingMinutes: true;
    splittable: true;
    dueDate: true;
    status: true;
  };
}>;

type Slot = {
  startMinute: number;
  endMinute: number;
};

type GeneratedBlock = {
  taskId: string;
  startMinute: number;
  endMinute: number;
  durationMinutes: number;
  sequence: number;
  replanReason?: string;
  date: string;
};

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2
};

export async function getOrCreateSchedule(userId: string) {
  const existing = await prisma.workSchedule.findUnique({
    where: { userId },
    include: { intervals: true }
  });

  if (existing) {
    return existing;
  }

  try {
    return await prisma.workSchedule.create({
      data: {
        userId,
        timezone: "America/Sao_Paulo",
        startMinute: 480,
        endMinute: 1080,
        intervals: {
          create: {
            label: "Almoco",
            startMinute: 720,
            endMinute: 780,
            kind: "BREAK"
          }
        }
      },
      include: { intervals: true }
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return prisma.workSchedule.findUniqueOrThrow({
        where: { userId },
        include: { intervals: true }
      });
    }

    throw error;
  }
}

export async function generatePlanForDate(userId: string, date: string, source: "MANUAL" | "REPLAN") {
  const schedule = await getOrCreateSchedule(userId);
  const tasks = await prisma.task.findMany({
    where: {
      userId,
      status: { not: "COMPLETED" },
      remainingMinutes: { gt: 0 }
    },
    orderBy: [{ createdAt: "asc" }]
  });
  const busySlots = await prisma.calendarBusySlot.findMany({
    where: {
      userId,
      startAt: { gte: startOfDay(date) }
    },
    orderBy: [{ startAt: "asc" }]
  });

  const allocation = allocateTasks(tasks, schedule, busySlots, date, source);
  if (!allocation.has(date)) {
    allocation.set(date, []);
  }
  await persistPlan(userId, allocation, source);
  return getPlanForDate(userId, date);
}

export async function getPlanForDate(userId: string, date: string) {
  const schedule = await getOrCreateSchedule(userId);
  const [planDay, busySlots] = await Promise.all([
    prisma.planDay.findUnique({
      where: {
        userId_date: {
          userId,
          date: startOfDay(date)
        }
      },
      include: {
        plannedBlocks: {
          orderBy: [{ startAt: "asc" }],
          include: {
            task: {
              select: {
                id: true,
                title: true,
                priority: true
              }
            }
          }
        }
      }
    }),
    prisma.calendarBusySlot.findMany({
      where: {
        userId,
        startAt: {
          gte: startOfDay(date),
          lte: new Date(`${date}T23:59:59.999Z`)
        }
      },
      orderBy: [{ startAt: "asc" }]
    })
  ]);

  const normalizedBusySlots = busySlots.map((slot) => ({
    id: slot.id,
    title: slot.title,
    startAt: slot.startAt.toISOString(),
    endAt: slot.endAt.toISOString(),
    startMinute: dateToMinute(slot.startAt),
    endMinute: dateToMinute(slot.endAt)
  }));

  const blocks =
    planDay?.plannedBlocks.map((block) => ({
      id: block.id,
      taskId: block.taskId,
      startAt: block.startAt.toISOString(),
      endAt: block.endAt.toISOString(),
      startMinute: dateToMinute(block.startAt),
      endMinute: dateToMinute(block.endAt),
      durationMinutes: block.durationMinutes,
      task: block.task
    })) ?? [];

  const timeline = [
    ...schedule.intervals.map((interval) => ({
      id: interval.id,
      kind: "break" as const,
      title: interval.label,
      subtitle: "Intervalo fixo",
      startMinute: interval.startMinute,
      endMinute: interval.endMinute
    })),
    ...normalizedBusySlots.map((slot) => ({
      id: slot.id,
      kind: "busy" as const,
      title: slot.title,
      subtitle: "Outlook",
      startMinute: slot.startMinute,
      endMinute: slot.endMinute
    })),
    ...blocks.map((block) => ({
      id: block.id,
      kind: "task" as const,
      title: block.task.title,
      subtitle: `Prioridade ${block.task.priority}`,
      startMinute: block.startMinute,
      endMinute: block.endMinute,
      priority: block.task.priority
    }))
  ].sort((left, right) => left.startMinute - right.startMinute);

  return {
    id: planDay?.id ?? null,
    blocks,
    busySlots: normalizedBusySlots,
    timeline
  };
}

function allocateTasks(
  tasks: PlannerTask[],
  schedule: ScheduleWithIntervals,
  busySlots: CalendarBusySlot[],
  startDate: string,
  source: "MANUAL" | "REPLAN"
) {
  const sortedTasks = [...tasks].sort((left, right) => {
    const priorityDiff = PRIORITY_WEIGHT[left.priority] - PRIORITY_WEIGHT[right.priority];
    if (priorityDiff !== 0) return priorityDiff;
    const leftDue = left.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const rightDue = right.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return leftDue - rightDue;
  });

  const perDay = new Map<string, GeneratedBlock[]>();

  for (const task of sortedTasks) {
    let currentDate = startDate;
    let remaining = task.remainingMinutes;
    let sequence = 0;

    while (remaining > 0) {
      const baseSlots = buildFreeSlots(schedule, busySlots, currentDate);
      const existing = perDay.get(currentDate) ?? [];
      const freeSlots = subtractPlannedBlocks(baseSlots, existing);
      let allocatedAny = false;

      for (const slot of freeSlots) {
        if (remaining <= 0) break;
        const slotMinutes = slot.endMinute - slot.startMinute;
        if (slotMinutes <= 0) continue;
        if (!task.splittable && remaining > slotMinutes) continue;
        if (task.priority === "LOW" && slotMinutes < 30) continue;

        let allocationSize = Math.min(remaining, slotMinutes);
        if (task.priority === "MEDIUM" && allocationSize < 30) continue;

        const block: GeneratedBlock = {
          taskId: task.id,
          startMinute: slot.startMinute,
          endMinute: slot.startMinute + allocationSize,
          durationMinutes: allocationSize,
          sequence,
          replanReason: source === "REPLAN" ? "calendar-conflict" : undefined,
          date: currentDate
        };

        existing.push(block);
        existing.sort((left, right) => left.startMinute - right.startMinute);
        perDay.set(currentDate, existing);

        remaining -= allocationSize;
        sequence += 1;
        allocatedAny = true;
      }

      if (remaining > 0) {
        currentDate = nextBusinessDay(currentDate);
        if (!allocatedAny && task.priority === "HIGH") {
          continue;
        }
      }
    }
  }

  return perDay;
}

function buildFreeSlots(
  schedule: ScheduleWithIntervals,
  busySlots: CalendarBusySlot[],
  date: string
) {
  const occupied: Slot[] = [
    ...schedule.intervals.map((interval) => ({
      startMinute: interval.startMinute,
      endMinute: interval.endMinute
    })),
    ...busySlots
      .filter((slot) => slot.startAt.toISOString().startsWith(date))
      .map((slot) => ({
        startMinute: dateToMinute(slot.startAt),
        endMinute: dateToMinute(slot.endAt)
      }))
  ].sort((left, right) => left.startMinute - right.startMinute);

  const freeSlots: Slot[] = [];
  let cursor = schedule.startMinute;

  for (const item of occupied) {
    if (item.startMinute > cursor) {
      freeSlots.push({
        startMinute: cursor,
        endMinute: Math.min(item.startMinute, schedule.endMinute)
      });
    }
    cursor = Math.max(cursor, item.endMinute);
  }

  if (cursor < schedule.endMinute) {
    freeSlots.push({
      startMinute: cursor,
      endMinute: schedule.endMinute
    });
  }

  return freeSlots.filter((slot) => slot.endMinute > slot.startMinute);
}

function subtractPlannedBlocks(freeSlots: Slot[], blocks: GeneratedBlock[]) {
  if (blocks.length === 0) {
    return freeSlots;
  }

  const result: Slot[] = [];

  for (const slot of freeSlots) {
    let segments: Slot[] = [slot];
    for (const block of blocks) {
      segments = segments.flatMap((segment) => splitSlot(segment, block));
    }
    result.push(...segments);
  }

  return result;
}

function splitSlot(slot: Slot, block: GeneratedBlock) {
  if (block.endMinute <= slot.startMinute || block.startMinute >= slot.endMinute) {
    return [slot];
  }

  const pieces: Slot[] = [];
  if (block.startMinute > slot.startMinute) {
    pieces.push({ startMinute: slot.startMinute, endMinute: block.startMinute });
  }
  if (block.endMinute < slot.endMinute) {
    pieces.push({ startMinute: block.endMinute, endMinute: slot.endMinute });
  }
  return pieces;
}

async function persistPlan(
  userId: string,
  allocation: Map<string, GeneratedBlock[]>,
  source: "MANUAL" | "REPLAN"
) {
  const planDates = Array.from(allocation.keys());

  await prisma.$transaction(async (tx) => {
    if (planDates.length > 0) {
      await tx.plannedBlock.deleteMany({
        where: {
          userId,
          planDay: {
            date: { in: planDates.map((date) => startOfDay(date)) }
          }
        }
      });

      await tx.planDay.deleteMany({
        where: {
          userId,
          date: { in: planDates.map((date) => startOfDay(date)) }
        }
      });
    }

    for (const [date, blocks] of allocation.entries()) {
      const planDay = await tx.planDay.create({
        data: {
          userId,
          date: startOfDay(date),
          source
        }
      });

      if (blocks.length > 0) {
        await tx.plannedBlock.createMany({
          data: blocks.map((block) => ({
            userId,
            taskId: block.taskId,
            planDayId: planDay.id,
            startAt: minuteToDate(date, block.startMinute),
            endAt: minuteToDate(date, block.endMinute),
            durationMinutes: block.durationMinutes,
            sequence: block.sequence,
            status: source === "REPLAN" ? "MOVED" : "PLANNED",
            replanReason: block.replanReason
          }))
        });
      }
    }

  });
}
