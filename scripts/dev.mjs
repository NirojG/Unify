import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = process.argv.indexOf("--php");
const php =
  arg >= 0
    ? path.resolve(process.argv[arg + 1])
    : path.join(root, ".local/php/php.exe");
await access(php);
const local = path.join(root, ".local");
await mkdir(path.join(local, "mail"), { recursive: true });
await mkdir(path.join(local, "sessions"), { recursive: true });
const children = [];
let targets = [
  [8080, "apps/jobs"],
  [8081, "apps/ai"],
];
let portalRoot = "";
if (process.argv.includes("--portal")) {
  portalRoot = JSON.parse(
    await readFile(path.join(root, ".local/latest-release.json"), "utf8"),
  ).public;
  targets = [[8082, "Unify portal"]];
}
for (const [port, site] of targets) {
  const config = path.join(local, `auth-${port}.php`);
  const values = {
    base_url: `http://127.0.0.1:${port}`,
    dsn: `sqlite:${path.join(local, "unify-development.sqlite")}`,
    db_user: "",
    db_password: "",
    allow_loopback_http: true,
    mail_transport: "file",
    mail_directory: path.join(local, "mail"),
    google_client_id: "",
    google_client_secret: "",
    admin_emails: [],
  };
  try {
    await access(config);
  } catch {
    await writeFile(
      config,
      `<?php return json_decode(base64_decode('${Buffer.from(JSON.stringify(values)).toString("base64")}'),true);\n`,
    );
  }
  const env = { ...process.env, UNIFY_AUTH_CONFIG: config };
  const flags = [
    "-d",
    `extension_dir=${path.join(path.dirname(php), "ext")}`,
    "-d",
    "extension=pdo_sqlite",
    "-d",
    "extension=curl",
    "-d",
    `session.save_path=${path.join(local, "sessions")}`,
  ];
  try {
    await access(path.join(local, "cacert.pem"));
    flags.push("-d", `curl.cainfo=${path.join(local, "cacert.pem")}`);
  } catch {
    /* Use the runtime's system CA trust if no local bundle is provided. */
  }
  const init = spawnSync(
    php,
    [...flags, path.join(root, "scripts/init-db.php")],
    { cwd: root, env, encoding: "utf8" },
  );
  if (init.status !== 0) throw Error(init.stderr || init.stdout);
  const child = spawn(
    php,
    [
      ...flags,
      "-S",
      `127.0.0.1:${port}`,
      "-t",
      portalRoot || path.join(root, ".local/previews", path.basename(site)),
      path.join(root, "scripts/dev-router.php"),
    ],
    { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] },
  );
  children.push(child);
  child.stdout.on("data", () => {});
  child.stderr.on("data", (data) => {
    if (data.toString().includes("Failed to listen"))
      console.error("Preview port is already in use:", port);
  });
  child.on("error", (error) => console.error(error.message));
  console.log(
    `${site}: http://127.0.0.1:${port} (private local database and mail inbox)`,
  );
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    children.forEach((child) => child.kill());
    process.exit();
  });
