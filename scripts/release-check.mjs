// Exercise only the disposable local dev stack. Never run write tests against production.
import { execFileSync, spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const playwright = require("playwright");
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const endpoint = "http://localhost:8011/version.json";
const start = await (await fetch(endpoint)).json();
if (start.version !== version)
  throw Error("Rebuild Docker dev before testing " + version);
execFileSync(process.execPath, ["--test", "tests/offline-merge.test.mjs"], {
  stdio: "inherit",
});
const suites = [
  "instant-tabs",
  "sync",
  "timeline-taps",
  "card-swipe",
  "timeline",
  "media",
  "insurance",
  "journey",
  "ux",
  "update",
  "recovery",
  "smart",
  "page-ux",
  "fields",
  "directory",
  "members",
  "system",
  "polish",
  "art",
  "themes",
  "clips",
  "protection",
  "resources",
  "return",
];
async function run(engine, suite) {
  const executable =
    process.env[engine.toUpperCase() + "_PATH"] ||
    playwright[engine].executablePath();
  const child = spawn(
    process.execPath,
    ["tests/offline-" + suite + ".mjs", engine],
    { env: { ...process.env, BROWSER_PATH: executable }, timeout: 180000 },
  );
  let output = "";
  for (const pipe of [child.stdout, child.stderr])
    pipe.on("data", (chunk) => {
      output = (output + chunk).slice(-3000);
    });
  const code = await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  if (code !== 0) throw Error(engine + " " + suite + "\n" + output);
  console.log("PASS", engine, suite);
}
const failures = [];
for (const suite of suites) {
  const results = await Promise.allSettled(
    ["chromium", "webkit"].map((engine) => run(engine, suite)),
  );
  for (const result of results)
    if (result.status === "rejected") {
      failures.push(result.reason);
      console.error(result.reason.message);
    }
}
if (failures.length)
  throw new AggregateError(failures, "Release checks failed");
if ((await (await fetch(endpoint)).json()).build !== start.build)
  throw Error("Build changed during test");
console.log(
  "Browser checks passed",
  version,
  start.build,
  "· Physical iPhone verification is separate",
);
