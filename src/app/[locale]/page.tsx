import { base, seo } from "@/lib/public-seo";
export async function generateMetadata({params}: {params: Promise<{locale: Locale}>}) {
  return seo((await params).locale, "");
}
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Mail, MessageCircle } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApprovedReviews } from "@/components/sections/approved-reviews";
import { ContactForm } from "@/components/sections/contact-form";
import { CoursePicker } from "@/components/sections/course-picker";
import { ArrowUpRight, ArrowDown, AudioLines } from "lucide-react";
import { Reveal } from "@/components/sections/motion";
import { ReviewForm } from "@/components/sections/review-form";
import { content, iconMap, sharedContent, type Locale } from "@/lib/content";

function Icon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const Component = iconMap[name as keyof typeof iconMap] ?? CheckCircle2;
  return <Component className={className} aria-hidden="true" />;
}

const accentStyles = [
  "bg-blue-50 text-lead-blue border-blue-100",
  "bg-yellow-50 text-yellow-700 border-yellow-100",
  "bg-emerald-50 text-emerald-700 border-emerald-100",
  "bg-rose-50 text-rose-700 border-rose-100",
  "bg-sky-50 text-sky-700 border-sky-100",
  "bg-violet-50 text-violet-700 border-violet-100",
  "bg-orange-50 text-orange-700 border-orange-100",
  "bg-teal-50 text-teal-700 border-teal-100"
];

