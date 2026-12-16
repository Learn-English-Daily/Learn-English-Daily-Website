// Run against a local production build. No forms are submitted.
const assert = require("node:assert/strict");
const { parse } = require("next/dist/compiled/node-html-parser");
const host = "https://www.learn-english-daily.com";
const local = "http://127.0.0.1:3198";
const get = path => fetch(local + path, {redirect:"manual"});
async function main() {
  const xml = await (await get("/sitemap.xml")).text();
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.equal(new Set(urls).size,18);
  assert.equal((xml.match(/xhtml:link/g)||[]).length,54);
  assert((await (await get("/robots.txt")).text()).includes(host+"/sitemap.xml"));
  const root = await get("/");
  assert.equal(root.status,308);
  const titles = new Set(), links = new Set(), docs = new Map();
  for (const locale of ["en","id"]) {
    for(const slug of ["","/courses","/contact","/about","/review","/courses/foundation","/courses/confident","/courses/fluent","/courses/academic","/terms","/privacy-policy","/blog","/student-registration"]) {
      const path="/"+locale+slug;
      const response=await get(path);
      assert.equal(response.status,200,path);
      const doc=parse(await response.text());
      docs.set(path,doc);
      assert.equal(doc.querySelector("html").getAttribute("lang"),locale);
      assert.equal(doc.querySelectorAll("h1").length,1,path);
      const title=doc.querySelector("title").text;
      assert(!titles.has(title),title);
      titles.add(title);
      const indexable=!["/terms","/privacy-policy","/blog","/student-registration"].includes(slug);
      assert.equal(urls.includes(host+path),indexable,path);
      assert.equal(doc.querySelector('meta[name=robots]').getAttribute("content").includes("noindex"),!indexable,path);
      if(indexable){
        assert.equal(doc.querySelector('link[rel=canonical]').getAttribute("href"),host+path);
        for(const lang of ["en","id","x-default"]) assert.equal(doc.querySelector('link[hreflang="'+lang+'"]').getAttribute("href"),host+"/"+(lang==="id"?"id":"en")+slug);
        for(const selector of ['meta[name=description]','meta[property="og:image"]','meta[name="twitter:card"]']) assert(doc.querySelector(selector)?.getAttribute("content"),selector);
      }
      if(!slug || slug.startsWith("/courses/")) assert.equal(JSON.parse(doc.querySelector('script[type="application/ld+json"]').innerHTML)["@graph"].length,2);
      if(!slug || slug==="/contact") assert(doc.querySelector("form") && doc.querySelector('a[href^="https://wa.me/"]'));
      for(const a of doc.querySelectorAll("a")) {
        const u=new URL(a.getAttribute("href"),host+path);
        if(u.origin===host) links.add(u.pathname+u.hash);
      }
    }
  }
  for(const link of links){
    const [path,hash]=link.split("#");
    assert(docs.has(path) || (await get(path)).status<400,link);
    if(hash && docs.has(path)) assert(docs.get(path).querySelector("#"+hash),link);
  }
  assert.equal((await get("/id/courses/")).status,308);
  assert.equal((await get("/en/courses/unknown")).status,404);
  for(const path of ["/teacher","/admin","/finance","/ceo","/games"]) {
    const r=await get(path);
    console.log(path,r.status,r.headers.get("x-robots-tag"));
    assert(r.status<400,path);
    assert(r.headers.get("x-robots-tag")?.includes("noindex"));
  }
  console.log(docs.size,"pages,",links.size,"internal destinations,",urls.length,"sitemap URLs passed");
}
main().catch(e=>{console.error(e);process.exitCode=1});
