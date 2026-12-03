import {
  mkdir,
  readFile,
  writeFile,
  copyFile,
  readdir,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(
  root,
  ".local/releases",
  new Date().toISOString().replace(/[:.]/g, "-"),
  "public",
);
await mkdir(path.join(output, "assets"), { recursive: true });
await mkdir(path.join(output, "auth"));
await mkdir(path.join(output, "jobs"));
await mkdir(path.join(output, "ai"));
const portal = (html) =>
  html
    .replace('<html lang="en">', '<html lang="en" data-portal="true">')
    .replaceAll('href="/home.html"', 'href="/index.html"');
await copyFile(
  path.join(root, "assets/brand/unify-logo.jpeg"),
  path.join(output, "assets/unify-logo.jpeg"),
);
for (const name of await readdir(path.join(root, "shared")))
  if (/\.(css|js)$/.test(name))
    await copyFile(
      path.join(root, "shared", name),
      path.join(output, "assets", name),
    );
await writeFile(
  path.join(output, "index.html"),
  portal(await readFile(path.join(root, "shared/home.html"), "utf8")),
);
await copyFile(path.join(output, "index.html"), path.join(output, "home.html"));
for (const name of ["auth.html", "dashboard.html"]) {
  const source = await readFile(
    path.join(root, ".local/previews/jobs", name),
    "utf8",
  );
  await writeFile(path.join(output, name), portal(source));
}
for (const name of [
  "index.php",
  "lib.php",
  "community.php",
  "assistant.php",
  "jobs.php",
  "academics.php",
  "chat.php",
  "social.php",
  "network.php",
])
  await copyFile(
    path.join(root, "server", name),
    path.join(output, "auth", name),
  );
const jobsRoot = path.join(root, "apps/jobs");
let jobs = portal(await readFile(path.join(jobsRoot, "index.html"), "utf8"));
for (const file of ["app.js", "style.css", "tokens.css", "hosting-config.js"]) {
  jobs = jobs.replaceAll(`"/${file}"`, `"/jobs/${file}"`);
  jobs = jobs.replaceAll(`"/${file}?`, `"/jobs/${file}?`);
  await copyFile(path.join(jobsRoot, file), path.join(output, "jobs", file));
}
await writeFile(path.join(output, "jobs/index.html"), jobs);
const aiRoot = path.join(root, "apps/ai");
let ai = portal(await readFile(path.join(aiRoot, "index.html"), "utf8"));
for (const file of ["ai.css", "ai.js"]) {
  ai = ai.replaceAll(`"/${file}"`, `"/ai/${file}"`);
  ai = ai.replaceAll(`"/${file}?`, `"/ai/${file}?`);
  await copyFile(path.join(aiRoot, file), path.join(output, "ai", file));
}
await writeFile(path.join(output, "ai/index.html"), ai);
await writeFile(
  path.join(output, ".htaccess"),
  `Options -Indexes\nDirectoryIndex index.html\n<IfModule mod_headers.c>\n Header always set X-Content-Type-Options "nosniff"\n Header always set Referrer-Policy "strict-origin-when-cross-origin"\n Header always set X-Frame-Options "SAMEORIGIN"\n Header always set Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"\n</IfModule>\n`,
);
await writeFile(
  path.join(output, "robots.txt"),
  "User-agent: *\nDisallow: /auth/\n",
);
await writeFile(
  path.join(root, ".local/latest-release.json"),
  JSON.stringify({ public: output }, null, 2),
);
console.log(
  `Prepared cPanel public files: ${output}\nCredentials, databases, private APIs, logs, and local test accounts are excluded.`,
);
