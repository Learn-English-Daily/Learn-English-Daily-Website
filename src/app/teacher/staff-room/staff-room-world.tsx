"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, MessageCircle } from "lucide-react";
import { avatarSettings, TeacherAvatar } from "@/app/teacher/teacher-avatar";
import type { StaffRoomTeacher } from "@/lib/staff-room";

const worldWidth = 1440;
const worldHeight = 900;
const movementKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"]);

export function StaffRoomWorld({ teachers, currentTeacherId, reduceMotion, onSelect, onMove }: { teachers: StaffRoomTeacher[]; currentTeacherId: string; reduceMotion: boolean; onSelect: (id: string) => void; onMove: (position: { x: number; y: number }) => Promise<void> }) {
  const meFromServer = teachers.find((teacher) => teacher.id === currentTeacherId);
  const [position, setPosition] = useState(meFromServer?.position || { x: 50, y: 70 });
  const pressed = useRef(new Set<string>());
  const positionRef = useRef(position);
  const lastSent = useRef(0);
  const frame = useRef(0);
  const viewport = useRef<HTMLDivElement>(null);
  const canMove = meFromServer?.zone === "lounge";

  useEffect(() => { if (!pressed.current.size && meFromServer?.position) { setPosition(meFromServer.position); positionRef.current = meFromServer.position; } }, [meFromServer?.position.x, meFromServer?.position.y]);
  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    node.scrollTo({ left: Math.max(0, worldWidth * position.x / 100 - node.clientWidth / 2), top: Math.max(0, worldHeight * position.y / 100 - node.clientHeight / 2), behavior: "smooth" });
  }, []);

  const sendPosition = useCallback((next: { x: number; y: number }) => {
    const now = Date.now();
    if (now - lastSent.current < 500) return;
    lastSent.current = now;
    void onMove(next);
  }, [onMove]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => { const key = event.key.length === 1 ? event.key.toLowerCase() : event.key; if (movementKeys.has(key)) { event.preventDefault(); pressed.current.add(key); } };
    const up = (event: KeyboardEvent) => { const key = event.key.length === 1 ? event.key.toLowerCase() : event.key; pressed.current.delete(key); };
    const tick = () => {
      if (canMove && pressed.current.size) {
        const speed = 0.34;
        let dx = 0; let dy = 0;
        if (pressed.current.has("ArrowLeft") || pressed.current.has("a")) dx -= speed;
        if (pressed.current.has("ArrowRight") || pressed.current.has("d")) dx += speed;
        if (pressed.current.has("ArrowUp") || pressed.current.has("w")) dy -= speed;
        if (pressed.current.has("ArrowDown") || pressed.current.has("s")) dy += speed;
        const next = { x: Math.max(4, Math.min(96, positionRef.current.x + dx)), y: Math.max(42, Math.min(93, positionRef.current.y + dy)) };
        positionRef.current = next; setPosition(next); sendPosition(next);
      }
      frame.current = requestAnimationFrame(tick);
    };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); frame.current = requestAnimationFrame(tick);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); cancelAnimationFrame(frame.current); };
  }, [canMove, sendPosition]);

  const moveButton = (key: string, active: boolean) => { if (active) pressed.current.add(key); else pressed.current.delete(key); };
  const others = useMemo(() => teachers.filter((teacher) => teacher.id !== currentTeacherId && teacher.zone !== "offline"), [teachers, currentTeacherId]);

  return <div className="relative">
    <div ref={viewport} className="h-[70vh] min-h-[620px] overflow-auto rounded-[2rem] border-4 border-white bg-slate-200 shadow-xl" tabIndex={0} aria-label="Interactive virtual staff room. Move with arrow keys or W A S D.">
      <div className="relative overflow-hidden" style={{ width: worldWidth, height: worldHeight, background: "linear-gradient(135deg,#dbeafe 0 25%,#f8fafc 25% 75%,#fef3c7 75%)" }}>
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(#94a3b8 1px,transparent 1px),linear-gradient(90deg,#94a3b8 1px,transparent 1px)", backgroundSize: "48px 48px" }} />
        <RoomArea className="left-[3%] top-[5%] h-[32%] w-[52%] border-blue-300 bg-blue-100/90" title="Teaching Studio" subtitle="Live and scheduled classes" icon="💻"><div className="mt-7 grid grid-cols-4 gap-8 px-7">{Array.from({ length: 8 }, (_, index) => <Desk key={index} />)}</div></RoomArea>
        <RoomArea className="right-[3%] top-[5%] h-[32%] w-[37%] border-violet-300 bg-violet-100/90" title="Preparation Library" subtitle="Planning and focused work" icon="📚"><div className="mt-8 flex justify-around"><span className="text-7xl">📖</span><span className="text-7xl">🗄️</span><span className="text-7xl">🖥️</span></div></RoomArea>
        <RoomArea className="bottom-[5%] left-[3%] h-[34%] w-[30%] border-amber-300 bg-amber-100/90" title="Coffee Lounge" subtitle="Relax and catch up" icon="☕"><div className="mt-10 flex items-end justify-around"><span className="text-8xl">🛋️</span><span className="text-6xl">🪴</span><span className="text-7xl">🫖</span></div></RoomArea>
        <RoomArea className="bottom-[9%] right-[3%] h-[27%] w-[24%] rotate-1 border-yellow-400 bg-yellow-100" title="Staff Noticeboard" subtitle="News and reminders" icon="📌"><div className="mt-8 grid grid-cols-2 gap-3 px-5"><i className="h-20 rotate-[-3deg] bg-white shadow"/><i className="h-20 rotate-2 bg-blue-50 shadow"/></div></RoomArea>
        <div className="absolute bottom-[10%] left-[38%] grid h-[22%] w-[29%] place-items-center rounded-[50%] border-8 border-white/70 bg-emerald-100/80 shadow-inner"><div className="text-center"><span className="text-7xl">🌳</span><p className="font-heading text-lg font-black text-emerald-900">Indoor Garden</p><p className="text-xs font-bold text-emerald-700">Meet in the middle</p></div></div>
        <div className="absolute left-[34%] top-[43%] h-[9%] w-[33%] rounded-full bg-white/80 shadow-inner"><p className="pt-7 text-center text-xs font-black uppercase tracking-[.25em] text-slate-400">Community Walkway</p></div>

        {others.map((teacher) => <WorldAvatar key={teacher.id} teacher={teacher} position={teacher.position} current={false} near={distance(position, teacher.position) < 13} reduceMotion={reduceMotion} onSelect={onSelect} />)}
        {meFromServer ? <WorldAvatar teacher={meFromServer} position={position} current near={false} reduceMotion={reduceMotion} onSelect={onSelect} /> : null}
      </div>
    </div>
    <div className="pointer-events-none absolute left-4 top-4 rounded-2xl border border-white/80 bg-slate-950/75 px-4 py-3 text-white shadow-lg backdrop-blur"><p className="text-xs font-black uppercase tracking-wider">Your controls</p><p className="mt-1 text-sm">Arrow keys or WASD to walk</p>{!canMove ? <p className="mt-1 text-xs font-bold text-yellow-300">Movement pauses while teaching or preparing.</p> : null}</div>
    <div className="absolute bottom-5 right-5 grid grid-cols-3 gap-1 rounded-2xl bg-white/90 p-2 shadow-xl backdrop-blur sm:hidden">
      <span/><MoveButton icon={<ArrowUp/>} onDown={() => moveButton("ArrowUp", true)} onUp={() => moveButton("ArrowUp", false)}/><span/>
      <MoveButton icon={<ArrowLeft/>} onDown={() => moveButton("ArrowLeft", true)} onUp={() => moveButton("ArrowLeft", false)}/><MoveButton icon={<ArrowDown/>} onDown={() => moveButton("ArrowDown", true)} onUp={() => moveButton("ArrowDown", false)}/><MoveButton icon={<ArrowRight/>} onDown={() => moveButton("ArrowRight", true)} onUp={() => moveButton("ArrowRight", false)}/>
    </div>
  </div>;
}

