(function () {
  "use strict";

  var canvas = document.getElementById("art-canvas");
  var ctx = canvas.getContext("2d");
  var $ = function (id) { return document.getElementById(id); };
  var sizes = { portrait: [720, 960], square: [720, 720], wallpaper: [720, 1280] };
  var titles = { layout: ["构图", "构图"], background: ["背景", "背景"], sticker: ["贴纸", "贴纸"], text: ["文字", "文字"], format: ["画幅", "画幅"] };
  var shapeNames = { star: "五角星", sparkle: "四角星", star8: "八角星", heart: "心形", circle: "圆形", patch: "方形", ribbon: "斜贴", question: "问号" };
  var presets = [
    { name: "斜纸条", shape: "ribbon", fill: "solid", dotSize: .31, dotDensity: 19, color: "soft" },
    { name: "小星点", shape: "sparkle", fill: "solid", dotSize: .28, dotDensity: 16, color: "accent" },
    { name: "纸片", shape: "patch", fill: "solid", dotSize: .34, dotDensity: 20, color: "soft" },
    { name: "波点心", shape: "heart", fill: "dots", dotSize: .24, dotDensity: 15, color: "accent" },
    { name: "细点星", shape: "star", fill: "dots", dotSize: .16, dotDensity: 24, color: "dark" },
    { name: "斜点贴", shape: "ribbon", fill: "dots", dotSize: .42, dotDensity: 11, color: "accent" },
    { name: "纯色问号", shape: "question", fill: "solid", dotSize: .30, dotDensity: 17, color: "accent" },
    { name: "大圆点", shape: "circle", fill: "solid", dotSize: .30, dotDensity: 17, color: "accent", defaultSize: .075 },
    { name: "四角星", shape: "sparkle", fill: "solid", dotSize: .30, dotDensity: 17, color: "accent" },
    { name: "小圆点", shape: "circle", fill: "solid", dotSize: .30, dotDensity: 17, color: "main", defaultSize: .036 }
  ];
  var materialAssets = window.SCRAPBOOK_CATALOG || [];
  var materialById = {}, materialImages = {}, materialSourceImages = {};
  materialAssets.forEach(function (asset) {
    materialById[asset.id] = asset;
    var img = materialSourceImages[asset.file];
    if (!img) {
      img = new Image();
      img.onload = function () { render(); };
      img.src = asset.file;
      materialSourceImages[asset.file] = img;
    }
    materialImages[asset.id] = img;
  });
  var state = {
    photo: null, photoName: "", photoDataUrl: "", photoFileSize: 0, photoMimeType: "", hueChoices: [5, 30, 205], hue: 5, swatch: 0,
    format: "portrait", layout: "left", background: "solid", schemeIndex: 0, schemes: [], schemeScreen: false,
    backgroundColor: null, patternColor: null, backgroundShape: "circle", backgroundSize: 16, backgroundDensity: 23,
    photoBox: { x: .16, y: .19, w: .68, h: .62 },
    crop: "free", cropZoom: 1, focusX: .5, focusY: .5, cropMode: false,
    stickers: [], nextId: 1, selectedId: null, selectedPhoto: false,
    panel: null, advanced: false, history: [], initialRecognition: false, textDraft: "", textSize: "medium"
  };
  var drag = null, pinch = null, rotationGesture = null, suppressRotateClick = false, touchPoints = {}, toastTimer = null, schemeReturn = null, textInputRemembered = false;
  var generationController = null, photoSession = 0, hasUnsavedWork = false, pendingPhotoFile = null, isSaving = false, editRevision = 0;
  var snapGuides = { x: null, y: null };

  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
  function hsl(h, s, l) { return "hsl(" + ((Math.round(h) % 360 + 360) % 360) + "," + s + "%," + l + "%)"; }
  function hslHex(h, s, l) {
    var a = s / 100 * Math.min(l / 100, 1 - l / 100);
    function channel(n) { var k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }
    return "#" + channel(0) + channel(8) + channel(4);
  }
  function makeSchemes(h) {
    var warmBase = h >= 10 && h <= 55, blueBase = h >= 185 && h <= 260;
    var coolHue = blueBase ? 225 : 208;
    var warmHue = warmBase || blueBase ? 28 : (h + 225) % 360;
    var coolName = "雾蓝";
    var warmName = warmBase || blueBase ? "杏色" : "暖意";
    var main = hslHex(h, warmBase ? 36 : blueBase ? 42 : 40, warmBase ? 43 : blueBase ? 44 : 47);
    var dark = hslHex(h, 22, 28);
    function entry(name, note, paperHue, patternHue, accentHue, accentS, accentL) {
      return { name: name, note: note, colors: { paper: hslHex(paperHue, 22, 97), soft: hslHex(paperHue, 28, 86),
        pattern: hslHex(patternHue, 27, 72), main: main, accent: hslHex(accentHue, accentS, accentL), dark: dark } };
    }
    return [
      entry("主色同调", "安静统一", h, h, h + 10, 38, 62),
      entry("邻近配色", "轻轻过渡", h + 23, h + 27, h + 37, 42, 61),
      entry(coolName + "点缀", "一点清新", coolHue, coolHue, coolHue, 28, 68),
      entry(warmName + "点缀", "一点暖意", warmHue, warmHue, warmHue, 84, 55)
    ];
  }
  function palette() {
    var scheme = state.schemes[state.schemeIndex] || makeSchemes(state.hue)[0];
    var colors = scheme.colors;
    return { paper: state.backgroundColor || colors.paper, soft: colors.soft, main: colors.main,
      pattern: state.patternColor || colors.pattern, accent: colors.accent, dark: colors.dark };
  }
  function defaultSchemeForHue(hue) {
    var warmPhoto = hue >= 10 && hue <= 55;
    return warmPhoto ? 2 : 3;
  }
  function resetCustomColors() {
    state.backgroundColor = null; state.patternColor = null;
    state.stickers.forEach(function (s) { s.customColor = null; });
  }
  function toast(message) {
    var el = $("toast"); el.textContent = message; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2300);
  }
  function snapshot() {
    return { format: state.format, layout: state.layout, background: state.background, schemeIndex: state.schemeIndex,
      backgroundColor: state.backgroundColor, patternColor: state.patternColor,
      backgroundShape: state.backgroundShape, backgroundSize: state.backgroundSize, backgroundDensity: state.backgroundDensity,
      hue: state.hue, swatch: state.swatch, photoBox: JSON.parse(JSON.stringify(state.photoBox)),
      crop: state.crop, cropZoom: state.cropZoom, focusX: state.focusX, focusY: state.focusY,
      stickers: JSON.parse(JSON.stringify(state.stickers)), selectedId: state.selectedId, selectedPhoto: state.selectedPhoto };
  }
  function remember() {
    state.history.push(snapshot()); if (state.history.length > 30) state.history.shift();
    editRevision++;
    if (state.photo) hasUnsavedWork = true;
  }
  function undo() {
    if (!state.history.length) { toast("还没有可以撤销的调整"); return; }
    var old = state.history.pop();
    Object.keys(old).forEach(function (key) { state[key] = old[key]; });
    editRevision++; hasUnsavedWork = true;
    state.schemes = makeSchemes(state.hue);
    syncUi(); render(); toast("已撤销上一步");
  }
  function selectGroup(attribute, value) {
    var nodes = document.querySelectorAll("[data-" + attribute + "]");
    for (var i = 0; i < nodes.length; i++) {
      var active = nodes[i].getAttribute("data-" + attribute) === value;
      nodes[i].classList.toggle("is-active", active);
      if (nodes[i].hasAttribute("aria-pressed")) nodes[i].setAttribute("aria-pressed", String(active));
    }
  }
  function setPanel(panel) {
    var previousText = selectedSticker();
    if (state.panel === "text" && panel !== "text" && previousText && previousText.draft && !String(previousText.text || "").trim()) {
      state.stickers = state.stickers.filter(function (sticker) { return sticker.id !== previousText.id; });
      state.selectedId = null;
    }
    state.panel = panel;
    state.advanced = false;
    var selectedText = selectedSticker();
    if (panel === "text" && (!selectedText || selectedText.text === undefined)) createTextBlock("", true);
    $("stage-hint").textContent = state.cropMode ? "九宫格辅助构图 · 拖动调整取景 · 双指缩放" : panel === "text" ? "点击文字框输入 · 拖动调整位置" : panel === "sticker" && selectedSticker() && selectedSticker().arrow ? "拖动两端调整方向 · 拖动中点调整弧线" : "点选照片或贴纸，单指移动 · 双指缩放";
    $("tool-sheet").hidden = !panel;
    var panels = document.querySelectorAll("[data-panel]");
    for (var i = 0; i < panels.length; i++) panels[i].hidden = panels[i].getAttribute("data-panel") !== panel;
    selectGroup("tool", panel || "");
    syncPanelDepth();
    syncStickerControls();
    render();
    if (panel === "text") syncViewportHeight();
  }
  function setAdvanced(value) {
    if (value && state.panel === "sticker" && (!selectedSticker() || selectedSticker().assetId || selectedSticker().arrow || selectedSticker().text !== undefined)) return;
    state.advanced = value;
    syncPanelDepth();
  }
  function syncPanelDepth() {
    var advanced = state.advanced && (state.panel === "sticker" || state.panel === "background");
    $("sheet-back").hidden = !advanced;
    $("sticker-basic").hidden = state.panel === "sticker" && advanced;
    $("sticker-advanced").hidden = state.panel !== "sticker" || !advanced;
    $("background-basic").hidden = state.panel === "background" && advanced;
    $("background-advanced").hidden = state.panel !== "background" || !advanced;
    $("tool-sheet").classList.toggle("is-expanded", advanced);
    if (state.panel) {
      $("sheet-kicker").textContent = titles[state.panel][0];
      var selected = selectedSticker();
      $("sheet-title").textContent = advanced ? (state.panel === "sticker" ? selected && selected.basicMaterial ? "基础素材" : "贴纸样式" : "背景设置") : titles[state.panel][1];
      $("sheet-back").setAttribute("aria-label", advanced && selected && selected.basicMaterial ? "返回基础素材" : "返回素材");
    }
  }
  function syncUi() {
    selectGroup("layout", state.layout); selectGroup("pattern", state.background);
    selectGroup("background-shape", state.backgroundShape);
    $("background-size").value = state.backgroundSize; $("background-size-value").textContent = state.backgroundSize;
    $("background-density").value = state.backgroundDensity; $("background-density-value").textContent = state.backgroundDensity;
    $("background-pattern-controls").hidden = state.background === "solid";
    selectGroup("format", state.format); selectGroup("crop", state.crop);
    $("selected-scheme-name").textContent = (state.schemes[state.schemeIndex] || makeSchemes(state.hue)[0]).name;
    $("crop-options").hidden = !state.cropMode;
    $("stage-hint").textContent = state.cropMode ? "九宫格辅助构图 · 拖动调整取景 · 双指缩放" : state.panel === "text" ? "点击文字框输入 · 拖动调整位置" : state.panel === "sticker" && selectedSticker() && selectedSticker().arrow ? "拖动两端调整方向 · 拖动中点调整弧线" : "点选照片或贴纸，单指移动 · 双指缩放";
    updateSwatches(); syncStickerControls(); updateColorInputs(); renderLayoutTiles(); renderPatternTiles(); renderPresetTiles();
  }
  function selectedSticker() {
    for (var i = 0; i < state.stickers.length; i++) if (state.stickers[i].id === state.selectedId) return state.stickers[i];
    return null;
  }
  function syncStickerControls() {
    var s = selectedSticker();
    if (!s && state.panel === "sticker" && state.advanced) { state.advanced = false; syncPanelDepth(); }
    if (document.activeElement !== $("text-content")) $("text-content").value = s && s.text !== undefined ? s.text : state.textDraft;
    $("sticker-controls").hidden = !!s && (!!s.arrow || s.text !== undefined);
    selectGroup("text-align", s && s.text !== undefined ? s.align || "left" : "left");
    if (!s) { $("sticker-advanced-open").hidden = true; return; }
    $("selected-sticker-name").textContent = s.arrow ? "手绘箭头" : s.textRole === "date" ? "日期" : s.text !== undefined ? "文字块" : "已选素材";
    var asset = s.assetId && materialById[s.assetId];
    $("sticker-advanced-open").hidden = !s || !!asset || !!s.arrow || s.text !== undefined;
    if (s.arrow) {
      s.lineWidth = clamp(Number(s.lineWidth) || 5, 2, 12);
      s.color = s.color || "dark";
      if (!s.customColor) s.customColor = palette()[s.color] || palette().dark;
      $("arrow-line-width").value = s.lineWidth;
      $("arrow-line-width-value").textContent = s.lineWidth;
      updateStickerSwatches();
      return;
    }
    if (asset) return;
    if (s.text !== undefined) return;
    $("sticker-shape").value = s.shape; $("sticker-fill").value = s.fill;
    $("dot-size").value = Math.round(s.dotSize * 100); $("dot-size-value").textContent = Math.round(s.dotSize * 100);
    $("dot-density").value = s.dotDensity; $("dot-density-value").textContent = s.dotDensity;
    $("sticker-controls").querySelectorAll(".range-row").forEach(function (row) { row.hidden = s.fill === "solid"; });
    selectGroup("sticker-color", s.color);
    updateStickerSwatches();
  }
  function updateColorInputs() {
    var colors = palette();
    $("background-color").value = colors.paper;
    $("pattern-color").value = colors.pattern;
    updateStickerSwatches();
  }
  function updateStickerSwatches() {
    var colors = palette(), s = selectedSticker();
    document.querySelectorAll("[data-sticker-color]").forEach(function (button) {
      var role = button.getAttribute("data-sticker-color");
      button.style.backgroundColor = colors[role] || colors.main;
      button.classList.toggle("is-active", !!s && s.color === role && (s.arrow || !s.customColor));
    });
  }
  function syncViewportHeight() {
    if (!window.visualViewport) return;
    document.documentElement.style.setProperty("--app-height", window.visualViewport.height + "px");
  }
  function updateSwatches() {
    var row = $("photo-swatches"); row.innerHTML = "";
    state.hueChoices.forEach(function (h, i) {
      var b = document.createElement("button"); b.type = "button";
      b.className = "swatch" + (state.swatch === i ? " is-active" : "");
      b.style.backgroundColor = hsl(h, 70, 52); b.setAttribute("aria-label", "主色 " + (i + 1));
      b.addEventListener("click", function () {
        state.swatch = i; state.hue = h; state.schemes = makeSchemes(h); state.schemeIndex = defaultSchemeForHue(h);
        resetCustomColors(); syncUi(); render(); renderSchemeOptions(); renderScheme();
      });
      row.appendChild(b);
    });
  }
  function extractHues(img) {
    var sample = document.createElement("canvas"); sample.width = 48; sample.height = 48;
    var c = sample.getContext("2d"); c.drawImage(img, 0, 0, 48, 48);
    var data; try { data = c.getImageData(0, 0, 48, 48).data; } catch (e) { return [5, 30, 205]; }
    var bins = []; for (var n = 0; n < 18; n++) bins.push({ score: 0, hue: 0 });
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
      var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      if (d < .1 || max < .18 || min > .86) continue;
      var h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
      var bin = bins[Math.floor(h / 20) % 18], weight = d * (max > .4 ? 1 : .65);
      bin.score += weight; bin.hue += h * weight;
    }
    var ranked = bins.map(function (x, j) { return { score: x.score, hue: x.score ? x.hue / x.score : j * 20 + 10 }; }).sort(function (a, b) { return b.score - a.score; });
    if (!ranked[0].score) return [5, 30, 205];
    var result = [Math.round(ranked[0].hue)];
    for (var k = 1; k < ranked.length && result.length < 3; k++) {
      var candidate = ranked[k].hue;
      if (ranked[k].score < ranked[0].score * .15) break;
      if (result.every(function (hue) { var diff = Math.abs(hue - candidate); return Math.min(diff, 360 - diff) > 32; })) result.push(Math.round(candidate));
    }
    while (result.length < 3) result.push((result[0] + (result.length === 1 ? 36 : 180)) % 360);
    return result;
  }

  function layoutData(name, format) {
    var layouts = {
      portrait: {
        left: { box: { x: .09, y: .25, w: .49, h: .50 } },
        right: { box: { x: .42, y: .25, w: .49, h: .50 } },
        lower: { box: { x: .25, y: .45, w: .50, h: .375 } }
      },
      square: {
        left: { box: { x: .08, y: .24, w: .50, h: .50 } },
        right: { box: { x: .42, y: .24, w: .50, h: .50 } },
        lower: { box: { x: .25, y: .47, w: .50, h: .50 } }
      },
      wallpaper: {
        left: { box: { x: .08, y: .31, w: .50, h: .37 } },
        right: { box: { x: .42, y: .31, w: .50, h: .37 } },
        lower: { box: { x: .25, y: .49, w: .50, h: .35 } }
      }
    };
    var byFormat = layouts[format || state.format];
    return byFormat[name] || byFormat.left;
  }
  function isDefaultLayout(format) {
    var data = layoutData(state.layout, format), keys = ["x", "y", "w", "h"];
    if (state.crop !== "free" || state.cropZoom !== 1 || state.focusX !== .5 || state.focusY !== .5 || state.stickers.some(function (s) { return !s.generated || s.userPositioned || s.userCustomized; })) return false;
    if (keys.some(function (key) { return Math.abs(state.photoBox[key] - data.box[key]) > .001; })) return false;
    return true;
  }
  function reflowDefaultLayout(format) {
    var data = layoutData(state.layout, format);
    state.photoBox = Object.assign({}, data.box);
    placeComposition(state.stickers, state.layout, state.photoBox);
  }
  function fitCompositionToFormat(from, to) {
    var oldSize = sizes[from], newSize = sizes[to];
    var scale = Math.min(newSize[0] / oldSize[0], newSize[1] / oldSize[1]);
    var offsetX = (newSize[0] - oldSize[0] * scale) / 2;
    var offsetY = (newSize[1] - oldSize[1] * scale) / 2;
    var scaleX = oldSize[0] * scale / newSize[0], scaleY = oldSize[1] * scale / newSize[1];
    var oldBox = state.photoBox;
    state.photoBox = {
      x: (oldBox.x * oldSize[0] * scale + offsetX) / newSize[0],
      y: (oldBox.y * oldSize[1] * scale + offsetY) / newSize[1],
      w: oldBox.w * scaleX, h: oldBox.h * scaleY
    };
    state.photoBox.x = clamp(state.photoBox.x, -.08, 1.08 - state.photoBox.w);
    state.photoBox.y = clamp(state.photoBox.y, -.08, 1.08 - state.photoBox.h);
    state.stickers.forEach(function (s) {
      s.x = clamp((s.x * oldSize[0] * scale + offsetX) / newSize[0], .015, .985);
      s.y = clamp((s.y * oldSize[1] * scale + offsetY) / newSize[1], .02, .98);
      s.size *= scaleX;
      if (s.baseSize) s.baseSize *= scaleX;
      if (s.arrow) {
        s.arrow.start.x = clamp((s.arrow.start.x * oldSize[0] * scale + offsetX) / newSize[0], .015, .985);
        s.arrow.start.y = clamp((s.arrow.start.y * oldSize[1] * scale + offsetY) / newSize[1], .02, .98);
        s.arrow.end.x = clamp((s.arrow.end.x * oldSize[0] * scale + offsetX) / newSize[0], .015, .985);
        s.arrow.end.y = clamp((s.arrow.end.y * oldSize[1] * scale + offsetY) / newSize[1], .02, .98);
        s.x = (s.arrow.start.x + s.arrow.end.x) / 2; s.y = (s.arrow.start.y + s.arrow.end.y) / 2;
      }
    });
  }
  function newSticker(index, x, y, size) {
    var preset = presets[index];
    return { id: state.nextId++, name: preset.name, shape: preset.shape, fill: preset.fill,
      x: x, y: y, size: size, dotSize: preset.dotSize, dotDensity: preset.dotDensity, color: preset.color,
      rotation: 0, flipped: false, customColor: null, layer: "around", basicMaterial: true, presetIndex: index };
  }
  function materialLayer(asset) {
    return asset.group === "纸张" ? "behind" : asset.group === "胶带" || asset.group === "夹子" ? "front" : "around";
  }
  function compositionCoordinates(layout, box) {
    var mirror = layout === "right";
    if (layout === "lower") return {
      paper: { x: box.x + box.w * .80, y: box.y + box.h * .12, size: .34, layer: "behind" },
      textPaper: { hidden: true },
      tape: { x: box.x + box.w * .48, y: box.y - .008, size: .20, rotation: -8, layer: "front" },
      lineart: { x: .20, y: .75, size: .20, layer: "around" },
      kicker: { x: .50, y: .10, size: .30, align: "center", textSize: "small" },
      date: { x: .50, y: .155, size: .34, align: "center", textSize: "date" },
      caption: { x: .50, y: .24, size: .48, align: "center", textSize: "medium" },
      arrow: { hidden: true },
      dots: [
        { x: box.x - .07, y: box.y - .015, size: .070, layer: "front", color: "accent" },
        { x: box.x + box.w * .32, y: box.y + box.h * .19, size: .068, layer: "front", color: "accent" },
        { x: box.x + box.w + .018, y: box.y + box.h * .52, size: .078, layer: "front", color: "accent" },
        { x: box.x + box.w * .82, y: box.y + box.h * .94, size: .064, layer: "front", color: "accent" },
        { x: box.x + .015, y: box.y + box.h * .68, size: .045, layer: "around", color: "accent" }
      ]
    };
    var innerEdgeX = mirror ? box.x - .018 : box.x + box.w + .018;
    var outerEdgeX = mirror ? box.x + box.w + .018 : box.x - .018;
    var innerPhotoX = mirror ? box.x + box.w * .20 : box.x + box.w * .80;
    var outerPhotoX = mirror ? box.x + box.w * .82 : box.x + box.w * .18;
    return {
      paper: { x: box.x + box.w * (mirror ? .84 : .16), y: box.y + box.h * .12, size: .30, layer: "behind" },
      textPaper: { x: mirror ? .23 : .77, y: .405, size: .26, layer: "behind" },
      tape: { x: box.x + box.w * .47, y: box.y + .012, size: .18, rotation: mirror ? 8 : -8, layer: "front" },
      lineart: { x: mirror ? .16 : .84, y: .84, size: .20, layer: "around" },
      kicker: { x: mirror ? .23 : .77, y: .285, size: .28, align: "left", textSize: "small" },
      date: { x: mirror ? .23 : .77, y: .385, size: .30, align: "left", textSize: "date" },
      caption: { x: mirror ? .23 : .77, y: .52, size: .32, align: "left", textSize: "medium" },
      arrow: { start: { x: mirror ? box.x - .005 : box.x + box.w + .005, y: .63 },
        end: { x: mirror ? .32 : .68, y: .68 }, curve: mirror ? -.38 : .38, layer: "around" },
      dots: [
        { x: innerEdgeX, y: box.y + box.h * .18, size: .066, layer: "front", color: "accent" },
        { x: innerPhotoX, y: box.y + box.h * .50, size: .078, layer: "front", color: "accent" },
        { x: outerEdgeX, y: box.y + box.h * .18, size: .078, layer: "front", color: "accent" },
        { x: mirror ? box.x + box.w * .65 : box.x + box.w * .35, y: box.y + box.h + .02, size: .064, layer: "front", color: "accent" },
        { x: outerPhotoX, y: box.y + box.h * .88, size: .045, layer: "around", color: "main" }
      ]
    };
  }
  function extraCompositionSpots(layout) {
    var mirror = layout === "right";
    function mx(x) { return mirror ? 1 - x : x; }
    if (layout === "lower") return [
      { x: .10, y: .12 }, { x: .90, y: .13 }, { x: .10, y: .38 }, { x: .90, y: .42 },
      { x: .12, y: .91 }, { x: .88, y: .91 }, { x: .08, y: .61 }, { x: .92, y: .65 },
      { x: .27, y: .12 }, { x: .73, y: .13 }, { x: .12, y: .53 }, { x: .88, y: .53 }
    ];
    return [
      { x: mx(.88), y: .12 }, { x: mx(.91), y: .78 }, { x: mx(.66), y: .14 }, { x: mx(.09), y: .84 },
      { x: mx(.92), y: .62 }, { x: mx(.08), y: .12 }, { x: mx(.65), y: .88 }, { x: mx(.94), y: .90 },
      { x: mx(.12), y: .49 }, { x: mx(.89), y: .20 }, { x: mx(.72), y: .68 }, { x: mx(.30), y: .88 }
    ];
  }
  function placeComposition(stickers, layout, box) {
    var coordinates = compositionCoordinates(layout, box), extras = extraCompositionSpots(layout), dotIndex = 0, extraIndex = 0;
    stickers.forEach(function (s) {
      var role = s.compositionRole, spot = role && coordinates[role];
      if (role === "dot") spot = coordinates.dots[dotIndex++ % coordinates.dots.length];
      s.hidden = !!(spot && spot.hidden);
      if (s.hidden) return;
      if (!spot) {
        spot = Object.assign({ size: clamp(s.size || .16, .09, s.text !== undefined ? .42 : .28), layer: s.layer || "around" }, extras[extraIndex++ % extras.length]);
      }
      if (s.arrow && role === "arrow" && spot.arrow) {
        s.arrow = JSON.parse(JSON.stringify(spot.arrow));
        s.x = (spot.arrow.start.x + spot.arrow.end.x) / 2; s.y = (spot.arrow.start.y + spot.arrow.end.y) / 2;
        s.layer = spot.layer || s.layer; s.userPositioned = false; return;
      }
      if (s.arrow && !spot.arrow) {
        var oldCenterX = (s.arrow.start.x + s.arrow.end.x) / 2, oldCenterY = (s.arrow.start.y + s.arrow.end.y) / 2;
        var moveX = spot.x - oldCenterX, moveY = spot.y - oldCenterY;
        s.arrow.start.x = clamp(s.arrow.start.x + moveX, .02, .98); s.arrow.start.y = clamp(s.arrow.start.y + moveY, .02, .98);
        s.arrow.end.x = clamp(s.arrow.end.x + moveX, .02, .98); s.arrow.end.y = clamp(s.arrow.end.y + moveY, .02, .98);
        s.x = (s.arrow.start.x + s.arrow.end.x) / 2; s.y = (s.arrow.start.y + s.arrow.end.y) / 2;
        s.userPositioned = false; return;
      }
      var effectiveSize = spot.size || s.size;
      var halfX = effectiveSize * .5, halfY = halfX;
      if (s.assetId && materialImages[s.assetId]) {
        var img = materialImages[s.assetId], asset = materialById[s.assetId], crop = asset && asset.crop;
        var ratio = crop ? crop[3] / crop[2] : img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1;
        halfY = halfX * ratio * sizes[state.format][0] / sizes[state.format][1];
      } else if (s.text !== undefined) {
        halfX = Math.min(effectiveSize, .68) * .5;
        halfY = s.textRole === "date" ? .045 : s.textRole === "kicker" ? .018 : .06;
      }
      s.x = clamp(spot.x, halfX + .02, .98 - halfX);
      s.y = clamp(spot.y, halfY + .025, .975 - halfY);
      s.size = effectiveSize;
      if (spot.layer) s.layer = spot.layer;
      if (role && !s.userCustomized) {
        if (spot.rotation !== undefined) s.rotation = spot.rotation;
        if (spot.color) s.color = spot.color;
        if (spot.align) s.align = spot.align;
        if (spot.textSize) s.textSize = spot.textSize;
      }
      if (spot.arrow) s.arrow = JSON.parse(JSON.stringify(spot.arrow));
      s.userPositioned = false;
    });
  }
  function applyLayout(name, shouldRemember) {
    if (name === state.layout) return;
    if (shouldRemember) remember();
    var data = layoutData(name); state.layout = name; state.photoBox = Object.assign({}, data.box);
    placeComposition(state.stickers, name, state.photoBox);
    if (state.crop !== "free") reshapePhotoBox(cropAspect(state.crop));
    state.selectedId = null; state.selectedPhoto = false; state.cropMode = false;
    syncUi(); render();
  }
  function normalizeRecognitionLine(line) {
    return String(line || "").trim()
      .replace(/^[>\-*•\s]+/, "")
      .replace(/^(?:\*\*|__|`)+/, "")
      .replace(/(?:\*\*|__|`)+(?=[：:])/, "")
      .replace(/(?:\*\*|__|`|["'”’])+$/, "")
      .trim();
  }
  function recognitionLines(description) {
    return String(description || "").split(/\r?\n/).map(normalizeRecognitionLine);
  }
  function topicFromRecognition(description) {
    var text = recognitionLines(description).filter(function (line) {
      return !/^文艺短句[：:]/.test(line);
    }).join("\n").toLowerCase();
    var canonical = text.match(/(?:匹配题材|题材)[：:]\s*(旅行|日常|食物|宠物|穿搭)/);
    if (canonical) return canonical[1];
    var rules = [
      ["宠物", ["宠物", "猫", "狗", "小猫", "小狗", "cat", "dog"]],
      ["食物", ["食物", "美食", "咖啡", "蛋糕", "甜品", "餐", "面包", "饮料", "料理", "水果", "food", "coffee"]],
      ["穿搭", ["穿搭", "衣服", "服装", "穿着", "时尚", "鞋", "包", "outfit", "fashion"]],
      ["旅行", ["旅行", "风景", "海边", "街景", "建筑", "山景", "湖边", "公园", "景点", "城市", "travel", "beach"]]
    ];
    for (var i = 0; i < rules.length; i++) if (rules[i][1].some(function (word) { return text.indexOf(word) >= 0; })) return rules[i][0];
    return "日常";
  }
  function captionFromRecognition(description) {
    var line = recognitionLines(description).find(function (value) { return /^文艺短句[：:]/.test(value); });
    if (!line) return "";
    var caption = line.replace(/^文艺短句[：:]\s*/, "").trim()
      .replace(/^(?:\*\*|__|`|["'“‘])/, "")
      .replace(/(?:\*\*|__|`|["'”’《》])+$/, "");
    return Array.from(caption.replace(/[\r\n]+/g, " ")).slice(0, 18).join("");
  }
  function fallbackCaption() {
    var captions = [
      "把喜欢的片刻\n轻轻收进这一页\n留给以后慢慢翻看",
      "平凡日子里的光\n也值得认真收藏\n翻开时再慢慢回想",
      "让细碎的生活\n在这一页停留一会儿\n留住此刻的心情",
      "把日常写成小小一页\n慢慢看，慢慢记得\n每一刻都有回响"
    ];
    return captions[Math.floor(Math.random() * captions.length)];
  }
  function formatJournalDate(date) {
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return { display: month + " / " + day, year: String(date.getFullYear()) };
  }
  function briefFromRecognition(description, topic) {
    var sceneMatch = String(description).match(/主要内容[：:]\s*([^\n]+)/);
    var keywordsMatch = String(description).match(/手帐关键词[：:]\s*([^\n]+)/);
    var colors = palette();
    return {
      topic: topic,
      scene: (sceneMatch ? sceneMatch[1] : description).trim().slice(0, 180),
      keywords: keywordsMatch ? keywordsMatch[1].split(/[、，,；;]/).map(function (word) { return word.trim(); }).filter(Boolean).slice(0, 3) : [],
      colors: [colors.paper, colors.soft, colors.main, colors.accent, colors.dark]
    };
  }
  function clearSessionMaterials() {
    for (var i = materialAssets.length - 1; i >= 0; i--) {
      if (!materialAssets[i].sessionGenerated) continue;
      delete materialImages[materialAssets[i].id];
      delete materialById[materialAssets[i].id];
      materialAssets.splice(i, 1);
    }
    $("session-material-filter").hidden = true;
    renderMaterialTiles("全部");
  }
  function installSessionMaterials(sheet) {
    clearSessionMaterials();
    sheet.assets.forEach(function (asset) {
      asset.sessionGenerated = true;
      materialAssets.push(asset);
      materialById[asset.id] = asset;
      materialImages[asset.id] = sheet.image;
    });
    $("session-material-filter").hidden = false;
    renderMaterialTiles("本次生成");
  }
  async function generateFromRecognition(description, topic, caption, session) {
    var endpoint = window.DOTDOT_MATERIAL_ENDPOINT;
    if (!endpoint || !window.MaterialSheet) { showEditor(); toast("已按识图结果匹配已有素材"); return; }
    var controller = new AbortController();
    generationController = controller;
    $("skip-generation").hidden = false;
    $("creation-status").textContent = "识别完成，正在生成一组可编辑的手帐素材…";
    try {
      var response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(briefFromRecognition(description, topic)),
        signal: controller.signal
      });
      var payload = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(payload.error || "素材生成失败。");
      var sheet = await window.MaterialSheet.extract(payload.image, topic, session);
      if (controller.signal.aborted || session !== photoSession) return;
      installSessionMaterials(sheet);
      applyPhotoComposition(state.photo, topic, caption, sheet.assets);
      showEditor();
      toast("已生成六件素材，可在手帐素材中查看");
    } catch (error) {
      if (controller.signal.aborted || session !== photoSession) return;
      showEditor();
      toast("专属素材暂不可用，已用已有素材排版");
    } finally {
      if (generationController === controller) generationController = null;
      $("skip-generation").hidden = true;
    }
  }
  function applyPhotoComposition(img, recognizedTopic, caption, selectedAssets) {
    var topic = recognizedTopic || "";
    var captionText = String(caption || "").trim() || fallbackCaption();
    var journalDate = formatJournalDate(new Date());
    var layout = "left";
    var data = layoutData(layout);
    state.layout = layout; state.photoBox = Object.assign({}, data.box);
    state.stickers = []; state.selectedId = null; state.selectedPhoto = false;
    state.crop = "free"; state.cropZoom = 1; state.focusX = .5; state.focusY = .5; state.cropMode = false;
    ["纸张", "胶带", "线稿"].forEach(function (group) {
      var options = (selectedAssets || materialAssets).filter(function (asset) { return asset.group === group && (selectedAssets || !asset.theme); });
      options.sort(function (a, b) {
        var color = state.hue >= 185 && state.hue < 270 ? "蓝绿" : state.hue >= 18 && state.hue <= 55 ? "暖黄" : "中性";
        var score = function (asset) { return (topic ? (asset.tags.topic.indexOf(topic) >= 0 ? 5 : asset.tags.topic.indexOf("日常") >= 0 ? 1 : 0) : 0) + (asset.tags.color.indexOf(color) >= 0 ? 3 : 0) + (asset.tags.use.indexOf(group === "胶带" ? "适合贴照片边缘" : "适合留白区") >= 0 ? 1 : 0); };
        if (!topic && group === "线稿") return (b.id === "doodle-bird" ? 1 : 0) - (a.id === "doodle-bird" ? 1 : 0) || score(b) - score(a);
        if (group === "纸张" && state.hue >= 185 && state.hue < 270) return (b.id === "paper-blue-torn" ? 1 : 0) - (a.id === "paper-blue-torn" ? 1 : 0) || score(b) - score(a);
        if (group === "胶带" && state.hue >= 185 && state.hue < 270) return (b.id === "tape-navy-gingham" ? 1 : 0) - (a.id === "tape-navy-gingham" ? 1 : 0) || score(b) - score(a);
        return score(b) - score(a);
      });
      var asset = options[0]; if (!asset) return;
      var role = group === "纸张" ? "paper" : group === "胶带" ? "tape" : "lineart";
      state.stickers.push({ id: state.nextId++, assetId: asset.id, name: asset.name, x: .5, y: .5, size: asset.size,
        rotation: 0, flipped: false, layer: materialLayer(asset), generated: true, userPositioned: false, compositionRole: role });
    });
    var textPaper = materialAssets.find(function (asset) { return asset.id === "torn-paper-cream"; });
    if (textPaper && materialImages[textPaper.id]) state.stickers.push({ id: state.nextId++, assetId: textPaper.id, name: textPaper.name,
      x: .5, y: .5, size: .23, rotation: -2, flipped: false, layer: "behind", generated: true,
      userPositioned: false, compositionRole: "textPaper" });
    [0, 1, 2, 3, 4].forEach(function (i) {
      state.stickers.push({ id: state.nextId++, name: i === 0 ? "大圆点" : "小圆点", shape: "circle", fill: "solid", basicMaterial: true, x: .5, y: .5,
        size: .04, dotSize: .3, dotDensity: 17, color: i % 2 ? "main" : "accent", rotation: 0, flipped: false,
        generated: true, userPositioned: false, compositionRole: "dot", dotIndex: i,
        layer: "around" });
    });
    var captionPosition = compositionCoordinates(layout, state.photoBox).caption;
    var textPositions = compositionCoordinates(layout, state.photoBox);
    state.stickers.push({ id: state.nextId++, name: "文字眉题", text: journalDate.year + " · DAILY NOTES", textRole: "kicker", align: textPositions.kicker.align,
      textSize: "small", x: textPositions.kicker.x, y: textPositions.kicker.y, size: textPositions.kicker.size,
      layer: "around", textColor: palette().dark, rotation: 0, flipped: false, generated: true,
      userPositioned: false, userCustomized: false, compositionRole: "kicker" });
    state.stickers.push({ id: state.nextId++, name: "日期", text: journalDate.display, textRole: "date", align: textPositions.date.align,
      textSize: "date", x: textPositions.date.x, y: textPositions.date.y, size: textPositions.date.size,
      layer: "around", textColor: palette().dark, rotation: 0, flipped: false, generated: true,
      userPositioned: false, userCustomized: false, compositionRole: "date" });
    state.stickers.push({ id: state.nextId++, name: "配图短句", text: captionText, textRole: "caption", align: captionPosition.align,
      textSize: "medium", x: captionPosition.x, y: captionPosition.y, size: captionPosition.size,
      layer: "around", textColor: palette().dark, rotation: 0, flipped: false, generated: true,
      userPositioned: false, userCustomized: false, compositionRole: "caption" });
    var arrowPosition = textPositions.arrow;
    state.stickers.push({ id: state.nextId++, name: "手绘箭头", arrow: JSON.parse(JSON.stringify(arrowPosition)),
      x: (arrowPosition.start.x + arrowPosition.end.x) / 2, y: (arrowPosition.start.y + arrowPosition.end.y) / 2,
      size: .18, layer: arrowPosition.layer, rotation: 0, flipped: false, generated: true,
      userPositioned: false, userCustomized: false, compositionRole: "arrow", customColor: palette().dark });
    placeComposition(state.stickers, layout, state.photoBox);
    hasUnsavedWork = true; editRevision++;
    syncUi(); render();
  }
  function addSticker(index) {
    remember();
    var spot = findOpenSpot(index, presets[index].defaultSize || .23);
    var s = newSticker(index, spot.x, spot.y, presets[index].defaultSize || .23); s.generated = false;
    state.stickers.push(s); state.selectedId = s.id; state.selectedPhoto = false;
    setPanel("sticker"); syncStickerControls(); render(); toast("贴纸已添加，拖到喜欢的位置吧");
  }
  function addMaterialAsset(asset) {
    if (!materialImages[asset.id] || !materialImages[asset.id].complete || !materialImages[asset.id].naturalWidth) {
      toast("素材还在加载，请稍后重试"); return;
    }
    remember();
    var spot = findOpenSpot(0, asset.size);
    var s = { id: state.nextId++, assetId: asset.id, name: asset.name, x: spot.x, y: spot.y,
      size: asset.size, rotation: 0, flipped: false, layer: materialLayer(asset), generated: false };
    state.stickers.push(s); state.selectedId = s.id; state.selectedPhoto = false;
    setPanel("sticker"); syncStickerControls(); render(); toast(asset.name + "已添加");
  }
  function findOpenSpot(index, size) {
    var candidates = [[.50,.09],[.50,.91],[.07,.50],[.93,.50],[.13,.10],[.87,.10],[.13,.90],[.87,.90]];
    var box = state.photoBox, best = { x: .5, y: .1 }, bestScore = -Infinity;
    candidates.forEach(function (point) {
      var x = point[0], y = point[1], radiusX = size * .5;
      var radiusY = size * canvas.width / canvas.height * (presets[index].shape === "patch" ? .32 : .5);
      var overlaps = x + radiusX > box.x && x - radiusX < box.x + box.w && y + radiusY > box.y && y - radiusY < box.y + box.h;
      var nearest = state.stickers.reduce(function (dist, s) {
        var dx = x - s.x, dy = (y - s.y) * canvas.height / canvas.width;
        return Math.min(dist, Math.sqrt(dx * dx + dy * dy));
      }, 2);
      var clipped = x - radiusX < 0 || x + radiusX > 1 || y - radiusY < 0 || y + radiusY > 1;
      var score = nearest - (overlaps ? 2 : 0) - (clipped ? .2 : 0);
      if (score > bestScore) { bestScore = score; best = { x: x, y: y }; }
    });
    return best;
  }
  function renderScheme() {
    if (!state.photo) return;
    var preview = $("scheme-canvas"), size = sizes[state.format];
    if (preview.width !== size[0] || preview.height !== size[1]) { preview.width = size[0]; preview.height = size[1]; }
    drawScene(preview.getContext("2d"), preview.width, preview.height, state.photoBox, state.stickers, state.background, false);
  }
  function renderSchemeOptions() {
    var row = $("scheme-options"); row.innerHTML = "";
    state.schemes.forEach(function (scheme, i) {
      var button = document.createElement("button"); button.type = "button";
      button.className = "scheme-option" + (i === state.schemeIndex ? " is-active" : "");
      button.setAttribute("aria-label", scheme.name);
      var dots = document.createElement("span"); dots.className = "mini-swatches";
      [scheme.colors.paper, scheme.colors.main, scheme.colors.accent].forEach(function (color) {
        var dotEl = document.createElement("i"); dotEl.style.backgroundColor = color; dots.appendChild(dotEl);
      });
      var title = document.createElement("strong"); title.textContent = scheme.name;
      var note = document.createElement("small"); note.textContent = scheme.note;
      button.appendChild(dots); button.appendChild(title); button.appendChild(note);
      button.addEventListener("click", function () {
        state.schemeIndex = i; resetCustomColors(); renderSchemeOptions(); renderScheme();
      });
      row.appendChild(button);
    });
  }
  function showSchemeScreen(fromEditor) {
    schemeReturn = fromEditor ? snapshot() : null;
    state.schemeScreen = true; state.selectedId = null; state.selectedPhoto = false;
    resetCustomColors();
    $("creation-actions").hidden = true;
    $("scheme-back").hidden = !fromEditor;
    $("scheme-screen").hidden = false; $("main-stage").hidden = true;
    $("editor-bottom").hidden = true; $("header-actions").hidden = true;
    updateSwatches(); renderSchemeOptions(); renderScheme();
  }
  function showEditor() {
    state.schemeScreen = false; $("scheme-screen").hidden = true;
    $("creation-mode").hidden = true;
    $("creation-actions").hidden = true;
    $("main-stage").hidden = false; $("editor-bottom").hidden = false;
    $("header-actions").hidden = false; $("stage-hint").hidden = false;
    syncUi(); setPanel("layout"); render();
  }
  function loadPhoto(file, confirmedReplace) {
    if (!file || !file.type || file.type.indexOf("image/") !== 0) { toast("请选择图片文件"); return; }
    if (hasUnsavedWork && !confirmedReplace) {
      pendingPhotoFile = file;
      $("replace-confirm").showModal();
      return;
    }
    photoSession++;
    var session = photoSession;
    if (generationController) generationController.abort();
    generationController = null;
    $("skip-generation").hidden = true;
    var reader = new FileReader();
    reader.onload = function () {
      if (session !== photoSession) return;
      var img = new Image();
      img.onload = function () {
        if (session !== photoSession) return;
        clearSessionMaterials();
        state.photo = img; state.photoName = file.name || "我的照片"; state.photoDataUrl = String(reader.result || ""); state.photoFileSize = file.size || 0; state.photoMimeType = file.type.toLowerCase();
        state.cropMode = false; state.selectedPhoto = false; state.selectedId = null;
        state.hueChoices = extractHues(img); state.hue = state.hueChoices[0]; state.swatch = 0;
        state.schemes = makeSchemes(state.hue); state.schemeIndex = defaultSchemeForHue(state.hue); state.background = "solid";
        state.backgroundShape = "circle"; state.backgroundSize = 16; state.backgroundDensity = 23;
        state.focusX = .5; state.focusY = .5; state.cropZoom = 1; state.crop = "free"; state.history = [];
        state.backgroundColor = null; state.patternColor = null;
        hasUnsavedWork = false;
        $("empty-state").hidden = true;
        $("creation-photo").src = state.photoDataUrl;
        $("creation-status").hidden = true; $("creation-status").textContent = "";
        $("main-stage").hidden = true; $("editor-bottom").hidden = true; $("header-actions").hidden = true;
        $("creation-actions").hidden = false;
        $("scheme-screen").hidden = true; $("creation-mode").hidden = false;
      };
      img.onerror = function () { toast("图片无法读取，请换一张试试"); };
      img.src = reader.result;
    };
    reader.onerror = function () { toast("图片读取失败，请重试"); };
    reader.readAsDataURL(file);
  }

  function requestPhotoRecognition() {
    var status = $("creation-status");
    if (!state.photoDataUrl) { status.textContent = "请先选择一张照片。"; status.hidden = false; return; }
    if (["image/jpeg", "image/png", "image/webp"].indexOf(state.photoMimeType) === -1) { status.textContent = "识图目前支持 JPG、PNG 和 WebP 图片。"; status.hidden = false; return; }
    if (state.photoFileSize > 8 * 1024 * 1024) { status.textContent = "图片超过 8 MB，请换一张较小的照片再识别。"; status.hidden = false; return; }
    if (!window.DOTDOT_AI_ENDPOINT) { status.textContent = "识图服务尚未配置，可先按颜色推荐开始。"; status.hidden = false; return; }
    status.hidden = true;
    $("recognition-consent").showModal();
  }

  async function recognizePhoto() {
    var button = $("recognize-first"), status = $("creation-status");
    var endpoint = window.DOTDOT_AI_ENDPOINT;
    var session = photoSession;
    if (!state.photoDataUrl) { status.textContent = "请先选择一张照片。"; status.hidden = false; return; }
    if (["image/jpeg", "image/png", "image/webp"].indexOf(state.photoMimeType) === -1) { status.textContent = "识图目前支持 JPG、PNG 和 WebP 图片。"; status.hidden = false; return; }
    if (state.photoFileSize > 8 * 1024 * 1024) { status.textContent = "图片超过 8 MB，请换一张较小的照片再识别。"; status.hidden = false; return; }
    if (!endpoint) { status.textContent = "识图服务尚未配置，可先按颜色推荐开始。"; status.hidden = false; return; }
    button.disabled = true; status.textContent = "正在识别照片…"; status.hidden = false;
    try {
      var imageForRecognition = recognitionImageDataUrl(state.photo);
      var response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: imageForRecognition })
      });
      var payload = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(payload.error || "识图失败，请稍后重试。");
      if (!payload.description) throw new Error("模型没有返回识别结果，请重试。");
      if (session !== photoSession) return;
      var topic = topicFromRecognition(payload.description);
      var caption = captionFromRecognition(payload.description) || fallbackCaption();
      state.initialRecognition = false;
      applyPhotoComposition(state.photo, topic, caption);
      await generateFromRecognition(payload.description, topic, caption, session);
    } catch (error) {
      if (session !== photoSession) return;
      var errorMessage = error && error.message;
      if (error && error.name === "TypeError" || errorMessage === "Failed to fetch") errorMessage = "连接不上识图服务，请检查部署状态或网络连接。";
      status.textContent = (errorMessage || "识别失败，请重试。") + "也可以按颜色推荐开始。";
      status.hidden = false;
    } finally {
      button.disabled = false;
    }
  }

  function recognitionImageDataUrl(image) {
    var maxSide = 1600;
    var scale = Math.min(1, maxSide / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d");
    for (var pass = 0; pass < 3; pass++) {
      canvas.width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
      canvas.height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (var quality = 0.82; quality >= 0.52; quality -= 0.1) {
        var dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length <= 3 * 1024 * 1024) return dataUrl;
      }
      scale *= 0.75;
    }
    throw new Error("照片压缩失败，请换一张较小的照片再试。");
  }

  $("recognize-first").addEventListener("click", function () {
    state.initialRecognition = true;
    requestPhotoRecognition();
  });
  $("recommend-by-color").addEventListener("click", function () {
    state.initialRecognition = false;
    applyPhotoComposition(state.photo, "");
    showEditor(); toast("已按照片颜色匹配素材");
  });
  $("creation-back").addEventListener("click", function () {
    photoSession++;
    if (generationController) generationController.abort();
    generationController = null;
    $("skip-generation").hidden = true;
    $("creation-mode").hidden = true; $("main-stage").hidden = false;
    $("empty-state").hidden = false; $("header-actions").hidden = true; $("creation-actions").hidden = true;
    $("photo-input").click();
  });
  $("skip-generation").addEventListener("click", function () {
    if (generationController) generationController.abort();
    generationController = null;
    $("skip-generation").hidden = true;
    showEditor();
    toast("已用现有素材开始，可继续编辑");
  });

  function dot(c, x, y, r, color) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = color; c.fill(); }
  function shapePath(c, shape, x, y, size) {
    c.beginPath();
    if (shape === "circle") { c.arc(x, y, size * .5, 0, Math.PI * 2); return; }
    if (shape === "patch") { c.rect(x - size * .5, y - size * .32, size, size * .64); return; }
    if (shape === "ribbon") {
      c.moveTo(x - size * .49, y - size * .29); c.lineTo(x + size * .26, y - size * .29);
      c.lineTo(x + size * .49, y + size * .29); c.lineTo(x - size * .26, y + size * .29);
      c.closePath(); return;
    }
    if (shape === "arrow") {
      c.moveTo(x - size * .49, y - size * .16); c.lineTo(x + size * .06, y - size * .16);
      c.lineTo(x + size * .06, y - size * .36); c.lineTo(x + size * .49, y);
      c.lineTo(x + size * .06, y + size * .36); c.lineTo(x + size * .06, y + size * .16);
      c.lineTo(x - size * .49, y + size * .16); c.closePath(); return;
    }
    if (shape === "question") {
      c.moveTo(x - size * .38, y - size * .20);
      c.bezierCurveTo(x - size * .37, y - size * .48, x - size * .13, y - size * .54, x + size * .08, y - size * .52);
      c.bezierCurveTo(x + size * .34, y - size * .51, x + size * .47, y - size * .34, x + size * .47, y - size * .12);
      c.bezierCurveTo(x + size * .47, y + size * .10, x + size * .30, y + size * .20, x + size * .12, y + size * .30);
      c.lineTo(x + size * .12, y + size * .33); c.lineTo(x - size * .13, y + size * .33);
      c.lineTo(x - size * .13, y + size * .15);
      c.bezierCurveTo(x + size * .06, y + size * .03, x + size * .18, y - size * .04, x + size * .18, y - size * .17);
      c.bezierCurveTo(x + size * .18, y - size * .28, x + size * .10, y - size * .34, x, y - size * .34);
      c.bezierCurveTo(x - size * .11, y - size * .34, x - size * .18, y - size * .26, x - size * .18, y - size * .17);
      c.closePath(); c.moveTo(x + size * .10, y + size * .44); c.arc(x, y + size * .44, size * .10, 0, Math.PI * 2); return;
    }
    if (shape === "heart") {
      var s = size; c.moveTo(x, y + s * .43);
      c.bezierCurveTo(x - s * .59, y + s * .05, x - s * .54, y - s * .30, x - s * .28, y - s * .34);
      c.bezierCurveTo(x - s * .10, y - s * .37, x, y - s * .23, x, y - s * .17);
      c.bezierCurveTo(x, y - s * .23, x + s * .10, y - s * .37, x + s * .28, y - s * .34);
      c.bezierCurveTo(x + s * .54, y - s * .30, x + s * .59, y + s * .05, x, y + s * .43);
      c.closePath(); return;
    }
    var points = shape === "sparkle" ? 4 : shape === "star8" ? 8 : 5;
    for (var i = 0; i < points * 2; i++) {
      var a = -Math.PI / 2 + i * Math.PI / points;
      var r = size * (i % 2 ? (shape === "sparkle" ? .12 : shape === "star8" ? .28 : .22) : .5);
      if (i === 0) c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  }
  function drawSticker(c, s, w, h, colors) {
    if (s.arrow) { drawCurvedArrow(c, s, w, h, colors); return; }
    var x = s.x * w, y = s.y * h, size = s.size * w;
    c.save(); c.translate(x, y); c.rotate((s.rotation || 0) * Math.PI / 180);
    c.scale(Number(s.scaleX) || 1, Number(s.scaleY) || 1);
    if (s.flipped) c.scale(-1, 1);
    if (s.text !== undefined) {
      var fontSize = Math.max(1, w * .033 * textScaleForSticker(s)), maxWidth = Math.min(size, w * .68), lines = [];
      c.font = s.textRole === "date" ? "600 " + fontSize + "px Georgia, 'Times New Roman', serif" : "500 " + fontSize + "px '方正字迹-漫趣手写体', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
      String(s.text).split("\n").forEach(function (paragraph) {
        var line = "";
        Array.from(paragraph).forEach(function (character) {
          if (line && c.measureText(line + character).width > maxWidth) { lines.push(line); line = character; }
          else line += character;
        });
        lines.push(line);
      });
      var emptyDraft = !String(s.text || "").trim();
      c.fillStyle = emptyDraft ? "#9a8d83" : s.textColor || colors.dark; c.textAlign = s.align || "left"; c.textBaseline = "middle";
      var startX = s.align === "center" ? 0 : s.align === "right" ? maxWidth / 2 : -maxWidth / 2;
      if (emptyDraft) lines = ["点击输入文字"];
      lines.forEach(function (line, i) { c.fillText(line, startX, (i - (lines.length - 1) / 2) * fontSize * 1.35, maxWidth); });
      c.restore(); return;
    }
    if (s.assetId) {
      var img = materialImages[s.assetId];
      if (img && img.complete && img.naturalWidth) {
        var asset = materialById[s.assetId], crop = asset && asset.crop;
        var height = size * (crop ? crop[3] / crop[2] : img.naturalHeight / img.naturalWidth);
        if (crop) c.drawImage(img, crop[0], crop[1], crop[2], crop[3], -size / 2, -height / 2, size, height);
        else c.drawImage(img, -size / 2, -height / 2, size, height);
      }
      c.restore(); return;
    }
    var color = s.customColor || colors[s.color] || colors.main;
    shapePath(c, s.shape, 0, 0, size);
    if (s.fill === "solid") { c.fillStyle = color; c.fill(); c.restore(); return; }
    c.clip();
    var count = clamp(s.dotDensity, 8, 28), step = size / count;
    var pyStart = -size * .55, pyEnd = size * .55;
    var row = 0;
    for (var py = pyStart; py < pyEnd; py += step) {
      for (var px = -size * .55 + (row % 2 ? step * .5 : 0); px < size * .55; px += step) {
        var radius = step * clamp(s.dotSize, .08, .55);
        if (s.fill === "halftone") {
          var dist = Math.sqrt(Math.pow(px / (size * .57), 2) + Math.pow(py / (size * .57), 2));
          radius *= clamp(1.45 - dist, .1, 1.45);
        }
        if (s.fill === "stars" || s.fill === "hearts") {
          shapePath(c, s.fill === "stars" ? "star" : "heart", px, py, radius * 2);
          c.fillStyle = color; c.fill();
        } else dot(c, px, py, radius, color);
      }
      row++;
    }
    c.restore();
  }
  function textScaleForSticker(s) {
    var textScales = { small: .72, medium: 1, large: 1.45, date: 1.95 };
    var baseSize = Number(s.baseSize) || Number(s.size) || .58;
    return (textScales[s.textSize] || 1) * ((Number(s.size) || baseSize) / baseSize);
  }
  function arrowGeometry(s, w, h) {
    var start = { x: s.arrow.start.x * w, y: s.arrow.start.y * h };
    var end = { x: s.arrow.end.x * w, y: s.arrow.end.y * h };
    var dx = end.x - start.x, dy = end.y - start.y, length = Math.max(1, Math.hypot(dx, dy));
    var bend = clamp(s.arrow.curve === undefined ? .16 : s.arrow.curve, -.45, .45) * length;
    return { start: start, end: end, control: { x: (start.x + end.x) / 2 - dy / length * bend, y: (start.y + end.y) / 2 + dx / length * bend } };
  }
  function drawCurvedArrow(c, s, w, h, colors) {
    var g = arrowGeometry(s, w, h), dx = g.end.x - g.control.x, dy = g.end.y - g.control.y;
    var angle = Math.atan2(dy, dx), head = Math.max(12, w * .026), color = s.color && colors[s.color] || s.customColor || colors.dark;
    var lineWidth = clamp(Number(s.lineWidth) || 5, 2, 12);
    c.save(); c.lineCap = "round"; c.lineJoin = "round";
    c.beginPath(); c.moveTo(g.start.x, g.start.y); c.quadraticCurveTo(g.control.x, g.control.y, g.end.x, g.end.y);
    c.strokeStyle = color; c.globalAlpha = .18; c.lineWidth = lineWidth + Math.max(3, w * .004); c.stroke();
    c.beginPath(); c.moveTo(g.start.x, g.start.y); c.quadraticCurveTo(g.control.x, g.control.y + w * .0015, g.end.x, g.end.y);
    c.globalAlpha = .95; c.lineWidth = lineWidth; c.stroke();
    c.beginPath(); c.moveTo(g.end.x, g.end.y);
    c.quadraticCurveTo(g.end.x - Math.cos(angle - .56) * head * .52, g.end.y - Math.sin(angle - .56) * head * .52, g.end.x - Math.cos(angle - .56) * head, g.end.y - Math.sin(angle - .56) * head);
    c.moveTo(g.end.x, g.end.y);
    c.quadraticCurveTo(g.end.x - Math.cos(angle + .56) * head * .52, g.end.y - Math.sin(angle + .56) * head * .52, g.end.x - Math.cos(angle + .56) * head, g.end.y - Math.sin(angle + .56) * head);
    c.strokeStyle = color; c.globalAlpha = .95; c.lineWidth = lineWidth; c.stroke();
    c.restore();
  }
  function arrowDistance(s, p, w, h) {
    var g = arrowGeometry(s, w, h), previous = g.start, min = Infinity;
    for (var t = .05; t <= 1.001; t += .05) {
      var u = 1 - t, current = { x: u * u * g.start.x + 2 * u * t * g.control.x + t * t * g.end.x,
        y: u * u * g.start.y + 2 * u * t * g.control.y + t * t * g.end.y };
      var vx = current.x - previous.x, vy = current.y - previous.y, length2 = vx * vx + vy * vy;
      var ratio = length2 ? clamp(((p.x - previous.x) * vx + (p.y - previous.y) * vy) / length2, 0, 1) : 0;
      min = Math.min(min, Math.hypot(p.x - previous.x - ratio * vx, p.y - previous.y - ratio * vy)); previous = current;
    }
    return min;
  }
  function stickerHalfSize(s, width) {
    if (s.arrow) {
      var g = arrowGeometry(s, width, width * canvas.height / canvas.width);
      return { x: Math.abs(g.end.x - g.start.x) / 2 + width * .03, y: Math.abs(g.end.y - g.start.y) / 2 + width * .06 };
    }
    if (s.text !== undefined) {
      var scale = textScaleForSticker(s);
      var perLine = Math.max(1, Math.floor(Math.min(s.size || .58, .68) / (.033 * scale)));
      var lineCount = String(s.text).split("\n").reduce(function (total, line) { return total + Math.max(1, Math.ceil(Array.from(line).length / perLine)); }, 0);
      return { x: Math.min(s.size * width * .53, width * .36) * (Number(s.scaleX) || 1), y: Math.max(width * .04, lineCount * width * .033 * scale * .68) * (Number(s.scaleY) || 1) };
    }
    var halfX = s.size * width * .53;
    var img = s.assetId && materialImages[s.assetId];
    var asset = s.assetId && materialById[s.assetId], crop = asset && asset.crop;
    var ratio = crop ? crop[3] / crop[2] : img && img.naturalWidth ? img.naturalHeight / img.naturalWidth : 1;
    return { x: halfX * (Number(s.scaleX) || 1), y: (s.assetId ? halfX * ratio : halfX) * (Number(s.scaleY) || 1) };
  }
  function drawBackground(c, w, h, pattern, colors, previewShape) {
    c.fillStyle = colors.paper; c.fillRect(0, 0, w, h);
    if (pattern === "solid") return;
    if (pattern === "stripes") {
      c.save(); c.globalAlpha = .48; c.lineWidth = Math.max(1, w * state.backgroundSize / 5200);
      var n = 0; for (var sx = -h * .3; sx < w + h * .3; sx += w / state.backgroundDensity) {
        c.strokeStyle = state.patternColor ? colors.pattern : n++ % 4 ? colors.pattern : colors.accent;
        c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx + h * .2, h); c.stroke();
      }
      c.restore(); return;
    }
    var step = Math.max(5, w / state.backgroundDensity), row = 0;
    var motif = previewShape || state.backgroundShape;
    c.save(); c.globalAlpha = .52;
    for (var y = step * .5; y < h; y += step) {
      for (var x = step * .5 + (pattern === "offset" && row % 2 ? step * .5 : 0); x < w; x += step) {
        var radius = step * state.backgroundSize / 100;
        if (pattern === "halftone") {
          var dx = (x - w * .5) / (w * .67), dy = (y - h * .5) / (h * .67);
          radius *= clamp(1.7 - Math.sqrt(dx * dx + dy * dy), .1, 1.6);
        }
        if (motif !== "circle") {
          shapePath(c, motif, x, y, radius * 2.5);
          c.fillStyle = state.patternColor ? colors.pattern : row % 5 === 0 ? colors.accent : colors.pattern; c.fill();
        } else dot(c, x, y, radius, state.patternColor ? colors.pattern : row % 5 === 0 ? colors.accent : colors.pattern);
      }
      row++;
    }
    c.restore();
  }
  function photoRect(w, h, box) { return { x: box.x * w, y: box.y * h, w: box.w * w, h: box.h * h }; }
  function drawPhoto(c, w, h, box, img, focusX, focusY, zoom) {
    var r = photoRect(w, h, box);
    var aspect = r.w / r.h, imgAspect = img.width / img.height, sw, sh;
    if (imgAspect > aspect) { sh = img.height / zoom; sw = sh * aspect; }
    else { sw = img.width / zoom; sh = sw / aspect; }
    sw = Math.min(sw, img.width); sh = Math.min(sh, img.height);
    var sx = clamp((img.width - sw) * focusX, 0, img.width - sw);
    var sy = clamp((img.height - sh) * focusY, 0, img.height - sh);
    c.drawImage(img, sx, sy, sw, sh, r.x, r.y, r.w, r.h);
  }
  function selection(c, w, h) {
    var s = selectedSticker(), r;
    c.save();
    if (snapGuides.x !== null || snapGuides.y !== null) {
      c.save(); c.setLineDash([]); c.lineWidth = Math.max(1, w * .002); c.strokeStyle = "rgba(71,53,42,.56)";
      if (snapGuides.x !== null) { c.beginPath(); c.moveTo(snapGuides.x * w, 0); c.lineTo(snapGuides.x * w, h); c.stroke(); }
      if (snapGuides.y !== null) { c.beginPath(); c.moveTo(0, snapGuides.y * h); c.lineTo(w, snapGuides.y * h); c.stroke(); }
      c.restore();
    }
    if (s && s.arrow) {
      var geometry = arrowGeometry(s, w, h);
      [[geometry.start.x, geometry.start.y, "#fff"], [geometry.control.x, geometry.control.y, "#fff"], [geometry.end.x, geometry.end.y, "#f0a33a"]].forEach(function (p) {
        c.beginPath(); c.arc(p[0], p[1], Math.max(8, w * .018), 0, Math.PI * 2); c.fillStyle = p[2]; c.fill();
        c.lineWidth = Math.max(2, w * .003); c.strokeStyle = "#59483c"; c.stroke();
        c.beginPath(); c.arc(p[0], p[1], Math.max(2, w * .005), 0, Math.PI * 2); c.fillStyle = "#59483c"; c.fill();
      });
      c.restore(); return;
    }
    if (s) {
      var half = stickerHalfSize(s, w);
      c.translate(s.x * w, s.y * h); c.rotate((s.rotation || 0) * Math.PI / 180);
      r = { x: -half.x, y: -half.y, w: half.x * 2, h: half.y * 2 };
      c.setLineDash([]); c.lineWidth = Math.max(1.5, w * .0025); c.strokeStyle = "rgba(56,48,42,.72)"; c.strokeRect(r.x, r.y, r.w, r.h);
      [[0,r.y],[r.w/2,0],[0,r.h/2],[r.x,r.h/2]].forEach(function (p, index) {
        var horizontal = index === 0 || index === 2, hw = horizontal ? Math.max(14, w * .035) : Math.max(7, w * .016), hh = horizontal ? Math.max(7, w * .016) : Math.max(14, w * .035);
        c.beginPath(); c.roundRect(p[0] - hw / 2, p[1] - hh / 2, hw, hh, Math.min(hw, hh) / 2);
        c.fillStyle = "#fff"; c.fill(); c.lineWidth = Math.max(1, w * .002); c.strokeStyle = "rgba(56,48,42,.58)"; c.stroke();
      });
      c.restore(); return;
    } else if (state.selectedPhoto) r = photoRect(w, h, state.photoBox);
    else { c.restore(); return; }
    c.setLineDash([Math.max(4, w * .009), Math.max(3, w * .006)]);
    c.lineWidth = Math.max(2, w * .003); c.strokeStyle = "#fff"; c.strokeRect(r.x, r.y, r.w, r.h);
    c.strokeStyle = "#6a4635"; c.lineDashOffset = w * .009; c.strokeRect(r.x, r.y, r.w, r.h); c.setLineDash([]);
    if (state.cropMode && state.selectedPhoto) {
      c.setLineDash([]); c.lineWidth = Math.max(2, w * .003); c.strokeStyle = "rgba(43,35,30,.36)";
      for (var i = 1; i < 3; i++) {
        var gx = r.x + r.w * i / 3, gy = r.y + r.h * i / 3;
        c.beginPath(); c.moveTo(gx, r.y); c.lineTo(gx, r.y + r.h); c.moveTo(r.x, gy); c.lineTo(r.x + r.w, gy); c.stroke();
      }
      c.lineWidth = Math.max(1, w * .0015); c.strokeStyle = "rgba(255,255,255,.62)";
      for (var j = 1; j < 3; j++) {
        var gridX = r.x + r.w * j / 3, gridY = r.y + r.h * j / 3;
        c.beginPath(); c.moveTo(gridX, r.y); c.lineTo(gridX, r.y + r.h); c.moveTo(r.x, gridY); c.lineTo(r.x + r.w, gridY); c.stroke();
      }
    }
    if (!state.cropMode) {
      var corners = [[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]];
      corners.forEach(function (p) { dot(c,p[0],p[1],Math.max(7,w*.014),"#fff"); dot(c,p[0],p[1],Math.max(4,w*.008),"#6a4635"); });
    }
    c.restore();
  }
  function drawScene(c, w, h, box, stickers, pattern, guides) {
    var colors = palette(); c.clearRect(0, 0, w, h);
    drawBackground(c, w, h, pattern, colors);
    stickers.filter(function (s) { return !s.hidden && s.layer === "behind"; }).forEach(function (s) { drawSticker(c, s, w, h, colors); });
    if (state.photo) drawPhoto(c, w, h, box, state.photo, state.focusX, state.focusY, state.cropZoom);
    stickers.filter(function (s) { return !s.hidden && s.layer !== "behind"; }).forEach(function (s) { drawSticker(c, s, w, h, colors); });
    if (guides) selection(c, w, h);
  }
  function visualLayerStack() {
    var behind = state.stickers.filter(function (sticker) { return !sticker.hidden && sticker.layer === "behind"; });
    var above = state.stickers.filter(function (sticker) { return !sticker.hidden && sticker.layer !== "behind"; });
    return state.photo ? behind.concat([null], above) : state.stickers.slice();
  }
  function moveStickerLayer(s, direction) {
    var stack = visualLayerStack(), at = stack.findIndex(function (item) { return item && item.id === s.id; });
    var nextAt = at + direction;
    if (at < 0 || nextAt < 0 || nextAt >= stack.length) return false;
    var neighbor = stack[nextAt];
    if (neighbor) {
      var from = state.stickers.indexOf(s), to = state.stickers.indexOf(neighbor);
      state.stickers[from] = neighbor; state.stickers[to] = s;
    } else {
      var oldIndex = state.stickers.indexOf(s);
      state.stickers.splice(oldIndex, 1);
      if (direction > 0) {
        s.layer = "around";
        var firstAbove = state.stickers.findIndex(function (item) { return item.layer !== "behind"; });
        state.stickers.splice(firstAbove < 0 ? state.stickers.length : firstAbove, 0, s);
      } else {
        s.layer = "behind";
        var firstAboveItem = state.stickers.findIndex(function (item) { return item.layer !== "behind"; });
        state.stickers.splice(firstAboveItem < 0 ? state.stickers.length : firstAboveItem, 0, s);
      }
    }
    return true;
  }
  function sizeCanvas() {
    var size = sizes[state.format];
    if (canvas.width !== size[0] || canvas.height !== size[1]) { canvas.width = size[0]; canvas.height = size[1]; }
  }
  function render() {
    sizeCanvas();
    var showSelection = !state.panel || state.panel === "sticker" || state.panel === "text" || state.selectedPhoto;
    drawScene(ctx, canvas.width, canvas.height, state.photoBox, state.stickers, state.background, showSelection);
    positionContextActions();
    renderKeyboardTargets();
  }
  var restoringKeyboardTarget = false;
  function canvasObjectLabel(sticker) {
    if (sticker.text !== undefined) return "文字：" + (sticker.name || "文字块") + "，" + (sticker.text || "空白");
    if (sticker.arrow) return "手绘箭头";
    return sticker.name || "贴纸";
  }
  function nudgeCanvasObject(targetId, dx, dy, resize) {
    if (!state.photo) return;
    remember();
    if (targetId === "photo") {
      if (resize) scalePhotoBox(state.photoBox, resize);
      else {
        state.photoBox.x = clamp(state.photoBox.x + dx, -.08, 1.08 - state.photoBox.w);
        state.photoBox.y = clamp(state.photoBox.y + dy, -.08, 1.08 - state.photoBox.h);
      }
    } else {
      var id = Number(targetId.replace("sticker-", ""));
      var sticker = state.stickers.find(function (item) { return item.id === id; });
      if (!sticker) return;
      if (resize) sticker.size = clamp(sticker.size * resize, .07, .78);
      else if (sticker.arrow) {
        sticker.arrow.start.x = clamp(sticker.arrow.start.x + dx, .015, .985);
        sticker.arrow.start.y = clamp(sticker.arrow.start.y + dy, .02, .98);
        sticker.arrow.end.x = clamp(sticker.arrow.end.x + dx, .015, .985);
        sticker.arrow.end.y = clamp(sticker.arrow.end.y + dy, .02, .98);
        sticker.x = (sticker.arrow.start.x + sticker.arrow.end.x) / 2;
        sticker.y = (sticker.arrow.start.y + sticker.arrow.end.y) / 2;
        sticker.userPositioned = true;
      } else {
        sticker.x = clamp(sticker.x + dx, .015, .985);
        sticker.y = clamp(sticker.y + dy, .02, .98);
        sticker.userPositioned = true;
      }
    }
    render();
  }
  function renderKeyboardTargets() {
    var root = $("keyboard-object-targets");
    if (!root) return;
    var activeId = document.activeElement && document.activeElement.getAttribute("data-canvas-object-id");
    root.innerHTML = "";
    if (!state.photo || !canvas.width || !canvas.height) return;
    var canvasRect = canvas.getBoundingClientRect(), rootRect = root.getBoundingClientRect();
    if (!canvasRect.width || !canvasRect.height) return;
    function addTarget(id, label, rect) {
      var button = document.createElement("button");
      button.type = "button"; button.className = "keyboard-object-target";
      button.setAttribute("data-canvas-object-id", id); button.setAttribute("aria-label", label);
      button.setAttribute("aria-describedby", "keyboard-object-help");
      button.style.left = (canvasRect.left - rootRect.left + rect.x) + "px";
      button.style.top = (canvasRect.top - rootRect.top + rect.y) + "px";
      button.style.width = Math.max(32, rect.w) + "px"; button.style.height = Math.max(32, rect.h) + "px";
      button.addEventListener("focus", function () {
        if (restoringKeyboardTarget) return;
        if (id === "photo") { state.selectedId = null; state.selectedPhoto = true; }
        else {
          state.selectedId = Number(id.replace("sticker-", "")); state.selectedPhoto = false;
          var selected = selectedSticker();
          if (selected) setPanel(selected.text !== undefined ? "text" : "sticker");
        }
        syncStickerControls(); render();
      });
      button.addEventListener("click", function () { button.focus(); });
      button.addEventListener("keydown", function (event) {
        var step = event.shiftKey ? .04 : .01;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          nudgeCanvasObject(id, event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0,
            event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0, null);
        } else if (event.key === "+" || event.key === "=") {
          event.preventDefault(); nudgeCanvasObject(id, 0, 0, 1.05);
        } else if (event.key === "-") {
          event.preventDefault(); nudgeCanvasObject(id, 0, 0, .95);
        } else if ((event.key === "Delete" || event.key === "Backspace") && id !== "photo") {
          event.preventDefault(); deleteSelectedSticker();
        }
      });
      root.appendChild(button);
    }
    var photo = photoRect(canvas.width, canvas.height, state.photoBox);
    addTarget("photo", "选择照片", { x: photo.x * canvasRect.width / canvas.width, y: photo.y * canvasRect.height / canvas.height,
      w: photo.w * canvasRect.width / canvas.width, h: photo.h * canvasRect.height / canvas.height });
    state.stickers.filter(function (sticker) { return !sticker.hidden; }).forEach(function (sticker) {
      var half = stickerHalfSize(sticker, canvas.width), scaleX = canvasRect.width / canvas.width, scaleY = canvasRect.height / canvas.height;
      var x1, y1, x2, y2;
      if (sticker.arrow) {
        x1 = Math.min(sticker.arrow.start.x, sticker.arrow.end.x) * canvasRect.width;
        x2 = Math.max(sticker.arrow.start.x, sticker.arrow.end.x) * canvasRect.width;
        y1 = Math.min(sticker.arrow.start.y, sticker.arrow.end.y) * canvasRect.height;
        y2 = Math.max(sticker.arrow.start.y, sticker.arrow.end.y) * canvasRect.height;
        addTarget("sticker-" + sticker.id, "选择" + canvasObjectLabel(sticker), { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
      } else addTarget("sticker-" + sticker.id, "选择" + canvasObjectLabel(sticker), {
        x: sticker.x * canvasRect.width - half.x * scaleX, y: sticker.y * canvasRect.height - half.y * scaleY,
        w: half.x * 2 * scaleX, h: half.y * 2 * scaleY
      });
    });
    if (activeId) {
      var next = root.querySelector('[data-canvas-object-id="' + activeId + '"]');
      if (next && document.activeElement !== next) {
        restoringKeyboardTarget = true; next.focus({ preventScroll: true }); restoringKeyboardTarget = false;
      }
    }
  }
  function positionContextActions() {
    var pop = $("context-actions"), s = selectedSticker();
    if (!state.photo || (!s && !state.selectedPhoto) || (s && state.panel && state.panel !== "sticker" && state.panel !== "text")) { pop.hidden = true; return; }
    pop.hidden = false; pop.classList.toggle("is-photo", !s); pop.classList.toggle("is-arrow", !!(s && s.arrow));
    $("sticker-actions").hidden = !s; $("photo-actions").hidden = !!s;
    document.querySelector('[data-action="rotate"]').hidden = !!(s && s.arrow);
    $("replace-photo-input").parentNode.hidden = !!state.cropMode;
    $("crop-options").hidden = !state.cropMode;
    if (s) {
      var stack = visualLayerStack(), layerIndex = stack.findIndex(function (sticker) { return sticker && sticker.id === s.id; });
      document.querySelector('[data-action="backward"]').disabled = layerIndex <= 0;
      document.querySelector('[data-action="forward"]').disabled = layerIndex < 0 || layerIndex >= stack.length - 1;
      $("sticker-more-actions").querySelector('[data-action="edit"] span').textContent = s.text !== undefined ? "编辑文字" : s.arrow ? "编辑箭头" : "编辑贴纸";
      document.querySelector('[data-action="more"]').setAttribute("aria-expanded", String(!$("sticker-more-actions").hidden));
      $("sticker-more-actions").querySelector('[data-action="mirror"]').hidden = !!s.arrow;
    }
    $("crop-action-label").textContent = state.cropMode ? "完成" : "裁剪";
    document.querySelector('[data-action="crop"]').setAttribute("aria-label", state.cropMode ? "完成裁剪" : "裁剪照片");
    var canvasRect = canvas.getBoundingClientRect(), wrapRect = $("canvas-wrap").getBoundingClientRect();
    if (!s) {
      var photoCenterX = canvasRect.left - wrapRect.left + (state.photoBox.x + state.photoBox.w / 2) * canvasRect.width;
      var photoTop = canvasRect.top - wrapRect.top + state.photoBox.y * canvasRect.height;
      var photoBottom = canvasRect.top - wrapRect.top + (state.photoBox.y + state.photoBox.h) * canvasRect.height;
      pop.style.left = clamp(photoCenterX, 80, wrapRect.width - 80) + "px";
      pop.style.top = clamp(photoTop - 53 < 5 ? photoBottom + 7 : photoTop - 53, 5, wrapRect.height - 55) + "px";
      pop.style.width = ""; pop.style.height = "";
      return;
    }
    var leftPx, rightPx, topPx, bottomPx, centerX, centerY;
    if (s.arrow) {
      var g = arrowGeometry(s, canvas.width, canvas.height), pad = Math.max(18, canvas.width * .025);
      leftPx = Math.min(g.start.x, g.control.x, g.end.x) - pad; rightPx = Math.max(g.start.x, g.control.x, g.end.x) + pad;
      topPx = Math.min(g.start.y, g.control.y, g.end.y) - pad; bottomPx = Math.max(g.start.y, g.control.y, g.end.y) + pad;
    } else {
      var half = stickerHalfSize(s, canvas.width), angle = (s.rotation || 0) * Math.PI / 180;
      var extentX = Math.abs(half.x * Math.cos(angle)) + Math.abs(half.y * Math.sin(angle));
      var extentY = Math.abs(half.x * Math.sin(angle)) + Math.abs(half.y * Math.cos(angle));
      leftPx = s.x * canvas.width - extentX; rightPx = s.x * canvas.width + extentX;
      topPx = s.y * canvas.height - extentY; bottomPx = s.y * canvas.height + extentY;
    }
    var scaleX = canvasRect.width / canvas.width, scaleY = canvasRect.height / canvas.height;
    centerX = canvasRect.left - wrapRect.left + (leftPx + rightPx) / 2 * scaleX;
    centerY = canvasRect.top - wrapRect.top + (topPx + bottomPx) / 2 * scaleY;
    var boxWidth = Math.min(wrapRect.width - 88, Math.max(96, (rightPx - leftPx) * scaleX));
    var boxHeight = Math.min(wrapRect.height - 88, Math.max(96, (bottomPx - topPx) * scaleY));
    pop.style.width = boxWidth + "px"; pop.style.height = boxHeight + "px";
    pop.style.left = clamp(centerX - boxWidth / 2, 44, Math.max(44, wrapRect.width - boxWidth - 44)) + "px";
    pop.style.top = clamp(centerY - boxHeight / 2, 44, Math.max(44, wrapRect.height - boxHeight - 44)) + "px";
  }
  function renderLayoutTiles() {
    var nodes = document.querySelectorAll(".preview-tile");
    for (var i = 0; i < nodes.length; i++) {
      var name = nodes[i].getAttribute("data-layout"), data = layoutData(name), c = nodes[i].querySelector("canvas");
      var size = sizes[state.format];
      c.width = 144; c.height = Math.round(144 * size[1] / size[0]);
      var previewScale = Math.min(91 / c.height, (nodes[i].clientWidth || 144) / c.width);
      c.style.width = Math.round(c.width * previewScale) + "px";
      c.style.height = Math.round(c.height * previewScale) + "px";
      var fullSize = document.createElement("canvas");
      fullSize.width = size[0]; fullSize.height = size[1];
      var stickers = JSON.parse(JSON.stringify(state.stickers));
      placeComposition(stickers, name, data.box);
      drawScene(fullSize.getContext("2d"), fullSize.width, fullSize.height, data.box, stickers, state.background, false);
      c.getContext("2d").drawImage(fullSize, 0, 0, c.width, c.height);
    }
  }
  function renderPatternTiles() {
    var nodes = document.querySelectorAll(".pattern-tile");
    for (var i = 0; i < nodes.length; i++) {
      var c = nodes[i].querySelector("canvas"), context = c.getContext("2d");
      context.clearRect(0, 0, c.width, c.height);
      var pattern = nodes[i].getAttribute("data-pattern");
      var shape = pattern === state.background ? state.backgroundShape : pattern === "stars" ? "star" : pattern === "hearts" ? "heart" : "circle";
      drawBackground(context, c.width, c.height, pattern, palette(), shape);
    }
  }
  function renderPresetTiles() {
    var nodes = document.querySelectorAll("#preset-row .preset-tile");
    for (var i = 0; i < nodes.length; i++) {
      var c = nodes[i].querySelector("canvas"), context = c.getContext("2d");
      context.clearRect(0, 0, c.width, c.height);
      var p = presets[Number(nodes[i].getAttribute("data-preset"))];
      drawSticker(context, { shape: p.shape, fill: p.fill, x: .5, y: .5, size: .8, dotSize: p.dotSize, dotDensity: p.dotDensity, color: p.color }, c.width, c.height, palette());
    }
  }
  function cropAspect(value) {
    if (value === "free") return state.photoBox.w * canvas.width / (state.photoBox.h * canvas.height);
    if (value === "square") return 1;
    if (value === "portrait") return .75;
    if (value === "wide") return 16 / 9;
    return state.photo ? state.photo.width / state.photo.height : .75;
  }
  function reshapePhotoBox(aspect) {
    var old = state.photoBox, centerX = old.x + old.w / 2, centerY = old.y + old.h / 2;
    var width = old.w, height = width * canvas.width / (aspect * canvas.height);
    if (height > .91) { height = .91; width = height * aspect * canvas.height / canvas.width; }
    if (width > .94) { width = .94; height = width * canvas.width / (aspect * canvas.height); }
    old.w = width; old.h = height;
    old.x = clamp(centerX - width / 2, .02, .98 - width);
    old.y = clamp(centerY - height / 2, .02, .98 - height);
  }
  function setCrop(value) {
    remember(); state.crop = value;
    if (value !== "free") reshapePhotoBox(cropAspect(value));
    syncUi(); render();
  }
  function point(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * canvas.width, y: (e.clientY - r.top) / r.height * canvas.height };
  }
  function snapCenter(position, half, screenSize) {
    if (Math.abs(position + half - .5) * screenSize > 12) return { position: position, guide: null };
    return { position: .5 - half, guide: .5 };
  }
  function hitHandle(px, py, x, y) { return Math.hypot(px - x, py - y) <= Math.max(18, canvas.width * .035); }
  function stickerMidHandles(s) {
    var half = stickerHalfSize(s, canvas.width), angle = (s.rotation || 0) * Math.PI / 180;
    return [[0,-half.y,"top"],[half.x,0,"right"],[0,half.y,"bottom"],[-half.x,0,"left"]].map(function (point) {
      return { edge: point[2], x: s.x * canvas.width + point[0] * Math.cos(angle) - point[1] * Math.sin(angle),
        y: s.y * canvas.height + point[0] * Math.sin(angle) + point[1] * Math.cos(angle) };
    });
  }
  function pointerPair() {
    var keys = Object.keys(touchPoints); return keys.length >= 2 ? [touchPoints[keys[0]], touchPoints[keys[1]]] : null;
  }
  function pairMetrics(pair) {
    return { distance: Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y),
      angle: Math.atan2(pair[1].y - pair[0].y, pair[1].x - pair[0].x) };
  }
  function scalePhotoBox(box, factor) {
    var ratio = box.w / box.h;
    var minFactor = Math.max(.22 / box.w, .20 / box.h);
    var maxFactor = Math.min(.95 / box.w, .95 / box.h);
    var actualFactor = clamp(factor, minFactor, maxFactor);
    var width = box.w * actualFactor, height = width / ratio;
    var cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    state.photoBox.w = width; state.photoBox.h = height;
    state.photoBox.x = clamp(cx - width / 2, -.1, 1.1 - width);
    state.photoBox.y = clamp(cy - height / 2, -.1, 1.1 - height);
  }
  canvas.addEventListener("pointerdown", function (e) {
    if (!state.photo) return;
    $("sticker-more-actions").hidden = true;
    document.querySelector('[data-action="more"]').setAttribute("aria-expanded", "false");
    snapGuides = { x: null, y: null };
    var p = point(e), w = canvas.width, h = canvas.height;
    touchPoints[e.pointerId] = p;
    canvas.setPointerCapture(e.pointerId);
    var pair = pointerPair();
    if (pair && !pinch) {
      if (selectedSticker() && selectedSticker().arrow) { drag = null; return; }
      var metrics = pairMetrics(pair);
      if (selectedSticker() || state.selectedPhoto) {
        remember();
        pinch = { distance: Math.max(1, metrics.distance), angle: metrics.angle,
          sticker: selectedSticker() ? JSON.parse(JSON.stringify(selectedSticker())) : null,
          box: JSON.parse(JSON.stringify(state.photoBox)), zoom: state.cropZoom };
      }
      drag = null; return;
    }
    var active = selectedSticker(), box = state.photoBox, r = photoRect(w, h, box), target = null;
    if (active && active.arrow && !state.cropMode) {
      var activeGeometry = arrowGeometry(active, w, h);
      if (hitHandle(p.x, p.y, activeGeometry.control.x, activeGeometry.control.y)) target = { type: "arrow-curve", id: active.id };
      else if (hitHandle(p.x, p.y, activeGeometry.start.x, activeGeometry.start.y)) target = { type: "arrow-start", id: active.id };
      else if (hitHandle(p.x, p.y, activeGeometry.end.x, activeGeometry.end.y)) target = { type: "arrow-end", id: active.id };
    }
    if (!target && active && !active.arrow && !state.cropMode) {
      stickerMidHandles(active).some(function (handle) {
        if (hitHandle(p.x, p.y, handle.x, handle.y)) { target = { type: "sticker-edge-size", edge: handle.edge, id: active.id }; return true; }
        return false;
      });
    }
    if (!target && state.selectedPhoto && !state.cropMode) {
      [[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]].some(function (corner) {
        if (hitHandle(p.x, p.y, corner[0], corner[1])) { target = { type: "photo-size" }; return true; }
        return false;
      });
    }
    if (!target && !state.cropMode) {
      var visibleStickers = state.stickers.filter(function (s) { return !s.hidden; });
      var hitOrder = visibleStickers.filter(function (s) { return s.layer === "behind"; }).concat(visibleStickers.filter(function (s) { return s.layer !== "behind"; }));
      for (var i = hitOrder.length - 1; i >= 0; i--) {
        var s = hitOrder[i], angle = -(s.rotation || 0) * Math.PI / 180;
        if (s.arrow) {
          if (arrowDistance(s, p, w, h) <= Math.max(12, w * .018)) { target = { type: "arrow-move", id: s.id }; break; }
          continue;
        }
        var dx = p.x - s.x * w, dy = p.y - s.y * h;
        var localX = dx * Math.cos(angle) - dy * Math.sin(angle), localY = dx * Math.sin(angle) + dy * Math.cos(angle);
        var bounds = stickerHalfSize(s, w);
        if (Math.abs(localX) < bounds.x && Math.abs(localY) < bounds.y) { target = { type: "sticker-move", id: s.id }; break; }
      }
    }
    if (!target && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) target = { type: state.cropMode ? "crop-pan" : "photo-move" };
    if (!target) { state.selectedId = null; state.selectedPhoto = false; syncStickerControls(); render(); return; }
    state.selectedId = target.id || null; state.selectedPhoto = target.type.indexOf("photo") === 0 || target.type === "crop-pan";
    syncStickerControls();
    drag = { type: target.type, edge: target.edge, id: target.id, startX: p.x, startY: p.y,
      box: JSON.parse(JSON.stringify(box)), sticker: selectedSticker() ? JSON.parse(JSON.stringify(selectedSticker())) : null,
      arrow: selectedSticker() && selectedSticker().arrow ? JSON.parse(JSON.stringify(selectedSticker().arrow)) : null,
      focusX: state.focusX, focusY: state.focusY, remembered: false };
    render();
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!touchPoints[e.pointerId]) return;
    var p = point(e); touchPoints[e.pointerId] = p;
    var pair = pointerPair();
    if (pinch && pair) {
      snapGuides = { x: null, y: null };
      var metrics = pairMetrics(pair), factor = clamp(metrics.distance / pinch.distance, .25, 4);
      if (pinch.sticker) {
        var pinchedSticker = selectedSticker(); if (!pinchedSticker) return;
        pinchedSticker.userCustomized = true;
        if (pinchedSticker.text !== undefined) pinchedSticker.baseSize = pinch.sticker.baseSize || pinch.sticker.size;
        pinchedSticker.size = clamp(pinch.sticker.size * factor, .07, .78);
        pinchedSticker.rotation = (pinch.sticker.rotation + (metrics.angle - pinch.angle) * 180 / Math.PI + 360) % 360;
      } else if (state.cropMode) state.cropZoom = clamp(pinch.zoom * factor, 1, 4);
      else scalePhotoBox(pinch.box, factor);
      render(); return;
    }
    if (!drag) return;
    snapGuides = { x: null, y: null };
    var dx = (p.x - drag.startX) / canvas.width, dy = (p.y - drag.startY) / canvas.height;
    if (!drag.remembered && Math.hypot(p.x - drag.startX, p.y - drag.startY) > 3) { remember(); drag.remembered = true; }
    if (!drag.remembered) return;
    if (drag.type === "sticker-move") {
      var s = selectedSticker(); if (!s) return;
      s.userPositioned = true;
      s.x = clamp(drag.sticker.x + dx, 0, 1); s.y = clamp(drag.sticker.y + dy, 0, 1);
      var rect = canvas.getBoundingClientRect();
      var stickerX = snapCenter(s.x, 0, rect.width), stickerY = snapCenter(s.y, 0, rect.height);
      s.x = stickerX.position; s.y = stickerY.position; snapGuides = { x: stickerX.guide, y: stickerY.guide };
    } else if (drag.type === "arrow-curve") {
      var curveSticker = selectedSticker(); if (!curveSticker || !curveSticker.arrow) return;
      var startX = drag.arrow.start.x * canvas.width, startY = drag.arrow.start.y * canvas.height;
      var endX = drag.arrow.end.x * canvas.width, endY = drag.arrow.end.y * canvas.height;
      var lineX = endX - startX, lineY = endY - startY, length = Math.max(1, Math.hypot(lineX, lineY));
      var midX = (startX + endX) / 2, midY = (startY + endY) / 2;
      curveSticker.arrow.curve = clamp(((p.x - midX) * (-lineY / length) + (p.y - midY) * (lineX / length)) / length, -.45, .45);
      curveSticker.userPositioned = true;
    } else if (drag.type === "arrow-start" || drag.type === "arrow-end") {
      var endpointSticker = selectedSticker(); if (!endpointSticker || !endpointSticker.arrow) return;
      var endpointName = drag.type === "arrow-start" ? "start" : "end";
      endpointSticker.arrow[endpointName] = { x: clamp(p.x / canvas.width, .015, .985), y: clamp(p.y / canvas.height, .02, .98) };
      endpointSticker.userPositioned = true;
      endpointSticker.x = (endpointSticker.arrow.start.x + endpointSticker.arrow.end.x) / 2;
      endpointSticker.y = (endpointSticker.arrow.start.y + endpointSticker.arrow.end.y) / 2;
    } else if (drag.type === "arrow-move") {
      var arrowSticker = selectedSticker(); if (!arrowSticker || !arrowSticker.arrow) return;
      arrowSticker.arrow.start.x = clamp(drag.arrow.start.x + dx, .015, .985);
      arrowSticker.arrow.start.y = clamp(drag.arrow.start.y + dy, .02, .98);
      arrowSticker.arrow.end.x = clamp(drag.arrow.end.x + dx, .015, .985);
      arrowSticker.arrow.end.y = clamp(drag.arrow.end.y + dy, .02, .98);
      arrowSticker.x = (arrowSticker.arrow.start.x + arrowSticker.arrow.end.x) / 2;
      arrowSticker.y = (arrowSticker.arrow.start.y + arrowSticker.arrow.end.y) / 2;
      arrowSticker.userPositioned = true;
    } else if (drag.type === "sticker-edge-size") {
      var chosen = selectedSticker(); if (!chosen) return;
      if (chosen.text !== undefined) chosen.baseSize = drag.sticker.baseSize || drag.sticker.size;
      var centerX = drag.sticker.x * canvas.width, centerY = drag.sticker.y * canvas.height;
      var angle = (drag.sticker.rotation || 0) * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
      var half = stickerHalfSize(drag.sticker, canvas.width), horizontal = drag.edge === "left" || drag.edge === "right";
      var axisX = horizontal ? cos : -sin, axisY = horizontal ? sin : cos;
      var projection = (p.x - centerX) * axisX + (p.y - centerY) * axisY;
      var direction = drag.edge === "right" || drag.edge === "bottom" ? 1 : -1;
      var oldHalf = horizontal ? half.x : half.y;
      var nextHalf = Math.max(oldHalf * .1, (oldHalf + direction * projection) / 2);
      var ratio = clamp(nextHalf / Math.max(1, oldHalf), .1, 5);
      var scaleKey = horizontal ? "scaleX" : "scaleY";
      chosen[scaleKey] = clamp((Number(drag.sticker[scaleKey]) || 1) * ratio, .08, 6);
      chosen.x = drag.sticker.x + direction * (nextHalf - oldHalf) * axisX / canvas.width;
      chosen.y = drag.sticker.y + direction * (nextHalf - oldHalf) * axisY / canvas.height;
      chosen.userCustomized = true;
    } else if (drag.type === "photo-move") {
      state.photoBox.x = clamp(drag.box.x + dx, -.12, 1.12 - drag.box.w);
      state.photoBox.y = clamp(drag.box.y + dy, -.12, 1.12 - drag.box.h);
      var canvasRect = canvas.getBoundingClientRect();
      var photoX = snapCenter(state.photoBox.x, state.photoBox.w / 2, canvasRect.width);
      var photoY = snapCenter(state.photoBox.y, state.photoBox.h / 2, canvasRect.height);
      state.photoBox.x = photoX.position; state.photoBox.y = photoY.position;
      snapGuides = { x: photoX.guide, y: photoY.guide };
    } else if (drag.type === "photo-size") {
      var boxCenterX = (drag.box.x + drag.box.w / 2) * canvas.width, boxCenterY = (drag.box.y + drag.box.h / 2) * canvas.height;
      var baseDistance = Math.hypot(drag.startX - boxCenterX, drag.startY - boxCenterY);
      scalePhotoBox(drag.box, Math.hypot(p.x - boxCenterX, p.y - boxCenterY) / Math.max(1, baseDistance));
    } else if (drag.type === "crop-pan") {
      state.focusX = clamp(drag.focusX - dx * 2, 0, 1); state.focusY = clamp(drag.focusY - dy * 2, 0, 1);
    }
    render();
  });
  function endDrag(e) {
    delete touchPoints[e.pointerId]; if (Object.keys(touchPoints).length < 2) pinch = null;
    var openSticker = e.type === "pointerup" && !Object.keys(touchPoints).length && !!selectedSticker();
    var openPhoto = e.type === "pointerup" && !Object.keys(touchPoints).length && state.selectedPhoto;
    var textTap = openSticker && selectedSticker().text !== undefined && drag && Math.hypot(point(e).x - drag.startX, point(e).y - drag.startY) < 10;
    drag = null; snapGuides = { x: null, y: null }; renderLayoutTiles();
    if (openSticker) {
      var chosen = selectedSticker(), desiredPanel = chosen.text !== undefined ? "text" : "sticker";
      if (state.panel !== desiredPanel) setPanel(desiredPanel);
      if (chosen.arrow) { selectMaterialTab("arrow"); if (state.advanced) setAdvanced(false); }
      else if (chosen.assetId) { selectMaterialTab("scrapbook"); if (state.advanced) setAdvanced(false); }
      else if (chosen.basicMaterial) {
        selectMaterialTab("basic");
        if (!state.advanced) setAdvanced(true);
      } else if (state.advanced) setAdvanced(false);
      if (textTap) {
        $("text-content").focus({ preventScroll: true });
        $("text-content").scrollIntoView({ block: "nearest" });
      }
    }
    else if (openPhoto) render();
  }
  canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);

  async function mediaPath(data) {
    var tool = window.xhs && window.xhs.miniTool;
    if (tool && typeof tool.writeTempFile === "function") {
      var result = await tool.writeTempFile({ data: data });
      if (result && result.filePath) return result.filePath;
    }
    return data;
  }
  async function save() {
    if (!state.photo || isSaving) return;
    isSaving = true;
    var revisionAtStart = editRevision;
    var saveButton = $("save-button"); saveButton.disabled = true; saveButton.setAttribute("aria-busy", "true");
    saveButton.setAttribute("aria-label", "正在保存图片"); saveButton.classList.add("is-saving");
    try {
      drawScene(ctx, canvas.width, canvas.height, state.photoBox, state.stickers, state.background, false);
      var data = canvas.toDataURL("image/png"); render();
      var tool = window.xhs && window.xhs.miniTool;
      if (tool && typeof tool.saveImageToPhotosAlbum === "function") {
        await tool.saveImageToPhotosAlbum({ filePath: await mediaPath(data) }); toast("已保存到相册");
      } else {
        var link = document.createElement("a"); link.href = data; link.download = "松饼.png";
        document.body.appendChild(link); link.click(); document.body.removeChild(link); toast("图片已导出");
      }
      hasUnsavedWork = editRevision !== revisionAtStart;
    } catch (e) {
      render(); toast(e && e.name === "SecurityError" ? "图片导出失败，请换一张试试" : "保存失败，请检查相册权限后重试");
    } finally {
      isSaving = false; saveButton.disabled = false; saveButton.removeAttribute("aria-busy");
      saveButton.setAttribute("aria-label", "保存图片"); saveButton.classList.remove("is-saving");
    }
  }

  function bindButtons(attribute, callback) {
    var nodes = document.querySelectorAll("[data-" + attribute + "]");
    for (var i = 0; i < nodes.length; i++) nodes[i].addEventListener("click", function () { callback(this.getAttribute("data-" + attribute)); });
  }
  bindButtons("tool", function (tool) { setPanel(state.panel === tool ? null : tool); });
  bindButtons("layout", function (layout) { applyLayout(layout, true); });
  bindButtons("layer", function (layer) {
    var s = selectedSticker(); if (!s || s.layer === layer) return;
    remember(); s.layer = layer; s.userCustomized = true; syncStickerControls(); render(); toast(layer === "behind" ? "已放到照片后面" : layer === "front" ? "已放到照片前面" : "已放到照片周围");
  });
  bindButtons("text-align", function (align) {
    var s = selectedSticker();
    if (s && s.text !== undefined && s.align !== align) { remember(); s.align = align; s.userCustomized = true; render(); }
    selectGroup("text-align", align);
  });
  function createTextBlock(content, draft) {
    var position = { x: .5, y: .72, size: .58 };
    var textSticker = { id: state.nextId++, name: "文字块", text: content, draft: !!draft, align: "left",
      textSize: state.textSize, x: position.x, y: position.y, size: position.size, baseSize: position.size,
      layer: "around", textColor: palette().dark, rotation: 0, flipped: false, generated: false };
    if (!draft) remember();
    state.stickers.push(textSticker); state.selectedId = textSticker.id; state.selectedPhoto = false; state.textDraft = content;
  }
  function createArrow() {
    remember();
    var start = { x: .17, y: .87 }, end = { x: .45, y: .87 };
    var arrow = { id: state.nextId++, name: "手绘箭头", arrow: { start: start, end: end, curve: .08 },
      x: (start.x + end.x) / 2, y: (start.y + end.y) / 2, size: .18, layer: "around", customColor: palette().dark,
      lineWidth: 5, rotation: 0, flipped: false, generated: false };
    state.stickers.push(arrow); state.selectedId = arrow.id; state.selectedPhoto = false;
    setPanel("sticker"); syncStickerControls(); render(); toast("手绘箭头已添加，拖动两端调整指向");
  }
  $("text-content").addEventListener("focus", function () { textInputRemembered = false; document.documentElement.classList.add("text-keyboard-open"); });
  $("text-content").addEventListener("blur", function () { document.documentElement.classList.remove("text-keyboard-open"); });
  $("text-content").addEventListener("input", function () {
    var content = $("text-content").value, s = selectedSticker();
    if (s && s.text !== undefined) {
      if (!textInputRemembered) { remember(); textInputRemembered = true; }
      else { editRevision++; hasUnsavedWork = true; }
      s.text = content; s.draft = !content.trim(); s.userCustomized = !!content.trim();
    }
    state.textDraft = content;
    render();
  });
  $("text-content").addEventListener("change", function () { textInputRemembered = false; });
  bindButtons("pattern", function (pattern) {
    remember(); state.background = pattern;
    state.backgroundShape = pattern === "stars" ? "star" : pattern === "hearts" ? "heart" : "circle";
    syncUi(); render();
  });
  bindButtons("background-shape", function (shape) {
    remember(); state.backgroundShape = shape;
    if (state.background === "solid" || state.background === "stripes") state.background = "dots";
    syncUi(); render();
  });
  $("background-advanced-open").addEventListener("click", function () { setAdvanced(true); });
  $("sticker-advanced-open").addEventListener("click", function () { setAdvanced(true); });
  $("sheet-back").addEventListener("click", function () { setAdvanced(false); });
  $("rechoose-scheme").addEventListener("click", function () { showSchemeScreen(true); });
  $("scheme-next").addEventListener("click", function () {
    if (schemeReturn) { state.history.push(schemeReturn); if (state.history.length > 30) state.history.shift(); editRevision++; hasUnsavedWork = true; }
    schemeReturn = null; showEditor();
  });
  $("scheme-back").addEventListener("click", function () {
    if (schemeReturn) {
      Object.keys(schemeReturn).forEach(function (key) { state[key] = schemeReturn[key]; });
      state.schemes = makeSchemes(state.hue); schemeReturn = null;
    }
    showEditor();
  });
  bindButtons("format", function (value) {
    if (value === state.format) return;
    remember();
    var oldFormat = state.format, reflow = isDefaultLayout(state.format);
    state.format = value; sizeCanvas();
    if (reflow) reflowDefaultLayout(value);
    else fitCompositionToFormat(oldFormat, value);
    syncUi(); render();
    if (!reflow) toast("已按比例适配画幅，可继续微调");
  });
  bindButtons("crop", setCrop);
  $("sticker-shape").addEventListener("change", function () { var s = selectedSticker(); if (!s) return; remember(); s.shape = this.value; s.userCustomized = true; syncStickerControls(); render(); });
  $("sticker-fill").addEventListener("change", function () { var s = selectedSticker(); if (!s) return; remember(); s.fill = this.value; s.userCustomized = true; syncStickerControls(); render(); });
  bindButtons("sticker-color", function (color) {
    var s = selectedSticker(); if (!s) return;
    remember(); s.color = color; s.customColor = null;
    s.userCustomized = true; syncStickerControls(); updateColorInputs(); render();
  });
  function bindRange(id, field, divisor) {
    var input = $(id), changing = false;
    input.addEventListener("pointerdown", function () { if (selectedSticker()) { remember(); changing = true; } });
    input.addEventListener("input", function () {
      var s = selectedSticker(); if (!s) return;
      if (!changing) { remember(); changing = true; }
      editRevision++; hasUnsavedWork = true;
      s[field] = Number(input.value) / divisor; s.userCustomized = true; $(id + "-value").textContent = input.value; render();
    });
    input.addEventListener("change", function () { changing = false; });
  }
  bindRange("dot-size", "dotSize", 100); bindRange("dot-density", "dotDensity", 1);
  function bindBackgroundRange(id, field) {
    var input = $(id), changing = false;
    input.addEventListener("pointerdown", function () { remember(); changing = true; });
    input.addEventListener("input", function () {
      if (!changing) { remember(); changing = true; }
      editRevision++; hasUnsavedWork = true;
      state[field] = Number(input.value);
      $(id + "-value").textContent = input.value;
      render(); renderPatternTiles(); renderLayoutTiles();
    });
    input.addEventListener("change", function () { changing = false; });
  }
  bindBackgroundRange("background-size", "backgroundSize");
  bindBackgroundRange("background-density", "backgroundDensity");
  function bindColor(id, apply) {
    var input = $(id), changing = false;
    input.addEventListener("pointerdown", function () { remember(); changing = true; });
    input.addEventListener("input", function () { if (!changing) { remember(); changing = true; } editRevision++; hasUnsavedWork = true; apply(input.value); render(); renderLayoutTiles(); renderPatternTiles(); renderPresetTiles(); });
    input.addEventListener("change", function () { changing = false; });
  }
  bindColor("background-color", function (value) { state.backgroundColor = value; });
  bindColor("pattern-color", function (value) { state.patternColor = value; });
  $("close-sheet").addEventListener("click", function () { setPanel(null); });
  $("undo-button").addEventListener("click", undo);
  $("save-button").addEventListener("click", save);
  $("recognition-cancel").addEventListener("click", function () { $("recognition-consent").close(); state.initialRecognition = false; });
  $("recognition-confirm").addEventListener("click", function () { $("recognition-consent").close(); recognizePhoto(); });
  $("continue-editing").addEventListener("click", function () { pendingPhotoFile = null; $("replace-confirm").close(); });
  $("discard-work").addEventListener("click", function () {
    var file = pendingPhotoFile; pendingPhotoFile = null; $("replace-confirm").close();
    if (file) loadPhoto(file, true);
  });
  $("replace-confirm").addEventListener("cancel", function () { pendingPhotoFile = null; });
  ["photo-input", "replace-photo-input"].forEach(function (id) {
    $(id).addEventListener("change", function () { if (this.files && this.files[0]) loadPhoto(this.files[0]); this.value = ""; });
  });
  function deleteSelectedSticker() {
    if (!selectedSticker()) return; remember();
    state.stickers = state.stickers.filter(function (s) { return s.id !== state.selectedId; });
    state.selectedId = null; syncStickerControls(); render(); toast("贴纸已删除");
  }
  function resetPhoto() {
    remember(); state.photoBox = JSON.parse(JSON.stringify(layoutData(state.layout).box));
    state.focusX = .5; state.focusY = .5; state.cropZoom = 1; state.crop = "free"; state.cropMode = false;
    syncUi(); render();
  }
  function toggleCrop() {
    state.cropMode = !state.cropMode; state.selectedPhoto = true; state.selectedId = null;
    syncUi(); render();
  }
  var rotateControl = document.querySelector('[data-action="rotate"]');
  rotateControl.addEventListener("pointerdown", function (e) {
    var s = selectedSticker(); if (!s || s.arrow) return;
    e.preventDefault(); e.stopPropagation(); this.setPointerCapture(e.pointerId);
    remember();
    var p = point(e), centerX = s.x * canvas.width, centerY = s.y * canvas.height;
    rotationGesture = { pointerId: e.pointerId, id: s.id, centerX: centerX, centerY: centerY,
      angle: Math.atan2(p.y - centerY, p.x - centerX), distance: Math.max(1, Math.hypot(p.x - centerX, p.y - centerY)),
      sticker: JSON.parse(JSON.stringify(s)), moved: false };
  });
  rotateControl.addEventListener("pointermove", function (e) {
    if (!rotationGesture || rotationGesture.pointerId !== e.pointerId) return;
    var s = selectedSticker(); if (!s || s.id !== rotationGesture.id) return;
    var p = point(e), dx = p.x - rotationGesture.centerX, dy = p.y - rotationGesture.centerY;
    var angle = Math.atan2(dy, dx), delta = (angle - rotationGesture.angle + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    var distance = Math.max(1, Math.hypot(dx, dy)), factor = distance / rotationGesture.distance;
    if (Math.abs(delta) > .025 || Math.abs(factor - 1) > .025) rotationGesture.moved = true;
    if (!rotationGesture.moved) return;
    s.rotation = rotationGesture.sticker.rotation + delta * 180 / Math.PI;
    s.size = clamp(rotationGesture.sticker.size * factor, .07, .78);
    if (s.text !== undefined) s.baseSize = rotationGesture.sticker.baseSize || rotationGesture.sticker.size;
    s.userCustomized = true; render();
  });
  function finishRotationGesture(e) {
    if (!rotationGesture || rotationGesture.pointerId !== e.pointerId) return;
    suppressRotateClick = rotationGesture.moved; rotationGesture = null; render();
  }
  rotateControl.addEventListener("pointerup", finishRotationGesture);
  rotateControl.addEventListener("pointercancel", finishRotationGesture);
  bindButtons("action", function (action) {
    var s = selectedSticker();
    if (action === "more") {
      var menu = $("sticker-more-actions"), open = menu.hidden;
      menu.hidden = !open; document.querySelector('[data-action="more"]').setAttribute("aria-expanded", String(open)); return;
    }
    if (action === "edit") {
      if (!s) return;
      $("sticker-more-actions").hidden = true; document.querySelector('[data-action="more"]').setAttribute("aria-expanded", "false");
      if (s.text !== undefined) { setPanel("text"); $("text-content").focus({ preventScroll: true }); $("text-content").scrollIntoView({ block: "nearest" }); }
      else {
        setPanel("sticker");
        if (s.arrow) selectMaterialTab("arrow");
        else if (s.assetId) selectMaterialTab("scrapbook");
        else if (s.basicMaterial) { selectMaterialTab("basic"); setAdvanced(true); }
        render();
      }
      return;
    }
    $("sticker-more-actions").hidden = true; document.querySelector('[data-action="more"]').setAttribute("aria-expanded", "false");
    if (action === "delete") { deleteSelectedSticker(); return; }
    if (action === "crop") { toggleCrop(); return; }
    if (action === "reset-photo") { resetPhoto(); return; }
    if (!s) return;
    if (action === "backward" || action === "forward") {
      remember();
      if (!moveStickerLayer(s, action === "forward" ? 1 : -1)) return;
      render(); toast(action === "forward" ? "已前移一层" : "已后移一层"); return;
    }
    remember();
    if (action === "duplicate") {
      var copy = JSON.parse(JSON.stringify(s)); copy.id = state.nextId++; copy.generated = false; copy.userPositioned = true;
      copy.x = clamp(copy.x + .07, 0, 1); copy.y = clamp(copy.y + .06, 0, 1);
      if (copy.arrow) {
        copy.arrow.start.x = clamp(copy.arrow.start.x + .07, .015, .985); copy.arrow.start.y = clamp(copy.arrow.start.y + .06, .02, .98);
        copy.arrow.end.x = clamp(copy.arrow.end.x + .07, .015, .985); copy.arrow.end.y = clamp(copy.arrow.end.y + .06, .02, .98);
      }
      state.stickers.push(copy); state.selectedId = copy.id; toast("已复制一张贴纸");
    } else if (action === "rotate") {
      if (suppressRotateClick) { suppressRotateClick = false; return; }
      s.rotation = ((s.rotation || 0) + 15) % 360; s.userCustomized = true;
    }
    else if (action === "mirror") { s.flipped = !s.flipped; s.userCustomized = true; }
    syncStickerControls(); render();
  });
  window.addEventListener("resize", positionContextActions);
  if (window.visualViewport) {
    syncViewportHeight();
    window.visualViewport.addEventListener("resize", function () { syncViewportHeight(); positionContextActions(); });
    window.visualViewport.addEventListener("scroll", positionContextActions);
  }
  window.addEventListener("orientationchange", syncViewportHeight);

  presets.forEach(function (preset, i) {
    var button = document.createElement("button"); button.type = "button"; button.className = "preset-tile";
    button.setAttribute("data-preset", String(i)); button.setAttribute("aria-label", "添加" + preset.name);
    var tile = document.createElement("canvas"); tile.width = 52; tile.height = 52;
    var label = document.createElement("span"); label.textContent = preset.name;
    button.appendChild(tile); button.appendChild(label); button.addEventListener("click", function () { addSticker(i); });
    $("preset-row").appendChild(button);
  });
  function renderMaterialTiles(filter) {
    var row = $("material-row"); row.innerHTML = ""; row.scrollLeft = 0;
    var shown = materialAssets.filter(function (asset) { return filter === "全部" || asset.group === filter || asset.theme === filter; });
    $("material-count").textContent = shown.length + " / " + materialAssets.length;
    document.querySelectorAll("[data-material-filter]").forEach(function (button) {
      var active = button.getAttribute("data-material-filter") === filter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    shown.forEach(function (asset) {
      var button = document.createElement("button"); button.type = "button"; button.className = "preset-tile material-tile";
      button.setAttribute("aria-label", "添加" + asset.name);
      button.title = [asset.tags.topic, asset.tags.style, asset.tags.color, asset.tags.type, asset.tags.use].map(function (tags) { return tags.join("、"); }).join(" / ");
      var img;
      if (asset.crop) {
        img = document.createElement("canvas"); img.width = 90; img.height = 72;
        var source = materialImages[asset.id];
        var drawThumb = function () {
          if (!source.complete || !source.naturalWidth) return;
          var crop = asset.crop, scale = Math.min(img.width / crop[2], img.height / crop[3]);
          var w = crop[2] * scale, h = crop[3] * scale;
          img.getContext("2d").drawImage(source, crop[0], crop[1], crop[2], crop[3], (img.width - w) / 2, (img.height - h) / 2, w, h);
        };
        if (source.complete) drawThumb(); else source.addEventListener("load", drawThumb, { once: true });
      } else {
        img = document.createElement("img"); img.src = asset.file; img.alt = "";
      }
      var label = document.createElement("span"); label.textContent = asset.name;
      button.appendChild(img); button.appendChild(label);
      button.addEventListener("click", function () { addMaterialAsset(asset); });
      row.appendChild(button);
    });
  }
  document.querySelectorAll("[data-material-filter]").forEach(function (button) {
    button.addEventListener("click", function () { renderMaterialTiles(button.getAttribute("data-material-filter")); });
  });
  function selectMaterialTab(tab) {
    ["scrapbook", "basic", "arrow"].forEach(function (name) {
      var active = tab === name, id = name === "scrapbook" ? "scrapbook-material" : name === "basic" ? "basic-material" : "arrow-material";
      var button = $(id + "-tab"), panel = $(id + "-panel");
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
      panel.hidden = !active;
    });
  }
  var arrowWidthInput = $("arrow-line-width"), arrowWidthChanging = false;
  arrowWidthInput.addEventListener("pointerdown", function () {
    if (selectedSticker() && selectedSticker().arrow) { remember(); arrowWidthChanging = true; }
  });
  arrowWidthInput.addEventListener("input", function () {
    var arrow = selectedSticker(); if (!arrow || !arrow.arrow) return;
    if (!arrowWidthChanging) { remember(); arrowWidthChanging = true; }
    arrow.lineWidth = Number(this.value); arrow.userCustomized = true;
    $("arrow-line-width-value").textContent = this.value;
    editRevision++; hasUnsavedWork = true; render();
  });
  arrowWidthInput.addEventListener("change", function () { arrowWidthChanging = false; });
  $("basic-material-tab").addEventListener("click", function () { selectMaterialTab("basic"); });
  $("scrapbook-material-tab").addEventListener("click", function () { selectMaterialTab("scrapbook"); });
  $("arrow-material-tab").addEventListener("click", function () {
    selectMaterialTab("arrow");
    var arrow = selectedSticker() && selectedSticker().arrow ? selectedSticker() : state.stickers.slice().reverse().find(function (sticker) { return !!sticker.arrow; });
    if (!arrow) createArrow();
    else {
      state.selectedId = arrow.id; state.selectedPhoto = false;
      var revealTemplateArrow = arrow.generated && arrow.compositionRole === "arrow" && !arrow.userPositioned && !arrow.userCustomized;
      if (revealTemplateArrow || arrow.layer !== "front") remember();
      if (revealTemplateArrow) {
        arrow.arrow = { start: { x: .17, y: .87 }, end: { x: .45, y: .87 }, curve: .08 };
        arrow.x = .31; arrow.y = .87; arrow.lineWidth = 5; arrow.userPositioned = true;
      }
      arrow.layer = "front";
      if (state.panel !== "sticker") setPanel("sticker");
      selectMaterialTab("arrow"); syncStickerControls(); render();
    }
  });
  renderMaterialTiles("全部");
  syncUi(); render();
  if (document.fonts && document.fonts.load) {
    document.fonts.load("500 16px '方正字迹-漫趣手写体'").then(function () { render(); });
  }
})();
