"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { constantTimeEqual, PORTAL_SESSION_TTL_SECONDS } from "@/lib/auth-security";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import {
  assessmentAttendanceStatuses,
  buildMonthlyAssessment,
  calculateAttendance,
  calculateParticipation,
  getBatchesCollectionName,
  getMonthlyAssessmentsCollectionName,
  isAssessmentAttendanceStatus,
  type MeetingAssessmentInput
} from "@/lib/assessments";
import {
  getBillingPeriodFromDate,
  isBillingPeriodClosed
} from "@/lib/billing-periods";
import { getClassSessionsCollectionName, hasClassAttendanceOpened, type ClassSessionDocument } from "@/lib/class-sessions";
import {
  getBatchClassSessionsCollectionName,
  getBatchType,
  hasBatchAttendanceOpened,
  buildGroupClassComment,
  type BatchAttendanceEntry,
  type BatchClassSessionDocument
} from "@/lib/batch-class-sessions";
import {
  getGameSessionExpiry,
  getGameSessionsCollectionName,
  type GameSessionDocument
} from "@/lib/game-sessions";
import {
  getStudentAttendanceCollectionName,
  isAttendanceStatus,
  type AttendanceStatus
} from "@/lib/attendance";
import { getMongoDb } from "@/lib/mongodb";
import { getBatchAttendanceRoster } from "@/lib/batch-attendance-roster";
import { isRateLimited } from "@/lib/request-security";
import { recordEmployeeLogin } from "@/lib/employee-login-audit";
import { getStudentPaymentsCollectionName, getSuggestedPerMeetingPrice } from "@/lib/payments";
import { getActiveStudentFilter, getStudentRegistrationCollectionName, isClassMode } from "@/lib/student-registration";
import {
  createTeacherSessionToken,
  getTeacherPassword,
  isValidTeacherSession,
  TEACHER_ID_COOKIE,
  TEACHER_SESSION_COOKIE
} from "@/lib/teacher-auth";
import { getEmployeeTeacherById, getEmployeeTeacherByUsername, normalizeEmployeeUsername, type TeacherOption } from "@/lib/teachers";
import {
  getDailyTeacherChallenge,
  getJakartaToday,
  getTeacherEngagementCollectionName,
  teacherAvatarEyeStyles,
  teacherAvatarFaceShapes,
  teacherAvatarHairColors,
  teacherAvatarHijabColors,
  teacherAvatarHairStyles,
  teacherAvatarMoustacheStyles,
  teacherAvatarBeardStyles,
  teacherAvatarOutfitColors,
  teacherAvatarOutfits,
  teacherAvatarPresentations,
  teacherAvatarSkinTones,
  teacherAvatarAccessories,
  teacherClassroomThemes,
  teacherMoodOptions,
  type TeacherEngagementDocument
} from "@/lib/teacher-engagement";

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function numberInRange(value: FormDataEntryValue | null, min: number, max: number, fallback = min) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function isBillableAttendance(status: AttendanceStatus) {
  return status === "Present" || status === "Late";
}

function getBasicGroupStudentFilter() {
  return {
    $and: [getActiveStudentFilter(), { classType: "Basic Group" }]
  };
}

function parseAssessmentMeetings(formData: FormData) {
  const meetings: MeetingAssessmentInput[] = [];

  for (let index = 1; index <= 12; index += 1) {
    const attendance = clean(formData.get(`attendance_${index}`));
    meetings.push({
      attendance: isAssessmentAttendanceStatus(attendance) ? attendance : assessmentAttendanceStatuses[1],
      participationStars: numberInRange(formData.get(`stars_${index}`), 0, 5, 0),
      minutesLate: numberInRange(formData.get(`late_${index}`), 0, 240, 0)
    });
  }

  return meetings;
}

async function getCurrentTeacher() {
  const cookieStore = await cookies();
  const teacherId = cookieStore.get(TEACHER_ID_COOKIE)?.value || "";
  const session = cookieStore.get(TEACHER_SESSION_COOKIE)?.value || "";

  const db = await getMongoDb();
  const teacher = await getEmployeeTeacherById(db, teacherId);

  if (!teacher?.username || !isValidTeacherSession(teacher.id, teacher.username, session)) {
    return null;
  }

  return teacher;
}

