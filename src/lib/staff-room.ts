import type { Db } from "mongodb";
import { getAvailableTeachers, type TeacherOption } from "@/lib/teachers";
import { getTeacherEngagementCollectionName, moodDetails, type TeacherEngagementDocument } from "@/lib/teacher-engagement";
import { getClassSessionsCollectionName, type ClassSessionDocument } from "@/lib/class-sessions";
import { getBatchClassSessionsCollectionName, type BatchClassSessionDocument } from "@/lib/batch-class-sessions";
import { getMeetMonitoringCollectionName } from "@/lib/google-meet-monitoring";

export const staffRoomManualStatuses = ["automatic", "preparing", "on-break", "do-not-disturb", "away"] as const;
export type StaffRoomManualStatus = (typeof staffRoomManualStatuses)[number];

export type StaffRoomMessage = {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  body: string;
  createdAt: string;
  readAt: string;
};

export type StaffRoomTeacher = {
  id: string;
  name: string;
  presence: "online" | "idle" | "offline";
  activity: string;
  zone: "teaching" | "preparation" | "lounge" | "offline";
  mood: { emoji: string; label: string } | null;
  statusMessage: string;
  manualStatus: StaffRoomManualStatus;
  nextClassAt: string;
  classEndsAt: string;
  avatar: TeacherEngagementDocument | null;
  position: { x: number; y: number };
};

type PresenceDocument = { teacherId: string; state?: "online" | "idle"; lastSeenAt?: Date; expiresAt?: Date; positionX?: number; positionY?: number };
type MessageDocument = { senderId: string; senderName: string; recipientId: string; recipientName: string; body: string; createdAt: Date; readAt?: Date };
type AnnouncementDocument = { title?: string; body?: string; kind?: string; startsAt?: Date; expiresAt?: Date; active?: boolean; createdAt?: Date };
type MeetRecord = { recordKey?: string; actualStartAt?: string; actualEndAt?: string };

export function getStaffPresenceCollectionName() { return process.env.MONGODB_STAFF_PRESENCE_COLLECTION || "teacher_staff_presence"; }
export function getStaffMessagesCollectionName() { return process.env.MONGODB_STAFF_MESSAGES_COLLECTION || "teacher_staff_messages"; }
export function getStaffAnnouncementsCollectionName() { return process.env.MONGODB_STAFF_ANNOUNCEMENTS_COLLECTION || "teacher_staff_announcements"; }
export function getStaffReactionsCollectionName() { return process.env.MONGODB_STAFF_REACTIONS_COLLECTION || "teacher_staff_reactions"; }

export async function ensureStaffRoomIndexes(db: Db) {
  await Promise.all([
    db.collection(getStaffPresenceCollectionName()).createIndex({ teacherId: 1 }, { unique: true }),
    db.collection(getStaffPresenceCollectionName()).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection(getStaffMessagesCollectionName()).createIndex({ senderId: 1, recipientId: 1, createdAt: -1 }),
    db.collection(getStaffMessagesCollectionName()).createIndex({ recipientId: 1, readAt: 1, createdAt: -1 }),
    db.collection(getStaffAnnouncementsCollectionName()).createIndex({ active: 1, expiresAt: 1 }),
    db.collection(getStaffReactionsCollectionName()).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  ]).catch(() => undefined);
}

function jakartaDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function timeValue(value?: string) { const parsed = value ? new Date(value).getTime() : NaN; return Number.isFinite(parsed) ? parsed : 0; }

function defaultPosition(teacherId: string, index: number) {
  const seed = [...teacherId].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return { x: 38 + ((seed + index * 17) % 48), y: 45 + ((seed * 3 + index * 11) % 40) };
}

