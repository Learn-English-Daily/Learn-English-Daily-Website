"use client";

import { useState } from "react";
import { ProgramLinks } from "./program-links";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { content, iconMap, type Locale } from "@/lib/content";

const groups = [
  { en: "All courses", id: "Semua kursus", courses: [] },
  { en: "Everyday English", id: "Sehari-hari", courses: [0, 3, 4] },
  { en: "Kids & school", id: "Anak & sekolah", courses: [7, 1, 2, 5] },
  { en: "Work", id: "Karier", courses: [6] }
];
const colors = ["bg-blue-100 text-blue-800", "bg-amber-100 text-amber-900", "bg-emerald-100 text-emerald-900", "bg-violet-100 text-violet-900"];

export function CoursePicker({ locale }: { locale: Locale }) {
  const [selected, select] = useState(0);
  const copy = content[locale];
  const indices = selected ? groups[selected].courses : copy.courses.map((_, i) => i);
  return <section id="courses" className="container-shell py-16 lg:py-20">
    <div className="flex flex-wrap items-center justify-between gap-6">
      <h2 className="font-heading text-4xl font-extrabold text-lead-navy lg:text-5xl">{locale === "en" ? "Find your course" : "Temukan kursusmu"}</h2>
      <div className="flex flex-wrap gap-2">
        {groups.map((group, i) => <button key={group.en} type="button" aria-pressed={selected === i} onClick={() => select(i)}
          className={`focus-ring rounded-full border px-4 py-3 text-sm font-bold transition ${selected === i ? "border-lead-navy bg-lead-navy text-white" : "border-slate-200 text-slate-700 hover:border-blue-500"}`}>{group[locale]}</button>)}
      </div>
    </div>
    <div aria-live="polite" className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {indices.map(i => {
        const [title, description, duration, level, icon] = copy.courses[i];
        const Symbol = iconMap[icon as keyof typeof iconMap];
        return <Link key={title} href={`/${locale}/courses`} className="focus-ring group flex flex-col rounded-3xl border border-slate-200 p-6 transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-600"><span className={`rounded-2xl p-4 ${colors[i % colors.length]}`}><Symbol size={26}/></span>{level}</div>
          <h3 className="mt-6 font-heading text-xl font-extrabold leading-tight text-lead-navy">{title}</h3>
          <p className="mb-6 mt-3 flex-1 text-sm leading-6 text-slate-600">{description}</p>
          <div className="flex items-center justify-between border-t pt-4 text-sm font-bold text-blue-700">{duration}<ArrowUpRight className="transition group-hover:translate-x-1" size={19}/></div>
        </Link>;
      })}
    </div>
    <Link className="mt-8 inline-block font-bold text-lead-blue underline" href={`/${locale}/courses`}>{locale==="id"?"Bandingkan program LEAD":"Compare LEAD programs"}</Link>
    <ProgramLinks locale={locale}/>
  </section>;
}