async function assertTeacher() {
  const teacher = await getCurrentTeacher();
  if (!teacher) {
    throw new Error("Unauthorized");
  }
  return teacher;
}

async function syncPaymentFromTeacherAttendance({
  studentId,
  studentName,
  courseJoined,
  classType,
  classMode,
  meetingNumber,
  meetingDate,
  status
}: {
  studentId: string;
  studentName: string;
  courseJoined: string;
  classType: string;
  classMode: string;
  meetingNumber: number;
  meetingDate: string;
  status: AttendanceStatus;
}) {
  const db = await getMongoDb();
  const payments = db.collection(getStudentPaymentsCollectionName());
  const amountDue = getSuggestedPerMeetingPrice(courseJoined, classType);
  const period = getBillingPeriodFromDate(meetingDate);

  if (await isBillingPeriodClosed(db, period)) {
    throw new Error("This month is closed. Finalized records cannot be changed.");
  }

  if (!isBillableAttendance(status) || amountDue <= 0) {
    await payments.deleteOne({
      $or: [
        { studentId, meetingNumber, billingMonth: period.billingMonth, billingYear: period.billingYear, status: "Unpaid", source: "attendance" },
        { studentId, meetingNumber, meetingDate, status: "Unpaid", source: "attendance" }
      ]
    });
    return;
  }

  const now = new Date();

  await payments.updateOne(
    {
      $or: [
        { studentId, meetingNumber, billingMonth: period.billingMonth, billingYear: period.billingYear },
        { studentId, meetingNumber, meetingDate, source: "attendance" }
      ]
    },
    {
      $set: {
        studentId,
        studentName,
        courseJoined,
        classType,
        classMode,
        meetingNumber,
        meetingDate,
        billingMonth: period.billingMonth,
        billingYear: period.billingYear,
        billingPeriod: period.billingPeriod,
        amountDue,
        source: "attendance",
        attendanceStatus: status,
        updatedAt: now
      },
      $setOnInsert: {
        status: "Unpaid",
        paidDate: "",
        paymentMethod: "",
        notes: "",
        receiptUploadedToDrive: false,
        createdAt: now
      }
    },
    { upsert: true }
  );
}

export async function loginTeacher(_: unknown, formData: FormData) {
  const username = normalizeEmployeeUsername(clean(formData.get("username")) || clean(formData.get("teacherId")));
  const password = clean(formData.get("password"));

  if (await isRateLimited(await headers(), "login-teacher", 10, 15 * 60 * 1000)) {
    return { error: "Too many login attempts. Try again in 15 minutes." };
  }

  const db = await getMongoDb();
  const teacher = await getEmployeeTeacherByUsername(db, username);

  if (!teacher) {
    return { error: "Select a valid teacher." };
  }

  if (!teacher.username) {
    return { error: "This employee does not have a portal username configured yet." };
  }

  const teacherPassword = getTeacherPassword(teacher.username);
  if (!teacherPassword) {
    return { error: "This teacher password is not configured yet." };
  }

  if (!constantTimeEqual(password, teacherPassword)) {
    return { error: "Invalid password." };
  }

  await recordEmployeeLogin(db, teacher.id, "Teacher");

  const cookieStore = await cookies();
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: PORTAL_SESSION_TTL_SECONDS,
    path: "/teacher"
  };

  cookieStore.set(TEACHER_ID_COOKIE, teacher.id, cookieOptions);
  cookieStore.set(TEACHER_SESSION_COOKIE, createTeacherSessionToken(teacher.id, teacher.username), cookieOptions);

  redirect("/teacher");
}

export async function logoutTeacher() {
  const cookieStore = await cookies();
  cookieStore.set(TEACHER_ID_COOKIE, "", { maxAge: 0, path: "/teacher" });
  cookieStore.set(TEACHER_SESSION_COOKIE, "", { maxAge: 0, path: "/teacher" });
  redirect("/teacher");
}

