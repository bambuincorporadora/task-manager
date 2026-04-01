import { requireUser } from "@/lib/auth";
import { fetchOutlookBusySlots } from "@/lib/graph";
import { handleRouteError, ok } from "@/lib/http";
import { getOrCreateSchedule } from "@/lib/planner";
import { dateToMinute, parseDateParam } from "@/lib/time";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const date = parseDateParam(searchParams.get("date"));
    const schedule = await getOrCreateSchedule(user.id);
    const busySlots = await fetchOutlookBusySlots(user.id, date, schedule.timezone);

    return ok(
      busySlots.map((slot) => ({
        id: slot.id,
        title: slot.title,
        startAt: slot.startAt.toISOString(),
        endAt: slot.endAt.toISOString(),
        startMinute: dateToMinute(slot.startAt, schedule.timezone),
        endMinute: dateToMinute(slot.endAt, schedule.timezone)
      }))
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
