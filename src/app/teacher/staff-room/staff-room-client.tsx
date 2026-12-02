"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Expand, Send, Settings2, Users, Volume2, VolumeX, X } from "lucide-react";
import { avatarSettings, TeacherAvatar } from "@/app/teacher/teacher-avatar";
import { StaffRoomWorld } from "@/app/teacher/staff-room/staff-room-world";
import { Button } from "@/components/ui/button";
import type { StaffRoomMessage, StaffRoomTeacher } from "@/lib/staff-room";

type Snapshot = {
  currentTeacherId: string;
  teachers: StaffRoomTeacher[];
  messages: StaffRoomMessage[];
  unreadCount: number;
  announcements: Array<{ id: string; title: string; body: string; kind: string }>;
  reactions: Array<{ id: string; senderName: string; emoji: string; label: string }>;
};

const statusOptions = [
  ["automatic", "Automatic"], ["preparing", "Preparing Lessons"], ["on-break", "On Break"], ["do-not-disturb", "Do Not Disturb"], ["away", "Away"]
] as const;
const reactionOptions = [["wave", "👋"], ["coffee", "☕"], ["celebrate", "🎉"], ["encourage", "💪"], ["appreciate", "❤️"], ["star", "⭐"]] as const;

async function post(payload: Record<string, unknown>) {
  const response = await fetch("/api/teacher/staff-room", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

export function StaffRoomClient({ initial }: { initial: Snapshot }) {
  const [data, setData] = useState(initial);
  const [selectedId, setSelectedId] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState(() => initial.teachers.find((teacher) => teacher.id === initial.currentTeacherId)?.manualStatus || "automatic");
  const [statusMessage, setStatusMessage] = useState(() => initial.teachers.find((teacher) => teacher.id === initial.currentTeacherId)?.statusMessage || "");
  const [hideMood, setHideMood] = useState(false);
  const [sound, setSound] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [notice, setNotice] = useState("");
  const lastActivity = useRef(Date.now());
  const roomRef = useRef<HTMLDivElement>(null);
  const selected = data.teachers.find((teacher) => teacher.id === selectedId) || null;
  const me = data.teachers.find((teacher) => teacher.id === data.currentTeacherId);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/teacher/staff-room", { cache: "no-store" });
    if (response.ok) setData(await response.json());
  }, []);

  useEffect(() => {
    const activity = () => { lastActivity.current = Date.now(); };
    for (const name of ["pointerdown", "keydown", "touchstart"] as const) window.addEventListener(name, activity, { passive: true });
    const heartbeat = async () => {
      const idle = document.hidden || Date.now() - lastActivity.current > 5 * 60_000;
      await post({ action: "heartbeat", state: idle ? "idle" : "online" }).catch(() => undefined);
    };
    void heartbeat().then(refresh);
    const timer = window.setInterval(() => { void heartbeat().then(refresh); }, document.hidden ? 60_000 : 25_000);
    return () => { window.clearInterval(timer); for (const name of ["pointerdown", "keydown", "touchstart"] as const) window.removeEventListener(name, activity); };
  }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 3_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!selectedId) return;
    void post({ action: "read", senderId: selectedId }).then(refresh).catch(() => undefined);
  }, [selectedId, refresh]);

  const conversations = useMemo(() => selected ? data.messages.filter((item) => (item.senderId === selected.id && item.recipientId === data.currentTeacherId) || (item.senderId === data.currentTeacherId && item.recipientId === selected.id)) : [], [data, selected]);
  const unreadByTeacher = useMemo(() => data.messages.reduce((map, item) => { if (item.recipientId === data.currentTeacherId && !item.readAt) map.set(item.senderId, (map.get(item.senderId) || 0) + 1); return map; }, new Map<string, number>()), [data]);

  const saveStatus = async () => {
    try { await post({ action: "status", status, statusMessage, hideMood }); setNotice("Your staff-room status is updated."); await refresh(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Could not update status."); }
  };
  const sendMessage = async () => {
    if (!selected || !message.trim()) return;
    const value = message.trim(); setMessage("");
    try { await post({ action: "message", recipientId: selected.id, body: value, clientId: crypto.randomUUID() }); if (sound) navigator.vibrate?.(30); await refresh(); }
    catch (error) { setMessage(value); setNotice(error instanceof Error ? error.message : "Message not sent."); }
  };
  const react = async (reaction: string) => { if (selected) { await post({ action: "reaction", recipientId: selected.id, reaction }).catch(() => undefined); setNotice(`Sent to ${selected.name}.`); } };
  const move = useCallback(async (position: { x: number; y: number }) => { await post({ action: "position", ...position }); }, []);

  const active = data.teachers.filter((teacher) => teacher.zone !== "offline");
  const offline = data.teachers.filter((teacher) => teacher.zone === "offline");

  return <section className="container-shell py-6">
    {data.reactions.length ? <div className="mb-4 flex flex-wrap gap-2">{data.reactions.map((reaction) => <span key={reaction.id} className="animate-bounce rounded-full border border-yellow-200 bg-yellow-50 px-4 py-2 text-sm font-bold text-amber-900">{reaction.emoji} {reaction.senderName} {reaction.label}</span>)}</div> : null}
    <div className="mb-4 grid gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm lg:grid-cols-[1fr_auto]">
      <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto]">
        <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-lead-navy">{statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <input value={statusMessage} onChange={(event) => setStatusMessage(event.target.value.slice(0, 120))} placeholder="Optional status message" className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
        <Button onClick={saveStatus} size="sm"><Settings2 className="h-4 w-4" />Update</Button>
      </div>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-2 text-xs font-bold text-lead-gray"><input type="checkbox" checked={hideMood} onChange={(event) => setHideMood(event.target.checked)} />Hide mood</label>
        <button onClick={() => setSound((value) => !value)} className="rounded-xl border p-2" aria-label="Toggle sound">{sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
        <button onClick={() => setReduceMotion((value) => !value)} className="rounded-xl border px-3 py-2 text-xs font-bold">{reduceMotion ? "Motion off" : "Reduce motion"}</button>
        <button onClick={() => roomRef.current?.requestFullscreen?.()} className="rounded-xl border p-2" aria-label="Fullscreen"><Expand className="h-4 w-4" /></button>
      </div>
    </div>
    {notice ? <button onClick={() => setNotice("")} className="mb-4 w-full rounded-xl bg-blue-50 px-4 py-3 text-left text-sm font-bold text-lead-blue">{notice}</button> : null}

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div ref={roomRef} className="min-w-0"><div className="mb-3 flex items-center justify-between rounded-2xl bg-white px-5 py-3 shadow-sm"><div><p className="text-xs font-black uppercase tracking-[.16em] text-lead-blue">Shared live world · WIB</p><p className="font-heading text-xl font-extrabold text-lead-navy">Welcome, {me?.name}</p></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">{active.length} here now</span></div><StaffRoomWorld teachers={data.teachers} currentTeacherId={data.currentTeacherId} reduceMotion={reduceMotion} onSelect={setSelectedId} onMove={move} /></div>

      <aside className="grid content-start gap-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><h2 className="font-heading text-lg font-extrabold text-lead-navy">Teacher roster</h2><Users className="h-5 w-5 text-lead-blue" /></div><div className="mt-3 grid gap-2">{data.teachers.map((teacher) => <button key={teacher.id} onClick={() => setSelectedId(teacher.id)} className={`flex items-center gap-3 rounded-xl border p-2 text-left transition hover:border-lead-blue ${selectedId === teacher.id ? "border-lead-blue bg-blue-50" : "border-slate-100"}`}><span className="relative grid h-12 w-12 place-items-center overflow-hidden rounded-xl bg-slate-100"><TeacherAvatar settings={avatarSettings(teacher.avatar)} className="mt-4 h-16 w-14"/><i className={`absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full ring-2 ring-white ${teacher.presence === "online" ? "bg-emerald-500" : teacher.presence === "idle" ? "bg-amber-400" : "bg-slate-400"}`} /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-lead-navy">{teacher.name}</span><span className="block truncate text-xs text-lead-gray">{teacher.activity}</span></span>{unreadByTeacher.get(teacher.id) ? <span className="rounded-full bg-rose-500 px-2 py-1 text-[10px] font-black text-white">{unreadByTeacher.get(teacher.id)}</span> : null}</button>)}</div></div>
        <div className="rounded-2xl border border-yellow-200 bg-yellow-50 p-4 shadow-sm"><div className="flex items-center gap-2 text-amber-800"><Bell className="h-5 w-5"/><h2 className="font-heading font-extrabold">Staff Noticeboard</h2></div><div className="mt-3 grid gap-2">{data.announcements.map((item) => <article key={item.id} className="rounded-xl bg-white p-3 shadow-sm"><p className="font-bold text-lead-navy">{item.title}</p><p className="mt-1 text-xs text-lead-gray">{item.body}</p></article>)}{!data.announcements.length ? <p className="rounded-xl bg-white/70 p-3 text-xs text-lead-gray">What is one good thing that happened in class today?</p> : null}</div></div>
        {offline.length ? <div className="rounded-2xl bg-white p-4 shadow-sm"><h2 className="font-heading font-extrabold text-lead-navy">Offline teachers</h2><p className="mt-1 text-xs text-lead-gray">Messages will be waiting when they return.</p><div className="mt-3 flex flex-wrap gap-2">{offline.map((teacher) => <button key={teacher.id} onClick={() => setSelectedId(teacher.id)} className="rounded-full bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600">{teacher.name}</button>)}</div></div> : null}
      </aside>
    </div>

    {selected ? <div className="fixed inset-0 z-50 grid place-items-end bg-slate-950/30 p-0 sm:place-items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(""); }}><div className="flex h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:h-[720px] sm:rounded-3xl"><header className="flex items-start gap-4 border-b bg-[linear-gradient(135deg,#eff6ff,#fff7d6)] p-5"><span className="grid h-20 w-20 place-items-center overflow-hidden rounded-2xl bg-white shadow"><TeacherAvatar settings={avatarSettings(selected.avatar)} className="mt-6 h-28 w-24" /></span><div className="min-w-0 flex-1"><h2 className="font-heading text-2xl font-extrabold text-lead-navy">{selected.name}</h2><p className="mt-1 text-sm font-bold text-lead-blue">{selected.activity}</p><p className="mt-1 text-sm text-lead-gray">{selected.mood ? `${selected.mood.emoji} ${selected.mood.label}` : "Mood hidden"}{selected.statusMessage ? ` · ${selected.statusMessage}` : ""}</p></div><button onClick={() => setSelectedId("")} className="rounded-xl bg-white p-2"><X className="h-5 w-5" /></button></header><div className="border-b p-3"><p className="mb-2 text-xs font-black uppercase tracking-wider text-lead-gray">Send a quick reaction</p><div className="flex flex-wrap gap-2">{selected.id !== data.currentTeacherId ? reactionOptions.map(([key, emoji]) => <button key={key} onClick={() => react(key)} className="rounded-xl border bg-white px-3 py-2 text-xl hover:bg-yellow-50">{emoji}</button>) : <span className="text-sm text-lead-gray">This is you.</span>}</div></div><div className="flex-1 overflow-y-auto bg-slate-50 p-4"><div className="grid gap-2">{conversations.map((item) => <div key={item.id} className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm ${item.senderId === data.currentTeacherId ? "ml-auto bg-lead-blue text-white" : "bg-white text-lead-navy shadow-sm"}`}><p>{item.body}</p><p className={`mt-1 text-[10px] ${item.senderId === data.currentTeacherId ? "text-blue-100" : "text-lead-gray"}`}>{new Date(item.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}{item.senderId === data.currentTeacherId ? item.readAt ? " · Read" : " · Sent" : ""}</p></div>)}{!conversations.length ? <p className="py-10 text-center text-sm text-lead-gray">Start a private conversation with {selected.name}.</p> : null}</div></div>{selected.id !== data.currentTeacherId ? <div className="flex gap-2 border-t p-4"><textarea value={message} onChange={(event) => setMessage(event.target.value.slice(0, 1000))} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} rows={2} placeholder={`Message ${selected.name}`} className="min-h-12 flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm"/><Button onClick={sendMessage} disabled={!message.trim()}><Send className="h-4 w-4"/></Button></div> : null}</div></div> : null}
  </section>;
}
