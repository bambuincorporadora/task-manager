"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { DashboardData, Priority, TaskSummary, TimelineItem } from "@/lib/types";

const HOUR_HEIGHT = 64;

export function Dashboard({
  initialData,
  user
}: {
  initialData: DashboardData;
  user: { id: string; email: string; name: string | null };
}) {
  const [data, setData] = useState(initialData);
  const [tab, setTab] = useState<"tasks" | "projects" | "myday">("tasks");
  const [status, setStatus] = useState("Dados carregados.");
  const [pending, startTransition] = useTransition();
  const [selectedProjectId, setSelectedProjectId] = useState(initialData.projects[0]?.id ?? "");
  const [timerNow, setTimerNow] = useState(Date.now());
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    durationMinutes: 120,
    remainingMinutes: 120,
    priority: "MEDIUM" as Priority,
    projectId: "",
    projectPhase: "",
    splittable: true,
    isImportant: false,
    isUrgent: false
  });
  const [projectForm, setProjectForm] = useState({ name: "", description: "" });
  const [myDayForm, setMyDayForm] = useState({
    taskId: initialData.tasks[0]?.id ?? "",
    targetMinutes: 120,
    notes: ""
  });
  const [awayForm, setAwayForm] = useState({
    label: "Ausencia rapida",
    start: "14:00",
    durationMinutes: 30,
    note: ""
  });
  const [scheduleForm, setScheduleForm] = useState(toScheduleForm(initialData));

  useEffect(() => setScheduleForm(toScheduleForm(data)), [data.schedule]);
  useEffect(() => {
    if (!data.activeTimer) return;
    const interval = window.setInterval(() => setTimerNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [data.activeTimer]);

  const hours = useMemo(() => {
    const items: string[] = [];
    for (let minute = data.schedule.startMinute; minute <= data.schedule.endMinute; minute += 60) {
      items.push(minuteToTime(minute));
    }
    return items;
  }, [data.schedule.endMinute, data.schedule.startMinute]);

  const timelineHeight = Math.max(
    ((data.schedule.endMinute - data.schedule.startMinute) / 60) * HOUR_HEIGHT,
    720
  );

  const projectTasks = data.tasks.filter((task) => task.projectId === selectedProjectId);
  const activeTimerElapsed = data.activeTimer
    ? formatMinutes(
        Math.max(1, Math.floor((timerNow - new Date(data.activeTimer.startedAt).getTime()) / 60000))
      )
    : null;
  const openTasks = data.tasks.filter((task) => task.status !== "COMPLETED");
  const completedTasks = data.tasks.length - openTasks.length;
  const plannedMinutes = data.myDayItems.reduce((sum, item) => sum + item.targetMinutes, 0);
  const trackedMinutes = data.timeEntries
    .filter((entry) => entry.type === "TASK")
    .reduce((sum, entry) => sum + entry.durationMinutes, 0);
  const awayMinutes = data.timeEntries
    .filter((entry) => entry.type === "AWAY")
    .reduce((sum, entry) => sum + entry.durationMinutes, 0);
  const meetingMinutes = data.busySlots.reduce(
    (sum, slot) => sum + Math.max(0, slot.endMinute - slot.startMinute),
    0
  );
  const totalIntervalMinutes = data.schedule.intervals.reduce(
    (sum, interval) => sum + Math.max(0, interval.endMinute - interval.startMinute),
    0
  );
  const workCapacity = data.schedule.endMinute - data.schedule.startMinute - totalIntervalMinutes;
  const remainingToday = Math.max(0, workCapacity - meetingMinutes - awayMinutes - trackedMinutes);

  const heroTitle =
    tab === "tasks"
      ? "Todas as tarefas em um só cockpit"
      : tab === "projects"
        ? "Projetos com contexto real de execução"
        : "Meu Dia como uma mesa de operação";

  const heroDescription =
    tab === "tasks"
      ? "Cadastre tudo uma vez, marque o que importa, distribua por projeto e envie para o Meu Dia sem perder o contexto."
      : tab === "projects"
        ? "Acompanhe a carga por projeto, fase e pendência para entender o que está consumindo sua semana."
        : "Monte blocos de trabalho, acompanhe o tempo real, registre ausências e veja o cronograma se ajustar ao terreno do dia.";

  const statusClass = pending
    ? "status-line status-pending"
    : status.toLowerCase().includes("falha")
      ? "status-line status-error"
      : "status-line status-success";

  function runAsync(work: () => Promise<void>) {
    startTransition(async () => {
      try {
        await work();
      } catch {
        setStatus("Falha ao executar a acao.");
      }
    });
  }

  async function refreshData() {
    const response = await fetch(`/api/dashboard?date=${data.date}`);
    if (!response.ok) {
      setStatus(await readErrorMessage(response, "Falha ao atualizar dados."));
      return;
    }
    setData(await response.json());
  }

  function createTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runAsync(async () => {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...taskForm,
          projectId: taskForm.projectId || null,
          projectPhase: taskForm.projectPhase || null
        })
      });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao criar tarefa."));
      setTaskForm({
        title: "",
        description: "",
        durationMinutes: 120,
        remainingMinutes: 120,
        priority: "MEDIUM",
        projectId: "",
        projectPhase: "",
        splittable: true,
        isImportant: false,
        isUrgent: false
      });
      setStatus("Tarefa criada.");
      await refreshData();
    });
  }

  function createProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runAsync(async () => {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(projectForm)
      });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao criar projeto."));
      setProjectForm({ name: "", description: "" });
      setStatus("Projeto criado.");
      await refreshData();
    });
  }

  function addToMyDay(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runAsync(async () => {
      const response = await fetch("/api/my-day/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: myDayForm.taskId,
          date: data.date,
          targetMinutes: myDayForm.targetMinutes,
          notes: myDayForm.notes || null,
          sortOrder: data.myDayItems.length
        })
      });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao adicionar ao Meu Dia."));
      setStatus("Atividade adicionada ao Meu Dia.");
      setMyDayForm((current) => ({ ...current, notes: "" }));
      await refreshData();
    });
  }

  function removeMyDayItem(id: string) {
    runAsync(async () => {
      const response = await fetch(`/api/my-day/items/${id}`, { method: "DELETE" });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao remover item."));
      setStatus("Item removido do Meu Dia.");
      await refreshData();
    });
  }

  function saveSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runAsync(async () => {
      const response = await fetch("/api/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startMinute: timeToMinute(scheduleForm.start),
          endMinute: timeToMinute(scheduleForm.end),
          timezone: data.schedule.timezone,
          intervals: scheduleForm.intervals.map((interval) => ({
            label: interval.label,
            startMinute: timeToMinute(interval.start),
            endMinute: timeToMinute(interval.end),
            kind: interval.kind
          }))
        })
      });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao salvar jornada."));
      setStatus("Jornada atualizada.");
      await refreshData();
    });
  }

  function runPlan(mode: "generate" | "replan") {
    runAsync(async () => {
      const endpoint = mode === "generate" ? "/api/plan/generate" : "/api/plan/replan";
      const response = await fetch(`${endpoint}?date=${data.date}`, { method: "POST" });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao planejar."));
      setStatus(mode === "generate" ? "Planejamento gerado." : "Planejamento recalculado.");
      await refreshData();
    });
  }

  function syncOutlook() {
    runAsync(async () => {
      const response = await fetch(`/api/calendar/events?date=${data.date}`);
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao sincronizar Outlook."));
      setStatus("Outlook sincronizado.");
      await refreshData();
    });
  }

  function startTimer(task: TaskSummary) {
    runAsync(async () => {
      const response = await fetch("/api/timer/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: task.id, label: task.title, type: "TASK" })
      });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao iniciar temporizador."));
      setStatus(`Timer iniciado para ${task.title}.`);
      await refreshData();
    });
  }

  function stopTimer() {
    runAsync(async () => {
      const response = await fetch("/api/timer/stop", { method: "POST" });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao parar timer."));
      setStatus("Tempo registrado.");
      await refreshData();
    });
  }

  function addAwayEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runAsync(async () => {
      const response = await fetch("/api/time-entries/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: data.date,
          startMinute: timeToMinute(awayForm.start),
          durationMinutes: awayForm.durationMinutes,
          label: awayForm.label,
          note: awayForm.note || null,
          type: "AWAY"
        })
      });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao registrar ausencia."));
      setStatus("Ausencia registrada.");
      await refreshData();
    });
  }

  function toggleTask(task: TaskSummary) {
    runAsync(async () => {
      const response = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: task.status === "COMPLETED" ? "PENDING" : "COMPLETED"
        })
      });
      if (!response.ok) return void setStatus(await readErrorMessage(response, "Falha ao atualizar tarefa."));
      setStatus(task.status === "COMPLETED" ? "Tarefa reaberta." : "Tarefa concluida.");
      await refreshData();
    });
  }

  return (
    <main className="planner-shell">
      <aside className="sidebar">
        <section className="brand-card">
          <span className="brand-mark">Task Manager</span>
          <h1>Operar o dia sem improviso.</h1>
          <p className="small">
            Tarefas, projetos, Meu Dia, Outlook e tempo real no mesmo painel.
          </p>
          <div className="sidebar-meta">
            <strong>{user.name ?? user.email}</strong>
            <span>{formatLongDate(data.date)}</span>
            <span>{data.schedule.timezone}</span>
          </div>
        </section>
        <nav className="nav-list">
          <button
            className={tab === "tasks" ? "nav-button nav-button-active" : "nav-button"}
            onClick={() => setTab("tasks")}
          >
            Tarefas
          </button>
          <button
            className={tab === "projects" ? "nav-button nav-button-active" : "nav-button"}
            onClick={() => setTab("projects")}
          >
            Projetos
          </button>
          <button
            className={tab === "myday" ? "nav-button nav-button-active" : "nav-button"}
            onClick={() => setTab("myday")}
          >
            Meu Dia
          </button>
        </nav>
        <section className="panel compact-panel">
          <span className="section-kicker">Deck</span>
          <h2>Comandos</h2>
          <div className="button-stack">
            <button className="button" onClick={() => runPlan("generate")} disabled={pending}>
              Planejar dia
            </button>
            <button className="button-secondary" onClick={() => runPlan("replan")} disabled={pending}>
              Replanejar
            </button>
            <button className="button-secondary" onClick={syncOutlook} disabled={pending}>
              Sincronizar Outlook
            </button>
            <a className="button-secondary" href="/api/auth/logout">
              Sair
            </a>
          </div>
        </section>
        <section className="panel timer-panel">
          <span className="section-kicker">Live</span>
          <h2>Timer ativo</h2>
          {data.activeTimer ? (
            <>
              <div className="timer-readout">{activeTimerElapsed}</div>
              <p className="small">{data.activeTimer.label}</p>
              <button className="button" onClick={stopTimer} disabled={pending}>
                Encerrar timer
              </button>
            </>
          ) : (
            <p className="small">Nenhum timer rodando agora.</p>
          )}
        </section>
        <section className="panel compact-panel">
          <span className="section-kicker">Sinal</span>
          <h2>Radar rapido</h2>
          <div className="hero-metrics">
            <MetricCard label="Abertas" value={`${openTasks.length}`} />
            <MetricCard label="Concluidas" value={`${completedTasks}`} />
            <MetricCard label="Meu Dia" value={formatMinutes(plannedMinutes)} />
            <MetricCard label="Rastreado" value={formatMinutes(trackedMinutes)} />
          </div>
        </section>
        <section className="panel compact-panel">
          <span className="section-kicker">Status</span>
          <div className={statusClass}>{pending ? "Processando..." : status}</div>
        </section>
      </aside>

      <section className="content">
        <div className="workspace">
          <header className="top-header">
            <div className="hero-copy-block">
              <span className="eyebrow">
                {tab === "tasks" ? "Task Atlas" : tab === "projects" ? "Project Board" : "Day Studio"}
              </span>
              <h2>{heroTitle}</h2>
              <p className="panel-copy">{heroDescription}</p>
              <div className="hero-date">{formatLongDate(data.date)}</div>
            </div>
            <div className="hero-side">
              <div className="hero-metrics">
                <MetricCard label="Capacidade" value={formatMinutes(workCapacity)} />
                <MetricCard label="Reunioes" value={formatMinutes(meetingMinutes)} />
                <MetricCard label="Ausencias" value={formatMinutes(awayMinutes)} />
                <MetricCard label="Livre hoje" value={formatMinutes(remainingToday)} />
              </div>
            </div>
          </header>

          <section className="summary-ribbon">
            <SummaryChip label="Projetos ativos" value={`${data.projects.length}`} />
            <SummaryChip label="Blocos do plano" value={`${data.plan.blocks.length}`} />
            <SummaryChip label="Intervalos" value={`${data.schedule.intervals.length}`} />
            <SummaryChip label="Timezone" value={data.schedule.timezone.replace("_", " ")} />
          </section>

        {tab === "tasks" ? (
          <div className="workspace-grid">
            <section className="panel">
              <span className="section-kicker">Create</span>
              <h2>Nova tarefa</h2>
              <p className="panel-copy">
                Cadastre a atividade base, indique projeto e marque o que precisa sobreviver aos conflitos do dia.
              </p>
              <form onSubmit={createTask}>
                <div className="field">
                  <label>Titulo</label>
                  <input
                    value={taskForm.title}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, title: event.target.value }))
                    }
                    required
                  />
                </div>
                <div className="field">
                  <label>Descricao</label>
                  <textarea
                    value={taskForm.description}
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, description: event.target.value }))
                    }
                  />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Estimativa (min)</label>
                    <input
                      type="number"
                      min={15}
                      step={15}
                      value={taskForm.durationMinutes}
                      onChange={(event) =>
                        setTaskForm((current) => ({
                          ...current,
                          durationMinutes: Number(event.target.value),
                          remainingMinutes: Number(event.target.value)
                        }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Prioridade</label>
                    <select
                      value={taskForm.priority}
                      onChange={(event) =>
                        setTaskForm((current) => ({
                          ...current,
                          priority: event.target.value as Priority
                        }))
                      }
                    >
                      <option value="HIGH">Alta</option>
                      <option value="MEDIUM">Media</option>
                      <option value="LOW">Baixa</option>
                    </select>
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Projeto</label>
                    <select
                      value={taskForm.projectId}
                      onChange={(event) =>
                        setTaskForm((current) => ({ ...current, projectId: event.target.value }))
                      }
                    >
                      <option value="">Sem projeto</option>
                      {data.projects.map((project) => (
                        <option value={project.id} key={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Fase</label>
                    <input
                      value={taskForm.projectPhase}
                      onChange={(event) =>
                        setTaskForm((current) => ({
                          ...current,
                          projectPhase: event.target.value
                        }))
                      }
                    />
                  </div>
                </div>
                <div className="toggle-grid">
                  <Toggle
                    checked={taskForm.isImportant}
                    label="Importante"
                    onChange={(checked) =>
                      setTaskForm((current) => ({ ...current, isImportant: checked }))
                    }
                  />
                  <Toggle
                    checked={taskForm.isUrgent}
                    label="Urgente"
                    onChange={(checked) =>
                      setTaskForm((current) => ({ ...current, isUrgent: checked }))
                    }
                  />
                  <Toggle
                    checked={taskForm.splittable}
                    label="Divisivel"
                    onChange={(checked) =>
                      setTaskForm((current) => ({ ...current, splittable: checked }))
                    }
                  />
                </div>
                <button className="button" type="submit" disabled={pending}>
                  Criar tarefa
                </button>
              </form>
            </section>
            <section className="panel">
              <span className="section-kicker">Atlas</span>
              <h2>Tarefas cadastradas</h2>
              <p className="panel-copy">
                Tudo o que existe, com leitura rápida de carga restante, projeto, fase e sinais de urgencia.
              </p>
              <div className="task-collection">
                {data.tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onAdd={() => {
                      setMyDayForm({
                        taskId: task.id,
                        targetMinutes: Math.min(Math.max(task.remainingMinutes, 60), 240),
                        notes: ""
                      });
                      setTab("myday");
                    }}
                    onTimer={() => startTimer(task)}
                    onToggle={() => toggleTask(task)}
                  />
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {tab === "projects" ? (
          <div className="workspace">
            <div className="workspace-grid">
              <section className="panel">
                <span className="section-kicker">Project Intake</span>
                <h2>Novo projeto</h2>
                <p className="panel-copy">
                  Registre a frente de trabalho e depois conecte as tarefas ao projeto e a fase correspondente.
                </p>
                <form onSubmit={createProject}>
                  <div className="field">
                    <label>Nome</label>
                    <input
                      value={projectForm.name}
                      onChange={(event) =>
                        setProjectForm((current) => ({ ...current, name: event.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="field">
                    <label>Descricao</label>
                    <textarea
                      value={projectForm.description}
                      onChange={(event) =>
                        setProjectForm((current) => ({
                          ...current,
                          description: event.target.value
                        }))
                      }
                    />
                  </div>
                  <button className="button" type="submit" disabled={pending}>
                    Criar projeto
                  </button>
                </form>
              </section>
              <section className="panel">
                <span className="section-kicker">Portfolio</span>
                <h2>Projetos</h2>
                <p className="panel-copy">
                  Selecione um projeto para inspecionar a carga restante e as tarefas associadas.
                </p>
                <div className="project-grid">
                  {data.projects.map((project) => (
                    <button
                      key={project.id}
                      className={
                        selectedProjectId === project.id
                          ? "project-card project-card-active"
                          : "project-card"
                      }
                      onClick={() => setSelectedProjectId(project.id)}
                    >
                      <strong>{project.name}</strong>
                      <div className="project-meta">
                        <span>{project.taskCount} tarefas</span>
                        <span>{project.openTaskCount} abertas</span>
                        <span>{formatMinutes(project.totalRemainingMinutes)} restantes</span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </div>
            <section className="panel">
              <span className="section-kicker">Project Lens</span>
              <h2>
                {data.projects.find((project) => project.id === selectedProjectId)?.name ??
                  "Selecione um projeto"}
              </h2>
              <p className="panel-copy">
                Veja as tarefas dessa frente de trabalho e envie blocos relevantes para o Meu Dia.
              </p>
              <div className="task-collection">
                {projectTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onAdd={() => {
                      setMyDayForm({
                        taskId: task.id,
                        targetMinutes: Math.min(Math.max(task.remainingMinutes, 60), 240),
                        notes: ""
                      });
                      setTab("myday");
                    }}
                    onTimer={() => startTimer(task)}
                    onToggle={() => toggleTask(task)}
                  />
                ))}
                {projectTasks.length === 0 ? (
                  <p className="small">Nenhuma tarefa vinculada a este projeto.</p>
                ) : null}
              </div>
            </section>
          </div>
        ) : null}

        {tab === "myday" ? (
          <div className="myday-layout">
            <div className="stack">
              <section className="panel">
                <span className="section-kicker">Compose</span>
                <h2>Adicionar ao Meu Dia</h2>
                <p className="panel-copy">
                  Escolha tarefas já criadas, repita a mesma atividade quantas vezes precisar e distribua o foco em blocos.
                </p>
                <form onSubmit={addToMyDay}>
                  <div className="field">
                    <label>Tarefa</label>
                    <select
                      value={myDayForm.taskId}
                      onChange={(event) =>
                        setMyDayForm((current) => ({ ...current, taskId: event.target.value }))
                      }
                    >
                      {data.tasks
                        .filter((task) => task.status !== "COMPLETED")
                        .map((task) => (
                          <option key={task.id} value={task.id}>
                            {task.title}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label>Tempo (min)</label>
                      <input
                        type="number"
                        min={15}
                        step={15}
                        value={myDayForm.targetMinutes}
                        onChange={(event) =>
                          setMyDayForm((current) => ({
                            ...current,
                            targetMinutes: Number(event.target.value)
                          }))
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Notas</label>
                      <input
                        value={myDayForm.notes}
                        onChange={(event) =>
                          setMyDayForm((current) => ({ ...current, notes: event.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <button className="button" type="submit" disabled={pending}>
                    Adicionar
                  </button>
                </form>
              </section>
              <section className="panel">
                <span className="section-kicker">Workday</span>
                <h2>Jornada e intervalos</h2>
                <p className="panel-copy">
                  Defina a moldura real do dia incluindo almoço, café, pausas pessoais e qualquer bloco fixo.
                </p>
                <form onSubmit={saveSchedule}>
                  <div className="field-row">
                    <div className="field">
                      <label>Inicio</label>
                      <input
                        type="time"
                        value={scheduleForm.start}
                        onChange={(event) =>
                          setScheduleForm((current) => ({ ...current, start: event.target.value }))
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Fim</label>
                      <input
                        type="time"
                        value={scheduleForm.end}
                        onChange={(event) =>
                          setScheduleForm((current) => ({ ...current, end: event.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <div className="interval-list">
                    {scheduleForm.intervals.map((interval, index) => (
                      <div className="interval-row" key={interval.id}>
                        <input
                          value={interval.label}
                          onChange={(event) =>
                            setScheduleForm((current) => ({
                              ...current,
                              intervals: current.intervals.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, label: event.target.value } : item
                              )
                            }))
                          }
                        />
                        <input
                          type="time"
                          value={interval.start}
                          onChange={(event) =>
                            setScheduleForm((current) => ({
                              ...current,
                              intervals: current.intervals.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, start: event.target.value } : item
                              )
                            }))
                          }
                        />
                        <input
                          type="time"
                          value={interval.end}
                          onChange={(event) =>
                            setScheduleForm((current) => ({
                              ...current,
                              intervals: current.intervals.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, end: event.target.value } : item
                              )
                            }))
                          }
                        />
                        <button
                          className="button-secondary"
                          type="button"
                          onClick={() =>
                            setScheduleForm((current) => ({
                              ...current,
                              intervals: current.intervals.filter((_, itemIndex) => itemIndex !== index)
                            }))
                          }
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="button-row">
                    <button
                      className="button-secondary"
                      type="button"
                      onClick={() =>
                        setScheduleForm((current) => ({
                          ...current,
                          intervals: [
                            ...current.intervals,
                            {
                              id: `new-${Date.now()}`,
                              label: "Novo intervalo",
                              start: "16:00",
                              end: "16:15",
                              kind: "BREAK"
                            }
                          ]
                        }))
                      }
                    >
                      Adicionar intervalo
                    </button>
                    <button className="button" type="submit" disabled={pending}>
                      Salvar jornada
                    </button>
                  </div>
                </form>
              </section>
              <section className="panel">
                <span className="section-kicker">Interruption</span>
                <h2>Ausencia rapida</h2>
                <p className="panel-copy">
                  Registre desvios operacionais para enxergar o que realmente sobrou do dia planejado.
                </p>
                <form onSubmit={addAwayEntry}>
                  <div className="field">
                    <label>Motivo</label>
                    <input
                      value={awayForm.label}
                      onChange={(event) =>
                        setAwayForm((current) => ({ ...current, label: event.target.value }))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label>Inicio</label>
                      <input
                        type="time"
                        value={awayForm.start}
                        onChange={(event) =>
                          setAwayForm((current) => ({ ...current, start: event.target.value }))
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Duracao (min)</label>
                      <input
                        type="number"
                        min={1}
                        value={awayForm.durationMinutes}
                        onChange={(event) =>
                          setAwayForm((current) => ({
                            ...current,
                            durationMinutes: Number(event.target.value)
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Observacao</label>
                    <input
                      value={awayForm.note}
                      onChange={(event) =>
                        setAwayForm((current) => ({ ...current, note: event.target.value }))
                      }
                    />
                  </div>
                  <button className="button" type="submit" disabled={pending}>
                    Registrar ausencia
                  </button>
                </form>
              </section>
            </div>

            <div className="day-stage">
              <section className="panel">
                <span className="section-kicker">Queue</span>
                <h2>Meu Dia</h2>
                <p className="panel-copy">
                  Esta é a fila operacional do dia. Cada item pode representar um bloco distinto da mesma tarefa.
                </p>
                <div className="task-collection">
                  {data.myDayItems.map((item) => (
                    <MyDayCard
                      key={item.id}
                      item={item}
                      onStartTimer={() => startTimer(item.task)}
                      onRemove={() => removeMyDayItem(item.id)}
                      pending={pending}
                    />
                  ))}
                  {data.myDayItems.length === 0 ? <p className="small">Nenhuma atividade no Meu Dia.</p> : null}
                </div>
              </section>
              <section className="panel timeline-panel">
                <span className="section-kicker">Stage</span>
                <h2>Timeline do dia</h2>
                <p className="panel-copy">
                  Um quadro único com tarefas planejadas, reuniões do Outlook, intervalos e ausencias registradas.
                </p>
                <div className="timeline-wrap">
                  <div className="timeline-legend">
                    <Legend label="Tarefas" swatchClass="legend-swatch-task" />
                    <Legend label="Reunioes" swatchClass="legend-swatch-busy" />
                    <Legend label="Intervalos" swatchClass="legend-swatch-break" />
                    <Legend label="Ausencias" swatchClass="legend-swatch-away" />
                  </div>
                  <div className="timeline">
                    <div className="timeline-hours">
                      {hours.map((hour) => (
                        <div className="hour-label" key={hour}>
                          {hour}
                        </div>
                      ))}
                    </div>
                    <div className="timeline-list" style={{ height: timelineHeight }}>
                      {hours.slice(0, -1).map((hour) => (
                        <div className="timeline-row" key={hour} />
                      ))}
                      {data.timeline.map((item) => (
                        <TimelineBlock
                          key={`${item.kind}-${item.id}`}
                          item={item}
                          scheduleStart={data.schedule.startMinute}
                          totalHeight={timelineHeight}
                          totalMinutes={data.schedule.endMinute - data.schedule.startMinute}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </section>
              <section className="panel">
                <span className="section-kicker">Ledger</span>
                <h2>Registros de hoje</h2>
                <p className="panel-copy">
                  Tempo produtivo e interrupcoes consolidados para comparar plano contra realidade.
                </p>
                <div className="log-list">
                  {data.timeEntries.map((entry) => (
                    <div className="log-item" key={entry.id}>
                      <strong>{entry.label}</strong>
                      <span className="small">
                        {entry.type === "TASK" ? "Produtivo" : "Ausencia"} •{" "}
                        {formatMinutes(entry.durationMinutes)}
                      </span>
                      <span className="small">
                        {formatClock(entry.startedAt)} - {formatClock(entry.endedAt)}
                      </span>
                    </div>
                  ))}
                  {data.timeEntries.length === 0 ? <p className="small">Nenhum registro hoje.</p> : null}
                </div>
              </section>
            </div>
          </div>
        ) : null}
        </div>
      </section>
    </main>
  );
}

function TaskCard({
  task,
  onAdd,
  onTimer,
  onToggle
}: {
  task: TaskSummary;
  onAdd: () => void;
  onTimer: () => void;
  onToggle: () => void;
}) {
  const completeMinutes = Math.max(0, task.durationMinutes - task.remainingMinutes);
  const progress = task.durationMinutes === 0 ? 0 : (completeMinutes / task.durationMinutes) * 100;

  return (
    <article className="task-card">
      <div className="task-card-head">
        <div>
          <strong>{task.title}</strong>
          <p className="small">{task.description || "Sem descricao."}</p>
        </div>
        <span className={`priority priority-${task.priority.toLowerCase()}`}>
          {translatePriority(task.priority)}
        </span>
      </div>

      <div className="task-meta">
        <div className="meta-pill">
          <span>Restante</span>
          <strong>{formatMinutes(task.remainingMinutes)}</strong>
        </div>
        <div className="meta-pill">
          <span>Projeto</span>
          <strong>{task.projectName ?? "Sem projeto"}</strong>
        </div>
      </div>

      <div className="task-progress">
        <div className="button-row" style={{ justifyContent: "space-between" }}>
          <span className="small">Executado {formatMinutes(completeMinutes)}</span>
          <span className="small">
            {task.projectPhase ? `Fase ${task.projectPhase}` : "Fase nao definida"}
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      </div>

      <div className="badge-row">
        {task.isImportant ? <span className="soft-badge">Importante</span> : null}
        {task.isUrgent ? <span className="soft-badge soft-badge-urgent">Urgente</span> : null}
        <span className="soft-badge soft-badge-project">
          {task.splittable ? "Divisivel" : "Bloco unico"}
        </span>
        {task.status === "COMPLETED" ? <span className="soft-badge">Concluida</span> : null}
      </div>

      <div className="button-row">
        <button className="button" onClick={onAdd}>
          Enviar ao Meu Dia
        </button>
        <button className="button-secondary" onClick={onTimer}>
          Iniciar timer
        </button>
        <button className="button-secondary" onClick={onToggle}>
          {task.status === "COMPLETED" ? "Reabrir" : "Concluir"}
        </button>
      </div>
    </article>
  );
}

function MyDayCard({
  item,
  onStartTimer,
  onRemove,
  pending
}: {
  item: DashboardData["myDayItems"][number];
  onStartTimer: () => void;
  onRemove: () => void;
  pending: boolean;
}) {
  return (
    <article className="myday-card">
      <div className="myday-card-head">
        <div>
          <strong>{item.task.title}</strong>
          <p className="small">
            {formatMinutes(item.targetMinutes)}
            {item.task.projectName ? ` • ${item.task.projectName}` : ""}
            {item.task.projectPhase ? ` • ${item.task.projectPhase}` : ""}
          </p>
        </div>
        <span className={`priority priority-${item.task.priority.toLowerCase()}`}>
          {translatePriority(item.task.priority)}
        </span>
      </div>

      <div className="badge-row">
        {item.task.isImportant ? <span className="soft-badge">Importante</span> : null}
        {item.task.isUrgent ? <span className="soft-badge soft-badge-urgent">Urgente</span> : null}
        <span className="soft-badge">{formatMinutes(item.task.remainingMinutes)} restantes</span>
      </div>

      <p className="small">{item.notes || item.task.description || "Sem notas."}</p>

      <div className="button-row">
        <button className="button" onClick={onStartTimer} disabled={pending}>
          Iniciar timer
        </button>
        <button className="button-secondary" onClick={onRemove} disabled={pending}>
          Remover
        </button>
      </div>
    </article>
  );
}

function TimelineBlock({
  item,
  scheduleStart,
  totalHeight,
  totalMinutes
}: {
  item: TimelineItem;
  scheduleStart: number;
  totalHeight: number;
  totalMinutes: number;
}) {
  const top = ((item.startMinute - scheduleStart) / totalMinutes) * totalHeight;
  const height = ((item.endMinute - item.startMinute) / totalMinutes) * totalHeight;
  const kindClass =
    item.kind === "busy"
      ? "block-busy"
      : item.kind === "break"
        ? "block-break"
        : item.kind === "away"
          ? "block-away"
          : `block-task-${item.priority?.toLowerCase() ?? "medium"}`;

  return (
    <div className={`time-block ${kindClass}`} style={{ top, height }}>
      <strong>{item.title}</strong>
      <small>
        {minuteToTime(item.startMinute)} - {minuteToTime(item.endMinute)}
      </small>
      <small>{item.subtitle}</small>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function SummaryChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="summary-chip">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Legend({ label, swatchClass }: { label: string; swatchClass: string }) {
  return (
    <div className="legend-chip">
      <span className={`legend-swatch ${swatchClass}`} />
      <span>{label}</span>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={checked ? "toggle-card toggle-card-active" : "toggle-card"}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function toScheduleForm(data: DashboardData) {
  return {
    start: minuteToTime(data.schedule.startMinute),
    end: minuteToTime(data.schedule.endMinute),
    intervals: data.schedule.intervals.map((interval) => ({ id: interval.id, label: interval.label, start: minuteToTime(interval.startMinute), end: minuteToTime(interval.endMinute), kind: interval.kind }))
  };
}

function minuteToTime(minute: number) {
  const hours = Math.floor(minute / 60).toString().padStart(2, "0");
  const minutes = (minute % 60).toString().padStart(2, "0");
  return `${hours}:${minutes}`;
}

function timeToMinute(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatMinutes(minutes: number) {
  const safe = Math.max(0, minutes);
  const hours = Math.floor(safe / 60);
  const remainder = safe % 60;
  if (hours === 0) return `${remainder} min`;
  if (remainder === 0) return `${hours}h`;
  return `${hours}h ${remainder}min`;
}

function formatClock(value: string) {
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatLongDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
}

function translatePriority(priority: Priority) {
  if (priority === "HIGH") return "Alta";
  if (priority === "LOW") return "Baixa";
  return "Media";
}

async function readErrorMessage(response: Response, fallback: string) {
  try {
    const payload = await response.json();
    if (payload?.error) {
      return `${fallback} ${payload.error}`;
    }
  } catch {
    return fallback;
  }
  return fallback;
}
