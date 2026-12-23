import { LiveSearchInput } from "@/components/live-search-input";
import { cookies } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import type { Metadata } from "next";
import type { Filter, WithId } from "mongodb";
import { CalendarCheck, CalendarClock, Gamepad2, LogOut, NotebookPen, Search, Users } from "lucide-react";
import { generateTeacherGamesLink, logoutTeacher, requestClassReschedule, saveTeacherAttendance, saveTeacherMonthlyAssessment } from "@/app/teacher/actions";
import { TeacherLoginForm } from "@/app/teacher/login-form";
import { FlowerCelebration } from "@/app/teacher/flower-celebration";
import { TeacherPortalTabs } from "@/app/teacher/teacher-tabs";
import { TeacherHeaderAvatar, TeacherMoodControl } from "@/app/teacher/teacher-classroom-preview";
import { TeacherAvatarOnboarding } from "@/app/teacher/teacher-avatar-onboarding";
import { GameSessionLink } from "@/app/admin/sessions/game-session-link";
import { ActionFeedbackForm } from "@/components/admin/action-feedback-form";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getStudentAttendanceCollectionName, attendanceStatuses, type AttendanceStatus } from "@/lib/attendance";
import {
  assessmentAttendanceStatuses,
  getMonthlyAssessmentsCollectionName,
  type AssessmentAttendanceStatus,
  type AssessmentGrade,
  type MeetingAssessmentInput
} from "@/lib/assessments";
import { getRecordBillingPeriod } from "@/lib/billing-periods";
import { getBatchClassSessionsCollectionName, hasBatchAttendanceOpened, hasBatchClassEnded, type BatchClassSessionDocument } from "@/lib/batch-class-sessions";
import {
  getClassSessionsCollectionName,
  getClassAttendanceOpensAt,
  getScheduledAt,
  getComputedClassSessionStatus,
  type ClassSessionDocument,
  type ComputedClassSessionStatus
} from "@/lib/class-sessions";
import { getGameSessionUrl, getGameSessionsCollectionName, isGameSessionExpired, type GameSessionDocument } from "@/lib/game-sessions";
import { getMongoDb } from "@/lib/mongodb";
import { classModeOptions, getActiveStudentFilter, getStudentRegistrationCollectionName } from "@/lib/student-registration";
import { getBatchesCollectionName } from "@/lib/assessments";
import {
  isValidTeacherSession,
  TEACHER_ID_COOKIE,
  TEACHER_SESSION_COOKIE
} from "@/lib/teacher-auth";
import { getEmployeeTeacherById } from "@/lib/teachers";
import { getTeacherEngagementCollectionName, type TeacherEngagementDocument } from "@/lib/teacher-engagement";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teacher Portal | LEAD",
  robots: { index: false, follow: false }
};

type AttendanceDocument = {
  studentId?: string;
  studentName?: string;
  courseJoined?: string;
  classType?: string;
  classMode?: string;
  meetingNumber?: number;
  meetingDate?: string;
  billingMonth?: number;
  billingYear?: number;
  status?: AttendanceStatus;
  notes?: string;
  teacherIds?: string[];
  teacherNames?: string[];
  updatedAt?: Date;
};

type StudentDocument = {
  studentId?: string;
  studentName?: string;
  courseJoined?: string;
  classType?: string;
  classMode?: string;
  activeBatchId?: string;
};

type BatchDocument = {
  batchName?: string;
  program?: string;
  teacherId?: string;
  teacherName?: string;
  days?: string;
  time?: string;
  status?: "active" | "archived";
};

type AssessmentRatings = {
  communication: {
    speaking: number;
    pronunciation: number;
    fluency: number;
  };
  englishSkills: {
    vocabulary: number;
    grammar: number;
  };
  creativity: {
    originalIdeas: number;
    storytelling: number;
    rolePlay: number;
  };
  learningHabits: {
    homework: number;
    respect: number;
  };
};

type AssessmentDocument = {
  studentId?: string;
  batchId?: string;
  batchName?: string;
  month?: number;
  year?: number;
  status?: string;
  meetings?: MeetingAssessmentInput[];
  attendance?: { attendancePercentage?: number; completedMeetings?: number; grade?: AssessmentGrade };
  participation?: { totalStars?: number; grade?: AssessmentGrade };
  communication?: { score?: number; grade?: AssessmentGrade };
  englishSkills?: { score?: number; grade?: AssessmentGrade };
  creativity?: { score?: number; grade?: AssessmentGrade };
  learningHabits?: { score?: number; grade?: AssessmentGrade };
  overall?: { score?: number; grade?: AssessmentGrade };
  ratings?: AssessmentRatings;
  teacherComments?: { en?: string; id?: string };
};

type TeacherSession = {
  id: string;
  studentId: string;
  studentName: string;
  courseJoined: string;
  classType: string;
  classMode: string;
  meetingNumber: number;
  sessionDate: string;
  scheduledAt: string;
  endsAt: string;
  status: ComputedClassSessionStatus;
  rescheduleRequested: boolean;
  rescheduleRequestReason: string;
  gameLink: { url: string; expiresAt: string } | null;
};

type TeacherAttendance = {
  id: string;
  studentName: string;
  studentId: string;
  meetingNumber: number;
  meetingDate: string;
  status: AttendanceStatus;
  notes: string;
  courseJoined: string;
  classType: string;
  classMode: string;
  updatedAt: Date | null;
};

type TeacherStudentSummary = {
  studentId: string;
  studentName: string;
  courseJoined: string;
  classType: string;
  classMode: string;
  attendanceCount: number;
};

type TeacherBatch = {
  id: string;
  batchName: string;
  program: string;
  days: string;
  time: string;
  students: TeacherBatchStudent[];
};

