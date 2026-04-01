import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleRouteError, ok } from "@/lib/http";

const updateMyDayItemSchema = z.object({
  targetMinutes: z.number().int().min(15).optional(),
  notes: z.string().nullable().optional(),
  sortOrder: z.number().int().min(0).optional()
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const payload = updateMyDayItemSchema.parse(await request.json());
    const { id } = await params;

    const existing = await prisma.myDayItem.findFirst({
      where: { id, userId: user.id }
    });

    if (!existing) {
      throw new Error("My day item not found");
    }

    const item = await prisma.myDayItem.update({
      where: { id },
      data: payload,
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
    return ok(item);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  _: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const existing = await prisma.myDayItem.findFirst({
      where: { id, userId: user.id }
    });

    if (!existing) {
      throw new Error("My day item not found");
    }

    await prisma.myDayItem.delete({
      where: { id }
    });

    return ok({ success: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
