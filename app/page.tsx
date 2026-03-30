import { cookies } from "next/headers";
import { Dashboard } from "@/components/dashboard";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardData } from "@/lib/dashboard";

export default async function Home() {
  const cookieStore = await cookies();
  const user = await getCurrentUser(cookieStore);

  if (!user) {
    return (
      <main className="page-shell">
        <section className="hero-card auth-card">
          <div className="hero-copy">
            <span className="eyebrow">Outlook-aware planning</span>
            <h1>Planejamento diário sem poluir o calendário oficial.</h1>
            <p>
              Conecte a conta Microsoft 365, mantenha tarefas no sistema e gere
              blocos de tempo inteligentes com base na sua jornada e reuniões.
            </p>
            <div className="button-row" style={{ justifyContent: "center", marginTop: 24 }}>
              <a className="button" href="/api/auth/microsoft/start">
                Entrar com Microsoft 365
              </a>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const data = await getDashboardData(user.id);
  return <Dashboard initialData={data} user={user} />;
}