type TeacherBatchStudent = {
  studentId: string;
  studentName: string;
  classMode: string;
  assessmentStatus: string;
  attendancePercentage: number | null;
  completedMeetings: number;
  participationStars: number;
  overallGrade: AssessmentGrade | "";
  overallScore: number | null;
};

type TeacherAssessment = {
  id: string;
  studentId: string;
  batchId: string;
  batchName: string;
  month: number;
  year: number;
  status: string;
  meetings: MeetingAssessmentInput[];
  ratings: AssessmentRatings;
  teacherCommentEn: string;
  teacherCommentId: string;
};

function formatDate(value: string) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta"
  }).format(new Date(value));
}

function formatTime(value: string) {
  if (!value) return "Not set";
  return new Intl.DateTimeFormat("en", {
    timeStyle: "short",
    timeZone: "Asia/Jakarta"
  }).format(new Date(value));
}

function formatTimeRange(startValue: string, endValue: string) {
  if (!startValue && !endValue) return "Time not set";
  if (!endValue) return `${formatTime(startValue)} WIB`;
  return `${formatTime(startValue)} - ${formatTime(endValue)} WIB`;
}

function getTodayJakarta() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function currentJakartaMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit"
  }).formatToParts(new Date());

  return {
    month: Number(parts.find((part) => part.type === "month")?.value || new Date().getMonth() + 1),
    year: Number(parts.find((part) => part.type === "year")?.value || new Date().getFullYear())
  };
}

