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
            <span className="eyebrow">Microsoft To Do + Planner</span>
            <h1>Planejamento operacional com cara de produto, não de planilha.</h1>
            <p>
              Conecte a conta Microsoft 365, mantenha tarefas e projetos fora do
              calendário oficial e transforme o seu dia em blocos de execução com
              contexto real de jornada, reuniões e tempo rastreado.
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
