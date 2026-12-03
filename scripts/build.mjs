import { mkdir, copyFile, readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
export const sites = ["apps/jobs", "apps/ai"];
const shared = await readdir(path.join(root, "shared"));
for (const site of sites) {
  const output = path.join(root, ".local/previews", path.basename(site));
  await mkdir(output, { recursive: true });
  for (const file of await readdir(path.join(root, site))) {
    if (/\.(?:html|css|js)$/.test(file))
      await copyFile(path.join(root, site, file), path.join(output, file));
  }
  const assets = path.join(output, "assets");
  await mkdir(assets, { recursive: true });
  await copyFile(
    path.join(root, "assets/brand/unify-logo.jpeg"),
    path.join(assets, "unify-logo.jpeg"),
  );
  for (const name of shared) {
    if (/\.(css|js)$/.test(name))
      await copyFile(path.join(root, "shared", name), path.join(assets, name));
  }
  if (shared.includes("auth.html")) {
    let html = await readFile(path.join(root, "shared/auth.html"), "utf8");
    html = html.replace(
      '<script defer src="/assets/auth.js">',
      '<script defer src="/assets/account.js"></script><script defer src="/assets/auth.js">',
    );
    const { writeFile } = await import("node:fs/promises");
    await writeFile(path.join(output, "auth.html"), html);
  }
  if (shared.includes("dashboard.html"))
    await copyFile(
      path.join(root, "shared/dashboard.html"),
      path.join(output, "dashboard.html"),
    );
  if (shared.includes("home.html"))
    await copyFile(
      path.join(root, "shared/home.html"),
      path.join(output, "home.html"),
    );
}
console.log(
  "Built shared assets for Jobs and AI. No private files were packaged.",
);
