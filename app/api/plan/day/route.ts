import { requireUser } from "@/lib/auth";
import { handleRouteError, ok } from "@/lib/http";
import { getPlanForDate } from "@/lib/planner";
import { parseDateParam } from "@/lib/time";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const date = parseDateParam(searchParams.get("date"));
    const plan = await getPlanForDate(user.id, date);
    return ok(plan);
  } catch (error) {
    return handleRouteError(error);
  }
}
