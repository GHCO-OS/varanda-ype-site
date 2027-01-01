import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

test("build publishes only the landing and sends old URLs home", () => {
  execFileSync(process.execPath, ["scripts/landing.mjs"]);
  const html = fs.readFileSync("dist/index.html", "utf8");
  for (const text of ["2027", "Em breve novidades", "31/12 até 04/01", "Recesso de atividades"]) assert.ok(html.includes(text), text);
  assert.ok(!fs.existsSync("dist/reveillon") && !fs.existsSync("dist/menu"));
  const redirects = fs.readFileSync("dist/_redirects", "utf8");
  for (const path of ["/reveillon/", "/menu/", "/horarios/"]) assert.ok(redirects.includes(`${path} / 302\n`), path);
});
