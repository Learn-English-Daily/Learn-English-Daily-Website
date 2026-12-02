"use server";

import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getAuthenticatedAdmin } from "@/lib/admin-auth";
import { getMongoDb } from "@/lib/mongodb";
import { getStaffAnnouncementsCollectionName } from "@/lib/staff-room";

function clean(value: unknown, max: number) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }

export async function createStaffAnnouncement(formData: FormData) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) return { success: false, message: "Unauthorized" };
  const title = clean(formData.get("title"), 100);
  const body = clean(formData.get("body"), 500);
  const expiresDate = clean(formData.get("expiresDate"), 10);
  if (!title || !body) return { success: false, message: "Add a title and announcement." };
  const now = new Date();
  const expiresAt = /^\d{4}-\d{2}-\d{2}$/.test(expiresDate) ? new Date(`${expiresDate}T23:59:59+07:00`) : undefined;
  const db = await getMongoDb();
  await db.collection(getStaffAnnouncementsCollectionName()).insertOne({ title, body, kind: "notice", active: true, startsAt: now, ...(expiresAt ? { expiresAt } : {}), createdById: admin.id, createdByName: admin.name, createdAt: now, updatedAt: now });
  revalidatePath("/admin/teachers"); revalidatePath("/teacher/staff-room");
  return { success: true, message: "Staff-room announcement published." };
}

export async function removeStaffAnnouncement(formData: FormData) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) return { success: false, message: "Unauthorized" };
  const id = clean(formData.get("id"), 60);
  if (!ObjectId.isValid(id)) return { success: false, message: "Announcement not found." };
  const db = await getMongoDb();
  await db.collection(getStaffAnnouncementsCollectionName()).updateOne({ _id: new ObjectId(id) }, { $set: { active: false, removedAt: new Date(), removedById: admin.id, removedByName: admin.name } });
  revalidatePath("/admin/teachers"); revalidatePath("/teacher/staff-room");
  return { success: true, message: "Announcement removed." };
}
