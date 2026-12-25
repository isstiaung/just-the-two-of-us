import { bindings, defineConfig, defineWorker } from "cf/config";

// Everything the Worker needs, in one place. No account ID, no database ID and
// no domain live here: the account comes from `cf auth login`, the database and
// bucket are found by name, and the custom domain comes from APP_DOMAINS.
//
// Values come from the environment of whoever runs the deploy (or a gitignored
// .env), so a copy of this app can use its own names without editing this file.
const fromEnv = (name: string, fallback: string) => process.env[name]?.trim() || fallback;

// The app's own address(es), comma-separated, e.g. "example.com,www.example.com".
// Kept out of the repository; Cloudflare creates the DNS records and
// certificates when the Worker is deployed. Unset: only the workers.dev address.
const domains = (process.env.APP_DOMAINS ?? "").split(",").map((d) => d.trim()).filter(Boolean);
// workers.dev is on while there is no custom domain and off once there is one.
// WORKERS_DEV=true|false overrides that (handy while moving a domain over).
const workersDev = process.env.WORKERS_DEV ? process.env.WORKERS_DEV === "true" : domains.length === 0;

export default defineConfig({
  worker: defineWorker({
    name: fromEnv("WORKER_NAME", "for-you"),
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-25",
    // node:crypto for the password check, and process.env for the values below.
    compatibilityFlags: ["nodejs_compat"],
    ...(domains.length ? { domains } : {}),
    workersDev,
    // Per-version preview addresses would be a second way in; never needed here.
    previewUrls: false,
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),

      // Data
      DB: bindings.d1({ name: fromEnv("D1_DATABASE_NAME", "for-you-db") }),
      // Photos and voice notes
      MEDIA: bindings.r2({ name: fromEnv("R2_BUCKET_NAME", "for-you-media") }),

      // Sign-in. Set each with `cf workers secrets update`; see DEPLOY.md.
      PUBLISHER_PASSWORD: bindings.secret(),
      CONSUMER_PASSWORD: bindings.secret(),
      JWT_SECRET: bindings.secret(),

    },
  }),
});
