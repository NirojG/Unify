"use strict";
// Existing separate hosts remain supported. The cPanel package sets same-origin paths.
let jobs = "https://unifyjobs.ghanti.org/",
  ai = "https://unify.ghanti.org/";
if (["127.0.0.1", "localhost"].includes(location.hostname)) {
  const php = ["8080", "8081"].includes(location.port);
  jobs = php ? "http://127.0.0.1:8080/" : "http://127.0.0.1:4173/";
  ai = php ? "http://127.0.0.1:8081/" : "http://127.0.0.1:4174/";
}
if (document.documentElement.dataset.portal === "true") {
  jobs = "/jobs/";
  ai = "/ai/";
}
window.UNIFY_LINKS = { jobs, ai };
document
  .querySelectorAll('a[href="https://unifyjobs.ghanti.org/"]')
  .forEach((a) => (a.href = jobs));
document
  .querySelectorAll('a[href="https://unify.ghanti.org/"]')
  .forEach((a) => (a.href = ai));
document.querySelectorAll("[data-jobs-url]").forEach((a) => (a.href = jobs));
document.querySelectorAll("[data-ai-url]").forEach((a) => (a.href = ai));
