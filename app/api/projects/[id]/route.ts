import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";

const updateProjectSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().nullable().optional()
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const payload = updateProjectSchema.parse(await request.json());
    const { id } = await params;

    const existing = await prisma.project.findFirst({
      where: { id, userId: user.id }
    });

    if (!existing) {
      throw new Error("Project not found");
    }

    const project = await prisma.project.update({
      where: { id },
      data: payload
    });

    return ok(project);
  } catch (error) {
    return handleRouteError(error);
  }
}
