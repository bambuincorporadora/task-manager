import { TaskPriority } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";

const createTaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  durationMinutes: z.number().int().min(15),
  remainingMinutes: z.number().int().min(0).optional(),
  priority: z.nativeEnum(TaskPriority),
  splittable: z.boolean().default(true),
  projectId: z.string().cuid().nullable().optional(),
  projectPhase: z.string().nullable().optional(),
  isImportant: z.boolean().default(false),
  isUrgent: z.boolean().default(false),
  dueDate: z.string().datetime().nullable().optional()
});

export async function GET() {
  const user = await requireUser();
  const tasks = await prisma.task.findMany({
    where: { userId: user.id },
    include: {
      project: {
        select: {
          id: true,
          name: true
        }
      }
    },
    orderBy: [{ status: "asc" }, { priority: "asc" }, { createdAt: "desc" }]
  });
  return ok(tasks);
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const payload = createTaskSchema.parse(await request.json());

    if (
      payload.remainingMinutes !== undefined &&
      payload.remainingMinutes > payload.durationMinutes
    ) {
      throw new Error("Remaining minutes cannot exceed total duration");
    }

    if (payload.projectId) {
      const project = await prisma.project.findFirst({
        where: {
          id: payload.projectId,
          userId: user.id
        }
      });

      if (!project) {
        throw new Error("Project not found");
      }
    }

    const task = await prisma.task.create({
      data: {
        userId: user.id,
        title: payload.title,
        description: payload.description,
        durationMinutes: payload.durationMinutes,
        remainingMinutes: payload.remainingMinutes ?? payload.durationMinutes,
        priority: payload.priority,
        splittable: payload.splittable,
        projectId: payload.projectId,
        projectPhase: payload.projectPhase,
        isImportant: payload.isImportant,
        isUrgent: payload.isUrgent,
        dueDate: payload.dueDate ? new Date(payload.dueDate) : null
      },
      include: {
        project: {
          select: {
            id: true,
            name: true
          }
        }
      }
    });
    return ok(task, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