export async function requestClassReschedule(formData: FormData) {
  const teacher = await assertTeacher();
  const sessionId = clean(formData.get("sessionId"));
  const sessionType = clean(formData.get("sessionType"));
  const reason = clean(formData.get("reason"));

  if (!ObjectId.isValid(sessionId) || !["private", "group"].includes(sessionType)) {
    return { success: false, message: "This class could not be found. Refresh and try again." };
  }
  if (reason.length < 3 || reason.length > 300) {
    return { success: false, message: "Write a short reason (3-300 characters) for the admin." };
  }

  const db = await getMongoDb();
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Jakarta" }).format(now);
  const request = {
    rescheduleRequested: true,
    rescheduleRequestReason: reason,
    rescheduleRequestedAt: now,
    rescheduleRequestedById: teacher.id,
    rescheduleRequestedByName: teacher.name,
    updatedAt: now
  };
  const result = sessionType === "group"
    ? await db.collection<BatchClassSessionDocument>(getBatchClassSessionsCollectionName()).updateOne(
        { _id: new ObjectId(sessionId), teacherId: teacher.id, status: "Scheduled", attendanceMarked: { $ne: true }, sessionDate: { $lte: today } },
        { $set: request }
      )
    : await db.collection<ClassSessionDocument>(getClassSessionsCollectionName()).updateOne(
        { _id: new ObjectId(sessionId), teacherIds: teacher.id, status: "Scheduled", attendanceId: { $exists: false }, sessionDate: { $lte: today } },
        { $set: request }
      );

  if (!result.matchedCount) {
    return { success: false, message: "Only today's classes or past classes needing attendance can be sent for rescheduling." };
  }
  revalidatePath("/teacher");
  revalidatePath("/teacher/group-classes");
  revalidatePath("/admin");
  revalidatePath("/admin/sessions");
  return { success: true };
}

export async function saveTeacherMood(formData: FormData) {
  const teacher = await assertTeacher();
  const mood = clean(formData.get("mood"));
  if (!teacherMoodOptions.some((option) => option.value === mood)) return { success: false, message: "Choose a valid mood." };
  const now = new Date();
  await (await getMongoDb()).collection<TeacherEngagementDocument>(getTeacherEngagementCollectionName()).updateOne(
    { teacherId: teacher.id },
    { $set: { teacherName: teacher.name, mood, moodDate: getJakartaToday(), moodUpdatedAt: now, updatedAt: now }, $setOnInsert: { teacherId: teacher.id, createdAt: now } },
    { upsert: true }
  );
  revalidatePath("/teacher");
  revalidatePath("/teacher/classroom");
  revalidatePath("/admin/teachers");
  return { success: true };
}

export async function beginTeacherAvatarOnboarding(formData: FormData) {
  const teacher = await assertTeacher();
  const mood = clean(formData.get("mood"));
  const now = new Date();
  const moodUpdate = teacherMoodOptions.some((option) => option.value === mood) ? { mood, moodDate: getJakartaToday(), moodUpdatedAt: now } : {};
  await (await getMongoDb()).collection<TeacherEngagementDocument>(getTeacherEngagementCollectionName()).updateOne(
    { teacherId: teacher.id },
    { $set: { teacherName: teacher.name, ...moodUpdate, updatedAt: now }, $setOnInsert: { teacherId: teacher.id, createdAt: now } },
    { upsert: true }
  );
  revalidatePath("/teacher");
  revalidatePath("/admin/teachers");
  redirect("/teacher/classroom?setup=1");
}

export async function saveTeacherDailyMoodPrompt(formData: FormData) {
  const teacher = await assertTeacher();
  const mood = clean(formData.get("mood"));
  if (!teacherMoodOptions.some((option) => option.value === mood)) return;
  const now = new Date();
  await (await getMongoDb()).collection<TeacherEngagementDocument>(getTeacherEngagementCollectionName()).updateOne(
    { teacherId: teacher.id },
    { $set: { teacherName: teacher.name, mood, moodDate: getJakartaToday(), moodUpdatedAt: now, updatedAt: now }, $setOnInsert: { teacherId: teacher.id, createdAt: now } },
    { upsert: true }
  );
  revalidatePath("/teacher");
  revalidatePath("/admin/teachers");
  redirect("/teacher");
}

