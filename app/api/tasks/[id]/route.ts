import { TaskPriority, TaskStatus } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";

const updateTaskSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().nullable().optional(),
  durationMinutes: z.number().int().min(15).optional(),
  remainingMinutes: z.number().int().min(0).optional(),
  priority: z.nativeEnum(TaskPriority).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  splittable: z.boolean().optional(),
  projectId: z.string().cuid().nullable().optional(),
  projectPhase: z.string().nullable().optional(),
  isImportant: z.boolean().optional(),
  isUrgent: z.boolean().optional(),
  dueDate: z.string().datetime().nullable().optional()
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const payload = updateTaskSchema.parse(await request.json());
    const { id } = await params;

    const existing = await prisma.task.findFirst({
      where: { id, userId: user.id }
    });

    if (!existing) {
      throw new Error("Task not found");
    }

    if (
      payload.remainingMinutes !== undefined &&
      payload.durationMinutes !== undefined &&
      payload.remainingMinutes > payload.durationMinutes
    ) {
      throw new Error("Remaining minutes cannot exceed total duration");
    }

    if (
      payload.remainingMinutes !== undefined &&
      payload.durationMinutes === undefined &&
      payload.remainingMinutes > existing.durationMinutes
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

    const task = await prisma.task.update({
      where: { id },
      data: {
        ...payload,
        dueDate: payload.dueDate === undefined ? undefined : payload.dueDate ? new Date(payload.dueDate) : null,
        completedAt:
          payload.status === "COMPLETED"
            ? new Date()
            : payload.status
              ? null
              : undefined
      }
    });
    return ok(task);
  } catch (error) {
    return handleRouteError(error);
  }
}
