(function (root) {
  "use strict";

  var slots = [
    { name: "主题纸片", group: "纸张", size: .22, type: "纸片" },
    { name: "空白便签", group: "纸张", size: .18, type: "便签" },
    { name: "手绘胶带", group: "胶带", size: .17, type: "胶带" },
    { name: "主题线稿", group: "线稿", size: .14, type: "涂鸦" },
    { name: "细纸胶带", group: "胶带", size: .16, type: "胶带" },
    { name: "小点缀", group: "线稿", size: .08, type: "涂鸦" }
  ];

  function findCellCrops(pixels, width, height) {
    if (!pixels || width < 256 || height < 256 || pixels.length !== width * height * 4) {
      throw new Error("素材页尺寸无效。");
    }
    var crops = [], margin = Math.max(8, Math.round(Math.min(width, height) * .012));
    for (var index = 0; index < slots.length; index++) {
      var col = index % 3, row = Math.floor(index / 3);
      var x0 = Math.floor(col * width / 3), x1 = Math.floor((col + 1) * width / 3);
      var y0 = Math.floor(row * height / 2), y1 = Math.floor((row + 1) * height / 2);
      var minX = x1, minY = y1, maxX = -1, maxY = -1, opaque = 0;
      for (var y = y0; y < y1; y++) {
        for (var x = x0; x < x1; x++) {
          if (pixels[(y * width + x) * 4 + 3] <= 18) continue;
          opaque++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      if (opaque < (x1 - x0) * (y1 - y0) * .002 || maxX < 0) {
        throw new Error("生成素材不足六件，请使用已有素材继续。");
      }
      if (minX < x0 + margin || maxX >= x1 - margin || minY < y0 + margin || maxY >= y1 - margin) {
        throw new Error("生成素材未完全分开，请使用已有素材继续。");
      }
      var pad = 6;
      var left = Math.max(x0, minX - pad), top = Math.max(y0, minY - pad);
      crops.push([left, top, Math.min(x1, maxX + pad + 1) - left, Math.min(y1, maxY + pad + 1) - top]);
    }
    return crops;
  }

  function extract(dataUrl, topic, sessionId) {
    return new Promise(function (resolve, reject) {
      if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/webp;base64,")) {
        reject(new Error("素材页格式无效。")); return;
      }
      var image = new Image();
      image.onload = function () {
        try {
          var canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
          var context = canvas.getContext("2d", { willReadFrequently: true });
          context.drawImage(image, 0, 0);
          var crops = findCellCrops(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          var assets = slots.map(function (slot, index) {
            return {
              id: "session-" + sessionId + "-" + index,
              name: slot.name,
              theme: "本次生成",
              group: slot.group,
              size: slot.size,
              source: "根据识图结果生成",
              file: dataUrl,
              crop: crops[index],
              tags: { topic: [topic], style: ["盐系手帐", "拙趣"], color: ["照片配色"], type: [slot.type], use: ["本次生成", slot.group === "胶带" ? "适合贴照片边缘" : "适合留白区"] }
            };
          });
          resolve({ assets: assets, image: image });
        } catch (error) { reject(error); }
      };
      image.onerror = function () { reject(new Error("素材页无法读取，请使用已有素材继续。")); };
      image.src = dataUrl;
    });
  }

  var api = { findCellCrops: findCellCrops, extract: extract };
  root.MaterialSheet = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window === "undefined" ? globalThis : window);