export async function saveTeacherClassroomProfile(formData: FormData) {
  const teacher = await assertTeacher();
  const avatarPresentation = clean(formData.get("avatarPresentation"));
  const avatarSkinTone = clean(formData.get("avatarSkinTone"));
  const avatarFaceShape = clean(formData.get("avatarFaceShape"));
  const avatarEyeStyle = clean(formData.get("avatarEyeStyle"));
  const avatarHairStyle = clean(formData.get("avatarHairStyle"));
  const avatarHairColor = clean(formData.get("avatarHairColor"));
  const avatarHijabColor = clean(formData.get("avatarHijabColor"));
  const avatarMoustache = clean(formData.get("avatarMoustache"));
  const avatarBeard = clean(formData.get("avatarBeard"));
  const avatarOutfit = clean(formData.get("avatarOutfit"));
  const avatarOutfitColor = clean(formData.get("avatarOutfitColor"));
  const avatarAccessory = clean(formData.get("avatarAccessory"));
  const classroomTheme = clean(formData.get("classroomTheme"));
  if (!teacherAvatarPresentations.includes(avatarPresentation as (typeof teacherAvatarPresentations)[number]) || !teacherAvatarSkinTones.includes(avatarSkinTone as (typeof teacherAvatarSkinTones)[number]) || !teacherAvatarFaceShapes.includes(avatarFaceShape as (typeof teacherAvatarFaceShapes)[number]) || !teacherAvatarEyeStyles.includes(avatarEyeStyle as (typeof teacherAvatarEyeStyles)[number]) || !teacherAvatarHairStyles.includes(avatarHairStyle as (typeof teacherAvatarHairStyles)[number]) || !teacherAvatarHairColors.includes(avatarHairColor as (typeof teacherAvatarHairColors)[number]) || !teacherAvatarHijabColors.includes(avatarHijabColor as (typeof teacherAvatarHijabColors)[number]) || !teacherAvatarMoustacheStyles.includes(avatarMoustache as (typeof teacherAvatarMoustacheStyles)[number]) || !teacherAvatarBeardStyles.includes(avatarBeard as (typeof teacherAvatarBeardStyles)[number]) || !teacherAvatarOutfits.includes(avatarOutfit as (typeof teacherAvatarOutfits)[number]) || !teacherAvatarOutfitColors.includes(avatarOutfitColor as (typeof teacherAvatarOutfitColors)[number]) || !teacherAvatarAccessories.includes(avatarAccessory as (typeof teacherAvatarAccessories)[number]) || !teacherClassroomThemes.includes(classroomTheme as (typeof teacherClassroomThemes)[number])) return { success: false, message: "Choose valid avatar and classroom items." };
  const now = new Date();
  await (await getMongoDb()).collection<TeacherEngagementDocument>(getTeacherEngagementCollectionName()).updateOne(
    { teacherId: teacher.id },
    { $set: { teacherName: teacher.name, avatarPresentation, avatarSkinTone, avatarFaceShape, avatarEyeStyle, avatarHairStyle, avatarHairColor, avatarHijabColor, avatarFacialHair: "none", avatarMoustache: avatarPresentation === "male" ? avatarMoustache : "none", avatarBeard: avatarPresentation === "male" ? avatarBeard : "none", avatarOutfit, avatarOutfitColor, avatarAccessory, classroomTheme, updatedAt: now }, $setOnInsert: { teacherId: teacher.id, createdAt: now } },
    { upsert: true }
  );
  revalidatePath("/teacher");
  revalidatePath("/teacher/classroom");
  return { success: true };
}

