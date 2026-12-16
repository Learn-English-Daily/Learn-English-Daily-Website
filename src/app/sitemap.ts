import type { MetadataRoute } from "next";
import { languages, paths, url } from "@/lib/public-seo";
export default function sitemap(): MetadataRoute.Sitemap {
  return (["en","id"] as const).flatMap(locale => paths.map(path => ({
    url: url(locale,path), alternates: { languages: languages(path) }
  })));
}
