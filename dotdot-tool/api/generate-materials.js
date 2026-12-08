const MAX_REQUEST_CHARS = 1800;

function sendJson(res, status, body, origin) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Vary", "Origin");
  }
  res.end(status === 204 ? undefined : JSON.stringify(body));
}

function allowedOrigin(req) {
  const origin = req.headers.origin || "";
  if (!origin) return null;
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  let sameOrigin = false;
  try { sameOrigin = host && new URL(origin).host === host; } catch (_) { /* malformed Origin */ }
  const configured = (process.env.ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
  return sameOrigin || configured.includes(origin) ? origin : null;
}

module.exports = async function handler(req, res) {
  const origin = allowedOrigin(req);
  if (origin === null) return sendJson(res, 403, { error: "请求来源不受支持。" });
  if (req.method === "OPTIONS") return sendJson(res, 204, {}, origin);
  if (req.method !== "POST") return sendJson(res, 405, { error: "仅支持 POST 请求。" }, origin);
  if (!process.env.OPENAI_API_KEY) return sendJson(res, 503, { error: "素材生成服务尚未配置，可先使用已有素材。" }, origin);
  if (Number(req.headers["content-length"] || 0) > MAX_REQUEST_CHARS) return sendJson(res, 413, { error: "素材生成请求过长。" }, origin);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);
  try {
    const { normalizeMaterialBrief, generateMaterialSheet } = await import("../material-generation.mjs");
    const brief = normalizeMaterialBrief(req.body);
    const result = await generateMaterialSheet(brief, process.env.OPENAI_API_KEY, process.env.OPENAI_IMAGE_MODEL, controller.signal);
    return sendJson(res, 200, result, origin);
  } catch (error) {
    const status = error?.status || (error?.message === "识图主题或配色无效，请重新识别照片。" ? 400 : 502);
    const message = error?.name === "AbortError" ? "素材生成超时，请使用已有素材继续。" : error?.message || "素材生成失败，请使用已有素材继续。";
    return sendJson(res, status, { error: message }, origin);
  } finally {
    clearTimeout(timeout);
  }
};
