import { requireUser } from "@/lib/auth";
import { fetchOutlookBusySlots } from "@/lib/graph";
import { handleRouteError, ok } from "@/lib/http";
import { dateToMinute, parseDateParam } from "@/lib/time";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const date = parseDateParam(searchParams.get("date"));
    const busySlots = await fetchOutlookBusySlots(user.id, date);

    return ok(
      busySlots.map((slot) => ({
        id: slot.id,
        title: slot.title,
        startAt: slot.startAt.toISOString(),
        endAt: slot.endAt.toISOString(),
        startMinute: dateToMinute(slot.startAt),
        endMinute: dateToMinute(slot.endAt)
      }))
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
