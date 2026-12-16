import type { Metadata } from "next";
import type { Locale } from "./content";

export const base = "https://www.learn-english-daily.com";
export const programs = {
  foundation: ["Foundation English", "English for beginners", "Bahasa Inggris untuk pemula",
    "Start with everyday words and short conversations. Practice introducing yourself, asking for help and talking about your day.",
    "Mulai dari kosakata sehari-hari dan percakapan singkat. Latih cara memperkenalkan diri, meminta bantuan, dan bercerita tentang kegiatanmu.",
    "Imagine meeting a new classmate. Say your name, share one hobby and ask what they like doing. Try answering in a full sentence.",
    "Bayangkan kamu bertemu teman sekelas baru. Sebutkan namamu, ceritakan satu hobi, lalu tanyakan kesukaannya. Coba jawab dengan kalimat lengkap."],
  confident: ["Confident English", "English conversation practice", "Latihan percakapan bahasa Inggris",
    "Already comfortable with short answers? Practice keeping a conversation going, asking follow-up questions and explaining your opinions.",
    "Sudah bisa menjawab dengan kalimat pendek? Latih cara melanjutkan percakapan, bertanya lebih lanjut, dan menjelaskan pendapatmu.",
    "Invite a friend to make weekend plans. Suggest two places, explain which you prefer and agree on a time. What if your friend has another idea?",
    "Ajak teman membuat rencana akhir pekan. Usulkan dua tempat, jelaskan pilihanmu, lalu sepakati waktunya. Bagaimana jika temanmu punya ide lain?"],
  fluent: ["Fluent English", "English for presentations and work", "Bahasa Inggris untuk presentasi dan kerja",
    "For speakers ready for longer discussions. Work on explaining ideas clearly, presenting a proposal and responding to questions in English.",
    "Untuk kamu yang siap berdiskusi lebih panjang. Latih cara menyampaikan ide, mempresentasikan usulan, dan menanggapi pertanyaan dalam bahasa Inggris.",
    "Pitch a change to your school or workplace. Describe the problem, offer a solution and address one possible objection. Finish with a concrete next step.",
    "Usulkan perubahan di sekolah atau tempat kerja. Jelaskan masalahnya, tawarkan solusi, tanggapi satu keberatan, lalu tutup dengan langkah berikutnya."],
  academic: ["Academic English", "English for university study", "Bahasa Inggris akademik untuk kuliah",
    "Preparing for study or research in English? Discuss your academic goals with LEAD and ask about private or Buddy classes.",
    "Bersiap kuliah atau melakukan riset dalam bahasa Inggris? Diskusikan target akademikmu dengan LEAD dan tanyakan kelas privat atau Buddy.",
    "Choose a topic from your field. Explain your research question in plain English, give one example and say why it matters. Bring your draft to discuss your needs.",
    "Pilih topik dari bidangmu. Jelaskan pertanyaan penelitian dengan bahasa Inggris sederhana, beri satu contoh, dan jelaskan manfaatnya. Bawa draf untuk mendiskusikan kebutuhanmu."]
} as const;
export type Program = keyof typeof programs;
export const keys = Object.keys(programs) as Program[];
export const pages = {
  "": ["Online English Courses in Indonesia", "Kursus Bahasa Inggris Online di Indonesia", "Practice speaking English in live classes for children, teens and adults. Compare LEAD programs and request a free trial.", "Latih kemampuan berbicara dalam kelas interaktif untuk anak, remaja, dan dewasa. Bandingkan program LEAD dan ajukan kelas coba gratis."],
  courses: ["Compare English classes and levels", "Pilihan kelas dan tingkat bahasa Inggris", "Compare Foundation, Confident, Fluent and Academic English by learning goal. Explore sample activities and ask about class formats.", "Bandingkan Foundation, Confident, Fluent, dan Academic English sesuai tujuanmu. Lihat contoh latihan dan tanyakan pilihan kelas."],
  about: ["About Learn English Daily", "Tentang Learn English Daily", "Explore how LEAD teaches English through live conversation, guided practice and feedback. Meet the teachers.", "Kenali cara belajar di LEAD melalui percakapan langsung, latihan terbimbing, dan masukan dari guru. Temui tim pengajar kami."],
  contact: ["Book a free English trial class", "Daftar kelas coba bahasa Inggris gratis", "Contact LEAD by WhatsApp or send a request for a free English trial. Tell us your goals and preferred schedule.", "Hubungi LEAD lewat WhatsApp atau kirim permintaan kelas coba gratis. Ceritakan target belajar dan jadwal yang kamu inginkan."],
  review: ["Student reviews and feedback", "Ulasan dan pengalaman siswa", "Read feedback from LEAD learners and share your own experience of English classes.", "Baca pengalaman siswa LEAD dan bagikan pengalamanmu selama mengikuti kelas bahasa Inggris."],
  blog: ["English learning resources", "Sumber belajar bahasa Inggris"],
  terms: ["Terms and conditions", "Syarat dan ketentuan"],
  "privacy-policy": ["Privacy policy", "Kebijakan privasi"]
} as const;
export const paths = ["", "courses", "about", "contact", "review", ...keys.map(k => "courses/"+k)];
export const url = (locale: Locale, path: string) => base+"/"+locale+(path ? "/"+path : "");
export function languages(path: string) {
  return { en: url("en",path), id: url("id",path), "x-default": url("en",path) };
}
export function seo(locale: Locale, path: string): Metadata {
  const id = locale === "id";
  const key = keys.find(k => path === "courses/"+k);
  const program = key && programs[key];
  const page: readonly string[] | undefined = Object.hasOwn(pages,path) ? pages[path as keyof typeof pages] : undefined;
  if (!program && !page) return {robots:{index:false}};
  const title = (program ? program[0]+" – "+program[id?2:1] : page?.[id?1:0])+" | LEAD";
  const description = program ? program[id?4:3] : page?.[id?3:2] || title;
  const canonical = url(locale,path);
  const images = [base+"/images/lead-hero.png"];
  return { title, description, robots:{index:paths.includes(path),follow:true},
    alternates:{canonical,languages:languages(path)},
    openGraph:{title,description,url:canonical,siteName:"Learn English Daily",locale:id?"id_ID":"en_US",type:"website",images},
    twitter:{card:"summary_large_image",title,description,images} };
}
