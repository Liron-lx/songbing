const DEFAULT_API_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions";
const MAX_IMAGE_DATA_URL_CHARS = 3 * 1024 * 1024;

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
  const configured = (process.env.ALLOWED_ORIGINS || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  return sameOrigin || configured.includes(origin) ? origin : null;
}

function getImageMime(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match || dataUrl.length > MAX_IMAGE_DATA_URL_CHARS) return null;
  const encoded = match[2];
  const bytes = Math.floor(encoded.length * 3 / 4) - (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
  return bytes > 0 ? match[1] : null;
}

module.exports = async function handler(req, res) {
  const origin = allowedOrigin(req);
  if (origin === null) return sendJson(res, 403, { error: "请求来源不受支持。" });
  if (req.method === "OPTIONS") return sendJson(res, 204, {}, origin);
  if (req.method !== "POST") return sendJson(res, 405, { error: "仅支持 POST 请求。" }, origin);
  if (!process.env.DASHSCOPE_API_KEY) return sendJson(res, 503, { error: "识图服务尚未配置 API Key。" }, origin);

  const image = req.body && typeof req.body.image === "string" ? req.body.image : "";
  const mimeType = getImageMime(image);
  if (!mimeType) return sendJson(res, 400, { error: "照片格式无效或压缩后仍超过 3 MB。" }, origin);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const upstream = await fetch(process.env.DASHSCOPE_CHAT_COMPLETIONS_URL || DEFAULT_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.DASHSCOPE_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.MODEL_ID || "qwen3.8-flash",
        max_tokens: 280,
        messages: [
          {
            role: "system",
            content: "你是手帐照片识别助手。只根据图片中可见内容作答，不猜测人物身份、日期、地点或无法确认的情绪。用简体中文简洁输出四行：主要内容：描述可见主体和场景；匹配题材：从旅行、日常、食物、宠物、穿搭中选最合适的一项；手帐关键词：给出三个适合该照片的关键词；文艺短句：根据画面可见主体、光线、色彩或季节写一句 6 至 16 个汉字的简短描述，有意境但不补造照片之外的事实。题材必须使用这五个选项中的一个。"
          },
          {
            role: "user",
            content: [
              { type: "text", text: "请识别这张照片。" },
              { type: "image_url", image_url: { url: image, detail: "high" } }
            ]
          }
        ]
      }),
      signal: controller.signal
    });

    if (!upstream.ok) {
      const status = upstream.status === 429 ? 429 : 502;
      const message = upstream.status === 401
        ? "API Key 无效或与服务地域不匹配。"
        : upstream.status === 429
          ? "模型调用频率或额度受限，请稍后再试。"
          : "模型服务暂时不可用，请稍后重试。";
      return sendJson(res, status, { error: message }, origin);
    }

    const result = await upstream.json();
    const description = result && result.choices && result.choices[0] && result.choices[0].message && result.choices[0].message.content;
    if (typeof description !== "string" || !description.trim()) {
      return sendJson(res, 502, { error: "模型没有返回可用的识别结果。" }, origin);
    }
    return sendJson(res, 200, { description: description.trim() }, origin);
  } catch (error) {
    const message = error && error.name === "AbortError" ? "识别超时，请稍后重试。" : "连接模型服务失败，请检查服务配置。";
    return sendJson(res, 502, { error: message }, origin);
  } finally {
    clearTimeout(timeout);
  }
};

module.exports.config = {
  api: { bodyParser: { sizeLimit: "4mb" } }
};
