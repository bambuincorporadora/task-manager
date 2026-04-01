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
    ? formatMinutes(Math.max(1, Math.floor((timerNow - new Date(data.activeTimer.startedAt).getTime()) / 60000)))
    : null;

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
        <div className="brand-card">
          <span className="eyebrow">To Do + Planner</span>
          <h1>Task Manager</h1>
          <p className="small">Projetos, tarefas, Meu Dia, timer e Outlook no mesmo lugar.</p>
          <div className="sidebar-meta">
            <strong>{user.name ?? user.email}</strong>
            <span>{data.date}</span>
          </div>
        </div>
        <nav className="nav-list">
          <button className={tab === "tasks" ? "nav-button nav-button-active" : "nav-button"} onClick={() => setTab("tasks")}>Tarefas</button>
          <button className={tab === "projects" ? "nav-button nav-button-active" : "nav-button"} onClick={() => setTab("projects")}>Projetos</button>
          <button className={tab === "myday" ? "nav-button nav-button-active" : "nav-button"} onClick={() => setTab("myday")}>Meu Dia</button>
        </nav>
        <div className="panel compact-panel">
          <h2>Hoje</h2>
          <div className="metric-grid">
            <MetricCard label="Abertas" value={`${data.tasks.filter((task) => task.status !== "COMPLETED").length}`} />
            <MetricCard label="Projetos" value={`${data.projects.length}`} />
            <MetricCard label="Meu Dia" value={formatMinutes(data.myDayItems.reduce((sum, item) => sum + item.targetMinutes, 0))} />
            <MetricCard label="Rastreado" value={formatMinutes(data.timeEntries.filter((entry) => entry.type === "TASK").reduce((sum, entry) => sum + entry.durationMinutes, 0))} />
          </div>
        </div>
        <div className="panel compact-panel">
          <h2>Timer</h2>
          {data.activeTimer ? (
            <>
              <div className="timer-readout">{activeTimerElapsed}</div>
              <p className="small">{data.activeTimer.label}</p>
              <button className="button" onClick={stopTimer} disabled={pending}>Encerrar</button>
            </>
          ) : (
            <p className="small">Nenhum timer ativo.</p>
          )}
        </div>
        <div className="panel compact-panel">
          <h2>Comandos</h2>
          <div className="button-stack">
            <button className="button" onClick={() => runPlan("generate")} disabled={pending}>Planejar dia</button>
            <button className="button-secondary" onClick={() => runPlan("replan")} disabled={pending}>Replanejar</button>
            <button className="button-secondary" onClick={syncOutlook} disabled={pending}>Sincronizar Outlook</button>
            <a className="button-secondary" href="/api/auth/logout">Sair</a>
          </div>
          <div className="status-line">{pending ? "Processando..." : status}</div>
        </div>
      </aside>

      <section className="content">
        <header className="top-header">
          <span className="eyebrow">Workspace</span>
          <h2>{tab === "tasks" ? "Todas as tarefas" : tab === "projects" ? "Projetos" : "Meu Dia"}</h2>
        </header>

        {tab === "tasks" ? (
          <div className="workspace-grid">
            <div className="panel">
              <h2>Nova tarefa</h2>
              <form onSubmit={createTask}>
                <div className="field"><label>Titulo</label><input value={taskForm.title} onChange={(event) => setTaskForm((current) => ({ ...current, title: event.target.value }))} required /></div>
                <div className="field"><label>Descricao</label><textarea value={taskForm.description} onChange={(event) => setTaskForm((current) => ({ ...current, description: event.target.value }))} /></div>
                <div className="field-row">
                  <div className="field"><label>Estimativa (min)</label><input type="number" min={15} step={15} value={taskForm.durationMinutes} onChange={(event) => setTaskForm((current) => ({ ...current, durationMinutes: Number(event.target.value), remainingMinutes: Number(event.target.value) }))} /></div>
                  <div className="field"><label>Prioridade</label><select value={taskForm.priority} onChange={(event) => setTaskForm((current) => ({ ...current, priority: event.target.value as Priority }))}><option value="HIGH">Alta</option><option value="MEDIUM">Media</option><option value="LOW">Baixa</option></select></div>
                </div>
                <div className="field-row">
                  <div className="field"><label>Projeto</label><select value={taskForm.projectId} onChange={(event) => setTaskForm((current) => ({ ...current, projectId: event.target.value }))}><option value="">Sem projeto</option>{data.projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</select></div>
                  <div className="field"><label>Fase</label><input value={taskForm.projectPhase} onChange={(event) => setTaskForm((current) => ({ ...current, projectPhase: event.target.value }))} /></div>
                </div>
                <div className="toggle-grid">
                  <Toggle checked={taskForm.isImportant} label="Importante" onChange={(checked) => setTaskForm((current) => ({ ...current, isImportant: checked }))} />
                  <Toggle checked={taskForm.isUrgent} label="Urgente" onChange={(checked) => setTaskForm((current) => ({ ...current, isUrgent: checked }))} />
                  <Toggle checked={taskForm.splittable} label="Divisivel" onChange={(checked) => setTaskForm((current) => ({ ...current, splittable: checked }))} />
                </div>
                <button className="button" type="submit" disabled={pending}>Criar tarefa</button>
              </form>
            </div>
            <div className="panel">
              <h2>Tarefas</h2>
              <div className="task-collection">
                {data.tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onAdd={() => {
                      setMyDayForm({ taskId: task.id, targetMinutes: Math.min(Math.max(task.remainingMinutes, 60), 240), notes: "" });
                      setTab("myday");
                    }}
                    onTimer={() => startTimer(task)}
                    onToggle={() => toggleTask(task)}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {tab === "projects" ? (
          <div className="workspace-grid">
            <div className="panel">
              <h2>Novo projeto</h2>
              <form onSubmit={createProject}>
                <div className="field"><label>Nome</label><input value={projectForm.name} onChange={(event) => setProjectForm((current) => ({ ...current, name: event.target.value }))} required /></div>
                <div className="field"><label>Descricao</label><textarea value={projectForm.description} onChange={(event) => setProjectForm((current) => ({ ...current, description: event.target.value }))} /></div>
                <button className="button" type="submit" disabled={pending}>Criar projeto</button>
              </form>
            </div>
            <div className="panel">
              <h2>Projetos</h2>
              <div className="project-grid">
                {data.projects.map((project) => (
                  <button key={project.id} className={selectedProjectId === project.id ? "project-card project-card-active" : "project-card"} onClick={() => setSelectedProjectId(project.id)}>
                    <strong>{project.name}</strong>
                    <span>{project.taskCount} tarefas</span>
                    <span>{formatMinutes(project.totalRemainingMinutes)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="panel full-span">
              <h2>{data.projects.find((project) => project.id === selectedProjectId)?.name ?? "Selecione um projeto"}</h2>
              <div className="task-collection">
                {projectTasks.map((task) => (
                  <TaskCard key={task.id} task={task} onAdd={() => { setMyDayForm({ taskId: task.id, targetMinutes: Math.min(Math.max(task.remainingMinutes, 60), 240), notes: "" }); setTab("myday"); }} onTimer={() => startTimer(task)} onToggle={() => toggleTask(task)} />
                ))}
                {projectTasks.length === 0 ? <p className="small">Nenhuma tarefa vinculada.</p> : null}
              </div>
            </div>
          </div>
        ) : null}

        {tab === "myday" ? (
          <div className="myday-layout">
            <div className="stack">
              <div className="panel">
                <h2>Adicionar ao Meu Dia</h2>
                <form onSubmit={addToMyDay}>
                  <div className="field"><label>Tarefa</label><select value={myDayForm.taskId} onChange={(event) => setMyDayForm((current) => ({ ...current, taskId: event.target.value }))}>{data.tasks.filter((task) => task.status !== "COMPLETED").map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></div>
                  <div className="field-row">
                    <div className="field"><label>Tempo (min)</label><input type="number" min={15} step={15} value={myDayForm.targetMinutes} onChange={(event) => setMyDayForm((current) => ({ ...current, targetMinutes: Number(event.target.value) }))} /></div>
                    <div className="field"><label>Notas</label><input value={myDayForm.notes} onChange={(event) => setMyDayForm((current) => ({ ...current, notes: event.target.value }))} /></div>
                  </div>
                  <button className="button" type="submit" disabled={pending}>Adicionar</button>
                </form>
              </div>
              <div className="panel">
                <h2>Jornada e intervalos</h2>
                <form onSubmit={saveSchedule}>
                  <div className="field-row">
                    <div className="field"><label>Inicio</label><input type="time" value={scheduleForm.start} onChange={(event) => setScheduleForm((current) => ({ ...current, start: event.target.value }))} /></div>
                    <div className="field"><label>Fim</label><input type="time" value={scheduleForm.end} onChange={(event) => setScheduleForm((current) => ({ ...current, end: event.target.value }))} /></div>
                  </div>
                  <div className="interval-list">
                    {scheduleForm.intervals.map((interval, index) => (
                      <div className="interval-row" key={interval.id}>
                        <input value={interval.label} onChange={(event) => setScheduleForm((current) => ({ ...current, intervals: current.intervals.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item) }))} />
                        <input type="time" value={interval.start} onChange={(event) => setScheduleForm((current) => ({ ...current, intervals: current.intervals.map((item, itemIndex) => itemIndex === index ? { ...item, start: event.target.value } : item) }))} />
                        <input type="time" value={interval.end} onChange={(event) => setScheduleForm((current) => ({ ...current, intervals: current.intervals.map((item, itemIndex) => itemIndex === index ? { ...item, end: event.target.value } : item) }))} />
                        <button className="button-secondary" type="button" onClick={() => setScheduleForm((current) => ({ ...current, intervals: current.intervals.filter((_, itemIndex) => itemIndex !== index) }))}>Remover</button>
                      </div>
                    ))}
                  </div>
                  <div className="button-row">
                    <button className="button-secondary" type="button" onClick={() => setScheduleForm((current) => ({ ...current, intervals: [...current.intervals, { id: `new-${Date.now()}`, label: "Novo intervalo", start: "16:00", end: "16:15", kind: "BREAK" }] }))}>Adicionar intervalo</button>
                    <button className="button" type="submit" disabled={pending}>Salvar</button>
                  </div>
                </form>
              </div>
              <div className="panel">
                <h2>Ausencia rapida</h2>
                <form onSubmit={addAwayEntry}>
                  <div className="field"><label>Motivo</label><input value={awayForm.label} onChange={(event) => setAwayForm((current) => ({ ...current, label: event.target.value }))} /></div>
                  <div className="field-row">
                    <div className="field"><label>Inicio</label><input type="time" value={awayForm.start} onChange={(event) => setAwayForm((current) => ({ ...current, start: event.target.value }))} /></div>
                    <div className="field"><label>Duracao (min)</label><input type="number" min={1} value={awayForm.durationMinutes} onChange={(event) => setAwayForm((current) => ({ ...current, durationMinutes: Number(event.target.value) }))} /></div>
                  </div>
                  <div className="field"><label>Observacao</label><input value={awayForm.note} onChange={(event) => setAwayForm((current) => ({ ...current, note: event.target.value }))} /></div>
                  <button className="button" type="submit" disabled={pending}>Registrar ausencia</button>
                </form>
              </div>
            </div>

            <div className="stack">
              <div className="panel">
                <h2>Meu Dia</h2>
                <div className="task-collection">
                  {data.myDayItems.map((item) => (
                    <article className="task-card" key={item.id}>
                      <div className="task-card-head">
                        <div>
                          <strong>{item.task.title}</strong>
                          <p className="small">{formatMinutes(item.targetMinutes)} {item.task.projectName ? `• ${item.task.projectName}` : ""} {item.task.projectPhase ? `• ${item.task.projectPhase}` : ""}</p>
                        </div>
                        <span className={`priority priority-${item.task.priority.toLowerCase()}`}>{translatePriority(item.task.priority)}</span>
                      </div>
                      <p className="small">{item.notes || item.task.description || "Sem notas."}</p>
                      <div className="button-row">
                        <button className="button" onClick={() => startTimer(item.task)} disabled={pending}>Iniciar timer</button>
                        <button className="button-secondary" onClick={() => removeMyDayItem(item.id)} disabled={pending}>Remover</button>
                      </div>
                    </article>
                  ))}
                  {data.myDayItems.length === 0 ? <p className="small">Nenhuma atividade no Meu Dia.</p> : null}
                </div>
              </div>
              <div className="panel timeline-panel">
                <h2>Timeline do dia</h2>
                <div className="timeline">
                  <div className="timeline-hours">{hours.map((hour) => <div className="hour-label" key={hour}>{hour}</div>)}</div>
                  <div className="timeline-list" style={{ height: timelineHeight }}>
                    {hours.slice(0, -1).map((hour) => <div className="timeline-row" key={hour} />)}
                    {data.timeline.map((item) => <TimelineBlock key={`${item.kind}-${item.id}`} item={item} scheduleStart={data.schedule.startMinute} totalHeight={timelineHeight} totalMinutes={data.schedule.endMinute - data.schedule.startMinute} />)}
                  </div>
                </div>
              </div>
              <div className="panel">
                <h2>Registros de hoje</h2>
                <div className="log-list">
                  {data.timeEntries.map((entry) => <div className="log-item" key={entry.id}><strong>{entry.label}</strong><span className="small">{entry.type === "TASK" ? "Produtivo" : "Ausencia"} • {formatMinutes(entry.durationMinutes)}</span><span className="small">{formatClock(entry.startedAt)} - {formatClock(entry.endedAt)}</span></div>)}
                  {data.timeEntries.length === 0 ? <p className="small">Nenhum registro hoje.</p> : null}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </main>
  );
}

function TaskCard({ task, onAdd, onTimer, onToggle }: { task: TaskSummary; onAdd: () => void; onTimer: () => void; onToggle: () => void }) {
  return (
    <article className="task-card">
      <div className="task-card-head">
        <div>
          <strong>{task.title}</strong>
          <p className="small">{formatMinutes(task.remainingMinutes)} restantes {task.projectName ? `• ${task.projectName}` : ""} {task.projectPhase ? `• ${task.projectPhase}` : ""}</p>
        </div>
        <span className={`priority priority-${task.priority.toLowerCase()}`}>{translatePriority(task.priority)}</span>
      </div>
      <p className="small">{task.description || "Sem descricao."}</p>
      <div className="badge-row">
        {task.isImportant ? <span className="soft-badge">Importante</span> : null}
        {task.isUrgent ? <span className="soft-badge soft-badge-urgent">Urgente</span> : null}
        <span className="soft-badge">{task.splittable ? "Divisivel" : "Bloco unico"}</span>
      </div>
      <div className="button-row">
        <button className="button" onClick={onAdd}>Meu Dia</button>
        <button className="button-secondary" onClick={onTimer}>Timer</button>
        <button className="button-secondary" onClick={onToggle}>{task.status === "COMPLETED" ? "Reabrir" : "Concluir"}</button>
      </div>
    </article>
  );
}

function TimelineBlock({ item, scheduleStart, totalHeight, totalMinutes }: { item: TimelineItem; scheduleStart: number; totalHeight: number; totalMinutes: number }) {
  const top = ((item.startMinute - scheduleStart) / totalMinutes) * totalHeight;
  const height = ((item.endMinute - item.startMinute) / totalMinutes) * totalHeight;
  const kindClass = item.kind === "busy" ? "block-busy" : item.kind === "break" ? "block-break" : item.kind === "away" ? "block-away" : `block-task-${item.priority?.toLowerCase() ?? "medium"}`;
  return <div className={`time-block ${kindClass}`} style={{ top, height }}><strong>{item.title}</strong><small>{minuteToTime(item.startMinute)} - {minuteToTime(item.endMinute)}</small><small>{item.subtitle}</small></div>;
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return <div className="metric-card"><span>{label}</span><strong>{value}</strong></div>;
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className={checked ? "toggle-card toggle-card-active" : "toggle-card"}><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span>{label}</span></label>;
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
