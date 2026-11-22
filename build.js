/* Deploy-time build for Cloudflare Pages (or any host with Node).
   Copies the app into dist/ and writes dist/config.js from environment
   variables, so no private values ever live in the repository.

   Cloudflare Pages settings:
     Build command ........ node build.js
     Output directory ..... dist
     Environment variables  SUPABASE_URL , SUPABASE_KEY   (Settings > Variables)
*/
const fs = require("fs"), path = require("path");
const OUT = "dist";
const COPY = ["index.html", "manifest.json", "sw.js", "css", "js", "icons"];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const item of COPY) fs.cpSync(item, path.join(OUT, item), { recursive: true });

const url = (process.env.SUPABASE_URL || "").trim();
const key = (process.env.SUPABASE_KEY || "").trim();
if (/^sb_secret_/.test(key)) { console.error("SUPABASE_KEY looks like a SECRET key. Use the publishable (anon) key."); process.exit(1); }
if (!url || !key) console.warn("Warning: SUPABASE_URL / SUPABASE_KEY not set. The app will build with online sync switched off.");

fs.writeFileSync(path.join(OUT, "config.js"),
  "window.SCHOOL_OFFICE_CONFIG = " + JSON.stringify({ supabaseUrl: url, supabaseKey: key }, null, 2) + ";\n");
console.log("Built to " + OUT + "/ (sync " + (url && key ? "configured" : "off") + ")");
