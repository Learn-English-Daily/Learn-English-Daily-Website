import { cookies } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  Inbox,
  Layers3,
  BookOpenCheck,
  Radio,
  Users
} from "lucide-react";
import type { WithId } from "mongodb";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { logoutAdmin } from "@/app/admin/actions";
import { AdminLoginForm } from "@/app/admin/login-form";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ADMIN_SESSION_COOKIE, getAuthenticatedAdmin, isAdminConfigured, isValidAdminSession } from "@/lib/admin-auth";
import { isGroupStudentAdminSession } from "@/lib/admin-permissions";
import {
  getClassSessionsCollectionName,
  getComputedClassSessionStatus,
  type ClassSessionDocument
} from "@/lib/class-sessions";
import {
  getBatchClassSessionsCollectionName,
  hasBatchClassEnded,
  type BatchClassSessionDocument
} from "@/lib/batch-class-sessions";
import { getMongoDb } from "@/lib/mongodb";
import { getMeetMonitoringCollectionName } from "@/lib/google-meet-monitoring";
import { getBatchesCollectionName } from "@/lib/assessments";
import { getStudentAttendanceCollectionName } from "@/lib/attendance";
import { getActiveStudentFilter, getStudentRegistrationCollectionName, getTrialStudentFilter } from "@/lib/student-registration";

export const dynamic = "force-dynamic";

type LeadDocument = {
  name?: string;
  email?: string;
  whatsapp?: string;
  goal?: string;
  createdAt?: Date;
};

type AttendanceDocument = {
  studentId?: string;
  studentName?: string;
  meetingNumber?: number;
  meetingDate?: string;
  scheduledAt?: string;
  endsAt?: string;
  startTime?: string;
  endTime?: string;
  teacherNames?: string[];
  status?: string;
  notes?: string | null;
};

type DashboardData = {
  todaySessions: Array<{
    id: string;
    studentId: string;
    studentName: string;
    meetingNumber: number;
    scheduledAt: string;
    sessionDate: string;
    timeRecorded: boolean;
    status: string;
    teacherNames: string[];
    meetActivity: MeetActivity | null;
  }>;
  needsAttendance: number;
  newInquiries: number;
  missingJournals: number;
  currentStudents: number;
  trialStudents: number;
  activeBatches: number;
  latestInquiry: {
    name: string;
    goal: string;
  } | null;
};

type MeetActivity = {
  studentId?: string;
  meetingNumber?: number;
  sessionDate?: string;
  actualStartAt?: string;
  actualEndAt?: string;
  participantSessions?: Array<{ name?: string; joinedAt?: string; leftAt?: string }>;
  recordingSegments?: Array<{ startTime?: string; endTime?: string; state?: string }>;
  syncedAt?: Date;
};

function getTodayJakarta() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function formatDateTime(value: string) {
  if (!value) return "Time not set";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta"
  }).format(new Date(value));
}

function formatDashboardDateTime(sessionDate: string, scheduledAt: string, timeRecorded: boolean) {
  if (timeRecorded && scheduledAt) return formatDateTime(scheduledAt);
  if (!sessionDate) return "Date and time not recorded";
  const date = new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta"
  }).format(new Date(`${sessionDate}T00:00:00+07:00`));
  return `${date}, Time not recorded`;
}

