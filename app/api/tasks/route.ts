import { TaskPriority } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";

const createTaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  durationMinutes: z.number().int().min(15),
  priority: z.nativeEnum(TaskPriority),
  splittable: z.boolean().default(true)
});

export async function GET() {
  const user = await requireUser();
  const tasks = await prisma.task.findMany({
    where: { userId: user.id },
    orderBy: [{ createdAt: "desc" }]
  });
  return ok(tasks);
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const payload = createTaskSchema.parse(await request.json());
    const task = await prisma.task.create({
      data: {
        userId: user.id,
        title: payload.title,
        description: payload.description,
        durationMinutes: payload.durationMinutes,
        remainingMinutes: payload.durationMinutes,
        priority: payload.priority,
        splittable: payload.splittable
      }
    });
    return ok(task, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
