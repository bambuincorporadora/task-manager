"use client";

import { useMemo, useState, useTransition } from "react";
import type {
  DashboardData,
  Priority,
  ScheduleIntervalInput,
  TimelineItem
} from "@/lib/types";

const HOUR_HEIGHT = 64;

export function Dashboard({
  initialData,
  user
}: {
  initialData: DashboardData;
  user: { id: string; email: string; name: string | null };
}) {
  const [data, setData] = useState(initialData);
  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    durationMinutes: 60,
    priority: "MEDIUM" as Priority,
    splittable: true
  });
  const [scheduleForm, setScheduleForm] = useState({
    start: minuteToTime(data.schedule.startMinute),
    end: minuteToTime(data.schedule.endMinute),
    lunchStart: minuteToTime(data.schedule.intervals[0]?.startMinute ?? 720),
    lunchEnd: minuteToTime(data.schedule.intervals[0]?.endMinute ?? 780)
  });
  const [status, setStatus] = useState("Dados carregados.");
  const [pending, startTransition] = useTransition();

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

  async function createTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(taskForm)
      });

      if (!response.ok) {
        setStatus("Falha ao criar tarefa.");
        return;
      }

      const task = await response.json();
      setData((current) => ({ ...current, tasks: [task, ...current.tasks] }));
      setTaskForm({
        title: "",
        description: "",
        durationMinutes: 60,
        priority: "MEDIUM",
        splittable: true
      });
      setStatus("Tarefa criada.");
    });
  }

  async function saveSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const intervals: ScheduleIntervalInput[] = [
      {
        label: "Almoco",
        startMinute: timeToMinute(scheduleForm.lunchStart),
        endMinute: timeToMinute(scheduleForm.lunchEnd),
        kind: "BREAK"
      }
    ];

    startTransition(async () => {
      const response = await fetch("/api/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startMinute: timeToMinute(scheduleForm.start),
          endMinute: timeToMinute(scheduleForm.end),
          timezone: data.schedule.timezone,
          intervals
        })
      });

      if (!response.ok) {
        setStatus("Falha ao salvar jornada.");
        return;
      }

      const schedule = await response.json();
      setData((current) => ({
        ...current,
        schedule,
        timeline: mergeTimeline(current.plan.blocks, current.busySlots, schedule.intervals)
      }));
      setStatus("Jornada atualizada.");
    });
  }

  function runPlan(mode: "generate" | "replan") {
    startTransition(async () => {
      const endpoint = mode === "generate" ? "/api/plan/generate" : "/api/plan/replan";
      const response = await fetch(`${endpoint}?date=${data.date}`, { method: "POST" });

      if (!response.ok) {
        setStatus(mode === "generate" ? "Falha ao gerar planejamento." : "Falha ao replanejar.");
        return;
      }

      const plan = await response.json();
      setData((current) => ({
        ...current,
        plan,
        busySlots: plan.busySlots,
        timeline: plan.timeline
      }));
      setStatus(
        mode === "generate"
          ? "Planejamento gerado."
          : "Outlook sincronizado e planejamento recalculado."
      );
    });
  }

  function syncOutlook() {
    startTransition(async () => {
      const response = await fetch(`/api/calendar/events?date=${data.date}`);

      if (!response.ok) {
        setStatus("Falha ao sincronizar Outlook.");
        return;
      }

      const busySlots = await response.json();
      setData((current) => ({
        ...current,
        busySlots,
        timeline: mergeTimeline(current.plan.blocks, busySlots, current.schedule.intervals)
      }));
      setStatus("Outlook sincronizado.");
    });
  }

  return (
    <main className="page-shell">
      <section className="hero">
        <div className="hero-card hero-copy">
          <span className="eyebrow">Smart day orchestration</span>
          <h1>Seu dia útil inteiro, visível em uma linha do tempo clara.</h1>
          <p>
            O sistema lê seu Outlook para detectar indisponibilidades, mantém as tarefas fora
            do calendário oficial e reorganiza os blocos quando você mandar replanejar.
          </p>
          <div className="hero-meta">
            <span className="meta-pill">{user.name ?? user.email}</span>
            <span className="meta-pill">
              {minuteToTime(data.schedule.startMinute)} - {minuteToTime(data.schedule.endMinute)}
            </span>
            <span className="meta-pill">{data.date}</span>
          </div>
        </div>
        <div className="panel">
          <h2>Comandos</h2>
          <p className="small">
            A timeline abaixo e interna ao sistema. Nenhum bloco planejado e gravado no Outlook.
          </p>
          <div className="button-row">
            <button className="button" onClick={() => runPlan("generate")} disabled={pending}>
              Planejar dia
            </button>
            <button className="button-secondary" onClick={syncOutlook} disabled={pending}>
              Sincronizar Outlook
            </button>
            <button className="button-secondary" onClick={() => runPlan("replan")} disabled={pending}>
              Replanejar
            </button>
            <a className="button-secondary" href="/api/auth/logout">
              Sair
            </a>
          </div>
          <div className="status-line">{pending ? "Processando..." : status}</div>
          <div className="legend">
            <div className="legend-item">Reunioes do Outlook entram como indisponibilidade.</div>
            <div className="legend-item">Prioridade alta tenta permanecer no mesmo dia.</div>
            <div className="legend-item">Sobra de duracao vai para o proximo dia util.</div>
          </div>
        </div>
      </section>

      <section className="dashboard">
        <div className="stack">
          <div className="panel">
            <h2>Nova tarefa</h2>
            <form onSubmit={createTask}>
              <div className="field">
                <label htmlFor="title">Titulo</label>
                <input
                  id="title"
                  value={taskForm.title}
                  onChange={(event) => setTaskForm((current) => ({ ...current, title: event.target.value }))}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="description">Descricao</label>
                <textarea
                  id="description"
                  value={taskForm.description}
                  onChange={(event) =>
                    setTaskForm((current) => ({ ...current, description: event.target.value }))
                  }
                />
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="durationMinutes">Duracao (min)</label>
                  <input
                    id="durationMinutes"
                    type="number"
                    min={15}
                    step={15}
                    value={taskForm.durationMinutes}
                    onChange={(event) =>
                      setTaskForm((current) => ({
                        ...current,
                        durationMinutes: Number(event.target.value)
                      }))
                    }
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="priority">Prioridade</label>
                  <select
                    id="priority"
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
              <div className="field">
                <label htmlFor="splittable">Divisao automatica</label>
                <select
                  id="splittable"
                  value={taskForm.splittable ? "yes" : "no"}
                  onChange={(event) =>
                    setTaskForm((current) => ({ ...current, splittable: event.target.value === "yes" }))
                  }
                >
                  <option value="yes">Sim</option>
                  <option value="no">Nao</option>
                </select>
              </div>
              <button className="button" type="submit" disabled={pending}>
                Criar tarefa
              </button>
            </form>
          </div>

          <div className="panel">
            <h2>Jornada</h2>
            <form onSubmit={saveSchedule}>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="start">Inicio</label>
                  <input
                    id="start"
                    type="time"
                    value={scheduleForm.start}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, start: event.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="end">Fim</label>
                  <input
                    id="end"
                    type="time"
                    value={scheduleForm.end}
                    onChange={(event) => setScheduleForm((current) => ({ ...current, end: event.target.value }))}
                  />
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="lunchStart">Almoco inicio</label>
                  <input
                    id="lunchStart"
                    type="time"
                    value={scheduleForm.lunchStart}
                    onChange={(event) =>
                      setScheduleForm((current) => ({ ...current, lunchStart: event.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="lunchEnd">Almoco fim</label>
                  <input
                    id="lunchEnd"
                    type="time"
                    value={scheduleForm.lunchEnd}
                    onChange={(event) =>
                      setScheduleForm((current) => ({ ...current, lunchEnd: event.target.value }))
                    }
                  />
                </div>
              </div>
              <button className="button" type="submit" disabled={pending}>
                Salvar jornada
              </button>
            </form>
          </div>

          <div className="panel">
            <h2>Tarefas abertas</h2>
            <div className="task-list">
              {data.tasks.length === 0 ? <div className="small">Nenhuma tarefa cadastrada.</div> : null}
              {data.tasks.map((task) => (
                <div className="task-item" key={task.id}>
                  <span className={`priority priority-${task.priority.toLowerCase()}`}>
                    {translatePriority(task.priority)}
                  </span>
                  <strong>{task.title}</strong>
                  <span className="small">
                    {task.remainingMinutes} min restantes
                    {task.splittable ? " • divisivel" : " • bloco unico"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="panel timeline-panel">
          <div className="timeline-header">
            <div>
              <h2>Timeline do dia</h2>
              <h3>Reunioes do Outlook, intervalos fixos e blocos planejados.</h3>
            </div>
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
    </main>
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
  const taskClass = item.kind === "task" ? `block-task-${item.priority?.toLowerCase() ?? "medium"}` : "";
  const kindClass = item.kind === "busy" ? "block-busy" : item.kind === "break" ? "block-break" : taskClass;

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

function minuteToTime(minute: number) {
  const hours = Math.floor(minute / 60)
    .toString()
    .padStart(2, "0");
  const minutes = (minute % 60).toString().padStart(2, "0");
  return `${hours}:${minutes}`;
}

function timeToMinute(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function translatePriority(priority: Priority) {
  if (priority === "HIGH") return "Alta";
  if (priority === "LOW") return "Baixa";
  return "Media";
}

function mergeTimeline(
  blocks: DashboardData["plan"]["blocks"],
  busySlots: DashboardData["busySlots"],
  intervals: DashboardData["schedule"]["intervals"]
) {
  const taskItems: TimelineItem[] = blocks.map((block) => ({
    id: block.id,
    kind: "task",
    title: block.task.title,
    subtitle: `Prioridade ${translatePriority(block.task.priority)}`,
    startMinute: block.startMinute,
    endMinute: block.endMinute,
    priority: block.task.priority
  }));
  const busyItems: TimelineItem[] = busySlots.map((slot) => ({
    id: slot.id,
    kind: "busy",
    title: slot.title,
    subtitle: "Outlook",
    startMinute: slot.startMinute,
    endMinute: slot.endMinute
  }));
  const breakItems: TimelineItem[] = intervals.map((interval) => ({
    id: interval.id,
    kind: "break",
    title: interval.label,
    subtitle: "Intervalo fixo",
    startMinute: interval.startMinute,
    endMinute: interval.endMinute
  }));
  return [...breakItems, ...busyItems, ...taskItems].sort((left, right) => left.startMinute - right.startMinute);
}
