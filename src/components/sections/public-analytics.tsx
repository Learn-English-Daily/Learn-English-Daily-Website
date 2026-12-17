"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { paths } from "@/lib/public-seo";

const id = "G-V135VPKYYJ";
const key = "lead-analytics-choice";
let initialized = false;
let previous = "";

function tag(...args: unknown[]) {
  if (!args.length) return;
  const target = window as Window & { dataLayer?: unknown[] };
  // Google tag reads the function's arguments object, not a rest-parameter array.
  // eslint-disable-next-line prefer-rest-params
  (target.dataLayer ??= []).push(arguments);
}

export function PublicAnalytics() {
  const path = usePathname();
  const [choice, setChoice] = useState<string | null>(null);
  const [, language, ...parts] = path.split("/");
  const eligible = paths.includes(parts.join("/")) && (language === "en" || language === "id");
  const indo = language === "id";
  useEffect(() => {
    if (!id || !eligible || location.hostname !== "www.learn-english-daily.com") return;
    try { setChoice(localStorage.getItem(key) || "ask"); } catch { setChoice("ask"); }
  }, [eligible]);

  useEffect(() => {
    if (!eligible || !id || choice !== "yes") return;
    if (!initialized) {
      initialized = true;
      tag("js", new Date());
      tag("config", id, { send_page_view: false, allow_google_signals: false,
        allow_ad_personalization_signals: false, page_location: location.origin + path,
        page_referrer: document.referrer ? new URL(document.referrer).origin : "" });
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
      document.head.appendChild(script);
    }
    const page = { page_location: location.origin + path, language };
    if (previous !== path) {
      tag("event", "page_view", page);
      previous = path;
    }
    const lead = () => tag("event", "generate_lead", page);
    const click = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href^="https://wa.me/"]')) {
        tag("event", "whatsapp_click", page);
      }
    };
    document.addEventListener("lead:submitted", lead);
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("lead:submitted", lead);
      document.removeEventListener("click", click, true);
    };
  }, [choice, eligible, language, path]);

  function decide(value: string) {
    try { localStorage.setItem(key, value); } catch { /* Session-only choice */ }
    setChoice(value);
    if (initialized && value === "no") location.reload();
  }
  if (!choice || !eligible) return null;
  return <aside className="bg-white p-4 text-center text-sm text-lead-navy">
    {choice === "ask" ? <div className="fixed bottom-3 left-3 z-[90] max-w-sm rounded-xl border bg-white p-4 text-left shadow-lg max-sm:right-3">
      <p>{indo ? "Bolehkah kami menggunakan cookie Google Analytics untuk mengukur kunjungan, klik WhatsApp, dan pengiriman formulir? Pilihan dapat diubah di bawah halaman." : "May we use Google Analytics cookies to measure visits, WhatsApp clicks and form submissions? You can change your choice at the bottom of this page."}</p>
      <div className="mt-3 flex gap-3">
        <button className="rounded-lg border px-4 py-2" onClick={() => decide("no")}>{indo ? "Tolak" : "Decline"}</button>
        <button className="rounded-lg border px-4 py-2" onClick={() => decide("yes")}>{indo ? "Izinkan" : "Allow"}</button>
      </div>
    </div> : <button className="underline" onClick={() => setChoice("ask")}>{indo ? "Pengaturan cookie" : "Cookie settings"}</button>}
  </aside>;
}