export async function answerDailyTeacherChallenge(formData: FormData) {
  const teacher = await assertTeacher();
  const answer = clean(formData.get("answer"));
  const today = getJakartaToday();
  const challenge = getDailyTeacherChallenge(today);
  if (!challenge.options.includes(answer as never)) return { success: false, message: "Choose one answer." };
  const db = await getMongoDb();
  const collection = db.collection<TeacherEngagementDocument>(getTeacherEngagementCollectionName());
  const now = new Date();
  await collection.updateOne({ teacherId: teacher.id }, { $setOnInsert: { teacherId: teacher.id, teacherName: teacher.name, createdAt: now } }, { upsert: true });
  const result = await collection.updateOne(
    { teacherId: teacher.id, challengeDates: { $ne: today } },
    { $addToSet: { challengeDates: today }, $set: { [`challengeAnswers.${today}`]: answer, teacherName: teacher.name, updatedAt: now } }
  );
  if (!result.modifiedCount) return { success: false, message: "Today's challenge is already complete." };
  revalidatePath("/teacher");
  revalidatePath("/teacher/classroom");
  return { success: true, message: answer === challenge.answer ? "Great teaching instinct! +3 stars" : "Challenge complete! +3 stars for reflecting." };
}

export async function saveTeacherAttendance(formData: FormData) {
  const teacher = await assertTeacher();

  const classSessionId = clean(formData.get("classSessionId"));
  const status = clean(formData.get("status")) as AttendanceStatus;
  const classMode = clean(formData.get("classMode"));
  const notes = clean(formData.get("notes"));

  if (!ObjectId.isValid(classSessionId) || !isAttendanceStatus(status) || !isClassMode(classMode)) {
    throw new Error("Invalid attendance record");
  }

  const db = await getMongoDb();
  const session = await db.collection<ClassSessionDocument>(getClassSessionsCollectionName()).findOne({ _id: new ObjectId(classSessionId) });

  if (!session?.studentId || !session.meetingNumber || !session.sessionDate || !session.teacherIds?.includes(teacher.id)) {
    throw new Error("Class session not found for this teacher");
  }

  if (!hasClassAttendanceOpened(session)) {
    throw new Error("Attendance opens 30 minutes after the class starts (WIB).");
  }

  const student = await db.collection<{
    studentId?: string;
    studentName?: string;
    courseJoined?: string;
    classType?: string;
  }>(getStudentRegistrationCollectionName()).findOne({
    $and: [{ studentId: session.studentId }, getActiveStudentFilter()]
  });
  const studentName = student?.studentName || session.studentName || "Student";
  const courseJoined = student?.courseJoined || session.courseJoined || "";
  const classType = student?.classType || session.classType || "";
  const period = getBillingPeriodFromDate(session.sessionDate);

  if (await isBillingPeriodClosed(db, period)) {
    throw new Error("This month is closed. Finalized records cannot be changed.");
  }

  await db.collection(getStudentAttendanceCollectionName()).updateOne(
    {
      $or: [
        { studentId: session.studentId, meetingNumber: session.meetingNumber, billingMonth: period.billingMonth, billingYear: period.billingYear },
        { studentId: session.studentId, meetingNumber: session.meetingNumber, meetingDate: session.sessionDate }
      ]
    },
    {
      $set: {
        studentId: session.studentId,
        studentName,
        courseJoined,
        classType,
        classMode,
        meetingNumber: session.meetingNumber,
        meetingDate: session.sessionDate,
        scheduledAt: session.scheduledAt || "",
        endsAt: session.endsAt || "",
        startTime: session.startTime || "",
        endTime: session.endTime || "",
        billingMonth: period.billingMonth,
        billingYear: period.billingYear,
        billingPeriod: period.billingPeriod,
        status,
        notes,
        teacherIds: [teacher.id],
        teacherNames: [teacher.name],
        updatedAt: new Date()
      },
      $setOnInsert: {
        createdAt: new Date()
      }
    },
    { upsert: true }
  );

  await syncPaymentFromTeacherAttendance({
    studentId: session.studentId,
    studentName,
    courseJoined,
    classType,
    classMode,
    meetingNumber: session.meetingNumber,
    meetingDate: session.sessionDate,
    status
  });

  await db.collection<ClassSessionDocument>(getClassSessionsCollectionName()).deleteMany({
    $or: [
      { studentId: session.studentId, meetingNumber: session.meetingNumber, billingMonth: period.billingMonth, billingYear: period.billingYear },
      { studentId: session.studentId, meetingNumber: session.meetingNumber, sessionDate: session.sessionDate }
    ]
  });

  revalidatePath("/teacher");
  revalidatePath("/teacher/journals");
  revalidatePath("/admin/attendance");
  revalidatePath("/finance/payments");
  revalidatePath("/admin/sessions");
  revalidatePath("/ceo");
}

