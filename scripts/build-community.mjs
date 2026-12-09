import { build } from "vite";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PRIVACY_NOTICE, CONTACT } from "../src/community-content.ts";

// Separate entry: players never download the administration bundle in the lobby.
await build({
  configFile: false,
  root: resolve("admin"),
  base: "./",
  build: {
    outDir: resolve("dist/admin"),
    emptyOutDir: true,
    target: "es2020",
    modulePreload: false,
  },
});
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const shell = (title, content, script = "") =>
  `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>${title} · Space Force</title><style>body{font:16px/1.6 system-ui,sans-serif;background:#f4f1f6;color:#251e31;margin:0}main{max-width:760px;margin:2rem auto;padding:1.5rem;background:white;border-radius:1rem}a{color:#39317f}button{font:inherit;padding:.7rem 1rem;border:0;border-radius:.5rem;background:#382e4e;color:white;cursor:pointer}button:disabled{opacity:.5}h1{line-height:1.2}@media(max-width:800px){main{margin:.7rem}}</style></head><body><main><a href="/">Space Force</a><h1>${title}</h1>${content}</main>${script ? `<script src="${script}" defer></script>` : ""}</body></html>`;
mkdirSync("dist/privacy", { recursive: true });
writeFileSync(
  "dist/privacy/index.html",
  shell(
    "Privacy notice",
    `<p>Updated 9 December 2026</p>${PRIVACY_NOTICE.split("\n\n")
      .map((paragraph) => `<p>${escape(paragraph)}</p>`)
      .join("")}<p><a href="mailto:${CONTACT}">Contact Charlie Fish</a></p>`,
  ),
);
mkdirSync("dist/unsubscribe", { recursive: true });
writeFileSync(
  "dist/unsubscribe/index.html",
  shell(
    "Unsubscribe from publication updates",
    `<p>Press the button to withdraw your consent to Space Force publication emails.</p><button id="withdraw">Unsubscribe</button><p id="result" role="status"></p><p>You can also email <a href="mailto:${CONTACT}">${CONTACT}</a> to unsubscribe or request deletion.</p>`,
    "./main.js",
  ),
);
writeFileSync(
  "dist/unsubscribe/main.js",
  `const key=new URLSearchParams(location.hash.slice(1)).get("key"),button=document.getElementById("withdraw"),result=document.getElementById("result");history.replaceState(null,"",location.pathname);if(!/^[a-f0-9]{64}$/.test(key??"")){button.disabled=true;result.textContent="This link is incomplete. Use your saved withdrawal link or email Charlie."}button.addEventListener("click",async()=>{button.disabled=true;try{const r=await fetch("/api/subscriptions/withdraw",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({key})});if(!r.ok)throw Error("Please try again, or email Charlie to unsubscribe.");result.textContent="Your withdrawal request is complete. Any matching active subscription has been removed."}catch(e){result.textContent=e.message;button.disabled=false}});`,
);
console.log("Built separate admin, privacy and unsubscribe pages.");
