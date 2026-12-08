import { normalizeMaterialBrief, generateMaterialSheet } from "../material-generation.mjs";

const DEFAULT_API_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function json(body, status, origin) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
      "Cache-Control": "no-store"
    }
  });
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || env.ALLOWED_ORIGIN || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  return origin && allowed.includes(origin) ? origin : "";
}

function imageMime(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const encodedLength = match[2].length;
  const bytes = Math.floor(encodedLength * 3 / 4) - (match[2].endsWith("==") ? 2 : match[2].endsWith("=") ? 1 : 0);
  return bytes > 0 && bytes <= MAX_IMAGE_BYTES ? match[1] : null;
}

async function generateMaterials(request, env, origin) {
  if (!env.OPENAI_API_KEY) return json({ error: "素材生成服务尚未配置，可先使用已有素材。" }, 503, origin);
  if (Number(request.headers.get("Content-Length") || 0) > 1800) return json({ error: "素材生成请求过长。" }, 413, origin);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);
  try {
    const brief = normalizeMaterialBrief(await request.json());
    const result = await generateMaterialSheet(brief, env.OPENAI_API_KEY, env.OPENAI_IMAGE_MODEL, controller.signal);
    return json(result, 200, origin);
  } catch (error) {
    const status = error?.status || (error?.message === "识图主题或配色无效，请重新识别照片。" ? 400 : 502);
    const message = error?.name === "AbortError" ? "素材生成超时，请使用已有素材继续。" : error?.message || "素材生成失败，请使用已有素材继续。";
    return json({ error: message }, status, origin);
  } finally {
    clearTimeout(timeout);
  }
}

export default {
  async fetch(request, env) {
    const origin = allowedOrigin(request, env);
    if (!origin) return new Response("Origin not allowed", { status: 403 });
    if (request.method === "OPTIONS") return json({}, 204, origin);
    if (request.method !== "POST") return json({ error: "仅支持 POST 请求。" }, 405, origin);
    const path = new URL(request.url).pathname;
    if (path === "/generate-materials") return generateMaterials(request, env, origin);
    if (path !== "/recognize") return json({ error: "接口不存在。" }, 404, origin);
    if (!env.DASHSCOPE_API_KEY) return json({ error: "识图服务尚未配置 API Key。" }, 503, origin);

    let body;
    try {
      const length = Number(request.headers.get("Content-Length") || 0);
      if (length > MAX_IMAGE_BYTES * 1.4) return json({ error: "图片超过 8 MB。" }, 413, origin);
      body = await request.json();
    } catch {
      return json({ error: "请求格式无效。" }, 400, origin);
    }

    const image = body && typeof body.image === "string" ? body.image : "";
    if (!imageMime(image)) return json({ error: "请上传 8 MB 以内的 JPG、PNG 或 WebP 图片。" }, 400, origin);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const upstream = await fetch(env.DASHSCOPE_CHAT_COMPLETIONS_URL || DEFAULT_API_URL, {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + env.DASHSCOPE_API_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: env.MODEL_ID || "qwen3.8-flash",
          max_tokens: 280,
          messages: [
            { role: "system", content: "你是手帐照片识别助手。只根据图片中可见内容作答，不猜测人物身份、日期、地点或无法确认的情绪。用简体中文简洁输出四行：主要内容：描述可见主体和场景；匹配题材：从旅行、日常、食物、宠物、穿搭中选最合适的一项；手帐关键词：给出三个适合该照片的关键词；文艺短句：根据画面可见主体、光线、色彩或季节写一句 6 至 16 个汉字的简短描述，有意境但不补造照片之外的事实。题材必须使用这五个选项中的一个。" },
            { role: "user", content: [
              { type: "text", text: "请识别这张照片。" },
              { type: "image_url", image_url: { url: image, detail: "high" } }
            ] }
          ]
        }),
        signal: controller.signal
      });
      if (!upstream.ok) {
        const code = upstream.status === 401 ? "API Key 无效或与服务地域不匹配。"
          : upstream.status === 429 ? "模型调用频率或额度受限，请稍后再试。"
          : "模型服务暂时不可用，请稍后重试。";
        return json({ error: code }, upstream.status === 429 ? 429 : 502, origin);
      }
      const result = await upstream.json();
      const description = result?.choices?.[0]?.message?.content;
      if (typeof description !== "string" || !description.trim()) {
        return json({ error: "模型没有返回可用的识别结果。" }, 502, origin);
      }
      return json({ description: description.trim() }, 200, origin);
    } catch (error) {
      const message = error?.name === "AbortError" ? "识别超时，请稍后重试。" : "连接模型服务失败，请检查服务配置。";
      return json({ error: message }, 502, origin);
    } finally {
      clearTimeout(timeout);
    }
  }
};
