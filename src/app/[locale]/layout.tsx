import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/sections/header";
import { PublicAnalytics } from "@/components/sections/public-analytics";
import { TrialPosterPopup } from "@/components/sections/trial-poster-popup";
import { content, locales, type Locale } from "@/lib/content";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

import "../globals.css";
import { base } from "@/lib/public-seo";

export const metadata: Metadata = {
  metadataBase: new URL(base),
  icons: { icon: "/images/brand-icon-cropped.png", apple: "/images/brand-icon-cropped.png" }
};

export default async function LocaleLayout({
  children,
  params
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = rawLocale as Locale;
  if (!locales.includes(locale)) notFound();
  const copy = content[locale];

  return (
    <html lang={locale}><body>
      <Header locale={locale} content={{nav: copy.nav, cta: copy.cta}} />
      {children}
      <PublicAnalytics />
      <TrialPosterPopup content={{cta: copy.cta}} locale={locale} />
    </body></html>
  );
}
