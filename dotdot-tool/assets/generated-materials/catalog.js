// Text-only generation pilot inspired by salt-journal-materials. Each crop is a separate draggable piece.
(function () {
  var catalog = window.SCRAPBOOK_CATALOG || (window.SCRAPBOOK_CATALOG = []);
  function piece(id, name, theme, group, size, sheet, crop, colors, type, use) {
    return {
      id: "generated-" + id, name: name, theme: theme, group: group, size: size,
      source: "AI 生成验证样张 · 2026-12-08", file: "./assets/generated-materials/" + sheet + ".png", crop: crop,
      tags: { topic: [theme], style: ["盐系手帐", "拙趣"], color: colors, type: [type], use: ["透明素材", "生成验证", use] }
    };
  }
  catalog.push(
    piece("snow-dotted-paper", "雪点白纸", "雪天散步", "纸张", .30, "snow-walk-sheet", [75, 61, 672, 434], ["纸白", "雾蓝"], "纸片", "适合留白区"),
    piece("snow-lined-paper", "暖白横线纸", "雪天散步", "纸张", .30, "snow-walk-sheet", [802, 75, 676, 418], ["奶油白", "暖棕"], "纸片", "适合留白区"),
    piece("snow-blue-note", "雾蓝小便签", "雪天散步", "纸张", .19, "snow-walk-sheet", [69, 539, 324, 200], ["雾蓝"], "便签", "适合留白区"),
    piece("snow-blue-tape", "雪点蓝胶带", "雪天散步", "胶带", .23, "snow-walk-sheet", [459, 593, 376, 114], ["雾蓝"], "胶带", "适合贴照片边缘"),
    piece("snow-oat-tape", "燕麦格纹胶带", "雪天散步", "胶带", .27, "snow-walk-sheet", [890, 571, 595, 139], ["燕麦色"], "胶带", "适合贴照片边缘"),
    piece("snow-branch", "积雪小枝", "雪天散步", "线稿", .22, "snow-walk-sheet", [65, 767, 394, 205], ["纸白", "暖棕", "雾蓝"], "涂鸦", "适合留白区"),
    piece("snow-star", "奶油小星", "雪天散步", "线稿", .11, "snow-walk-sheet", [556, 818, 97, 104], ["奶油白", "暖棕"], "涂鸦", "适合留白区"),
    piece("snow-wind", "浅蓝风线", "雪天散步", "线稿", .18, "snow-walk-sheet", [742, 828, 222, 90], ["雾蓝"], "涂鸦", "适合留白区"),
    piece("snow-mitten", "雪花手套", "雪天散步", "线稿", .15, "snow-walk-sheet", [1068, 779, 170, 188], ["纸白", "暖棕"], "涂鸦", "适合留白区"),
    piece("snow-clip", "浅棕回形针", "雪天散步", "夹子", .10, "snow-walk-sheet", [1356, 802, 92, 143], ["暖棕"], "夹子", "适合贴照片边缘"),

    piece("sea-wave-paper", "海浪白纸", "海边傍晚", "纸张", .31, "seaside-evening-sheet", [85, 55, 860, 418], ["纸白", "雾蓝"], "纸片", "适合留白区"),
    piece("sea-dotted-paper", "杏点暖纸", "海边傍晚", "纸张", .24, "seaside-evening-sheet", [994, 57, 438, 416], ["奶油白", "浅杏"], "纸片", "适合留白区"),
    piece("sea-blue-note", "海雾圆便签", "海边傍晚", "纸张", .24, "seaside-evening-sheet", [90, 506, 510, 286], ["雾蓝"], "便签", "适合留白区"),
    piece("sea-oat-tape", "沙色纸胶带", "海边傍晚", "胶带", .29, "seaside-evening-sheet", [642, 523, 768, 126], ["燕麦色"], "胶带", "适合贴照片边缘"),
    piece("sea-coral-tape", "浅珊瑚胶带", "海边傍晚", "胶带", .24, "seaside-evening-sheet", [691, 675, 489, 104], ["浅珊瑚"], "胶带", "适合贴照片边缘"),
    piece("sea-shell", "手绘小贝壳", "海边傍晚", "线稿", .14, "seaside-evening-sheet", [108, 821, 201, 161], ["纸白", "暖棕"], "涂鸦", "适合留白区"),
    piece("sea-star", "珊瑚小星", "海边傍晚", "线稿", .11, "seaside-evening-sheet", [405, 841, 129, 123], ["浅珊瑚"], "涂鸦", "适合留白区"),
    piece("sea-horizon", "日落弯线", "海边傍晚", "线稿", .23, "seaside-evening-sheet", [609, 856, 532, 81], ["奶油白", "暖棕"], "涂鸦", "适合留白区"),
    piece("sea-pebble", "蓝粉小石", "海边傍晚", "线稿", .13, "seaside-evening-sheet", [1221, 825, 223, 149], ["雾蓝", "浅珊瑚"], "涂鸦", "适合留白区")
  );
})();