function monthName(month: number, year: number) {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta"
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function numberParam(value: string | string[] | undefined, fallback: number) {
  const parsed = Number(firstParam(value));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function statusClassName(status: ComputedClassSessionStatus | AttendanceStatus) {
  if (status === "Completed" || status === "Present") return "bg-emerald-50 text-emerald-700";
  if (status === "Needs Attendance" || status === "Absent") return "bg-rose-50 text-rose-700";
  if (status === "Late") return "bg-yellow-50 text-yellow-800";
  return "bg-blue-50 text-lead-blue";
}

function summaryTextClassName(status: AttendanceStatus) {
  if (status === "Present") return "text-emerald-600";
  if (status === "Absent") return "text-rose-600";
  if (status === "Late") return "text-yellow-700";
  return "text-slate-600";
}

function countStatus(attendance: TeacherAttendance[], status: AttendanceStatus) {
  return attendance.filter((record) => record.status === status).length;
}

function getCurrentCourseAttendance(attendance: TeacherAttendance[]) {
  const latestMeetingOne = attendance
    .filter((record) => record.meetingNumber === 1 && record.meetingDate)
    .sort((left, right) => right.meetingDate.localeCompare(left.meetingDate))[0];

  if (!latestMeetingOne?.meetingDate) return attendance;
  return attendance.filter((record) => record.meetingDate >= latestMeetingOne.meetingDate);
}

function gradeClassName(grade: AssessmentGrade | "") {
  if (grade === "A") return "bg-emerald-50 text-emerald-700";
  if (grade === "B") return "bg-yellow-50 text-yellow-800";
  if (grade === "C") return "bg-rose-50 text-rose-700";
  return "bg-slate-100 text-slate-600";
}

function normalizeGrade(grade: unknown): AssessmentGrade | "" {
  return grade === "A" || grade === "B" || grade === "C" ? grade : "";
}

function starFromScore(score: number | undefined) {
  if (!score) return 3;
  return Math.max(1, Math.min(5, Math.round(score / 20)));
}

function defaultRatingsFromAssessment(assessment?: AssessmentDocument | null): AssessmentRatings {
  return {
    communication: {
      speaking: assessment?.ratings?.communication?.speaking || starFromScore(assessment?.communication?.score),
      pronunciation: assessment?.ratings?.communication?.pronunciation || starFromScore(assessment?.communication?.score),
      fluency: assessment?.ratings?.communication?.fluency || starFromScore(assessment?.communication?.score)
    },
    englishSkills: {
      vocabulary: assessment?.ratings?.englishSkills?.vocabulary || starFromScore(assessment?.englishSkills?.score),
      grammar: assessment?.ratings?.englishSkills?.grammar || starFromScore(assessment?.englishSkills?.score)
    },
    creativity: {
      originalIdeas: assessment?.ratings?.creativity?.originalIdeas || starFromScore(assessment?.creativity?.score),
      storytelling: assessment?.ratings?.creativity?.storytelling || starFromScore(assessment?.creativity?.score),
      rolePlay: assessment?.ratings?.creativity?.rolePlay || starFromScore(assessment?.creativity?.score)
    },
    learningHabits: {
      homework: assessment?.ratings?.learningHabits?.homework || starFromScore(assessment?.learningHabits?.score),
      respect: assessment?.ratings?.learningHabits?.respect || starFromScore(assessment?.learningHabits?.score)
    }
  };
}

function defaultMeetingsFromAssessment(assessment?: TeacherAssessment | null) {
  return Array.from({ length: 12 }, (_, index) => {
    const meeting = assessment?.meetings[index];

    return {
      attendance: meeting?.attendance || "Present",
      participationStars: meeting?.participationStars ?? 3,
      minutesLate: meeting?.minutesLate ?? 0
    };
  }) as Array<{
    attendance: AssessmentAttendanceStatus;
    participationStars: number;
    minutesLate: number;
  }>;
}

async function getAuthenticatedTeacher() {
  const cookieStore = await cookies();
  const teacherId = cookieStore.get(TEACHER_ID_COOKIE)?.value || "";
  const session = cookieStore.get(TEACHER_SESSION_COOKIE)?.value || "";

  const db = await getMongoDb();
  const teacher = await getEmployeeTeacherById(db, teacherId);

  if (!teacher?.username || !isValidTeacherSession(teacher.id, teacher.username, session)) {
    return null;
  }

  return { id: teacher.id, name: teacher.name };
}

async function getTeacherPortalData(teacherId: string, month: number, year: number) {
  const db = await getMongoDb();
  const [sessionDocs, attendanceDocs, activeStudentDocs, gameSessionDocs, batchDocs, studentDocs, assessmentDocs, journalMissingCount] = await Promise.all([
    db
      .collection<ClassSessionDocument>(getClassSessionsCollectionName())
      .find({ teacherIds: teacherId })
      .sort({ scheduledAt: 1, createdAt: 1 })
      .limit(200)
      .toArray() as Promise<WithId<ClassSessionDocument>[]>,
    db
      .collection<AttendanceDocument>(getStudentAttendanceCollectionName())
      .find({ teacherIds: teacherId })
      .sort({ meetingDate: -1, updatedAt: -1 })
      .limit(300)
      .toArray() as Promise<WithId<AttendanceDocument>[]>,
    db
      .collection<StudentDocument>(getStudentRegistrationCollectionName())
      .find(getActiveStudentFilter())
      .project({ studentId: 1 })
      .limit(5000)
      .toArray() as Promise<WithId<StudentDocument>[]>,
    db
      .collection<GameSessionDocument>(getGameSessionsCollectionName())
      .find({ gameType: "games-hub" })
      .sort({ updatedAt: -1 })
      .limit(500)
      .toArray(),
    db
      .collection<BatchDocument>(getBatchesCollectionName())
      .find({ teacherId, status: { $ne: "archived" } })
      .sort({ startDate: -1 })
      .limit(50)
      .toArray() as Promise<WithId<BatchDocument>[]>,
    db
      .collection<StudentDocument>(getStudentRegistrationCollectionName())
      .find({
        $and: [
          getActiveStudentFilter(),
          { classType: { $in: ["Basic Group", "Standard/Buddy"] } },
          { activeBatchId: { $exists: true, $ne: "" } }
        ]
      })
      .sort({ studentName: 1 })
      .limit(1000)
      .toArray() as Promise<WithId<StudentDocument>[]>,
    db
      .collection<AssessmentDocument>(getMonthlyAssessmentsCollectionName())
      .find({ teacherId, month, year })
      .limit(2000)
      .toArray() as Promise<WithId<AssessmentDocument>[]>,
    db
      .collection<AttendanceDocument>(getStudentAttendanceCollectionName())
      .countDocuments({
        teacherIds: teacherId,
        $or: [
          { notes: { $exists: false } },
          { notes: null },
          { notes: "" },
          { notes: { $regex: "^\\s*$" } }
        ]
      } as Filter<AttendanceDocument>)
  ]);
  const activeStudentIds = new Set(activeStudentDocs.map((student) => student.studentId || "").filter(Boolean));
  const attendanceKeys = new Set(
    attendanceDocs.map((doc) => {
      const period = getRecordBillingPeriod(doc);
      return `${doc.studentId || ""}:${doc.meetingNumber || 0}:${period.billingPeriod}`;
    })
  );
  const gameSessionsByClassId = new Map(
    gameSessionDocs
      .filter((doc) => doc.classSessionId && doc.token && !isGameSessionExpired(doc.expiresAt))
      .map((doc) => [
        doc.classSessionId || "",
        {
          url: getGameSessionUrl(doc.token || ""),
          expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : ""
        }
      ])
  );

  const sessions: TeacherSession[] = sessionDocs.flatMap((doc) => {
    const studentId = doc.studentId || "";
    const meetingNumber = doc.meetingNumber || 0;
    const period = getRecordBillingPeriod(doc);
    const attendanceKey = `${studentId}:${meetingNumber}:${period.billingPeriod}`;
    const scheduledAt = doc.scheduledAt || getScheduledAt(doc.sessionDate || "", doc.startTime || "");

    if (!activeStudentIds.has(studentId) || doc.status === "Completed" || attendanceKeys.has(attendanceKey)) {
      return [];
    }

    return [{
      id: doc._id.toString(),
      studentId,
      studentName: doc.studentName || "Student",
      courseJoined: doc.courseJoined || "",
      classType: doc.classType || "",
      classMode: doc.classMode || "Online",
      meetingNumber,
      sessionDate: doc.sessionDate || "",
      scheduledAt,
      endsAt: doc.endsAt || "",
      status: getComputedClassSessionStatus({
        status: doc.status,
        scheduledAt,
        endsAt: doc.endsAt,
        hasAttendance: attendanceKeys.has(attendanceKey)
      }),
      rescheduleRequested: Boolean(doc.rescheduleRequested),
      rescheduleRequestReason: doc.rescheduleRequestReason || "",
      gameLink: gameSessionsByClassId.get(doc._id.toString()) || null
    }];
  });

  const teacherBatchIds = new Set(batchDocs.map((doc) => doc._id.toString()));
  const assessmentByStudent = new Map(assessmentDocs.map((doc) => [doc.studentId || "", doc]));

  const recentAttendance = attendanceDocs.map((doc) => ({
    id: doc._id.toString(),
    studentName: doc.studentName || "Student",
    studentId: doc.studentId || "",
    meetingNumber: doc.meetingNumber || 0,
    meetingDate: doc.meetingDate || "",
    status: doc.status || "Present",
    notes: doc.notes || "",
    courseJoined: doc.courseJoined || "",
    classType: doc.classType || "",
    classMode: doc.classMode || "",
    updatedAt: doc.updatedAt || null
  }));
  const studentsById = new Map<string, TeacherStudentSummary>();

  for (const record of recentAttendance) {
    if (!record.studentId || !activeStudentIds.has(record.studentId)) continue;
    const existing = studentsById.get(record.studentId);
    studentsById.set(record.studentId, {
      studentId: record.studentId,
      studentName: record.studentName,
      courseJoined: record.courseJoined,
      classType: record.classType,
      classMode: record.classMode,
      attendanceCount: (existing?.attendanceCount || 0) + 1
    });
  }

  for (const session of sessions) {
    if (!session.studentId || studentsById.has(session.studentId)) continue;
    studentsById.set(session.studentId, {
      studentId: session.studentId,
      studentName: session.studentName,
      courseJoined: session.courseJoined,
      classType: session.classType,
      classMode: session.classMode,
      attendanceCount: 0
    });
  }

  return {
    sessions,
    recentAttendance,
    journalMissingCount,
    students: Array.from(studentsById.values()).sort((a, b) => a.studentName.localeCompare(b.studentName)),
    batches: batchDocs.map((doc) => {
      const batchId = doc._id.toString();
      const students = studentDocs
        .filter((student) => student.activeBatchId === batchId && teacherBatchIds.has(student.activeBatchId || ""))
        .map((student) => {
          const assessment = assessmentByStudent.get(student.studentId || "");

          return {
            studentId: student.studentId || "",
            studentName: student.studentName || "Student",
            classMode: student.classMode || "Online",
            assessmentStatus: assessment?.status || "Not started",
            attendancePercentage: assessment?.attendance?.attendancePercentage ?? null,
            completedMeetings: assessment?.attendance?.completedMeetings || 0,
            participationStars: assessment?.participation?.totalStars || 0,
            overallGrade: normalizeGrade(assessment?.overall?.grade),
            overallScore: assessment?.overall?.score ?? null
          };
        });

      return {
        id: batchId,
        batchName: doc.batchName || "Batch",
        program: doc.program || "",
        days: doc.days || "",
        time: doc.time || "",
        students
      };
    }),
    assessments: assessmentDocs.map((assessment) => ({
      id: assessment._id.toString(),
      studentId: assessment.studentId || "",
      batchId: assessment.batchId || "",
      batchName: assessment.batchName || "",
      month: assessment.month || month,
      year: assessment.year || year,
      status: assessment.status || "Not started",
      meetings: assessment.meetings || [],
      ratings: defaultRatingsFromAssessment(assessment),
      teacherCommentEn: assessment.teacherComments?.en || "",
      teacherCommentId: assessment.teacherComments?.id || ""
    }))
  };
}

export default async function TeacherPortalPage({
  searchParams
}: {
  searchParams?: Promise<{
    assessmentBatchId?: string | string[];
    assessmentStudentId?: string | string[];
    assessmentMonth?: string | string[];
    assessmentYear?: string | string[];
    q?: string | string[];
    studentId?: string | string[];
  }>;
}) {
  noStore();
  const resolvedSearchParams = await searchParams;
  const teacher = await getAuthenticatedTeacher();

  if (!teacher) {
    return (
      <main className="grid min-h-screen place-items-center bg-[linear-gradient(135deg,#eff6ff_0%,#ffffff_50%,#fff7d6_100%)] px-4 py-10">
        <Card className="w-full max-w-md p-8 shadow-soft">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-lead-blue">LEAD Teacher</p>
          <h1 className="mt-4 font-heading text-3xl font-extrabold text-lead-navy">Teacher portal</h1>
          <p className="mt-3 leading-7 text-lead-gray">Sign in to see your classes, mark attendance, write journal notes, and generate games links.</p>
          <TeacherLoginForm />
        </Card>
      </main>
    );
  }

  const currentPeriod = currentJakartaMonth();
  const selectedAssessmentMonth = numberParam(resolvedSearchParams?.assessmentMonth, currentPeriod.month);
  const selectedAssessmentYear = numberParam(resolvedSearchParams?.assessmentYear, currentPeriod.year);
  const selectedAssessmentBatchId = firstParam(resolvedSearchParams?.assessmentBatchId);
  const selectedAssessmentStudentId = firstParam(resolvedSearchParams?.assessmentStudentId);
  const searchQuery = firstParam(resolvedSearchParams?.q);
  const selectedAttendanceStudentId = firstParam(resolvedSearchParams?.studentId);
  const data = await getTeacherPortalData(teacher.id, selectedAssessmentMonth, selectedAssessmentYear);
  const today = getTodayJakarta();
  const db = await getMongoDb();
  const engagement = await db.collection<TeacherEngagementDocument>(getTeacherEngagementCollectionName()).findOne({ teacherId: teacher.id });
  const needsAvatarSetup = !engagement?.avatarPresentation;
  const needsDailyMood = engagement?.moodDate !== today;
  const pendingGroupSessions = await db.collection<BatchClassSessionDocument>(getBatchClassSessionsCollectionName())
    .find({ teacherId: teacher.id, status: "Scheduled", attendanceMarked: { $ne: true } })
    .sort({ sessionDate: 1, startTime: 1, meetingNumber: 1 }).toArray();
  const todaysGroupSessions = pendingGroupSessions.filter((session) => session.sessionDate === today);
  const missedGroupSessions = pendingGroupSessions.filter((session) => session.sessionDate < today);
  const groupAttendanceNeeded = pendingGroupSessions.filter((session) => hasBatchClassEnded(session)).length;
  const todaysSessions = data.sessions.filter((session) => session.sessionDate === today);
  const missedSessions = data.sessions.filter((session) => session.sessionDate < today);
  const rescheduleRequestCount = data.sessions.filter((session) => session.rescheduleRequested).length + pendingGroupSessions.filter((session) => session.rescheduleRequested).length;
  const attendanceNeededSessions = data.sessions.filter((session) => session.status === "Needs Attendance");
  const attendanceNeededCount = attendanceNeededSessions.length + groupAttendanceNeeded;
  const selectedBatch = data.batches.find((batch) => batch.id === selectedAssessmentBatchId);
  const selectedStudent = selectedBatch?.students.find((student) => student.studentId === selectedAssessmentStudentId);
  const selectedAssessment = data.assessments.find(
    (assessment) =>
      assessment.studentId === selectedAssessmentStudentId &&
      assessment.batchId === selectedAssessmentBatchId &&
      assessment.month === selectedAssessmentMonth &&
      assessment.year === selectedAssessmentYear
  );
  const selectedAssessmentMeetings = defaultMeetingsFromAssessment(selectedAssessment);
  const selectedAssessmentRatings = selectedAssessment?.ratings || defaultRatingsFromAssessment();
  const isAssessmentReadyToEdit = Boolean(selectedBatch && selectedStudent);
  const studentSearch = searchQuery.trim();
  const studentSearchRegex = studentSearch ? new RegExp(escapeRegex(studentSearch), "i") : null;
  const visibleStudents = studentSearchRegex
    ? data.students.filter((student) =>
        studentSearchRegex.test(student.studentId) ||
        studentSearchRegex.test(student.studentName) ||
        studentSearchRegex.test(student.courseJoined) ||
        studentSearchRegex.test(student.classMode)
      )
    : data.students;
  const selectedAttendanceStudent =
    visibleStudents.find((student) => student.studentId === selectedAttendanceStudentId) ||
    data.students.find((student) => student.studentId === selectedAttendanceStudentId) ||
    visibleStudents[0] ||
    null;
  const selectedStudentAttendance = selectedAttendanceStudent
    ? data.recentAttendance.filter((record) => record.studentId === selectedAttendanceStudent.studentId)
    : [];
  const currentCourseAttendance = getCurrentCourseAttendance(selectedStudentAttendance);

  return (
    <main className="min-h-screen bg-lead-soft">
      <FlowerCelebration teacherId={teacher.id} attendanceCount={attendanceNeededCount} journalCount={data.journalMissingCount} />
      {needsAvatarSetup || needsDailyMood ? <TeacherAvatarOnboarding teacherName={teacher.name} profile={engagement} needsAvatar={needsAvatarSetup} needsMood={needsDailyMood} /> : null}
      <header className="border-b border-blue-100 bg-[linear-gradient(135deg,#eff6ff_0%,#ffffff_48%,#fff7d6_100%)]">
        <div className="container-shell flex flex-col gap-4 py-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-center gap-4">
            <TeacherHeaderAvatar teacherName={teacher.name} profile={engagement} />
            <div>
            <p className="inline-flex items-center gap-2 rounded-lg border border-blue-100 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-lead-blue shadow-[0_8px_24px_rgba(37,99,235,0.08)]">
              <NotebookPen className="h-4 w-4" />
              LEAD Teacher
            </p>
            <h1 className="mt-4 font-heading text-3xl font-extrabold tracking-tight text-lead-navy sm:text-4xl">
              Welcome, {teacher.name}
            </h1>
            <p className="mt-3 text-sm leading-6 text-lead-gray">
              Your teaching command center: classes, attendance, journal notes, games links, and batch overview.
            </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 lg:pt-2">
            <TeacherMoodControl profile={engagement} />
            <form action={logoutTeacher}>
              <Button type="submit" variant="secondary">
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
            </form>
          </div>
        </div>
        <TeacherPortalTabs active="attendance" />
      </header>

      <section className="container-shell grid gap-6 py-8">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <TeacherKpi icon={CalendarClock} label="Today" value={todaysSessions.length + todaysGroupSessions.length} detail="Private and group classes today" />
          <TeacherKpi icon={CalendarCheck} label="Needs Attendance" value={attendanceNeededCount} detail="Private and group classes waiting" tone="rose" />
          <TeacherKpi icon={CalendarCheck} label="Missed" value={missedSessions.length} detail="Past unmarked classes" tone="rose" />
          <TeacherKpi icon={NotebookPen} label="Journal Missing" value={data.journalMissingCount} detail="Attendance records needing journal" tone="rose" />
          <TeacherKpi icon={NotebookPen} label="Recent Records" value={data.recentAttendance.length} detail="Your latest attendance entries" tone="blue" />
          <TeacherKpi icon={CalendarClock} label="Reschedule Sent" value={rescheduleRequestCount} detail="Waiting for admin decision" tone="blue" />
        </div>

        {attendanceNeededSessions.length ? <TeacherAttendanceNeededCard sessions={attendanceNeededSessions.slice(0, 5)} total={attendanceNeededSessions.length} /> : null}

        <section className="grid gap-6">
          <div className="grid gap-6 xl:grid-cols-2">
            <TeacherSessionList
              id="teacher-class-queue"
              title="Today's Class Queue"
              description="Only today's classes assigned to you appear here. Times are Indonesia WIB."
              badge={`${todaysSessions.length + todaysGroupSessions.length} today`}
              sessions={todaysSessions}
              groupSessions={todaysGroupSessions}
              emptyText="No classes assigned to you for today."
            />
            <TeacherSessionList
              title="Missed Attendance"
              description="Past assigned classes that still do not have attendance. Future scheduled classes stay hidden."
              badge={`${missedSessions.length + missedGroupSessions.length} missed`}
              sessions={missedSessions}
              groupSessions={missedGroupSessions}
              emptyText="No missed attendance. Nice and clean."
              urgent
            />
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-[0.9fr_1.1fr]">
            <div className="grid gap-6 xl:sticky xl:top-6 xl:self-start">
              <Card className="p-4">
                <form action="/teacher" className="flex flex-col gap-3 md:flex-row">
                  <label className="relative flex-1">
                    <span className="sr-only">Search students</span>
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-lead-gray" />
                    <LiveSearchInput
                      name="q"
                      defaultValue={searchQuery}
                      placeholder="Search student, ID, course, mode..."
                      className="focus-ring h-12 w-full rounded-lg border border-slate-200 bg-white pl-12 pr-4 text-sm text-lead-navy"
                    />
                  </label>
                  <Button type="submit" size="lg">
                    <Search className="h-4 w-4" />
                    Search
                  </Button>
                </form>
              </Card>

              <Card className="p-5 xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto">
                <h2 className="font-heading text-xl font-bold text-lead-navy">Select student</h2>
                <p className="mt-1 text-sm text-lead-gray">Students shown here are from your scheduled or marked classes.</p>
                <div className="mt-4 grid gap-3">
                  {visibleStudents.map((student) => (
                    <a
                      key={student.studentId}
                      href={`/teacher?studentId=${encodeURIComponent(student.studentId)}${searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ""}`}
                      className={`focus-ring rounded-lg border p-4 transition hover:border-lead-blue hover:bg-blue-50 ${
                        selectedAttendanceStudent?.studentId === student.studentId ? "border-lead-blue bg-blue-50" : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-lead-navy px-3 py-1 text-xs font-bold uppercase text-white">{student.studentId || "No ID"}</span>
                        <span className="font-heading font-bold text-lead-navy">{student.studentName}</span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-lead-gray">{student.courseJoined || "Course not set"} / {student.classType || "Class type not set"} / {student.classMode || "Mode not set"}</p>
                      <p className="mt-1 text-xs text-lead-gray">{student.attendanceCount} attendance record{student.attendanceCount === 1 ? "" : "s"}</p>
                    </a>
                  ))}
                  {!visibleStudents.length ? <p className="rounded-lg bg-white p-4 text-sm text-lead-gray">No students found.</p> : null}
                </div>
              </Card>
            </div>

            <div className="grid gap-6">
              {selectedAttendanceStudent ? (
                <>
                  <Card className="p-5">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className="font-heading text-2xl font-bold text-lead-navy">{selectedAttendanceStudent.studentName}</h2>
                          <span className="rounded-lg bg-lead-navy px-3 py-1 text-xs font-bold uppercase text-white">{selectedAttendanceStudent.studentId}</span>
                        </div>
                        <p className="mt-2 text-sm font-semibold text-lead-gray">
                          {selectedAttendanceStudent.courseJoined || "Course not set"} / {selectedAttendanceStudent.classType || "Class type not set"} / {selectedAttendanceStudent.classMode || "Mode not set"}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm font-bold md:text-right">
                        {attendanceStatuses.map((status) => (
                          <p key={status} className={summaryTextClassName(status)}>
                            {status}: {countStatus(currentCourseAttendance, status)}
                          </p>
                        ))}
                        <p className="col-span-2 mt-1 text-xs font-semibold text-lead-gray">Current course phase · resets from the latest Meeting 1</p>
                      </div>
                    </div>
                  </Card>

                  <Card className="p-5">
                    <h2 className="font-heading text-xl font-bold text-lead-navy">Attendance History</h2>
                    <p className="mt-2 text-sm text-lead-gray">Read-only history for this student. Mark attendance from scheduled classes above.</p>
                    <div className="mt-5 grid gap-4">
                      {selectedStudentAttendance.map((record) => (
                        <div key={record.id} className="rounded-lg border border-slate-200 bg-white p-4">
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-heading font-bold text-lead-navy">Meeting {record.meetingNumber}</h3>
                                <span className={`rounded-lg px-3 py-1 text-xs font-bold uppercase ${statusClassName(record.status)}`}>{record.status}</span>
                                <span className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-bold uppercase text-lead-blue">{record.classMode || "Mode not set"}</span>
                              </div>
                              <p className="mt-2 text-sm text-lead-gray">{formatDate(record.meetingDate)}</p>
                              <p className="mt-1 text-sm text-lead-gray">{record.courseJoined || "Course not set"} / {record.classType || "Class type not set"}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                      {!selectedStudentAttendance.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-lead-gray">No attendance records yet for this student.</p> : null}
                    </div>
                  </Card>
                </>
              ) : (
                <Card className="p-8 text-center">
                  <h2 className="font-heading text-2xl font-bold text-lead-navy">Choose a student</h2>
                  <p className="mt-3 text-lead-gray">Search or select a student to review attendance.</p>
                </Card>
              )}
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}

function TeacherKpi({
  icon: Icon,
  label,
  value,
  detail,
  tone = "navy"
}: {
  icon: typeof CalendarClock;
  label: string;
  value: number;
  detail: string;
  tone?: "navy" | "rose" | "blue";
}) {
  const toneClassName =
    tone === "rose"
      ? "bg-rose-50 text-rose-700"
      : tone === "blue"
        ? "bg-blue-50 text-lead-blue"
        : "bg-slate-100 text-lead-navy";

  return (
    <Card className="p-5">
      <span className={`grid h-11 w-11 place-items-center rounded-xl ${toneClassName}`}>
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-5 text-sm font-bold uppercase tracking-[0.12em] text-lead-gray">{label}</p>
      <p className="mt-2 font-heading text-4xl font-extrabold text-lead-navy">{value}</p>
      <p className="mt-1 text-sm font-semibold text-lead-gray">{detail}</p>
    </Card>
  );
}

function TeacherAttendanceNeededCard({ sessions, total }: { sessions: TeacherSession[]; total: number }) {
  return (
    <Card className="border-rose-100 bg-rose-50 p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-rose-700">
            <CalendarClock className="h-4 w-4" />
            Attendance needed
          </p>
          <h2 className="mt-2 font-heading text-2xl font-bold text-lead-navy">
            {total} class{total === 1 ? "" : "es"} waiting for attendance
          </h2>
          <div className="mt-3 grid gap-2 text-sm text-lead-gray">
            {sessions.map((session) => (
              <p key={session.id}>
                <span className="font-bold text-lead-navy">{session.studentName}</span> / Meeting {session.meetingNumber} / {formatDate(session.scheduledAt)} / {formatTimeRange(session.scheduledAt, session.endsAt)}
              </p>
            ))}
          </div>
          {total > sessions.length ? (
            <p className="mt-3 text-xs font-semibold text-rose-700">Showing first {sessions.length}. Check the queue below for the full list.</p>
          ) : null}
        </div>
        <a href="#teacher-class-queue" className="focus-ring inline-flex rounded-lg bg-lead-blue px-4 py-3 text-sm font-bold text-white shadow-soft transition hover:bg-blue-700">
          Open Queue
        </a>
      </div>
    </Card>
  );
}

function TeacherSessionList({
  id,
  title,
  description,
  badge,
  sessions,
  emptyText,
  groupSessions = [],
  urgent = false
}: {
  id?: string;
  title: string;
  description: string;
  badge: string;
  sessions: TeacherSession[];
  groupSessions?: WithId<BatchClassSessionDocument>[];
  emptyText: string;
  urgent?: boolean;
}) {
  return (
    <Card id={id} className={`scroll-mt-6 p-5 ${urgent && sessions.length ? "border-rose-200" : ""}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-heading text-2xl font-extrabold text-lead-navy">{title}</h2>
          <p className="mt-1 text-sm text-lead-gray">{description}</p>
        </div>
        <span className={`w-fit rounded-lg px-3 py-2 text-sm font-bold ${urgent && sessions.length ? "bg-rose-50 text-rose-700" : "bg-blue-50 text-lead-blue"}`}>
          {badge}
        </span>
      </div>

      <div className="mt-5 grid gap-4">
        {groupSessions.map((session) => {
          const ready = hasBatchAttendanceOpened(session);
          const overdue = hasBatchClassEnded(session);
          return <div key={session._id.toString()} className="rounded-xl border border-blue-200 bg-blue-50/40 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-lg font-bold text-lead-navy">{session.batchName}</h3>
              <span className="rounded-lg bg-blue-100 px-3 py-1 text-xs font-bold text-lead-blue">Group Class</span>
              <span className={`rounded-lg px-3 py-1 text-xs font-bold ${overdue ? "bg-rose-50 text-rose-700" : ready ? "bg-blue-100 text-lead-blue" : "bg-slate-100 text-slate-700"}`}>{overdue ? "Needs Attendance" : ready ? "Attendance Open" : "Scheduled"}</span>
            </div>
            <p className="mt-2 text-sm text-lead-gray">Meeting {session.meetingNumber} / {session.startTime} - {session.endTime} WIB / {session.studentSnapshot.length} students</p>
            <p className="mt-1 text-sm text-lead-gray">{session.program}{session.topic ? ` / ${session.topic}` : ""}</p>
            <Button asChild size="sm" variant="secondary" className="mt-3"><a href={ready ? `/teacher/group-classes#group-session-${session._id.toString()}` : "/teacher/group-classes#group-schedules"}>{ready ? "Mark Group Attendance" : "View Group Class"}</a></Button>
            {!ready ? <p className="mt-2 text-xs text-lead-gray">Attendance opens 30 minutes after the class starts.</p> : null}
            <RescheduleRequestPanel sessionId={session._id.toString()} sessionType="group" requested={Boolean(session.rescheduleRequested)} reason={session.rescheduleRequestReason || ""} />
          </div>;
        })}
        {sessions.map((session) => (
          <TeacherSessionCard key={session.id} session={session} />
        ))}
        {!sessions.length && !groupSessions.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-lead-gray">{emptyText}</p> : null}
      </div>
    </Card>
  );
}

function TeacherSessionCard({ session }: { session: TeacherSession }) {
  const opensAt = getClassAttendanceOpensAt(session.scheduledAt, session.endsAt);
  const canMarkAttendance = Boolean(opensAt) && new Date(opensAt).getTime() <= Date.now();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-heading text-lg font-bold text-lead-navy">{session.studentName}</h3>
        <span className="rounded-lg bg-lead-navy px-3 py-1 text-xs font-bold uppercase text-white">{session.studentId}</span>
        <span className={`rounded-lg px-3 py-1 text-xs font-bold uppercase ${statusClassName(session.status)}`}>{session.status}</span>
        {canMarkAttendance && session.status === "Scheduled" ? <span className="rounded-lg bg-blue-100 px-3 py-1 text-xs font-bold uppercase text-lead-blue">Attendance Open</span> : null}
        <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold uppercase text-slate-600">{session.classMode}</span>
      </div>
      <p className="mt-2 text-sm font-semibold text-lead-gray">
        Meeting {session.meetingNumber} / {formatDate(session.scheduledAt)} / {formatTimeRange(session.scheduledAt, session.endsAt)}
      </p>
      <p className="mt-1 text-sm text-lead-gray">{session.courseJoined} / {session.classType || "Class type not set"}</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {canMarkAttendance ? <ActionFeedbackForm action={saveTeacherAttendance} successMessage="Attendance saved. This class will leave your queue." className="grid gap-3 rounded-lg border border-blue-100 bg-blue-50/50 p-4">
          <input type="hidden" name="classSessionId" value={session.id} />
          <label className="grid gap-2 text-sm font-bold text-lead-navy">
            Attendance
            <select name="status" defaultValue="Present" className="focus-ring rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-lead-navy">
              {attendanceStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-bold text-lead-navy">
            Class Mode
            <select name="classMode" defaultValue={session.classMode} className="focus-ring rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-lead-navy">
              {classModeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <Button type="submit" className="sm:col-span-2">
            <CalendarCheck className="h-4 w-4" />
            Save Attendance
          </Button>
        </ActionFeedbackForm> : <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-bold text-amber-900">Attendance opens 30 minutes after the class starts</p>
          <p className="mt-2 text-sm leading-6 text-amber-800">You can view this meeting now. Attendance will become available at {formatTime(getClassAttendanceOpensAt(session.scheduledAt, session.endsAt))} WIB.</p>
        </div>}

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-lead-navy">Class games</p>
              <p className="mt-1 text-xs text-lead-gray">Private games hub link for this class.</p>
            </div>
            <ActionFeedbackForm action={generateTeacherGamesLink} successMessage="Games link generated." className="grid gap-2">
              <input type="hidden" name="classSessionId" value={session.id} />
              <Button type="submit" size="sm" variant="secondary">
                <Gamepad2 className="h-4 w-4" />
                {session.gameLink ? "Regenerate" : "Generate"}
              </Button>
            </ActionFeedbackForm>
          </div>
          {session.gameLink ? <div className="mt-3"><GameSessionLink url={session.gameLink.url} expiresAt={session.gameLink.expiresAt} /></div> : null}
        </div>
      </div>
      <RescheduleRequestPanel sessionId={session.id} sessionType="private" requested={session.rescheduleRequested} reason={session.rescheduleRequestReason} />
    </div>
  );
}

function RescheduleRequestPanel({ sessionId, sessionType, requested, reason }: { sessionId: string; sessionType: "private" | "group"; requested: boolean; reason: string }) {
  if (requested) return <div className="mt-4 rounded-lg border border-violet-200 bg-violet-50 p-4"><p className="text-sm font-bold text-violet-800">✓ Reschedule request sent to admin</p><p className="mt-1 text-sm text-violet-700">Reason: {reason}</p><p className="mt-2 text-xs font-semibold text-violet-600">The class stays on the current schedule until admin confirms a new date and time.</p></div>;
  return <details className="mt-4 rounded-lg border border-amber-200 bg-amber-50"><summary className="focus-ring cursor-pointer list-none px-4 py-3 text-sm font-bold text-amber-900 [&::-webkit-details-marker]:hidden">Class cancelled? Request reschedule</summary><ActionFeedbackForm action={requestClassReschedule} successMessage="Reschedule request sent to admin." className="grid gap-3 border-t border-amber-200 p-4"><input type="hidden" name="sessionId" value={sessionId} /><input type="hidden" name="sessionType" value={sessionType} /><label className="grid gap-2 text-sm font-bold text-amber-950">Reason for admin<textarea name="reason" required minLength={3} maxLength={300} rows={2} placeholder="Example: Parent cancelled because the student is sick." className="focus-ring rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm font-normal text-lead-navy" /></label><Button type="submit" size="sm" className="w-fit"><CalendarClock className="h-4 w-4" />Send to Admin</Button></ActionFeedbackForm></details>;
}

function MeetingAssessmentRow({
  index,
  meeting
}: {
  index: number;
  meeting: {
    attendance: AssessmentAttendanceStatus;
    participationStars: number;
    minutesLate: number;
  };
}) {
  return (
    <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-[0_8px_18px_rgba(15,23,42,0.04)] sm:grid-cols-[56px_1fr_1fr_1fr] sm:items-end">
      <p className="w-fit rounded-lg bg-blue-50 px-3 py-2 text-center font-heading text-sm font-extrabold text-lead-blue">M{index}</p>
      <label className="grid gap-1 text-xs font-bold uppercase tracking-[0.1em] text-lead-gray">
        <span>Status</span>
        <select name={`attendance_${index}`} defaultValue={meeting.attendance} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold normal-case tracking-normal text-lead-navy">
          {assessmentAttendanceStatuses.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-bold uppercase tracking-[0.1em] text-lead-gray">
        <span>Stars</span>
        <select name={`stars_${index}`} defaultValue={String(meeting.participationStars)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold normal-case tracking-normal text-lead-navy">
          {[0, 1, 2, 3, 4, 5].map((star) => (
            <option key={star} value={star}>{star} stars</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-bold uppercase tracking-[0.1em] text-lead-gray">
        <span>Late mins</span>
        <input name={`late_${index}`} type="number" min={0} max={240} defaultValue={meeting.minutesLate} aria-label={`Meeting ${index} minutes late`} placeholder="0" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold normal-case tracking-normal text-lead-navy" />
      </label>
    </div>
  );
}

function AssessmentGroup({
  title,
  items,
  values
}: {
  title: string;
  items: Array<[string, string]>;
  values?: Record<string, number>;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <h3 className="font-heading text-lg font-bold text-lead-navy">{title}</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {items.map(([label, name]) => (
          <label key={name} className="grid gap-2 text-sm font-bold text-lead-navy">
            {label}
            <select name={name} defaultValue={String(values?.[name] || 3)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-lead-navy">
              {[1, 2, 3, 4, 5].map((star) => (
                <option key={star} value={star}>{star} stars</option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </div>
  );
}

function AssessmentContextStat({ label, value, helper }: { label: string; value: string; helper: string }) {
  return (
    <div className="rounded-xl bg-white/10 p-3">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-blue-100">{label}</p>
      <p className="mt-1 font-heading text-lg font-extrabold text-white">{value}</p>
      {helper ? <p className="mt-1 text-xs font-semibold text-blue-100">{helper}</p> : null}
    </div>
  );
}