const teacherAccentStyles = {
  blue: {
    card: "from-blue-50 to-sky-100 text-lead-blue",
    icon: "bg-lead-blue text-white",
    badge: "bg-blue-100 text-blue-700"
  },
  yellow: {
    card: "from-yellow-50 to-amber-100 text-yellow-700",
    icon: "bg-lead-yellow text-lead-navy",
    badge: "bg-yellow-100 text-yellow-800"
  },
  green: {
    card: "from-emerald-50 to-teal-100 text-emerald-700",
    icon: "bg-emerald-500 text-white",
    badge: "bg-emerald-100 text-emerald-700"
  }
} as const;

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = rawLocale as Locale;
  const copy = content[locale];
  const teacherPhotos = sharedContent.teachers;
  const whatsappHref = "https://wa.me/6281578161241";
  const whatsappDisplay = "+62 815-7816-1241";
  const funCopy =
    locale === "id"
      ? {
          pills: ["Quest speaking harian", "Streak vocabulary", "Feedback ramah"],
          todayQuest: "Quest hari ini",
          speakMinutes: "Berbicara 5 menit",
          confidenceScore: "Skor percaya diri",
          skillQuest: "Quest skill · Latihan live",
          step: "Langkah",
          whatsappNudge: "Butuh bantuan?",
          pricingTitle: "Pilih program belajar yang tepat",
          pricingIntro: "Harga transparan untuk setiap tingkat belajar dan jumlah pertemuan.",
          perMeeting: "Per pertemuan",
          perMonth: "Per bulan",
          meetings: "Pertemuan",
          startingFrom: "Mulai dari"
        }
      : {
          pills: ["Daily speaking quests", "Vocabulary streaks", "Friendly feedback"],
          todayQuest: "Today's quest",
          speakMinutes: "Speak for 5 minutes",
          confidenceScore: "Confidence score",
          skillQuest: "Skill quest · Live practice",
          step: "Step",
          whatsappNudge: "Need help?",
          pricingTitle: "Choose the right learning program",
          pricingIntro: "Clear pricing for each learning level and number of meetings.",
          perMeeting: "Per meeting",
          perMonth: "Per month",
          meetings: "Meetings",
          startingFrom: "Starting from"
        };

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [{ "@type": "WebSite", url: base, name: "Learn English Daily", inLanguage: ["en","id"] },
    { "@type": "EducationalOrganization", "@id": base+"#academy", logo: base+"/images/lead-wordmark-reference.png",
    name: "LEAD (Learn English Daily)",
    url: "https://www.learn-english-daily.com",
    slogan: "Speak English with Confidence." }]
  };

  return (
    <main id="home" className="[&>section]:scroll-mt-20 [&_h2]:tracking-[-.035em]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <section className="overflow-hidden bg-[#fffaf0]">
        <div className="container-shell grid items-center gap-12 py-12 lg:grid-cols-2 lg:gap-8 lg:py-20">
          <div>
            <div className="flex items-center gap-3 text-xs font-extrabold uppercase tracking-[.16em] text-[#1753cd]"><span className="h-2.5 w-2.5 rounded-full bg-blue-600 ring-4 ring-blue-100"/>{copy.hero.eyebrow}</div>
            <h1 className="mt-6 font-heading text-[clamp(2.55rem,5.25vw,5rem)] font-extrabold leading-[1.06] tracking-[-.055em] text-lead-navy">
              {locale === "en" ? "Speak English" : "Bicara Inggris"}<br/>
              {locale === "en" ? "with " : "lebih "}<span className="relative inline-block text-[#205bef]">{locale === "en" ? "confidence." : "percaya diri."}
                <svg aria-hidden="true" viewBox="0 0 340 20" className="absolute -bottom-[.22em] left-0 w-full"><path d="M5 15Q158 -5 335 11Q218 6 32 19" fill="#ffca24" stroke="#ffca24" strokeWidth="4" strokeLinecap="round"/></svg>
              </span>
            </h1>
            <p className="mt-9 max-w-md text-lg leading-8 text-slate-600">{locale === "en" ? "Practice real conversations in live English classes. Get personal feedback from a teacher who knows your goals." : "Latih percakapan sehari-hari di kelas interaktif. Dapatkan masukan langsung dari guru yang memahami tujuanmu."}</p>
            <div className="mt-8 flex flex-wrap items-center gap-5 font-bold">
              <Link href="#contact" className="focus-ring inline-flex items-center gap-3 rounded-full bg-[#205bef] px-6 py-4 text-white shadow-[0_5px_0_#103998] transition hover:-translate-y-1">{copy.cta.trial}<ArrowUpRight size={20}/></Link>
              <Link href="#courses" className="focus-ring inline-flex items-center gap-2 py-3 text-lead-navy hover:text-lead-blue">{copy.cta.courses}<ArrowDown size={18}/></Link>
            </div>
          </div>
          <div className="relative mx-auto aspect-[1.2] w-[92%] max-w-[560px]">
            <div className="absolute inset-0 rotate-6 rounded-[48%_48%_12%_12%] bg-[#ffcf39]"/>
            <Image src="/images/lead-hero.png" alt={locale === "en" ? "Teacher talking with students in a live English class" : "Guru berbicara dengan siswa di kelas daring"} fill priority sizes="(min-width:1280px) 560px, (min-width:1024px) 44vw, (min-width:640px) 560px, 92vw" className="rounded-[48%_48%_12%_12%] object-cover object-[57%_center]"/>
            <span className="absolute -left-[4%] top-[13%] -rotate-6 rounded-3xl rounded-br-sm bg-[#205bef] px-5 py-3 font-heading text-xl font-extrabold text-white shadow-lg sm:text-3xl">Hello! 👋</span>
            <span className="absolute -right-[4%] bottom-[9%] flex rotate-3 items-center gap-2 rounded-3xl rounded-tl-sm bg-white px-5 py-3 font-bold text-lead-navy shadow-lg sm:text-xl"><AudioLines className="text-blue-600"/>Hi, how are you?</span>
            <svg aria-hidden="true" viewBox="0 0 80 80" className="absolute right-[2%] top-0 w-[15%]" fill="none" stroke="#205bef" strokeWidth="7" strokeLinecap="round"><path d="M10 39L16 8M30 47L59 16M41 65L73 55"/></svg>
          </div>
        </div>
        <div className="bg-[#102858] text-white"><ul className="container-shell grid grid-cols-2 gap-5 py-7 text-sm font-semibold lg:grid-cols-4 lg:text-base">{copy.hero.trust.map(label => <li key={label} className="flex items-center gap-3 lg:justify-center"><CheckCircle2 className="shrink-0 text-yellow-300" size={21}/>{label}</li>)}</ul></div>
      </section>

      <CoursePicker locale={locale}/>
      <section id="about" className="section-pad bg-[#f1f6ff]">
        <div className="container-shell">
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className="font-bold uppercase tracking-[0.16em] text-lead-blue">{copy.why.eyebrow}</p>
            <h2 className="mt-4 font-heading text-3xl font-bold text-lead-navy sm:text-4xl">{copy.why.title}</h2>
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {copy.why.items.map(([title, description, icon], index) => (
              <Reveal key={title} delay={index * 0.04}>
                <Card className={`h-full rounded-3xl border-0 p-7 transition hover:-translate-y-1 hover:shadow-soft bg-white`}>
                  <span className={`grid h-12 w-12 place-items-center rounded-2xl ${accentStyles[index % accentStyles.length]}` }>
                    <Icon name={icon} />
                  </span>
                  <h3 className="mt-5 font-heading text-xl font-bold text-lead-navy">{title}</h3>
                  <p className="mt-3 leading-7 text-lead-gray">{description}</p>
                </Card>
              </Reveal>
            ))}
          </div>
        </div>
      </section>


      <section className="section-pad bg-white">
        <div className="container-shell grid gap-14 lg:grid-cols-[0.9fr_1.1fr]">
          <Reveal>
            <h2 className="font-heading text-3xl font-bold text-lead-navy sm:text-4xl">{copy.levels.title}</h2>
            <p className="mt-5 leading-8 text-lead-gray">
              LEAD classes are mapped to clear outcomes, so students always understand what progress should feel like.
            </p>
          </Reveal>
          <div className="relative grid gap-4">
            {copy.levels.items.map(([level, outcome], index) => (
              <Reveal key={level} delay={index * 0.05}>
                <div className="relative rounded-lg border border-slate-200 bg-white p-5 shadow-[0_8px_22px_rgba(15,23,42,0.05)]">
                  <span className="absolute -left-2 top-6 grid h-5 w-5 place-items-center rounded-md bg-lead-yellow text-[10px] font-bold text-lead-navy">
                    {index + 1}
                  </span>
                  <h3 className="font-heading text-lg font-bold text-lead-navy">{level}</h3>
                  <p className="mt-2 text-sm leading-7 text-lead-gray">{outcome}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section-pad play-grid bg-lead-navy text-white">
        <div className="container-shell">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {copy.process.map(([title, description, icon], index) => (
              <Reveal key={title} delay={index * 0.05}>
                <div className="relative h-full rounded-lg border border-white/10 bg-white/10 p-6 shadow-[0_18px_40px_rgba(0,0,0,0.16)]">
                  <span className={`mb-5 grid h-12 w-12 place-items-center rounded-lg ${index % 2 ? "bg-white text-lead-blue" : "bg-lead-yellow text-lead-navy"}`}>
                    <Icon name={icon} />
                  </span>
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-blue-200">
                    {funCopy.step} {index + 1}
                  </p>
                  <h3 className="font-heading text-xl font-bold">{title}</h3>
                  <p className="mt-3 text-sm leading-7 text-slate-300">{description}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section id="teachers" className="section-pad bg-white">
        <div className="container-shell">
          <Reveal className="text-center">
            <h2 className="font-heading text-3xl font-bold text-lead-navy sm:text-4xl">{copy.teachersTitle}</h2>
          </Reveal>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {teacherPhotos.map((teacher) => {
              const accent = teacherAccentStyles[teacher.accent as keyof typeof teacherAccentStyles] ?? teacherAccentStyles.blue;
              return (
              <Card key={teacher.name} className="overflow-hidden">
                <div className={`relative grid h-72 place-items-center overflow-hidden bg-gradient-to-br ${accent.card}`}>
                  {teacher.photo ? (
                    <>
                      <Image
                        src={teacher.photo}
                        alt={`${teacher.name}, LEAD English teacher`}
                        fill
                        sizes="(min-width: 768px) 33vw, 100vw"
                        className="object-cover object-[center_28%]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-lead-navy/25 via-transparent to-transparent" aria-hidden="true" />
                      <span className={`absolute right-4 top-4 grid h-12 w-12 place-items-center rounded-lg shadow-soft ${accent.icon}`}>
                        <Icon name="GraduationCap" className="h-6 w-6" />
                      </span>
                    </>
                  ) : (
                  <div className="relative grid h-32 w-32 place-items-center rounded-full bg-white shadow-soft">
                    <span className={`absolute -right-2 -top-2 grid h-12 w-12 place-items-center rounded-lg ${accent.icon}`}>
                      <Icon name="GraduationCap" className="h-6 w-6" />
                    </span>
                    <span className="font-heading text-4xl font-extrabold tracking-[0.04em]">{teacher.initials}</span>
                    <span className="absolute -bottom-3 rounded-lg bg-white px-3 py-1 text-xs font-bold text-lead-gray shadow-[0_8px_20px_rgba(15,23,42,0.08)]">
                      LEAD
                    </span>
                  </div>
                  )}
                </div>
                <div className="p-6">
                  <h3 className="font-heading text-xl font-bold text-lead-navy">{teacher.name}</h3>
                  <p className={`mt-2 inline-flex rounded-lg px-3 py-1 text-sm font-semibold ${accent.badge}`}>{teacher.qualification}</p>
                  <p className="mt-3 text-sm text-lead-gray">{teacher.experience} experience</p>
                  <blockquote className="mt-4 border-l-4 border-lead-yellow pl-4 text-sm italic leading-7 text-lead-gray">
                    &ldquo;{teacher.specialization}&rdquo;
                  </blockquote>
                </div>
              </Card>
            );
            })}
          </div>
        </div>
      </section>

      <section id="testimonials" className="section-pad bg-lead-soft">
        <div className="container-shell">
          <Reveal className="text-center">
            <h2 className="font-heading text-3xl font-bold text-lead-navy sm:text-4xl">{copy.testimonialsTitle}</h2>
          </Reveal>
          <div className="mt-10 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4 [scrollbar-width:thin]">
            <ApprovedReviews />
          </div>
          <div className="mt-12 grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
            <Reveal>
              <Card className="h-full overflow-hidden">
                <div className="bg-[linear-gradient(135deg,#eff6ff_0%,#ffffff_54%,#fff7d6_100%)] p-6">
                  <p className="text-sm font-bold uppercase tracking-[0.16em] text-lead-blue">{copy.reviews.eyebrow}</p>
                  <h3 className="mt-4 font-heading text-2xl font-extrabold leading-tight text-lead-navy">{copy.reviews.title}</h3>
                  <p className="mt-4 leading-7 text-lead-gray">{copy.reviews.subtitle}</p>
                  <div className="mt-6 grid gap-3">
                    {copy.reviews.courseOptions.map(([value, label]) => (
                      <div key={value} className="flex items-center gap-3 rounded-lg border border-white bg-white/80 px-4 py-3 text-sm font-bold text-lead-navy">
                        <CheckCircle2 className="h-5 w-5 text-lead-blue" />
                        {label}
                      </div>
                    ))}
                  </div>
                </div>
              </Card>
            </Reveal>
            <Reveal delay={0.08}>
              <Card className="p-6">
                <ReviewForm content={copy} locale={locale} />
              </Card>
            </Reveal>
          </div>
        </div>
      </section>

      <section id="blog" className="section-pad bg-white">
        <div className="container-shell">
          <h2 className="mb-6 font-heading text-3xl font-bold">{locale === "id" ? "Sumber belajar" : "Learning resources"}</h2><div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
            {copy.resources.map(([title, description, icon]) => (
              <Card key={title} className="p-5">
                <Icon name={icon} className="h-6 w-6 text-lead-blue" />
                <h3 className="mt-4 font-heading font-bold text-lead-navy">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-lead-gray">{description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="section-pad bg-lead-soft">
        <div className="container-shell">
          <Reveal className="mx-auto max-w-3xl text-center">
            <h2 className="font-heading text-3xl font-bold text-lead-navy sm:text-4xl">{funCopy.pricingTitle}</h2>
            <p className="mt-4 text-lg leading-8 text-lead-gray">{funCopy.pricingIntro}</p>
          </Reveal>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {copy.pricing.map(([course, accent, benefits, levels]) => {
              const headerStyle =
                accent === "green"
                  ? "border-b border-emerald-100 bg-emerald-50 text-emerald-900"
                  : accent === "red"
                    ? "border-b border-blue-100 bg-blue-50 text-blue-950"
                    : "border-b border-yellow-100 bg-yellow-50 text-yellow-950";
              return (
                  <Card key={course} className="flex h-full flex-col overflow-hidden">
                    <div className={`min-h-28 p-6 ${headerStyle}`}>
                      <h3 className="font-heading text-xl font-extrabold leading-7">{course}</h3>
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <p className="text-sm font-semibold text-lead-gray">{funCopy.startingFrom}</p>
                      <p className="mt-2 font-heading text-3xl font-extrabold text-lead-navy">
                        {levels[0][3]}
                        <span className="ml-1 text-sm font-semibold text-lead-gray">/ {funCopy.perMonth.toLowerCase()}</span>
                      </p>
                      <ul className="mt-6 grid gap-3">
                        {benefits.map((benefit) => (
                          <li key={benefit} className="flex items-center gap-3 text-sm font-semibold text-lead-gray">
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-lead-blue" />
                            {benefit}
                          </li>
                        ))}
                      </ul>
                      <Button asChild className="w-full">
                        <Link href={`/${locale}#contact`} className="mt-8">{copy.cta.enroll}</Link>
                      </Button>
                    </div>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section id="faq" className="section-pad bg-white">
        <div className="container-shell grid gap-10 lg:grid-cols-[0.85fr_1.15fr]">
          <Reveal>
            <h2 className="font-heading text-3xl font-bold text-lead-navy sm:text-4xl">FAQ</h2>
            <p className="mt-4 leading-8 text-lead-gray">Answers to common questions before joining your first class.</p>
          </Reveal>
          <Accordion type="single" collapsible className="rounded-lg border border-slate-200 bg-white px-6">
            {copy.faq.map(([question, answer], index) => (
              <AccordionItem key={question} value={`item-${index}`}>
                <AccordionTrigger>{question}</AccordionTrigger>
                <AccordionContent>{answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section id="contact" className="section-pad bg-lead-soft">
        <div className="container-shell grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <Reveal>
            <h2 className="font-heading text-3xl font-bold text-lead-navy sm:text-4xl">{copy.contact.title}</h2>
            <p className="mt-4 leading-8 text-lead-gray">{copy.contact.subtitle}</p>
            <div className="mt-8 grid gap-4 text-sm font-semibold text-lead-gray">
              <a href="mailto:Lead@learn-english-daily.com" className="flex items-center gap-3 hover:text-lead-blue">
                <Mail className="h-5 w-5" /> Lead@learn-english-daily.com
              </a>
              <a href={whatsappHref} className="flex items-center gap-3 hover:text-lead-blue">
                <MessageCircle className="h-5 w-5" /> {whatsappDisplay}
              </a>
              <div className="flex flex-wrap gap-2">
                {sharedContent.socials.map((social) => (
                  <a
                    key={social.name}
                    href={social.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-lead-gray transition hover:border-lead-blue hover:text-lead-blue"
                  >
                    {social.name}
                  </a>
                ))}
              </div>
            </div>
          </Reveal>
          <Card className="p-6">
            <ContactForm content={copy} locale={locale} />
          </Card>
        </div>
      </section>

      <section className="bg-lead-navy py-16 text-white">
        <div className="container-shell flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div>
            <h2 className="font-heading text-3xl font-bold">{copy.finalCta.title}</h2>
            <p className="mt-3 text-slate-300">{copy.finalCta.subtitle}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="yellow" size="lg">
              <Link href={`/${locale}#contact`}>{copy.cta.trial}</Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <a href={whatsappHref}>{copy.cta.whatsapp}</a>
            </Button>
          </div>
        </div>
      </section>

      <footer className="bg-white py-12">
        <div className="container-shell grid gap-8 md:grid-cols-4">
          <div>
            <h2 className="font-heading text-2xl font-bold text-lead-navy">LEAD</h2>
            <p className="mt-3 text-sm leading-7 text-lead-gray">Speak English with Confidence.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {sharedContent.socials.map((social) => (
                <a
                  key={social.name}
                  href={social.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-lead-gray transition hover:bg-lead-blue hover:text-white"
                >
                  {social.name}
                </a>
              ))}
            </div>
          </div>
          {[
            { heading: "LEAD", links: [0, 2, 3, 4] },
            { heading: locale === "en" ? "Learning" : "Belajar", links: [1, 5, 6] },
            { heading: copy.nav[7], links: [7] }
          ].map(({ heading, links }) => (
            <div key={heading}>
              <h3 className="font-heading font-bold text-lead-navy">{heading}</h3>
              <div className="mt-4 grid gap-2 text-sm text-lead-gray">
                {links.map(i => <Link key={i} href={`#${["home","courses","about","teachers","testimonials","pricing","faq","contact"][i]}`} className="hover:text-lead-blue">{copy.nav[i]}</Link>)}
                {links.includes(7) && <Link href={`/${locale}/review`} className="hover:text-lead-blue">{locale === "en" ? "Write a review" : "Tulis ulasan"}</Link>}
              </div>
            </div>
          ))}
        </div>
        <div className="container-shell mt-10 border-t border-slate-200 pt-6 text-sm text-lead-gray">{copy.footer}</div>
      </footer>

      <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3">
        <div className="hidden items-center gap-2 rounded-lg border border-green-100 bg-white px-4 py-3 text-sm font-bold text-lead-navy shadow-soft sm:flex">
          <span>{funCopy.whatsappNudge}</span>
          <span className="h-3 w-3 rotate-45 rounded-sm bg-white shadow-[4px_-4px_8px_rgba(15,23,42,0.04)]" aria-hidden="true" />
        </div>
        <a
          href={whatsappHref}
          aria-label={copy.cta.whatsapp}
          className="focus-ring group relative grid h-16 w-16 place-items-center rounded-full bg-green-500 text-white shadow-[0_18px_40px_rgba(34,197,94,0.42)] transition hover:-translate-y-1 hover:bg-green-600"
        >
          <span className="absolute inset-0 rounded-full ring-4 ring-green-300/50" aria-hidden="true" />
          <span className="relative grid h-16 w-16 place-items-center rounded-full bg-green-500 transition group-hover:bg-green-600">
            <MessageCircle className="h-7 w-7" />
          </span>
        </a>
      </div>
    </main>
  );
}
