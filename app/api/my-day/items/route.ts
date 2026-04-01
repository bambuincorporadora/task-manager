import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";
import { parseDateParam, startOfDay } from "@/lib/time";

const myDayItemSchema = z.object({
  taskId: z.string().cuid(),
  date: z.string(),
  targetMinutes: z.number().int().min(15),
  notes: z.string().nullable().optional(),
  sortOrder: z.number().int().min(0).default(0)
});

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const date = parseDateParam(searchParams.get("date"));
    const items = await prisma.myDayItem.findMany({
      where: {
        userId: user.id,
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
    });
    return ok(items);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const payload = myDayItemSchema.parse(await request.json());
    const task = await prisma.task.findFirst({
      where: {
        id: payload.taskId,
        userId: user.id
      }
    });

    if (!task) {
      throw new Error("Task not found");
    }

    if (task.status === "COMPLETED") {
      throw new Error("Completed tasks cannot be added to My Day");
    }

    const item = await prisma.myDayItem.create({
      data: {
        userId: user.id,
        taskId: payload.taskId,
        date: startOfDay(parseDateParam(payload.date)),
        targetMinutes: payload.targetMinutes,
        notes: payload.notes,
        sortOrder: payload.sortOrder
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
      }
    });
    return ok(item, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
