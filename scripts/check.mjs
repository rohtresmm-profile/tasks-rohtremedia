// One command to check the whole Rohtrello code base (owner, 2026-12-19).
//
//   npm run check          fast checks (about a minute)
//   npm run check:all      fast checks + production build + database security test
//   npm run check:clean    clears Next's build cache first, then the fast checks
//
// Every step runs even if an earlier one fails; a table at the end shows
// what passed, what failed and what only needs a look. Exit code 1 if
// anything failed, so it can also run in CI.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const args = new Set(process.argv.slice(2));
const ALL = args.has("--all");
const CLEAN = args.has("--clean");
const root = process.cwd();
const results = [];

const c = { red: (s) => `\x1b[31m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, yellow: (s) => `\x1b[33m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m`, bold: (s) => `\x1b[1m${s}\x1b[0m` };

function run(cmd, cmdArgs) {
  const r = spawnSync(cmd, cmdArgs, { cwd: root, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}

function step(name, fn) {
  process.stdout.write(`${c.dim("…")} ${name}\r`);
  const t = Date.now();
  let res;
  try { res = fn(); } catch (e) { res = { status: "fail", detail: String(e?.message ?? e) }; }
  const secs = ((Date.now() - t) / 1000).toFixed(1);
  results.push({ name, secs, ...res });
  const mark = res.status === "pass" ? c.green("✔") : res.status === "warn" ? c.yellow("!") : c.red("✖");
  console.log(`${mark} ${name} ${c.dim(`(${secs}s)`)}`);
  if (res.status !== "pass" && res.detail) console.log(c.dim(res.detail.split("\n").slice(0, 25).map((l) => `    ${l}`).join("\n")));
}

function srcFiles(dir = "src", out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) srcFiles(p, out);
    else if (/\.(tsx?|css)$/.test(f)) out.push(p);
  }
  return out;
}
function grep(re, files, skip = () => false) {
  const hits = [];
  for (const f of files) {
    if (skip(f)) continue;
    readFileSync(f, "utf8").split("\n").forEach((line, i) => { if (re.test(line)) hits.push(`${relative(root, f)}:${i + 1}  ${line.trim().slice(0, 110)}`); });
  }
  return hits;
}

console.log(c.bold("\nRohtrello code check\n"));

if (CLEAN) {
  step("Clear build cache (.next, tsbuildinfo)", () => {
    for (const p of [".next", "tsconfig.tsbuildinfo"]) if (existsSync(p)) rmSync(p, { recursive: true, force: true });
    return { status: "pass" };
  });
}

step("Type check (errors)", () => {
  const r = run("npx", ["tsc", "--noEmit"]);
  return r.ok ? { status: "pass" } : { status: "fail", detail: r.out };
});

step("Unused code (variables, imports, parameters)", () => {
  const r = run("npx", ["tsc", "--noEmit", "--noUnusedLocals", "--noUnusedParameters"]);
  return r.ok ? { status: "pass" } : { status: "fail", detail: r.out };
});

const files = srcFiles();

step("Leftover debug code (console.log, debugger)", () => {
  const hits = grep(/\bconsole\.log\(|^\s*debugger;?\s*$/, files.filter((f) => /\.tsx?$/.test(f)));
  return hits.length ? { status: "warn", detail: hits.join("\n") } : { status: "pass" };
});

step("Hard-coded localhost addresses", () => {
  const hits = grep(/localhost:\d{4}|127\.0\.0\.1/, files, (f) => /app-url\.ts$/.test(f));
  return hits.length ? { status: "warn", detail: hits.join("\n") } : { status: "pass" };
});

step("Secrets not in git (.env, credentials)", () => {
  const tracked = run("git", ["ls-files"]).out.split("\n");
  const bad = tracked.filter((f) => /(^|\/)\.env(\.|$)(?!example)|credential|secret.*\.txt$|\.pem$|\.key$/i.test(f));
  const staged = run("git", ["diff", "--cached", "--name-only"]).out.split("\n").filter((f) => /\.env|credential/i.test(f));
  const all = [...new Set([...bad, ...staged])].filter(Boolean);
  return all.length ? { status: "fail", detail: `These look like secrets and are in git:\n${all.join("\n")}` } : { status: "pass" };
});

step("Merge-conflict leftovers", () => {
  const hits = grep(/^(<<<<<<<|>>>>>>>) /, files);
  return hits.length ? { status: "fail", detail: hits.join("\n") } : { status: "pass" };
});

if (ALL) {
  step("Production build (next build)", () => {
    const r = run("npx", ["next", "build"]);
    return r.ok ? { status: "pass" } : { status: "fail", detail: r.out.split("\n").slice(-40).join("\n") };
  });
  step("Database security test (RLS)", () => {
    const r = run("npx", ["supabase", "db", "query", "--remote", "--yes", "-f", "supabase/tests/rls_test.sql"]);
    const m = r.out.match(/(\d+)\s+passed[^\d]+(\d+)\s+failed/i);
    if (!r.ok) return { status: "fail", detail: r.out.split("\n").slice(-20).join("\n") };
    if (m && Number(m[2]) > 0) return { status: "fail", detail: `${m[1]} passed, ${m[2]} failed\n${r.out.split("\n").slice(-20).join("\n")}` };
    return { status: "pass", detail: m ? `${m[1]} passed` : "" };
  });
}

// ---------------------------------------------------------------- summary
const fails = results.filter((r) => r.status === "fail").length;
const warns = results.filter((r) => r.status === "warn").length;
console.log(c.bold("\nSummary"));
console.table(results.map((r) => ({ Check: r.name, Result: r.status === "pass" ? "PASS" : r.status === "warn" ? "LOOK" : "FAIL", Seconds: r.secs })));
if (fails) console.log(c.red(`✖ ${fails} check${fails === 1 ? "" : "s"} failed. Details are printed above each one.`));
else if (warns) console.log(c.yellow(`! All checks passed; ${warns} item${warns === 1 ? " needs" : "s need"} a look (not errors).`));
else console.log(c.green("✔ Everything is clean."));
if (!ALL) console.log(c.dim("Tip: npm run check:all also runs the production build and the database security test."));
process.exit(fails ? 1 : 0);