export async function updateTeacherJournal(formData: FormData) {
  const teacher = await assertTeacher();
  const attendanceId = clean(formData.get("attendanceId"));
  const notes = clean(formData.get("notes"));

  if (!ObjectId.isValid(attendanceId)) {
    throw new Error("Invalid journal record");
  }

  if (notes.length > 4000) {
    throw new Error("Journal notes are too long");
  }

  const db = await getMongoDb();
  const recordId = new ObjectId(attendanceId);
  const existingRecord = await db.collection(getStudentAttendanceCollectionName()).findOne({
    _id: recordId,
    teacherIds: teacher.id
  });

  if (!existingRecord) {
    throw new Error("Journal record not found for this teacher");
  }

  await db.collection(getStudentAttendanceCollectionName()).updateOne(
    { _id: recordId },
    {
      $set: {
        notes,
        journalUpdatedAt: new Date(),
        updatedAt: new Date()
      }
    }
  );

  revalidatePath("/teacher");
  revalidatePath("/teacher/journals");
  revalidatePath("/admin/attendance");
}

export async function generateTeacherGamesLink(formData: FormData) {
  const teacher = await assertTeacher();

  const classSessionId = clean(formData.get("classSessionId"));
  if (!ObjectId.isValid(classSessionId)) {
    throw new Error("Invalid class session");
  }

  const db = await getMongoDb();
  const classSession = await db.collection<ClassSessionDocument>(getClassSessionsCollectionName()).findOne({ _id: new ObjectId(classSessionId) });

  if (!classSession?.teacherIds?.includes(teacher.id)) {
    throw new Error("Class session not found for this teacher");
  }

  const now = new Date();
  const token = randomBytes(24).toString("base64url");

  await db.collection<GameSessionDocument>(getGameSessionsCollectionName()).updateOne(
    { classSessionId, gameType: "games-hub" },
    {
      $set: {
        token,
        gameType: "games-hub",
        classSessionId,
        studentId: classSession.studentId || "",
        studentName: classSession.studentName || "",
        meetingNumber: classSession.meetingNumber || 0,
        expiresAt: getGameSessionExpiry(now),
        updatedAt: now
      },
      $setOnInsert: {
        createdAt: now
      }
    },
    { upsert: true }
  );

  revalidatePath("/teacher");
}

