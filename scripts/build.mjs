import { mkdir, copyFile, readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
export const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
export const sites = [
  "apps/jobs",
  "apps/ai",
];
const shared = await readdir(path.join(root, "shared"));
for (const site of sites) {
  const assets = path.join(root, site, "assets");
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
    await writeFile(path.join(root, site, "auth.html"), html);

  }
  if (shared.includes("dashboard.html"))
    await copyFile(
      path.join(root, "shared/dashboard.html"),
      path.join(root, site, "dashboard.html"),
    );
  if (shared.includes("home.html"))
    await copyFile(
      path.join(root, "shared/home.html"),
      path.join(root, site, "home.html"),
    );
}
console.log(
  "Built shared assets for Jobs and AI. No private files were packaged.",
);
