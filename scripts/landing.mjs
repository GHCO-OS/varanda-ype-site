// Publishes only the temporary landing page. The full site stays in the repo:
// restore it by pointing "build" back to "build:site" in package.json.
import fs from "node:fs";

fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync("dist", { recursive: true });

const assets = ["logo-icon-96.png", "logo-varanda-icon.png", "logo-varanda-icon.webp", "_headers", "robots.txt", "290405f339f84bf687fc716eb93daea8.txt"];
for (const file of assets) fs.copyFileSync(`public/${file}`, `dist/${file}`);
fs.copyFileSync("landing/llms.txt", "dist/llms.txt");

const html = fs.readFileSync("landing/index.html", "utf8");
fs.writeFileSync("dist/index.html", html);
fs.writeFileSync("dist/404.html", html.replace('content="index,follow"', 'content="noindex"'));

// Temporary (302) so search engines keep the old URLs for the new site.
const folders = [...fs.readFileSync("public/sitemap.xml", "utf8").matchAll(/<loc>https:\/\/varandaype\.com\/([^<]+?)\/<\/loc>/g)].map((m) => `/${m[1]}`);
const extra = ["/reveillon", "/natal", "/menu", "/empresa", "/vagas", "/ifood", "/99", "/99food", "/marmitas-jardim-aurelia"];
const paths = [...new Set([...folders, ...extra])];
const rules = paths.flatMap((p) => [`${p} / 302`, `${p}/ / 302`]);
fs.writeFileSync("dist/_redirects", [...rules, "/delivery/* / 302", "/pedir/* / 302", ""].join("\n"));

fs.writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://varandaype.com/</loc></url>
</urlset>
`);
console.log(`Landing pronta: ${rules.length + 2} redirecionamentos para "/".`);