function publicAvatar(profile: TeacherEngagementDocument | null): TeacherEngagementDocument | null {
  if (!profile) return null;
  return {
    teacherId: profile.teacherId,
    avatarPresentation: profile.avatarPresentation,
    avatarSkinTone: profile.avatarSkinTone,
    avatarFaceShape: profile.avatarFaceShape,
    avatarEyeStyle: profile.avatarEyeStyle,
    avatarHairStyle: profile.avatarHairStyle,
    avatarHairColor: profile.avatarHairColor,
    avatarHijabColor: profile.avatarHijabColor,
    avatarFacialHair: profile.avatarFacialHair,
    avatarMoustache: profile.avatarMoustache,
    avatarBeard: profile.avatarBeard,
    avatarOutfit: profile.avatarOutfit,
    avatarOutfitColor: profile.avatarOutfitColor,
    avatarAccessory: profile.avatarAccessory,
    classroomTheme: profile.classroomTheme
  };
}

function scheduleForTeacher(teacher: TeacherOption, privateSessions: Array<ClassSessionDocument & { _id: unknown }>, groupSessions: Array<BatchClassSessionDocument & { _id: unknown }>) {
  const privateRows = privateSessions.filter((session) => session.teacherIds?.includes(teacher.id)).map((session) => ({
    key: `session:${String(session._id)}`,
    start: session.scheduledAt || "",
    end: session.endsAt || "",
    cancelled: false
  }));
  const groupRows = groupSessions.filter((session) => session.teacherId === teacher.id).map((session) => ({
    key: `batch-session:${String(session._id)}`,
    start: `${session.sessionDate}T${session.startTime}:00+07:00`,
    end: `${session.sessionDate}T${session.endTime}:00+07:00`,
    cancelled: session.status === "Cancelled"
  }));
  return [...privateRows, ...groupRows].filter((row) => !row.cancelled && timeValue(row.start) && timeValue(row.end)).sort((a, b) => timeValue(a.start) - timeValue(b.start));
}