async function getDashboardData(groupOnly: boolean): Promise<DashboardData> {
  const db = await getMongoDb();
  const today = getTodayJakarta();
  const leadsCollectionName = process.env.MONGODB_COLLECTION || "leads";

  const [
    sessionDocs,
    completedPrivateTodayDocs,
    privateTodayAttendanceDocs,
    groupSessionDocs,
    newInquiries,
    missingJournals,
    currentStudents,
    trialStudents,
    activeBatches,
    latestInquiry
  ] = await Promise.all([
    groupOnly ? Promise.resolve([] as WithId<ClassSessionDocument>[]) : db
      .collection<ClassSessionDocument>(getClassSessionsCollectionName())
      .find({ status: { $ne: "Completed" } })
      .sort({ scheduledAt: 1 })
      .limit(200)
      .toArray() as Promise<WithId<ClassSessionDocument>[]>,
    groupOnly ? Promise.resolve([] as WithId<ClassSessionDocument>[]) : db
      .collection<ClassSessionDocument>(getClassSessionsCollectionName())
      .find({ sessionDate: today, status: "Completed", studentLifecycleClosed: { $ne: true } })
      .sort({ scheduledAt: 1 })
      .toArray() as Promise<WithId<ClassSessionDocument>[]>,
    groupOnly ? Promise.resolve([] as WithId<AttendanceDocument>[]) : db
      .collection<AttendanceDocument>(getStudentAttendanceCollectionName())
      .find({ meetingDate: today })
      .sort({ meetingNumber: 1 })
      .limit(200)
      .toArray() as Promise<WithId<AttendanceDocument>[]>,
    db
      .collection<BatchClassSessionDocument>(getBatchClassSessionsCollectionName())
      .find({ status: { $ne: "Cancelled" }, ...(groupOnly ? { $or: [{ batchType: "Basic Group" }, { batchType: { $exists: false } }] } : {}) })
      .sort({ sessionDate: 1, startTime: 1 })
      .limit(500)
      .toArray() as Promise<WithId<BatchClassSessionDocument>[]>,
    groupOnly ? Promise.resolve(0) : db.collection<LeadDocument>(leadsCollectionName).countDocuments(),
    groupOnly ? Promise.resolve(0) : db.collection<AttendanceDocument>(getStudentAttendanceCollectionName()).countDocuments({
      status: { $in: ["Present", "Late"] },
      $or: [{ notes: { $exists: false } }, { notes: null }, { notes: "" }, { notes: { $regex: "^\\s*$" } }]
    }),
    db.collection(getStudentRegistrationCollectionName()).countDocuments(groupOnly ? { $and: [getActiveStudentFilter(), { classType: "Basic Group" }] } : getActiveStudentFilter()),
    groupOnly ? Promise.resolve(0) : db.collection(getStudentRegistrationCollectionName()).countDocuments(getTrialStudentFilter()),
    db.collection(getBatchesCollectionName()).countDocuments({ status: "active", ...(groupOnly ? { $or: [{ batchType: "Basic Group" }, { batchType: { $exists: false } }] } : {}) }),
    groupOnly ? Promise.resolve(null) : db.collection<LeadDocument>(leadsCollectionName).find({}).sort({ createdAt: -1 }).limit(1).next()
  ]);

  const privateTodaySessions = [...sessionDocs, ...completedPrivateTodayDocs]
    .filter((doc) => doc.sessionDate === today && !doc.studentLifecycleClosed)
    .map((doc) => ({
      id: doc._id.toString(),
      studentId: doc.studentId || "",
      studentName: doc.studentName || "Unknown",
      meetingNumber: doc.meetingNumber || 0,
      scheduledAt: doc.scheduledAt || "",
      sessionDate: doc.sessionDate || "",
      timeRecorded: Boolean(doc.scheduledAt),
      teacherNames: doc.teacherNames || [],
      status: getComputedClassSessionStatus({
        status: doc.status,
        scheduledAt: doc.scheduledAt,
        endsAt: doc.endsAt
      })
    }));

  const groupTodaySessions = groupSessionDocs
    .filter((doc) => doc.sessionDate === today)
    .map((doc) => ({
      id: `group-${doc._id.toString()}`,
      studentId: "",
      studentName: `${doc.batchName} (Group)`,
      meetingNumber: doc.meetingNumber,
      scheduledAt: `${doc.sessionDate}T${doc.startTime}:00+07:00`,
      sessionDate: doc.sessionDate,
      timeRecorded: Boolean(doc.startTime),
      teacherNames: doc.teacherName ? [doc.teacherName] : [],
      status: doc.status === "Completed" || doc.attendanceMarked ? "Completed" : hasBatchClassEnded(doc) ? "Needs Attendance" : "Scheduled"
    }));

  const scheduledPrivateKeys = new Set(
    [...sessionDocs, ...completedPrivateTodayDocs]
      .filter((doc) => doc.sessionDate === today)
      .map((doc) => `${doc.studentId || ""}:${doc.meetingNumber || 0}`)
  );
  const completedPrivateAttendance = privateTodayAttendanceDocs
    .filter((doc) => !scheduledPrivateKeys.has(`${doc.studentId || ""}:${doc.meetingNumber || 0}`))
    .map((doc) => ({
      id: `attendance-${doc._id.toString()}`,
      studentId: doc.studentId || "",
      studentName: doc.studentName || "Unknown",
      meetingNumber: doc.meetingNumber || 0,
      scheduledAt: doc.scheduledAt || (doc.meetingDate && doc.startTime ? `${doc.meetingDate}T${doc.startTime}:00+07:00` : ""),
      sessionDate: doc.meetingDate || "",
      timeRecorded: Boolean(doc.scheduledAt || doc.startTime),
      teacherNames: doc.teacherNames || [],
      status: "Completed"
    }));

  const privateRecordKeys = privateTodaySessions.map((session) => `session:${session.id}`);
  const groupRecordKeys = groupTodaySessions.map((session) => `batch-session:${session.id.replace("group-", "")}`);
  const meetRecordKeys = [...privateRecordKeys, ...groupRecordKeys];
  const meetRecords = await db.collection<MeetActivity & { recordKey?: string }>(getMeetMonitoringCollectionName())
    .find({ recordType: "scheduled_class", $or: [{ recordKey: { $in: meetRecordKeys } }, { sessionDate: today }] })
    .project({ recordKey: 1, studentId: 1, meetingNumber: 1, sessionDate: 1, actualStartAt: 1, actualEndAt: 1, participantSessions: 1, recordingSegments: 1, syncedAt: 1 })
    .toArray();
  const meetActivityByKey = new Map(meetRecords.map((record) => [record.recordKey || "", record]));
  const meetActivityByAttendance = new Map(meetRecords.filter((record) => record.studentId && record.meetingNumber && record.sessionDate).map((record) => [`${record.studentId}:${record.meetingNumber}:${record.sessionDate}`, record]));
  const meetActivityForSession = (recordKey: string, sessionDate: string) => {
    const record = meetActivityByKey.get(recordKey);
    return record?.sessionDate === sessionDate ? record : null;
  };

  const todaySessions = [...privateTodaySessions.map((session) => ({ ...session, meetActivity: meetActivityForSession(`session:${session.id}`, session.sessionDate) || meetActivityByAttendance.get(`${session.studentId}:${session.meetingNumber}:${session.sessionDate}`) || null })), ...completedPrivateAttendance.map((session) => ({ ...session, meetActivity: meetActivityByAttendance.get(`${session.studentId}:${session.meetingNumber}:${session.sessionDate}`) || null })), ...groupTodaySessions.map((session) => ({ ...session, meetActivity: meetActivityForSession(`batch-session:${session.id.replace("group-", "")}`, session.sessionDate) }))]
    .sort((a, b) => {
      if (a.timeRecorded !== b.timeRecorded) return a.timeRecorded ? -1 : 1;
      return a.scheduledAt.localeCompare(b.scheduledAt);
    });

  const privateNeedsAttendance = sessionDocs.filter(
    (doc) =>
      getComputedClassSessionStatus({
        status: doc.status,
        scheduledAt: doc.scheduledAt,
        endsAt: doc.endsAt
      }) === "Needs Attendance"
  ).length;
  const groupNeedsAttendance = groupSessionDocs.filter((doc) => doc.status === "Scheduled" && !doc.attendanceMarked && hasBatchClassEnded(doc)).length;
  const needsAttendance = privateNeedsAttendance + groupNeedsAttendance;

  return {
    todaySessions,
    needsAttendance,
    newInquiries,
    missingJournals,
    currentStudents,
    trialStudents,
    activeBatches,
    latestInquiry: latestInquiry
      ? {
          name: latestInquiry.name || "Unknown",
          goal: latestInquiry.goal || "No message"
        }
      : null
  };
}

