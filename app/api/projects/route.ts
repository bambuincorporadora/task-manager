import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";

const projectSchema = z.object({
  name: z.string().min(1),
  description: z.string().nullable().optional()
});

export async function GET() {
  const user = await requireUser();
  const projects = await prisma.project.findMany({
    where: { userId: user.id },
    include: {
      tasks: {
        select: {
          id: true,
          title: true,
          status: true,
          remainingMinutes: true
        }
      }
    },
    orderBy: [{ createdAt: "desc" }]
  });
  return ok(projects);
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const payload = projectSchema.parse(await request.json());
    const project = await prisma.project.create({
      data: {
        userId: user.id,
        name: payload.name,
        description: payload.description
      }
    });
    return ok(project, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
