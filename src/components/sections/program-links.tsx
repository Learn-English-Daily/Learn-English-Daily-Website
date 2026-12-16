import Link from "next/link";
import { keys, programs } from "@/lib/public-seo";
import type { Locale } from "@/lib/content";

export function ProgramLinks({locale}: {locale: Locale}) {
  return <div className="my-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{keys.map(key =>
    <Link key={key} className="rounded-2xl bg-blue-50 p-5 text-sm text-lead-navy hover:bg-blue-100" href={`/${locale}/courses/${key}`}>
      <strong className="mb-2 block text-base text-lead-blue">{programs[key][0]} →</strong>{programs[key][locale==="id"?2:1]}
    </Link>)}</div>;
}
