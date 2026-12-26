// npm run dev / npm run start on this computer, with room for more cookies.
//
// Every project opened at localhost shares one cookie jar, whatever its port.
// With a few apps signed in, the browser sends more than Node's normal 16 KB
// and answers "HTTP ERROR 431" before Rohtrello even sees the request (owner,
// 2026-12-26). 64 KB is plenty. The live site has its own address and its own
// cookies, so it does not need this.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const options = [process.env.NODE_OPTIONS, "--max-http-header-size=65536"].filter(Boolean).join(" ");
const child = spawn(process.execPath, [next, ...(process.argv.length > 2 ? process.argv.slice(2) : ["dev"])], {
  stdio: "inherit",
  env: { ...process.env, NODE_OPTIONS: options },
});
// Ctrl+C reaches Next by itself; stay until it has finished cleaning up.
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {});
child.on("exit", (code) => process.exit(code ?? 0));
