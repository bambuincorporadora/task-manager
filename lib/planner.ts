import {
  Prisma,
  TaskPriority,
  type CalendarBusySlot,
  type MyDayItem,
  type TimeEntry,
  type WorkInterval,
  type WorkSchedule
} from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  dateMatches,
  dateToMinute,
  formatDateOnly,
  minuteToDate,
  nextBusinessDay,
  startOfDay,
  zonedDayRange
} from "@/lib/time";

type ScheduleWithIntervals = WorkSchedule & { intervals: WorkInterval[] };
type PlanningItem = Prisma.MyDayItemGetPayload<{
  include: {
    task: {
      select: {
        id: true;
        title: true;
        priority: true;
        splittable: true;
      };
    };
  };
}>;

type Slot = {
  startMinute: number;
  endMinute: number;
};

type GeneratedBlock = {
  taskId: string;
  myDayItemId: string;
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
  const dayRange = zonedDayRange(date, schedule.timezone);

  const [myDayItems, busySlots, awayEntries] = await Promise.all([
    prisma.myDayItem.findMany({
      where: {
        userId,
        date: { gte: startOfDay(date) }
      },
      include: {
        task: {
          select: {
            id: true,
            title: true,
            priority: true,
            splittable: true
          }
        }
      },
      orderBy: [{ date: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }]
    }),
    prisma.calendarBusySlot.findMany({
      where: {
        userId,
        startAt: { gte: dayRange.start }
      },
      orderBy: [{ startAt: "asc" }]
    }),
    prisma.timeEntry.findMany({
      where: {
        userId,
        type: "AWAY",
        startedAt: { gte: dayRange.start }
      },
      orderBy: [{ startedAt: "asc" }]
    })
  ]);

  const allocation = allocateMyDayItems(
    myDayItems,
    schedule,
    busySlots,
    awayEntries,
    date,
    source
  );

  if (!allocation.has(date)) {
    allocation.set(date, []);
  }

  await persistPlan(userId, schedule.timezone, allocation, source);
  return getPlanForDate(userId, date);
}

