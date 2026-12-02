import { cookies } from "next/headers";
import { getMongoDb } from "@/lib/mongodb";
import { getEmployeeTeacherById } from "@/lib/teachers";
import { isValidTeacherSession, TEACHER_ID_COOKIE, TEACHER_SESSION_COOKIE } from "@/lib/teacher-auth";

export async function getCurrentAuthenticatedTeacher() {
  const store = await cookies();
  const teacherId = store.get(TEACHER_ID_COOKIE)?.value || "";
  const session = store.get(TEACHER_SESSION_COOKIE)?.value || "";
  const db = await getMongoDb();
  const teacher = await getEmployeeTeacherById(db, teacherId);
  return teacher?.username && isValidTeacherSession(teacher.id, teacher.username, session) ? teacher : null;
}