export async function saveTeacherMonthlyAssessment(formData: FormData) {
  const teacher = await assertTeacher();

  const batchId = clean(formData.get("batchId"));
  const studentId = clean(formData.get("studentId"));
  const month = numberInRange(formData.get("month"), 1, 12, new Date().getMonth() + 1);
  const year = numberInRange(formData.get("year"), 2020, 2100, new Date().getFullYear());

  if (!ObjectId.isValid(batchId) || !studentId) {
    throw new Error("Select a student and batch");
  }

  const db = await getMongoDb();
  const [batch, student] = await Promise.all([
    db.collection(getBatchesCollectionName()).findOne({ _id: new ObjectId(batchId), teacherId: teacher.id }),
    db.collection(getStudentRegistrationCollectionName()).findOne({ studentId, ...getActiveStudentFilter() })
  ]);

  if (!batch || !student) {
    throw new Error("Student or batch not found for this teacher");
  }
  if (student.classType !== getBatchType(batch.batchType)) {
    throw new Error("Student class type does not match this batch");
  }

  if (student.activeBatchId !== batchId) {
    throw new Error("Student must be assigned to this batch before assessment");
  }

  const savedAssessment = await db.collection(getMonthlyAssessmentsCollectionName()).findOne({ studentId, batchId, month, year });
  const savedMeetings: MeetingAssessmentInput[] = Array.from({ length: 12 }, (_, index) =>
    savedAssessment?.meetings?.[index] || { attendance: "Absent", participationStars: 0, minutesLate: 0 }
  );
  const calculated = buildMonthlyAssessment({
    meetings: savedMeetings,
    communication: {
      speaking: numberInRange(formData.get("speaking"), 1, 5, 3),
      pronunciation: numberInRange(formData.get("pronunciation"), 1, 5, 3),
      fluency: numberInRange(formData.get("fluency"), 1, 5, 3)
    },
    englishSkills: {
      vocabulary: numberInRange(formData.get("vocabulary"), 1, 5, 3),
      grammar: numberInRange(formData.get("grammar"), 1, 5, 3)
    },
    creativity: {
      originalIdeas: numberInRange(formData.get("originalIdeas"), 1, 5, 3),
      storytelling: numberInRange(formData.get("storytelling"), 1, 5, 3),
      rolePlay: numberInRange(formData.get("rolePlay"), 1, 5, 3)
    },
    learningHabits: {
      homework: numberInRange(formData.get("homework"), 1, 5, 3),
      respect: numberInRange(formData.get("respect"), 1, 5, 3)
    }
  });
  const ratings = {
    communication: {
      speaking: numberInRange(formData.get("speaking"), 1, 5, 3),
      pronunciation: numberInRange(formData.get("pronunciation"), 1, 5, 3),
      fluency: numberInRange(formData.get("fluency"), 1, 5, 3)
    },
    englishSkills: {
      vocabulary: numberInRange(formData.get("vocabulary"), 1, 5, 3),
      grammar: numberInRange(formData.get("grammar"), 1, 5, 3)
    },
    creativity: {
      originalIdeas: numberInRange(formData.get("originalIdeas"), 1, 5, 3),
      storytelling: numberInRange(formData.get("storytelling"), 1, 5, 3),
      rolePlay: numberInRange(formData.get("rolePlay"), 1, 5, 3)
    },
    learningHabits: {
      homework: numberInRange(formData.get("homework"), 1, 5, 3),
      respect: numberInRange(formData.get("respect"), 1, 5, 3)
    }
  };
  const regenerateComments = formData.get("regenerateComments") === "on";
  const teacherCommentEn = regenerateComments ? calculated.automaticComments.en : clean(formData.get("teacherCommentEn")) || calculated.automaticComments.en;
  const teacherCommentId = regenerateComments ? calculated.automaticComments.id : clean(formData.get("teacherCommentId")) || calculated.automaticComments.id;
  const now = new Date();

  await db.collection(getMonthlyAssessmentsCollectionName()).updateOne(
    {
      studentId,
      month,
      year
    },
    {
      $set: {
        studentId,
        studentName: student.studentName || "Student",
        batchId: batch._id.toString(),
        batchName: batch.batchName || "",
        program: batch.program || "",
        teacherId: teacher.id,
        teacherName: teacher.name,
        month,
        year,
        status: "finalized",
        ...calculated,
        ratings,
        teacherComments: {
          en: teacherCommentEn,
          id: teacherCommentId
        },
        updatedAt: now
      },
      $setOnInsert: {
        createdAt: now
      }
    },
    { upsert: true }
  );

  revalidatePath("/teacher");
  revalidatePath("/teacher/assessments");
  revalidatePath("/teacher/group-classes");
  revalidatePath("/admin/batches");
  revalidatePath("/parent");
}

