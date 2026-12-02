import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentAuthenticatedTeacher } from "@/lib/current-teacher";
import { getMongoDb } from "@/lib/mongodb";
import { getEmployeeTeacherById } from "@/lib/teachers";
import { getTeacherEngagementCollectionName } from "@/lib/teacher-engagement";
import {
  ensureStaffRoomIndexes,
  getStaffMessagesCollectionName,
  getStaffPresenceCollectionName,
  getStaffReactionsCollectionName,
  getStaffRoomSnapshot,
  staffRoomManualStatuses
} from "@/lib/staff-room";

export const dynamic = "force-dynamic";

const reactions = {
  wave: { emoji: "👋", label: "waved at you" },
  coffee: { emoji: "☕", label: "sent you a virtual coffee" },
  celebrate: { emoji: "🎉", label: "celebrated with you" },
  encourage: { emoji: "💪", label: "said: You can do it!" },
  appreciate: { emoji: "❤️", label: "sent appreciation" },
  star: { emoji: "⭐", label: "said: Great job!" }
} as const;

function text(value: unknown, max: number) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }

export async function GET() {
  const teacher = await getCurrentAuthenticatedTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = await getMongoDb();
  return NextResponse.json(await getStaffRoomSnapshot(db, teacher));
}

export async function POST(request: Request) {
  const teacher = await getCurrentAuthenticatedTeacher();
  if (!teacher) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = text(body.action, 40);
  const db = await getMongoDb();
  await ensureStaffRoomIndexes(db);
  const now = new Date();

  if (action === "heartbeat") {
    const state = body.state === "idle" ? "idle" : "online";
    await db.collection(getStaffPresenceCollectionName()).updateOne(
      { teacherId: teacher.id },
      { $set: { teacherName: teacher.name, state, lastSeenAt: now, expiresAt: new Date(now.getTime() + 95_000), updatedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "position") {
    const x = Number(body.x);
    const y = Number(body.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return NextResponse.json({ error: "Invalid position" }, { status: 400 });
    await db.collection(getStaffPresenceCollectionName()).updateOne(
      { teacherId: teacher.id },
      { $set: { teacherName: teacher.name, state: "online", positionX: Math.max(4, Math.min(96, x)), positionY: Math.max(10, Math.min(94, y)), lastSeenAt: now, expiresAt: new Date(now.getTime() + 95_000), updatedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "status") {
    const status = text(body.status, 30);
    if (!staffRoomManualStatuses.includes(status as (typeof staffRoomManualStatuses)[number])) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    const statusMessage = text(body.statusMessage, 120);
    await db.collection(getTeacherEngagementCollectionName()).updateOne(
      { teacherId: teacher.id },
      { $set: { teacherName: teacher.name, staffRoomStatus: status, staffRoomStatusMessage: statusMessage, staffRoomMoodHidden: body.hideMood === true, updatedAt: now }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "message") {
    const recipientId = text(body.recipientId, 120);
    const messageBody = text(body.body, 1000);
    const clientId = text(body.clientId, 120);
    if (!recipientId || recipientId === teacher.id || !messageBody) return NextResponse.json({ error: "Choose a colleague and write a message." }, { status: 400 });
    const recipient = await getEmployeeTeacherById(db, recipientId);
    if (!recipient) return NextResponse.json({ error: "Teacher not found." }, { status: 404 });
    const recentCount = await db.collection(getStaffMessagesCollectionName()).countDocuments({ senderId: teacher.id, createdAt: { $gte: new Date(now.getTime() - 60_000) } });
    if (recentCount >= 20) return NextResponse.json({ error: "Please wait before sending more messages." }, { status: 429 });
    if (clientId) {
      const existing = await db.collection(getStaffMessagesCollectionName()).findOne({ senderId: teacher.id, clientId });
      if (existing) return NextResponse.json({ ok: true, id: String(existing._id) });
    }
    const result = await db.collection(getStaffMessagesCollectionName()).insertOne({ senderId: teacher.id, senderName: teacher.name, recipientId: recipient.id, recipientName: recipient.name, body: messageBody, clientId, createdAt: now });
    return NextResponse.json({ ok: true, id: String(result.insertedId) });
  }

  if (action === "read") {
    const senderId = text(body.senderId, 120);
    if (!senderId) return NextResponse.json({ error: "Sender required" }, { status: 400 });
    await db.collection(getStaffMessagesCollectionName()).updateMany({ senderId, recipientId: teacher.id, readAt: { $exists: false } }, { $set: { readAt: now } });
    return NextResponse.json({ ok: true });
  }

  if (action === "reaction") {
    const recipientId = text(body.recipientId, 120);
    const reactionKey = text(body.reaction, 30) as keyof typeof reactions;
    const reaction = reactions[reactionKey];
    if (!reaction || !recipientId || recipientId === teacher.id) return NextResponse.json({ error: "Invalid reaction" }, { status: 400 });
    const recipient = await getEmployeeTeacherById(db, recipientId);
    if (!recipient) return NextResponse.json({ error: "Teacher not found" }, { status: 404 });
    const recentCount = await db.collection(getStaffReactionsCollectionName()).countDocuments({ senderId: teacher.id, createdAt: { $gte: new Date(now.getTime() - 60_000) } });
    if (recentCount >= 8) return NextResponse.json({ error: "Please pause before sending another reaction." }, { status: 429 });
    await db.collection(getStaffReactionsCollectionName()).insertOne({ senderId: teacher.id, senderName: teacher.name, recipientId, recipientName: recipient.name, ...reaction, createdAt: now, expiresAt: new Date(now.getTime() + 5 * 60_000) });
    return NextResponse.json({ ok: true });
  }

  if (action === "delete-message") {
    const id = text(body.id, 60);
    if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid message" }, { status: 400 });
    await db.collection(getStaffMessagesCollectionName()).deleteOne({ _id: new ObjectId(id), senderId: teacher.id });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
