import { cookies } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { TeacherLoginForm } from "@/app/teacher/login-form";
import { TeacherPortalTabs } from "@/app/teacher/teacher-tabs";
import { StaffRoomClient } from "@/app/teacher/staff-room/staff-room-client";
import { Card } from "@/components/ui/card";
import { getMongoDb } from "@/lib/mongodb";
import { getEmployeeTeacherById } from "@/lib/teachers";
import { isValidTeacherSession, TEACHER_ID_COOKIE, TEACHER_SESSION_COOKIE } from "@/lib/teacher-auth";
import { getStaffRoomSnapshot } from "@/lib/staff-room";

export const dynamic = "force-dynamic";

export default async function StaffRoomPage() {
  noStore();
  const store = await cookies();
  const db = await getMongoDb();
  const teacher = await getEmployeeTeacherById(db, store.get(TEACHER_ID_COOKIE)?.value || "");
  const session = store.get(TEACHER_SESSION_COOKIE)?.value || "";
  if (!teacher?.username || !isValidTeacherSession(teacher.id, teacher.username, session)) {
    return <main className="grid min-h-screen place-items-center bg-lead-soft px-4 py-10"><Card className="w-full max-w-md p-8"><p className="text-sm font-bold uppercase tracking-[.16em] text-lead-blue">LEAD Teacher</p><h1 className="mt-4 font-heading text-3xl font-extrabold text-lead-navy">Virtual Staff Room</h1><p className="mt-3 text-lead-gray">Sign in to meet your teaching team.</p><TeacherLoginForm /></Card></main>;
  }
  const snapshot = await getStaffRoomSnapshot(db, teacher);
  return <main className="min-h-screen bg-[#eef5ff]"><header className="border-b border-blue-100 bg-white"><div className="container-shell py-6"><p className="text-xs font-black uppercase tracking-[.18em] text-lead-blue">LEAD Teacher Community</p><h1 className="mt-2 font-heading text-4xl font-extrabold text-lead-navy">Virtual Staff Room</h1><p className="mt-2 text-sm text-lead-gray">A warm shared space for the people behind every LEAD class.</p></div><TeacherPortalTabs active="staff-room" /></header><StaffRoomClient initial={snapshot} /></main>;
}
