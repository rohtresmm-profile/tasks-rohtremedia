// Lists what nothing uses: npm run unused (only looks, never deletes).
//   files    code files no page or route reaches through its imports
//   classes  CSS classes whose name appears nowhere in the code, per file
// Class names built in code (`lc-${color}`) can show up here by mistake:
// search the name before removing it.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const slash = (p) => p.replaceAll("\\", "/");
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [slash(join(dir, e.name))]));
const files = walk("src").filter((f) => /\.(tsx?|css)$/.test(f));
const known = new Set(files);
const text = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));

const find = (from, spec) => {
  const base = spec.startsWith("@/") ? `src/${spec.slice(2)}` : spec.startsWith(".") ? slash(normalize(join(dirname(from), spec))) : null;
  return base && [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((c) => known.has(c));
};
const imports = (f) => [...text.get(f).matchAll(/(?:from\s+|import\s+|import\()\s*["']([^"']+)["']/g)].map((m) => find(f, m[1])).filter(Boolean);
const START = /\/(page|layout|route|loading|error|not-found|template|default|global-error)\.tsx?$|^src\/(proxy|instrumentation)\.ts$/;
const seen = new Set();
const todo = files.filter((f) => START.test(f));
while (todo.length) { const f = todo.pop(); if (!seen.has(f)) { seen.add(f); todo.push(...imports(f)); } }
const unused = files.filter((f) => !seen.has(f) && !f.endsWith(".d.ts"));

console.log(`\nUnused files: ${unused.length || "none"}`);
for (const f of unused) console.log(`  ${f}`);

const words = new Set(files.filter((f) => !f.endsWith(".css")).flatMap((f) => text.get(f).match(/[A-Za-z][\w-]*/g) ?? []));
console.log("\nCSS classes not found in the code:");
for (const f of files.filter((x) => x.endsWith(".css"))) {
  const names = new Set([...text.get(f).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]));
  const gone = [...names].filter((n) => !words.has(n));
  if (gone.length) console.log(`  ${f}: ${gone.length} of ${names.size}${process.argv.includes("--list") ? `\n    ${gone.join(" ")}` : ""}`);
}
if (!process.argv.includes("--list")) console.log("\nSee the class names: npm run unused -- --list");
