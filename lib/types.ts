export type Priority = "HIGH" | "MEDIUM" | "LOW";
export type TaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED";
export type TimeEntryType = "TASK" | "AWAY";

export type ScheduleIntervalInput = {
  label: string;
  startMinute: number;
  endMinute: number;
  kind: "BREAK" | "FOCUS";
};

export type TimelineItem = {
  id: string;
  kind: "task" | "busy" | "break" | "away";
  title: string;
  subtitle: string;
  startMinute: number;
  endMinute: number;
  priority?: Priority;
};

export type ProjectSummary = {
  id: string;
  name: string;
  description: string | null;
  taskCount: number;
  openTaskCount: number;
  totalRemainingMinutes: number;
};

export type TaskSummary = {
  id: string;
  title: string;
  description: string | null;
  durationMinutes: number;
  remainingMinutes: number;
  priority: Priority;
  splittable: boolean;
  status: TaskStatus;
  isImportant: boolean;
  isUrgent: boolean;
  projectId: string | null;
  projectPhase: string | null;
  projectName: string | null;
};

export type MyDayItemSummary = {
  id: string;
  date: string;
  targetMinutes: number;
  notes: string | null;
  sortOrder: number;
  task: TaskSummary;
};

export type TimeEntrySummary = {
  id: string;
  taskId: string | null;
  type: TimeEntryType;
  label: string;
  note: string | null;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  taskTitle: string | null;
};

export type ActiveTimerSummary = {
  id: string;
  taskId: string | null;
  type: TimeEntryType;
  label: string;
  startedAt: string;
  taskTitle: string | null;
} | null;

export type DashboardData = {
  date: string;
  schedule: {
    id: string;
    startMinute: number;
    endMinute: number;
    timezone: string;
    intervals: Array<{
      id: string;
      label: string;
      startMinute: number;
      endMinute: number;
      kind: "BREAK" | "FOCUS";
    }>;
  };
  tasks: TaskSummary[];
  projects: ProjectSummary[];
  myDayItems: MyDayItemSummary[];
  busySlots: Array<{
    id: string;
    title: string;
    startAt: string;
    endAt: string;
    startMinute: number;
    endMinute: number;
  }>;
  awayEntries: TimeEntrySummary[];
  timeEntries: TimeEntrySummary[];
  activeTimer: ActiveTimerSummary;
  plan: {
    id: string | null;
    blocks: Array<{
      id: string;
      taskId: string;
      myDayItemId: string | null;
      startAt: string;
      endAt: string;
      startMinute: number;
      endMinute: number;
      durationMinutes: number;
      task: {
        id: string;
        title: string;
        priority: Priority;
      };
    }>;
    busySlots: Array<{
      id: string;
      title: string;
      startAt: string;
      endAt: string;
      startMinute: number;
      endMinute: number;
    }>;
    awayEntries: TimeEntrySummary[];
    timeline: TimelineItem[];
  };
  timeline: TimelineItem[];
};