export async function getPlanForDate(userId: string, date: string) {
  const schedule = await getOrCreateSchedule(userId);
  const dayRange = zonedDayRange(date, schedule.timezone);

  const [planDay, busySlots, awayEntries] = await Promise.all([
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
          gte: dayRange.start,
          lte: dayRange.end
        }
      },
      orderBy: [{ startAt: "asc" }]
    }),
    prisma.timeEntry.findMany({
      where: {
        userId,
        type: "AWAY",
        startedAt: {
          gte: dayRange.start,
          lte: dayRange.end
        }
      },
      orderBy: [{ startedAt: "asc" }],
      include: {
        task: {
          select: {
            title: true
          }
        }
      }
    })
  ]);

  const normalizedBusySlots = busySlots.map((slot) => ({
    id: slot.id,
    title: slot.title,
    startAt: slot.startAt.toISOString(),
    endAt: slot.endAt.toISOString(),
    startMinute: dateToMinute(slot.startAt, schedule.timezone),
    endMinute: dateToMinute(slot.endAt, schedule.timezone)
  }));

  const normalizedAwayEntries = awayEntries.map((entry) => ({
    id: entry.id,
    taskId: entry.taskId,
    type: entry.type,
    label: entry.label,
    note: entry.note,
    startedAt: entry.startedAt.toISOString(),
    endedAt: entry.endedAt.toISOString(),
    durationMinutes: entry.durationMinutes,
    taskTitle: entry.task?.title ?? null
  }));

  const blocks =
    planDay?.plannedBlocks.map((block) => ({
      id: block.id,
      taskId: block.taskId,
      myDayItemId: block.myDayItemId,
      startAt: block.startAt.toISOString(),
      endAt: block.endAt.toISOString(),
      startMinute: dateToMinute(block.startAt, schedule.timezone),
      endMinute: dateToMinute(block.endAt, schedule.timezone),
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
    ...normalizedAwayEntries.map((entry) => ({
      id: entry.id,
      kind: "away" as const,
      title: entry.label,
      subtitle: entry.note || "Ausencia registrada",
      startMinute: dateToMinute(new Date(entry.startedAt), schedule.timezone),
      endMinute: dateToMinute(new Date(entry.endedAt), schedule.timezone)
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
    awayEntries: normalizedAwayEntries,
    timeline
  };
}

function allocateMyDayItems(
  items: PlanningItem[],
  schedule: ScheduleWithIntervals,
  busySlots: CalendarBusySlot[],
  awayEntries: TimeEntry[],
  startDate: string,
  source: "MANUAL" | "REPLAN"
) {
  const sortedItems = [...items].sort((left, right) => {
    const dateDiff =
      startOfDay(formatDateOnly(left.date, "UTC")).getTime() -
      startOfDay(formatDateOnly(right.date, "UTC")).getTime();

    if (dateDiff !== 0) return dateDiff;

    const priorityDiff =
      PRIORITY_WEIGHT[left.task.priority] - PRIORITY_WEIGHT[right.task.priority];

    if (priorityDiff !== 0) return priorityDiff;
    return left.sortOrder - right.sortOrder;
  });

  const perDay = new Map<string, GeneratedBlock[]>();

  for (const item of sortedItems) {
    let currentDate = maxDate(startDate, formatDateOnly(item.date, "UTC"));
    let remaining = item.targetMinutes;
    let sequence = 0;

    while (remaining > 0) {
      const baseSlots = buildFreeSlots(schedule, busySlots, awayEntries, currentDate);
      const existing = perDay.get(currentDate) ?? [];
      const freeSlots = subtractPlannedBlocks(baseSlots, existing);
      let allocatedAny = false;

      for (const slot of freeSlots) {
        if (remaining <= 0) break;

        const slotMinutes = slot.endMinute - slot.startMinute;
        if (slotMinutes <= 0) continue;
        if (!item.task.splittable && remaining > slotMinutes) continue;
        if (item.task.priority === "LOW" && slotMinutes < 30) continue;

        const allocationSize = Math.min(remaining, slotMinutes);
        if (item.task.priority === "MEDIUM" && allocationSize < 30) continue;

        existing.push({
          taskId: item.taskId,
          myDayItemId: item.id,
          startMinute: slot.startMinute,
          endMinute: slot.startMinute + allocationSize,
          durationMinutes: allocationSize,
          sequence,
          replanReason: source === "REPLAN" ? "calendar-conflict" : undefined,
          date: currentDate
        });

        existing.sort((left, right) => left.startMinute - right.startMinute);
        perDay.set(currentDate, existing);
        remaining -= allocationSize;
        sequence += 1;
        allocatedAny = true;
      }

      if (remaining > 0) {
        currentDate = nextBusinessDay(currentDate);
        if (!allocatedAny && item.task.priority === "HIGH") {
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
  awayEntries: TimeEntry[],
  date: string
) {
  const occupied: Slot[] = [
    ...schedule.intervals.map((interval) => ({
      startMinute: interval.startMinute,
      endMinute: interval.endMinute
    })),
    ...busySlots
      .filter((slot) => dateMatches(slot.startAt, date, schedule.timezone))
      .map((slot) => ({
        startMinute: dateToMinute(slot.startAt, schedule.timezone),
        endMinute: dateToMinute(slot.endAt, schedule.timezone)
      })),
    ...awayEntries
      .filter((entry) => dateMatches(entry.startedAt, date, schedule.timezone))
      .map((entry) => ({
        startMinute: dateToMinute(entry.startedAt, schedule.timezone),
        endMinute: dateToMinute(entry.endedAt, schedule.timezone)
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
  timeZone: string,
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

      if (blocks.length === 0) continue;

      await tx.plannedBlock.createMany({
        data: blocks.map((block) => ({
          userId,
          taskId: block.taskId,
          myDayItemId: block.myDayItemId,
          planDayId: planDay.id,
          startAt: minuteToDate(date, block.startMinute, timeZone),
          endAt: minuteToDate(date, block.endMinute, timeZone),
          durationMinutes: block.durationMinutes,
          sequence: block.sequence,
          status: source === "REPLAN" ? "MOVED" : "PLANNED",
          replanReason: block.replanReason
        }))
      });
    }
  });
}

function maxDate(left: string, right: string) {
  return left >= right ? left : right;
}
