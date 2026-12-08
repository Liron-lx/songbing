/* Local preview uses Wrangler; public pages call the Vercel API. */
var localHost = ["localhost", "127.0.0.1"].indexOf(window.location.hostname) !== -1;
var apiBase = "https://songbing-scrapbook.vercel.app/api";
window.DOTDOT_AI_ENDPOINT = window.DOTDOT_AI_ENDPOINT || (localHost ? "http://localhost:8787/recognize" : apiBase + "/recognize");
window.DOTDOT_MATERIAL_ENDPOINT = window.DOTDOT_MATERIAL_ENDPOINT || (localHost ? "http://localhost:8787/generate-materials" : apiBase + "/generate-materials");
