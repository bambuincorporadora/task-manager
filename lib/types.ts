export type Priority = "HIGH" | "MEDIUM" | "LOW";

export type ScheduleIntervalInput = {
  label: string;
  startMinute: number;
  endMinute: number;
  kind: "BREAK" | "FOCUS";
};

export type TimelineItem = {
  id: string;
  kind: "task" | "busy" | "break";
  title: string;
  subtitle: string;
  startMinute: number;
  endMinute: number;
  priority?: Priority;
};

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
  tasks: Array<{
    id: string;
    title: string;
    description: string | null;
    durationMinutes: number;
    remainingMinutes: number;
    priority: Priority;
    splittable: boolean;
    status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  }>;
  busySlots: Array<{
    id: string;
    title: string;
    startAt: string;
    endAt: string;
    startMinute: number;
    endMinute: number;
  }>;
  plan: {
    id: string | null;
    blocks: Array<{
      id: string;
      taskId: string;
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
    timeline: TimelineItem[];
  };
  timeline: TimelineItem[];
};
