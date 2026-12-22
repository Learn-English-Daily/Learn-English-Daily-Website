"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserQRCodeReader, type IScannerControls } from "@zxing/browser";
import { DecodeHintType } from "@zxing/library";
import { Camera, CameraOff, CheckCircle2, ImageUp, QrCode, RefreshCw, SwitchCamera, Users, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Student = { studentId: string; studentName: string };
type CheckIn = Student & { checkedInAt: string | Date };

function timeLabel(value: string | Date) {
  return new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(value));
}

function createQrReader() {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserQRCodeReader(hints, { delayBetweenScanAttempts: 120, delayBetweenScanSuccess: 900 });
}

export function GroupQrCheckIn({ sessionId, batchName, meetingNumber, roster, initialCheckIns }: { sessionId: string; batchName: string; meetingNumber: number; roster: Student[]; initialCheckIns: CheckIn[] }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const processingRef = useRef(false);
  const handledQrValuesRef = useRef(new Set<string>());
  const [running, setRunning] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("environment");
  const [checkIns, setCheckIns] = useState(initialCheckIns);
  const [message, setMessage] = useState("Open the camera when students are ready.");
  const [tone, setTone] = useState<"idle" | "success" | "error">("idle");

  const processQrValue = useCallback(async (qrValue: string, fromCamera = false) => {
    if (fromCamera && handledQrValuesRef.current.has(qrValue)) return;
    if (processingRef.current) return;
    processingRef.current = true;
    try {
      const response = await fetch("/teacher/api/group-check-in", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId, qrValue }) });
      const data = await response.json() as { error?: string; duplicate?: boolean; student?: CheckIn };
      if (!response.ok || !data.student) {
        setTone("error"); setMessage(data.error || "This QR code could not be checked in.");
      } else if (data.duplicate) {
        handledQrValuesRef.current.add(qrValue);
        setTone("error"); setMessage(`${data.student.studentName} is already checked in.`);
      } else {
        handledQrValuesRef.current.add(qrValue);
        setCheckIns((current) => current.some((entry) => entry.studentId === data.student?.studentId) ? current : [...current, data.student!]);
        setTone("success"); setMessage(`${data.student.studentName} — attendance recorded! Show the next student's QR code.`);
        try { const context = new AudioContext(); const oscillator = context.createOscillator(); oscillator.frequency.value = 880; oscillator.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + .14); } catch {}
      }
    } catch {
      setTone("error"); setMessage("Connection problem. Keep the manual attendance option as the fallback.");
    } finally {
      processingRef.current = false;
    }
  }, [sessionId]);

  useEffect(() => {
    if (!running || !videoRef.current) return;
    const reader = createQrReader();
    let active = true;
    setMessage("Camera ready. Hold the QR code steady inside the yellow square.");
    reader.decodeFromConstraints({
      audio: false,
      video: {
        facingMode: { ideal: cameraFacing },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    }, videoRef.current, async (result) => {
      if (!active || !result) return;
      await processQrValue(result.getText(), true);
    }).then((controls) => { if (active) controlsRef.current = controls; else controls.stop(); }).catch(() => { setTone("error"); setMessage("Camera could not start. Allow camera access or use manual attendance."); setRunning(false); });
    return () => { active = false; controlsRef.current?.stop(); controlsRef.current = null; };
  }, [cameraFacing, processQrValue, running]);

  async function uploadCardPhoto(file: File | undefined) {
    if (!file) return;
    const imageUrl = URL.createObjectURL(file);
    setTone("idle");
    setMessage("Reading the QR code from the card photo...");
    try {
      const result = await createQrReader().decodeFromImageUrl(imageUrl);
      await processQrValue(result.getText());
    } catch {
      setTone("error");
      setMessage("The QR code is not clear enough in this photo. Upload a sharper, closer photo of the full QR code.");
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  }

  function stop() { controlsRef.current?.stop(); setRunning(false); router.refresh(); }
  function switchCamera() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setTone("idle");
    setMessage(`Switching to the ${cameraFacing === "environment" ? "front" : "back"} camera...`);
    setCameraFacing((current) => current === "environment" ? "user" : "environment");
  }
  return <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-lead-blue">Student QR self-check-in</p><h3 className="mt-1 font-heading text-xl font-extrabold text-lead-navy">{batchName} / Meeting {meetingNumber}</h3><p className="mt-1 text-sm text-lead-gray">Students scan the Parent QR printed on their LEAD ID card. Manual attendance remains available.</p></div><span className="rounded-full bg-white px-3 py-2 text-sm font-bold text-lead-blue"><Users className="mr-1 inline h-4 w-4" /> {checkIns.length}/{roster.length}</span></div>
    {running ? <div className="mt-4 overflow-hidden rounded-2xl bg-slate-950 p-3"><video ref={videoRef} muted playsInline className="mx-auto aspect-[4/3] max-h-[430px] w-full rounded-xl object-cover" /><div className="pointer-events-none relative -mt-[52%] mb-[12%] mx-auto aspect-square w-[54%] rounded-3xl border-4 border-yellow-300 shadow-[0_0_0_999px_rgba(0,0,0,.22)]" /></div> : null}
    <div className={`mt-4 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-bold ${tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : tone === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-blue-100 bg-white text-lead-gray"}`}>{tone === "success" ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : tone === "error" ? <XCircle className="h-5 w-5 shrink-0" /> : <QrCode className="h-5 w-5 shrink-0 text-lead-blue" />}{message}</div>
    <div className="mt-4 flex flex-wrap gap-2">{running ? <><Button type="button" variant="secondary" onClick={stop}><CameraOff className="h-4 w-4" />Stop Scanner & Refresh Attendance</Button><Button type="button" variant="secondary" onClick={switchCamera}><SwitchCamera className="h-4 w-4" />Use {cameraFacing === "environment" ? "Front" : "Back"} Camera</Button></> : <Button type="button" onClick={() => { setTone("idle"); setMessage("Point the camera at one student ID card at a time."); setRunning(true); }}><Camera className="h-4 w-4" />Start QR Scanner</Button>}<label className="focus-ring inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-lead-navy transition hover:bg-slate-50"><ImageUp className="h-4 w-4" />Upload Card Photo<input type="file" accept="image/*" className="sr-only" onChange={(event) => { void uploadCardPhoto(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label><Button type="button" variant="secondary" onClick={() => router.refresh()}><RefreshCw className="h-4 w-4" />Refresh List</Button></div>
    <div className="mt-4 grid gap-2 sm:grid-cols-2">{roster.map((student) => { const entry = checkIns.find((item) => item.studentId === student.studentId); return <div key={student.studentId} className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm ${entry ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"}`}><div><p className="font-bold text-lead-navy">{student.studentName}</p><p className="text-xs text-lead-gray">{student.studentId}</p></div><span className={`text-xs font-bold ${entry ? "text-emerald-700" : "text-slate-400"}`}>{entry ? `✓ ${timeLabel(entry.checkedInAt)} WIB` : "Waiting"}</span></div>; })}</div>
    {checkIns.length === roster.length && roster.length ? <p className="mt-4 rounded-xl bg-emerald-600 px-4 py-3 text-center font-bold text-white">All students have checked in. The teacher can review and finalize attendance after class.</p> : null}
  </div>;
}
