"use client";

import { useEffect, useState } from "react";
import { BookOpenText, CalendarCheck, Coffee, Sparkles, Users } from "lucide-react";

const tabs = [
  { href: "/teacher", label: "Attendance", key: "attendance", icon: CalendarCheck },
  { href: "/teacher/journals", label: "Journal", key: "journal", icon: BookOpenText },
  { href: "/teacher/group-classes", label: "Group Classes", key: "group-classes", icon: Users },
  { href: "/teacher/classroom", label: "My Classroom", key: "classroom", icon: Sparkles },
  { href: "/teacher/staff-room", label: "Virtual Staff Room", key: "staff-room", icon: Coffee }
] as const;

type TeacherTabKey = (typeof tabs)[number]["key"] | "assessments";

export function TeacherPortalTabs({ active }: { active: TeacherTabKey }) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      await fetch("/api/teacher/staff-room", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "heartbeat", state: document.hidden ? "idle" : "online" }) }).catch(() => undefined);
      return fetch("/api/teacher/staff-room", { cache: "no-store" }).then((response) => response.ok ? response.json() : null).then((data) => { if (!cancelled && data) setUnread(Number(data.unreadCount) || 0); }).catch(() => undefined);
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);
  return (
    <nav className="container-shell -mb-4 flex flex-wrap gap-2 pt-5" aria-label="Teacher portal sections">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = active === tab.key;

        return (
          <a
            key={tab.key}
            href={tab.href}
            className={`focus-ring inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
              isActive
                ? "bg-lead-blue text-white shadow-soft"
                : "border border-blue-100 bg-white text-lead-navy hover:border-lead-blue hover:text-lead-blue"
            }`}
            aria-current={isActive ? "page" : undefined}
          >
            <Icon className="h-4 w-4" />
            {tab.label}
            {tab.key === "staff-room" && unread > 0 ? <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white">{unread > 99 ? "99+" : unread}</span> : null}
          </a>
        );
      })}
    </nav>
  );
}
