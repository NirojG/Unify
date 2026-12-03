import { readFile, readdir } from "node:fs/promises";
import { spawnSync, execFileSync } from "node:child_process";
import { Script } from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { cwd: root, encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
const secrets = [];
for (const name of [
  "private/legacy/ai-api.php",
  "private/jobs/config.php",
]) {
  const source = await readFile(path.join(root, name), "utf8");
  for (const m of source.matchAll(
    /(?:\$API_KEY\s*=|['"](?:db_password|import_key)['"]\s*=>)\s*['"]([^'"]+)['"]/g,
  ))
    if (m[1].length >= 8) secrets.push(m[1]);
}
let scripts = 0,
  phpFiles = 0;
const php = process.env.UNIFY_TEST_PHP || path.join(root, ".local/php/php.exe");
for (const file of files) {
  if (
    !/\.(?:html|css|js|mjs|php|sql|md)$/.test(file) &&
    ![".gitignore"].includes(file)
  )
    continue;
  const source = await readFile(path.join(root, file), "utf8");
  if (secrets.some((secret) => source.includes(secret)))
    throw Error("Private credential found in publishable file: " + file);
  if (
    /(?:gsk_[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(
      source,
    )
  )
    throw Error("Potential secret found in " + file);
  if (file.endsWith(".js") || file.endsWith(".mjs")) {
    const result = spawnSync(
      process.execPath,
      ["--check", path.join(root, file)],
      { encoding: "utf8" },
    );
    if (result.status !== 0) throw Error(result.stderr);
    scripts++;
  }
  if (file.endsWith(".php")) {
    const result = spawnSync(php, ["-l", path.join(root, file)], {
      encoding: "utf8",
    });
    if (result.status !== 0) throw Error(result.stdout + result.stderr);
    phpFiles++;
  }
  if (file.endsWith(".html")) {
    for (const match of source.matchAll(
      /<script\b[^>]*>([\s\S]*?)<\/script>/gi,
    ))
      if (match[1].trim()) {
        new Script(match[1]);
        scripts++;
      }
    if (
      /students only|we (?:will )?never sell|in development|service preview|coming to unify/i.test(
        source,
      )
    )
      throw Error("Outdated or unsupported product copy in " + file);
    const ids = [...source.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    if (new Set(ids).size !== ids.length)
      throw Error("Duplicate HTML ID in " + file);
  }
}
if (!secrets.length)
  throw Error(
    "Expected private credential sources were not available for comparison.",
  );
console.log(
  `Passed syntax checks for ${scripts} scripts and ${phpFiles} PHP files. Reviewed ${files.length} publishable files against existing private credentials and common secret patterns. Product copy and HTML IDs passed.`,
);
