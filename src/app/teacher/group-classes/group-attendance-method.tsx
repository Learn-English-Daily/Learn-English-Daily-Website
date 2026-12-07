"use client";

import { useState, type ReactNode } from "react";
import { ClipboardCheck, QrCode } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function GroupAttendanceMethod({ qrCheckIn, manualAttendance, checkedInCount }: { qrCheckIn: ReactNode; manualAttendance: ReactNode; checkedInCount: number }) {
  const router = useRouter();
  const [method, setMethod] = useState<"choose" | "qr" | "manual">("choose");
  function reviewAttendance() {
    router.refresh();
    setMethod("manual");
  }
  if (method === "choose") return <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5"><p className="text-xs font-bold uppercase tracking-[0.14em] text-lead-blue">Choose attendance method</p><h3 className="mt-1 font-heading text-xl font-extrabold text-lead-navy">How would you like to mark this class?</h3>{checkedInCount ? <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-700">{checkedInCount} student{checkedInCount === 1 ? " has" : "s have"} already checked in by QR.</p> : null}<div className="mt-4 grid gap-3 sm:grid-cols-2"><button type="button" onClick={() => setMethod("qr")} className="focus-ring rounded-2xl border-2 border-blue-200 bg-white p-5 text-left transition hover:-translate-y-1 hover:border-lead-blue hover:shadow"><QrCode className="h-8 w-8 text-lead-blue" /><span className="mt-3 block font-heading text-lg font-extrabold text-lead-navy">Use QR Self Check-in</span><span className="mt-1 block text-sm leading-6 text-lead-gray">Students scan the Parent QR on their ID cards. Review and finalize afterward.</span></button><button type="button" onClick={() => setMethod("manual")} className="focus-ring rounded-2xl border-2 border-slate-200 bg-white p-5 text-left transition hover:-translate-y-1 hover:border-lead-blue hover:shadow"><ClipboardCheck className="h-8 w-8 text-emerald-600" /><span className="mt-3 block font-heading text-lg font-extrabold text-lead-navy">Mark Attendance Manually</span><span className="mt-1 block text-sm leading-6 text-lead-gray">Use the existing attendance table without opening the camera.</span></button></div></div>;
  if (method === "qr") return <div><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold text-lead-navy">QR Self Check-in selected</p><Button type="button" variant="secondary" size="sm" onClick={reviewAttendance}><ClipboardCheck className="h-4 w-4" />Switch to Manual</Button></div>{qrCheckIn}<div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-sm font-bold text-amber-900">QR scans do not complete the class automatically.</p><p className="mt-1 text-xs leading-5 text-amber-800">After scanning, review attendance, add ratings and save the class.</p><Button type="button" className="mt-3" onClick={reviewAttendance}><ClipboardCheck className="h-4 w-4" />Review & Finalize Attendance</Button></div></div>;
  return <div><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-bold text-lead-navy">Manual attendance selected</p>{checkedInCount ? <p className="text-xs text-emerald-700">QR check-ins are already applied to the defaults.</p> : null}</div><Button type="button" variant="secondary" size="sm" onClick={() => setMethod("qr")}><QrCode className="h-4 w-4" />Switch to QR</Button></div>{manualAttendance}</div>;
}
