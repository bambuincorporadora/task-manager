import { requireUser } from "@/lib/auth";
import { fetchOutlookBusySlots } from "@/lib/graph";
import { handleRouteError, ok } from "@/lib/http";
import { generatePlanForDate, getOrCreateSchedule } from "@/lib/planner";
import { parseDateParam } from "@/lib/time";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const date = parseDateParam(searchParams.get("date"));
    const schedule = await getOrCreateSchedule(user.id);
    await fetchOutlookBusySlots(user.id, date, schedule.timezone).catch((error) => {
      console.error("Outlook sync failed during plan generation:", error);
    });
    const plan = await generatePlanForDate(user.id, date, "MANUAL");
    return ok(plan);
  } catch (error) {
    return handleRouteError(error);
  }
}