export async function saveBatchClassAttendance(formData: FormData) {
  const teacher = await assertTeacher();
  const sessionId = clean(formData.get("sessionId"));
  const topic = clean(formData.get("topic"));
  if (!ObjectId.isValid(sessionId)) throw new Error("Invalid group class.");
  if (!topic || topic.length > 160) throw new Error("Enter a class topic of 160 characters or fewer.");

  const db = await getMongoDb();
  const sessions = db.collection<BatchClassSessionDocument>(getBatchClassSessionsCollectionName());
  const session = await sessions.findOne({
    _id: new ObjectId(sessionId),
    teacherId: teacher.id,
    status: "Scheduled"
  });

  if (!session) throw new Error("Scheduled group class not found for this teacher.");
  if (!hasBatchAttendanceOpened(session)) throw new Error("Attendance opens 30 minutes after the class starts (WIB).");

  const roster = await getBatchAttendanceRoster(db, session.batchId, session.batchType);
  let submittedStudentIds: string[] = [];
  try {
    const parsed = JSON.parse(clean(formData.get("rosterStudentIds"))) as unknown;
    if (Array.isArray(parsed) && parsed.every((studentId) => typeof studentId === "string")) submittedStudentIds = parsed;
  } catch {}
  const rosterByStudentId = new Map(roster.map((student) => [student.studentId, student]));
  const submittedStudentIdSet = new Set(submittedStudentIds);
  if (submittedStudentIds.length !== roster.length || submittedStudentIdSet.size !== roster.length || submittedStudentIds.some((studentId) => !rosterByStudentId.has(studentId))) {
    throw new Error("Batch students have changed. Refresh the page before marking attendance.");
  }
  if (!roster.length) throw new Error("This batch has no current students to mark attendance for.");
  const orderedRoster = submittedStudentIds.map((studentId) => rosterByStudentId.get(studentId)!);

  const attendance: BatchAttendanceEntry[] = orderedRoster.map((student, index) => {
    const status = clean(formData.get(`attendance_${index}`));
    if (!isAssessmentAttendanceStatus(status)) throw new Error(`Select attendance for ${student.studentName}.`);
    const ratings = {
      communication: numberInRange(formData.get(`communication_${index}`), 0, 5, 0),
      englishSkills: numberInRange(formData.get(`englishSkills_${index}`), 0, 5, 0),
      creativity: numberInRange(formData.get(`creativity_${index}`), 0, 5, 0),
      learningHabits: numberInRange(formData.get(`learningHabits_${index}`), 0, 5, 0)
    };
    const comments = buildGroupClassComment(ratings);
    const qrCheckIn = session.selfCheckIns?.find((entry) => entry.studentId === student.studentId);
    return {
      ...student,
      attendance: status,
      participationStars: numberInRange(formData.get(`stars_${index}`), 0, 5, 0),
      minutesLate: numberInRange(formData.get(`late_${index}`), 0, 240, 0),
      ...ratings,
      automaticCommentEn: comments.en,
      automaticCommentId: comments.id,
      attendanceSource: qrCheckIn ? "parent-qr-self-check-in" : "teacher-manual",
      ...(qrCheckIn ? { selfCheckedInAt: qrCheckIn.checkedInAt } : {})
    };
  });

  const now = new Date();
  if (session.batchType === "Standard/Buddy") {
    await Promise.all(attendance.map((entry) => syncPaymentFromTeacherAttendance({
      studentId: entry.studentId,
      studentName: entry.studentName,
      courseJoined: session.program,
      classType: "Standard/Buddy",
      classMode: session.classMode,
      meetingNumber: session.meetingNumber,
      meetingDate: session.sessionDate,
      status: entry.attendance === "Present" ? "Present" : "Cancelled"
    })));
  }
  await sessions.updateOne(
    { _id: session._id, status: "Scheduled" },
    { $set: { topic, studentSnapshot: roster, attendance, attendanceMarked: true, attendanceMarkedAt: now, attendanceMarkedBy: teacher.id, status: "Completed", updatedAt: now } }
  );

  revalidatePath("/teacher/group-classes");
  revalidatePath("/admin/sessions");
  revalidatePath("/admin/batches");
  revalidatePath("/finance/payments");
  revalidatePath("/parent");
}