export default async function AdminDashboardPage() {
  noStore();
  const cookieStore = await cookies();
  const session = cookieStore.get(ADMIN_SESSION_COOKIE)?.value || "";
  const isAuthenticated = isValidAdminSession(session);

  if (!isAdminConfigured()) {
    return (
      <main className="min-h-screen bg-lead-soft px-4 py-10">
        <Card className="mx-auto max-w-xl p-8">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-lead-blue">LEAD Admin</p>
          <h1 className="mt-4 font-heading text-3xl font-extrabold text-lead-navy">Admin password missing</h1>
          <p className="mt-4 leading-7 text-lead-gray">
            Add <code className="rounded bg-slate-100 px-2 py-1">ADMIN_PASSWORD</code> in Vercel Environment Variables and in
            your local <code className="rounded bg-slate-100 px-2 py-1">.env.local</code> file.
          </p>
        </Card>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="grid min-h-screen place-items-center bg-[linear-gradient(135deg,#eff6ff_0%,#ffffff_50%,#fff7d6_100%)] px-4 py-10">
        <Card className="w-full max-w-md p-8 shadow-soft">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-lead-blue">LEAD Admin</p>
          <h1 className="mt-4 font-heading text-3xl font-extrabold text-lead-navy">Admin dashboard</h1>
          <p className="mt-3 leading-7 text-lead-gray">Sign in to see today&apos;s classes, payments, inquiries, and reviews.</p>
          <AdminLoginForm />
        </Card>
      </main>
    );
  }

  const groupOnly = isGroupStudentAdminSession(session);
  const [data, admin] = await Promise.all([getDashboardData(groupOnly), getAuthenticatedAdmin()]);

  return (
    <main className="min-h-screen bg-lead-soft">
      <AdminPageHeader
        active="dashboard"
        title={groupOnly ? "Group administration" : "Admin dashboard"}
        description={groupOnly ? "Manage group students, batches, and class schedules from one place." : "Start here after login: see today's classes, follow-ups, payments, inquiries, and reviews in one place."}
        userName={admin?.name}
        username={admin?.username}
        logoutAction={logoutAdmin}
      />

      <section className="container-shell grid gap-6 py-8">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <DashboardKpi icon={CalendarClock} label="Today's classes" value={data.todaySessions.length} detail="Scheduled for today" href="/admin/sessions" />
          <DashboardKpi icon={AlertCircle} label="Need attendance" value={data.needsAttendance} detail="Past classes not closed" href="/admin/sessions" tone="rose" />
          {groupOnly ? <DashboardKpi icon={Layers3} label="Active batches" value={data.activeBatches} detail="Current group batches" href="/admin/batches" tone="blue" /> : <DashboardKpi icon={BookOpenCheck} label="Missing journals" value={data.missingJournals} detail="Present or late classes without journals" href="/admin/attendance" tone="blue" />}
          <DashboardKpi icon={Users} label={groupOnly ? "Group students" : "Current students"} value={data.currentStudents} detail="Active registrations" href="/admin/students" tone="blue" />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <Card className="p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-heading text-2xl font-extrabold text-lead-navy">Today&apos;s classes</h2>
                <p className="mt-1 text-sm text-lead-gray">Quick view of sessions scheduled for today.</p>
              </div>
              <Button asChild>
                <a href="/admin/sessions">
                  Open Sessions
                  <ArrowRight className="h-4 w-4" />
                </a>
              </Button>
            </div>
            <div className="mt-5 grid gap-3">
              {data.todaySessions.map((session) => (
                <article key={session.id} className="rounded-lg border border-slate-200 bg-white p-4 transition hover:border-lead-blue">
                  <a href="/admin/sessions" className="focus-ring block rounded-md hover:bg-blue-50">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-lead-navy px-3 py-1 text-xs font-bold uppercase text-white">Meeting {session.meetingNumber}</span>
                    <span className="font-heading font-bold text-lead-navy">{session.studentName}</span>
                    <span className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-bold uppercase text-lead-blue">{session.status}</span>
                  </div>
                  <p className="mt-2 text-sm text-lead-gray">{formatDashboardDateTime(session.sessionDate, session.scheduledAt, session.timeRecorded)}</p>
                  <p className="mt-1 text-sm text-lead-gray">
                    <span className="font-bold text-lead-navy">Teachers:</span> {session.teacherNames.length ? session.teacherNames.join(", ") : "Not assigned"}
                  </p>
                  </a>
                  {session.meetActivity ? <MeetActivityLog activity={session.meetActivity} studentName={session.studentName} /> : null}
                </article>
              ))}
              {!data.todaySessions.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-lead-gray">No classes scheduled for today.</p> : null}
            </div>
          </Card>

          <div className="grid gap-6">
            <Card className="p-5">
              <h2 className="font-heading text-xl font-extrabold text-lead-navy">Quick actions</h2>
              <div className="mt-4 grid gap-3">
                <QuickAction href={groupOnly ? "/admin/sessions?type=group" : "/admin/sessions"} label={groupOnly ? "Schedule group classes" : "Schedule class"} icon={CalendarClock} />
                {groupOnly ? <QuickAction href="/admin/batches" label="Manage batches" icon={Layers3} /> : <QuickAction href="/admin/attendance" label="Open class operations" icon={CalendarCheck} />}
                <QuickAction href="/admin/students" label={groupOnly ? "View group students" : "View students"} icon={Users} />
                {!groupOnly ? <QuickAction href="/admin/inquiries" label="View inquiries" icon={Inbox} /> : null}
              </div>
            </Card>

            {!groupOnly ? <Card className="p-5">
              <h2 className="font-heading text-xl font-extrabold text-lead-navy">Pipeline</h2>
              <div className="mt-4 grid gap-3 text-sm">
                <PipelineItem label="Current students" value={data.currentStudents} href="/admin/students" />
                <PipelineItem label="Trial students" value={data.trialStudents} href="/admin/students/trials" />
                <PipelineItem label="Total inquiries" value={data.newInquiries} href="/admin/inquiries" />
              </div>
            </Card> : null}
          </div>
        </div>

        {!groupOnly ? <div className="grid gap-6">
          <InsightCard
            icon={Inbox}
            title="Latest inquiry"
            href="/admin/inquiries"
            action="Open inquiries"
            empty="No inquiries yet."
            lines={data.latestInquiry ? [data.latestInquiry.name, data.latestInquiry.goal] : []}
          />
        </div> : null}
      </section>
    </main>
  );
}

function normalizeName(value: string) { return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, " ").split(/\s+/).filter(Boolean); }
function isStudentParticipant(participant: string, student: string) {
  const participantWords = new Set(normalizeName(participant));
  const studentWords = normalizeName(student);
  return studentWords.length > 0 && studentWords.filter((word) => participantWords.has(word)).length >= Math.min(2, studentWords.length);
}
function formatMeetTime(value?: string) {
  if (!value || Number.isNaN(new Date(value).getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat("en", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(new Date(value)) + " WIB";
}
function MeetActivityLog({ activity, studentName }: { activity: MeetActivity; studentName: string }) {
  const events: Array<{ time: string; label: string; detail?: string; tone: string }> = [];
  if (activity.actualStartAt) events.push({ time: activity.actualStartAt, label: "Meeting started", tone: "bg-blue-500" });
  for (const participant of activity.participantSessions || []) {
    if (participant.joinedAt) events.push({ time: participant.joinedAt, label: isStudentParticipant(participant.name || "", studentName) ? "Student joined" : "Participant joined", detail: participant.name, tone: "bg-emerald-500" });
    if (participant.leftAt) events.push({ time: participant.leftAt, label: isStudentParticipant(participant.name || "", studentName) ? "Student left" : "Participant left", detail: participant.name, tone: "bg-slate-400" });
  }
  for (const recording of activity.recordingSegments || []) {
    if (recording.startTime) events.push({ time: recording.startTime, label: "Recording started", tone: "bg-rose-500" });
    if (recording.endTime) events.push({ time: recording.endTime, label: "Recording stopped", detail: recording.state === "FILE_GENERATED" ? "File ready" : "Processing", tone: "bg-amber-500" });
  }
  if (activity.actualEndAt) events.push({ time: activity.actualEndAt, label: "Meeting ended", tone: "bg-slate-700" });
  events.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
  if (!events.length) return null;
  return <details className="mt-3 border-t border-slate-100 pt-3">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg bg-blue-50 px-3 py-2 text-sm font-bold text-lead-blue"><span className="inline-flex items-center gap-2"><Radio className="h-4 w-4" />Meet activity · {events.length} event{events.length === 1 ? "" : "s"}</span><span className="text-xs font-semibold text-slate-500">Expand logs</span></summary>
    <div className="mt-3 space-y-1.5 pl-2">{events.map((event, index) => <div key={`${event.time}-${event.label}-${index}`} className="grid grid-cols-[10px_1fr_auto] items-center gap-2 rounded-md px-2 py-1.5 text-xs"><span className={`h-2.5 w-2.5 rounded-full ${event.tone}`} /><span className="font-semibold text-lead-navy">{event.label}{event.detail ? <span className="font-normal text-slate-500"> · {event.detail}</span> : null}</span><time className="font-medium text-slate-500">{formatMeetTime(event.time)}</time></div>)}</div>
    {activity.syncedAt ? <p className="mt-2 text-right text-[11px] text-slate-400">Last synced {formatMeetTime(String(activity.syncedAt))}</p> : null}
  </details>;
}

function DashboardKpi({
  icon: Icon,
  label,
  value,
  detail,
  href,
  tone = "navy"
}: {
  icon: typeof CalendarClock;
  label: string;
  value: number;
  detail: string;
  href: string;
  tone?: "navy" | "rose" | "yellow" | "blue";
}) {
  const toneClassName =
    tone === "rose"
      ? "bg-rose-50 text-rose-700"
      : tone === "yellow"
        ? "bg-yellow-50 text-yellow-800"
        : tone === "blue"
          ? "bg-blue-50 text-lead-blue"
          : "bg-slate-100 text-lead-navy";

  return (
    <a href={href} className="focus-ring rounded-2xl border border-white bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-blue-100">
      <span className={`grid h-12 w-12 place-items-center rounded-xl ${toneClassName}`}>
        <Icon className="h-6 w-6" />
      </span>
      <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em] text-lead-gray">{label}</p>
      <p className="mt-2 font-heading text-4xl font-extrabold text-lead-navy">{value}</p>
      <p className="mt-1 text-sm font-semibold text-lead-gray">{detail}</p>
    </a>
  );
}

function QuickAction({ href, label, icon: Icon }: { href: string; label: string; icon: typeof CalendarClock }) {
  return (
    <a href={href} className="focus-ring flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 font-bold text-lead-navy transition hover:border-lead-blue hover:bg-blue-50">
      <span className="inline-flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-blue-50 text-lead-blue">
          <Icon className="h-5 w-5" />
        </span>
        {label}
      </span>
      <ArrowRight className="h-4 w-4 text-lead-gray" />
    </a>
  );
}

function PipelineItem({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <a href={href} className="focus-ring flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3 font-semibold text-lead-gray transition hover:bg-blue-50 hover:text-lead-blue">
      <span>{label}</span>
      <span className="font-heading text-lg font-extrabold text-lead-navy">{value}</span>
    </a>
  );
}

function InsightCard({
  icon: Icon,
  title,
  lines,
  empty,
  href,
  action
}: {
  icon: typeof Inbox;
  title: string;
  lines: string[];
  empty: string;
  href: string;
  action: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-lead-blue">
            <Icon className="h-5 w-5" />
          </span>
          <h2 className="mt-4 font-heading text-xl font-extrabold text-lead-navy">{title}</h2>
        </div>
        <Button asChild variant="secondary" size="sm">
          <a href={href}>{action}</a>
        </Button>
      </div>
      {lines.length ? (
        <div className="mt-4 rounded-lg bg-slate-50 p-4">
          <p className="font-heading font-bold text-lead-navy">{lines[0]}</p>
          <p className="mt-2 text-sm leading-6 text-lead-gray">{lines[1]}</p>
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-lead-gray">{empty}</p>
      )}
    </Card>
  );
}