export async function getStaffRoomSnapshot(db: Db, currentTeacher: TeacherOption) {
  await ensureStaffRoomIndexes(db);
  const teachers = await getAvailableTeachers(db);
  const teacherIds = teachers.map((teacher) => teacher.id);
  const today = jakartaDateKey();
  const now = new Date();
  const [profiles, presences, privateSessions, groupSessions, messages, announcements, reactions] = await Promise.all([
    db.collection<TeacherEngagementDocument>(getTeacherEngagementCollectionName()).find({ teacherId: { $in: teacherIds } }).toArray(),
    db.collection<PresenceDocument>(getStaffPresenceCollectionName()).find({ teacherId: { $in: teacherIds }, expiresAt: { $gt: now } }).toArray(),
    db.collection<ClassSessionDocument>(getClassSessionsCollectionName()).find({ sessionDate: today, teacherIds: { $in: teacherIds }, status: { $ne: "Completed" }, studentLifecycleClosed: { $ne: true } }).toArray(),
    db.collection<BatchClassSessionDocument>(getBatchClassSessionsCollectionName()).find({ sessionDate: today, teacherId: { $in: teacherIds }, status: { $ne: "Cancelled" } }).toArray(),
    db.collection<MessageDocument>(getStaffMessagesCollectionName()).find({ $or: [{ senderId: currentTeacher.id }, { recipientId: currentTeacher.id }] }).sort({ createdAt: -1 }).limit(250).toArray(),
    db.collection<AnnouncementDocument>(getStaffAnnouncementsCollectionName()).find({ active: { $ne: false }, $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] }).sort({ createdAt: -1 }).limit(10).toArray(),
    db.collection(getStaffReactionsCollectionName()).find({ recipientId: currentTeacher.id, expiresAt: { $gt: now } }).sort({ createdAt: -1 }).limit(10).toArray()
  ]);
  const scheduleKeys = [...privateSessions.map((session) => `session:${String(session._id)}`), ...groupSessions.map((session) => `batch-session:${String(session._id)}`)];
  const meetRecords = scheduleKeys.length ? await db.collection<MeetRecord>(getMeetMonitoringCollectionName()).find({ recordKey: { $in: scheduleKeys } }).toArray() : [];
  const meetByKey = new Map(meetRecords.map((record) => [record.recordKey || "", record]));
  const profileById = new Map(profiles.map((profile) => [profile.teacherId, profile]));
  const presenceById = new Map(presences.map((presence) => [presence.teacherId, presence]));
  const nowMs = now.getTime();

  const roomTeachers: StaffRoomTeacher[] = teachers.map((teacher, teacherIndex) => {
    const profile = profileById.get(teacher.id) || null;
    const presenceDoc = presenceById.get(teacher.id);
    const presence = presenceDoc ? (presenceDoc.state === "idle" ? "idle" : "online") : "offline";
    const schedule = scheduleForTeacher(teacher, privateSessions, groupSessions);
    const current = schedule.find((row) => timeValue(row.start) <= nowMs && nowMs <= timeValue(row.end));
    const next = schedule.find((row) => timeValue(row.start) > nowMs);
    const confirmed = current ? (() => { const meet = meetByKey.get(current.key); return Boolean(meet?.actualStartAt && !meet.actualEndAt); })() : false;
    const manualStatus = staffRoomManualStatuses.includes(profile?.staffRoomStatus as StaffRoomManualStatus) ? profile?.staffRoomStatus as StaffRoomManualStatus : "automatic";
    let activity = "Available";
    let zone: StaffRoomTeacher["zone"] = "lounge";
    if (presence === "offline") { activity = "Offline"; zone = "offline"; }
    else if (manualStatus === "do-not-disturb") { activity = "Do Not Disturb"; zone = "preparation"; }
    else if (manualStatus === "preparing") { activity = "Preparing Lessons"; zone = "preparation"; }
    else if (manualStatus === "on-break") activity = "On Break";
    else if (manualStatus === "away" || presence === "idle") activity = "Away";
    else if (confirmed) { activity = "Confirmed Teaching"; zone = "teaching"; }
    else if (current) { activity = "Scheduled to Teach"; zone = "teaching"; }
    else if (next && timeValue(next.start) - nowMs <= 15 * 60_000) activity = "Class Starting Soon";
    const mood = profile?.staffRoomMoodHidden ? null : moodDetails(profile?.mood || "");
    const fallback = defaultPosition(teacher.id, teacherIndex);
    const savedPosition = {
      x: Math.max(4, Math.min(96, presenceDoc?.positionX ?? fallback.x)),
      y: Math.max(10, Math.min(94, presenceDoc?.positionY ?? fallback.y))
    };
    const teachingPosition = { x: 12 + (teacherIndex % 4) * 12, y: 22 + Math.floor((teacherIndex % 8) / 4) * 12 };
    const preparationPosition = { x: 72 + (teacherIndex % 3) * 8, y: 25 + Math.floor((teacherIndex % 6) / 3) * 12 };
    return {
      id: teacher.id, name: teacher.name, presence, activity, zone, mood: mood ? { emoji: mood.emoji, label: mood.label } : null,
      statusMessage: profile?.staffRoomStatusMessage || "", manualStatus,
      nextClassAt: next?.start || "", classEndsAt: current?.end || "", avatar: publicAvatar(profile),
      position: zone === "teaching" ? teachingPosition : zone === "preparation" ? preparationPosition : savedPosition
    };
  });

  return {
    currentTeacherId: currentTeacher.id,
    teachers: roomTeachers,
    messages: messages.reverse().map((message) => ({ id: String(message._id), senderId: message.senderId, senderName: message.senderName, recipientId: message.recipientId, recipientName: message.recipientName, body: message.body, createdAt: message.createdAt.toISOString(), readAt: message.readAt?.toISOString() || "" })),
    unreadCount: messages.filter((message) => message.recipientId === currentTeacher.id && !message.readAt).length,
    announcements: announcements.map((item) => ({ id: String(item._id), title: item.title || "Staff notice", body: item.body || "", kind: item.kind || "notice" })),
    reactions: reactions.map((item) => ({ id: String(item._id), senderName: String(item.senderName || "A colleague"), emoji: String(item.emoji || "👋"), label: String(item.label || "sent a reaction") }))
  };
}

