import { requireUser } from "@/lib/auth";
import { fetchOutlookBusySlots } from "@/lib/graph";
import { handleRouteError, ok } from "@/lib/http";
import { generatePlanForDate } from "@/lib/planner";
import { parseDateParam } from "@/lib/time";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const date = parseDateParam(searchParams.get("date"));
    await fetchOutlookBusySlots(user.id, date);
    const plan = await generatePlanForDate(user.id, date, "REPLAN");
    return ok(plan);
  } catch (error) {
    return handleRouteError(error);
  }
}