function WorldAvatar({ teacher, position, current, near, reduceMotion, onSelect }: { teacher: StaffRoomTeacher; position: { x: number; y: number }; current: boolean; near: boolean; reduceMotion: boolean; onSelect: (id: string) => void }) {
  return <button onClick={() => onSelect(teacher.id)} className="absolute z-20 -translate-x-1/2 -translate-y-1/2 text-center transition-[left,top] duration-500" style={{ left: `${position.x}%`, top: `${position.y}%` }}>
    {near ? <span className="absolute -top-9 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-white px-3 py-1 text-xs font-black text-lead-blue shadow-lg"><MessageCircle className="h-3 w-3"/>Talk</span> : null}
    <span className={`relative mx-auto block h-28 w-24 overflow-hidden rounded-[45%] drop-shadow-xl ${current ? "ring-4 ring-yellow-300" : ""} ${reduceMotion ? "" : "animate-[pulse_3s_ease-in-out_infinite]"}`}><TeacherAvatar settings={avatarSettings(teacher.avatar)} className="h-32 w-28"/></span>
    <span className={`mt-[-5px] block rounded-full px-3 py-1 text-xs font-black shadow ${current ? "bg-lead-blue text-white" : "bg-white text-lead-navy"}`}>{current ? "You · " : ""}{teacher.name}</span>
    <span className="mt-1 inline-block rounded-full bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-white">{teacher.mood?.emoji} {teacher.activity}</span>
  </button>;
}

function RoomArea({ className, title, subtitle, icon, children }: { className: string; title: string; subtitle: string; icon: string; children: React.ReactNode }) { return <section className={`absolute rounded-[2rem] border-4 p-5 shadow-inner ${className}`}><div className="flex items-center gap-3"><span className="text-3xl">{icon}</span><div><h2 className="font-heading text-xl font-black text-lead-navy">{title}</h2><p className="text-xs font-bold text-lead-gray">{subtitle}</p></div></div>{children}</section>; }
function Desk() { return <div className="relative h-20 rounded-xl bg-[#9a6845] shadow-lg"><span className="absolute -top-5 left-1/2 -translate-x-1/2 text-4xl">💻</span><i className="absolute -bottom-8 left-1/2 h-10 w-12 -translate-x-1/2 rounded-lg bg-blue-900"/></div>; }
function MoveButton({ icon, onDown, onUp }: { icon: React.ReactNode; onDown: () => void; onUp: () => void }) { return <button className="grid h-12 w-12 place-items-center rounded-xl bg-lead-blue text-white" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp}>{icon}</button>; }
function distance(left: { x: number; y: number }, right: { x: number; y: number }) { return Math.hypot(left.x - right.x, left.y - right.y); }
