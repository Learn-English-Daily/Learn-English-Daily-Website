import Link from "next/link";
import { notFound } from "next/navigation";
import { keys, programs, seo, url, base, type Program } from "@/lib/public-seo";
import { content, type Locale } from "@/lib/content";

type Props = {params: Promise<{locale: Locale; program: Program}>};
export function generateStaticParams() { return keys.map(program => ({program})); }
export async function generateMetadata({params}: Props) {
  const {locale,program} = await params;
  return seo(locale,"courses/"+program);
}
export default async function Course({params}: Props) {
  const {locale,program} = await params;
  if (!keys.includes(program) || !["en","id"].includes(locale)) notFound();
  const id = locale==="id";
  const copy = content[locale];
  const data = programs[program];
  const name = data[0];
  const description = data[id?4:3];
  const path = "courses/"+program;
  const crumbs = [["",copy.nav[0]],["courses",copy.nav[1]],[path,name]];
  const schema = {"@context":"https://schema.org","@graph":[
    {"@type":"Course",name,description,url:url(locale,path),provider:{"@type":"EducationalOrganization","@id":base+"#academy",name:"LEAD – Learn English Daily",url:base}},
    {"@type":"BreadcrumbList",itemListElement:crumbs.map(([slug,label],i)=>({"@type":"ListItem",position:i+1,name:label,item:url(locale,slug)}))}
  ]};
  return <main className="bg-lead-soft px-4 py-12 text-lead-navy">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema)}}/>
    <article className="mx-auto max-w-3xl rounded-3xl bg-white p-6 leading-8 sm:p-12">
      <nav className="mb-8 text-sm">{crumbs.map(([slug,label],i)=>i===2?name:<span key={slug}><Link className="text-lead-blue underline" href={url(locale,slug).slice(base.length)}>{label}</Link> / </span>)}</nav>
      <h1 className="font-heading text-4xl font-extrabold">{name}</h1>
      <h2 className="my-4 text-xl font-bold">{data[id?2:1]}</h2><p>{description}</p>
      <aside className="my-7 rounded-xl bg-amber-50 p-5"><h2 className="font-bold">{id?"Coba latihan ini":"Try this speaking activity"}</h2><p>{data[id?6:5]}</p></aside>
      <h2 className="mb-3 text-xl font-bold">{id?"Cara belajar dan mendaftar":"How classes and enrollment work"}</h2>
      <p>{id?"Di kelas langsung, guru memandu latihan berbicara dan memberi masukan. Sampaikan tujuan, kemampuan saat ini, dan jadwalmu melalui formulir. Tanyakan ketersediaan kelas privat atau Buddy sebelum mendaftar.":"Practice speaking with a teacher in live lessons and get feedback. Send your goals, current level and preferred times through the form. Ask about private or Buddy availability before enrolling."}</p>
      <div className="mt-8 flex flex-wrap items-center gap-5"><Link className="rounded-full bg-lead-blue px-6 py-3 font-bold text-white" href={`/${locale}/contact`}>{copy.cta.trial}</Link>
      <a className="font-bold text-lead-blue underline" href={`https://wa.me/6281578161241?text=${encodeURIComponent((id?"Saya ingin bertanya tentang ":"Please tell me about ")+name)}`}>WhatsApp LEAD</a></div>
    </article>
  </main>;
}
