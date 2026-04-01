import { requireUser } from "@/lib/auth";
import { getDashboardData } from "@/lib/dashboard";
import { handleRouteError, ok } from "@/lib/http";
import { parseDateParam } from "@/lib/time";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const date = parseDateParam(searchParams.get("date"));
    const data = await getDashboardData(user.id, date);
    return ok(data);
  } catch (error) {
    return handleRouteError(error);
  }
}
