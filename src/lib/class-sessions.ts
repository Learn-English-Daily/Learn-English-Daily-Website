export const classSessionStatuses = ["Scheduled", "Completed"] as const;

export type ClassSessionStatus = (typeof classSessionStatuses)[number];
export type ComputedClassSessionStatus = ClassSessionStatus | "Needs Attendance";

export type ClassSessionDocument = {
  studentId?: string;
  studentName?: string;
  courseJoined?: string;
  classType?: string;
  classMode?: string;
  meetingNumber?: number;
  sessionDate?: string;
  billingMonth?: number;
  billingYear?: number;
  billingPeriod?: string;
  sessionTime?: string;
  startTime?: string;
  endTime?: string;
  scheduledAt?: string;
  endsAt?: string;
  teacherIds?: string[];
  teacherNames?: string[];
  meetingSequenceId?: string;
  status?: ClassSessionStatus;
  attendanceId?: string;
  studentLifecycleClosed?: boolean;
  studentLifecycleStatus?: string;
  studentLifecycleClosedAt?: Date;
  studentLifecycleClosedBy?: string;
  originalSessionDate?: string;
  originalStartTime?: string;
  originalEndTime?: string;
  rescheduledFromDate?: string;
  rescheduledFromStartTime?: string;
  rescheduledFromEndTime?: string;
  rescheduleCount?: number;
  rescheduledAt?: Date;
  rescheduleRequested?: boolean;
  rescheduleRequestReason?: string;
  rescheduleRequestedAt?: Date;
  rescheduleRequestedById?: string;
  rescheduleRequestedByName?: string;
  parentReminderSentAt?: Date;
  parentReminderSentBy?: string;
  teacherReminderSentAt?: Date;
  teacherReminderSentBy?: string;
  completedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};

export function getClassSessionsCollectionName() {
  return process.env.MONGODB_CLASS_SESSIONS_COLLECTION || "class_sessions";
}

export function getScheduledAt(sessionDate: string, sessionTime: string) {
  if (!sessionDate || !sessionTime) return "";
  return `${sessionDate}T${sessionTime}:00+07:00`;
}

export function getSessionEndAt(sessionDate: string, endTime: string) {
  if (!sessionDate || !endTime) return "";
  return `${sessionDate}T${endTime}:00+07:00`;
}

export function hasClassSessionEnded(session: Pick<ClassSessionDocument, "sessionDate" | "endTime" | "endsAt">, now = new Date()) {
  const endValue = session.endsAt || getSessionEndAt(session.sessionDate || "", session.endTime || "");
  if (!endValue) return false;
  const endTime = new Date(endValue).getTime();
  return Number.isFinite(endTime) && endTime <= now.getTime();
}

export function getClassAttendanceOpensAt(scheduledAt?: string, endsAt?: string) {
  const start = scheduledAt ? new Date(scheduledAt).getTime() : NaN;
  if (Number.isFinite(start)) return new Date(start + 30 * 60 * 1000).toISOString();
  const end = endsAt ? new Date(endsAt).getTime() : NaN;
  return Number.isFinite(end) ? new Date(end).toISOString() : "";
}

export function hasClassAttendanceOpened(session: Pick<ClassSessionDocument, "scheduledAt" | "sessionDate" | "startTime" | "endsAt" | "endTime">, now = new Date()) {
  const start = session.scheduledAt || getScheduledAt(session.sessionDate || "", session.startTime || "");
  const opensAt = getClassAttendanceOpensAt(start, session.endsAt || getSessionEndAt(session.sessionDate || "", session.endTime || ""));
  return Boolean(opensAt) && new Date(opensAt).getTime() <= now.getTime();
}

export function getComputedClassSessionStatus({
  status,
  scheduledAt,
  endsAt,
  hasAttendance,
  now = new Date()
}: {
  status?: ClassSessionStatus;
  scheduledAt?: string;
  endsAt?: string;
  hasAttendance?: boolean;
  now?: Date;
}): ComputedClassSessionStatus {
  if (status === "Completed" || hasAttendance) return "Completed";
  const attendanceDueAt = endsAt || scheduledAt;
  if (attendanceDueAt && new Date(attendanceDueAt).getTime() <= now.getTime()) return "Needs Attendance";
  return "Scheduled";
}
