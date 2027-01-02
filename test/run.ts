// Every test: the quick ones, then the long ones (test/long.ts), dealt out to
// as many runs side by side as the machine has processors. `node test/run.ts
// 2/4` is the second of four machines' share of them.

import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { LONG } from "./long.ts";

const share = process.argv[2] ?? "1/1";
if (!/^[1-9]\d*\/[1-9]\d*$/.test(share)) throw new Error(`a share is written 2/4, not ${share}`);
const [machine, machines] = share.split("/").map(Number) as [number, number];
const files = readdirSync(new URL(".", import.meta.url)).filter((file) => file.endsWith(".test.ts")).map((file) => `test/${file}`);
const long = files.filter((file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").includes('from "./long.ts"'));

/** `node --test` with `args`; what it printed, and whether all passed. */
function run(args: readonly string[], env: NodeJS.ProcessEnv = {}): Promise<{ readonly passed: boolean; readonly said: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, ["--test", "--test-reporter=tap", ...args], { cwd: new URL("..", import.meta.url), env: { ...process.env, ...env } });
    let said = "";
    child.stdout.on("data", (text) => (said += text));
    child.stderr.on("data", (text) => (said += text));
    child.on("close", (code) => done({ passed: code === 0, said }));
  });
}
const counted = (said: string, what: string): number => Number(new RegExp(`^# ${what} (\\d+)$`, "m").exec(said)?.[1] ?? 0);
/** What failed, with what it said: each from its own line to the end of its account. */
const failures = (said: string): string => said.match(/^ *not ok [\s\S]*?^ *\.\.\.$/gm)?.join("\n") ?? said;

let failed = false;
function tell(what: string, runs: readonly { readonly passed: boolean; readonly said: string }[], since: number): void {
  for (const { passed, said } of runs) if (!passed) console.log(failures(said));
  const sum = (of: string) => runs.reduce((n, { said }) => n + counted(said, of), 0);
  failed ||= runs.some(({ passed }) => !passed) || sum("pass") === 0;
  console.log(`${what}: ${sum("pass")} passed, ${sum("fail")} failed, in ${Math.round((Date.now() - since) / 1000)} s`);
}

let since = Date.now();
tell("quick", [await run([`--test-skip-pattern=^${LONG}`, `--test-shard=${share}`, ...files])], since);
since = Date.now();
const workers = availableParallelism();
const parts = Array.from({ length: workers }, (_, k) => `${(machine - 1) * workers + k + 1}/${machines * workers}`);
tell("long", await Promise.all(parts.map((PART) => run(["--test-concurrency=1", `--test-name-pattern=^${LONG}`, ...long], { PART }))), since);
process.exitCode = failed ? 1 : 0;
