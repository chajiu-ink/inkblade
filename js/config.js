/* ==========================================================================
   INKBLADE · 断墨一闪 — Global Config, Themes & Roguelite Blessings
   ========================================================================== */
(function (global) {
  const INK = (global.INK = global.INK || {});

  INK.CN_NUMS = ["零", "壹", "贰", "叁", "肆", "伍", "陆", "柒", "捌", "玖", "拾"];

  INK.toChineseNum = function (n) {
    if (n <= 10) return INK.CN_NUMS[n] || String(n);
    if (n < 20) return "拾" + (n % 10 === 0 ? "" : INK.CN_NUMS[n % 10]);
    if (n < 100) {
      const tens = Math.floor(n / 10);
      const ones = n % 10;
      return INK.CN_NUMS[tens] + "拾" + (ones ? INK.CN_NUMS[ones] : "");
    }
    return String(n);
  };

  INK.THEMES = {
    xuan: {
      id: "xuan",
      label: "宣纸朱砂",
      paperBg: "#f1e8d6",
      paperWarm: "#e6d8be",
      paperFiber: "rgba(92, 74, 52, 0.045)",
      mountainFar: "rgba(44, 42, 40, 0.075)",
      mountainMid: "rgba(32, 30, 29, 0.13)",
      mountainNear: "rgba(24, 22, 20, 0.19)",
      sunColor: "rgba(201, 52, 43, 0.14)",
      ink: "#171513",
      inkSoft: "rgba(23, 21, 19, 0.65)",
      inkGhost: "rgba(23, 21, 19, 0.16)",
      stainInk: "rgba(20, 18, 16, 0.42)",
      stainAccent: "rgba(201, 52, 43, 0.55)",
      stainGold: "rgba(186, 138, 42, 0.5)",
      slashCore: "#fff8ec",
      slashEdge: "#181512",
      slashCrimson: "#c9342b",
      vermilion: "#c9342b",
      gold: "#c7942e",
      playerCore: "#181614",
      playerScarf: "#c9342b",
      playerRing: "rgba(201, 52, 43, 0.42)",
      aimLine: "rgba(201, 52, 43, 0.78)",
      fadeComposite: "rgba(241, 232, 214, 0.012)",
      petals: "rgba(201, 52, 43, 0.48)",
      goldFleck: "rgba(196, 148, 48, 0.42)"
    },
    midnight: {
      id: "midnight",
      label: "玄夜金箔",
      paperBg: "#0d1016",
      paperWarm: "#151a24",
      paperFiber: "rgba(226, 198, 135, 0.03)",
      mountainFar: "rgba(165, 185, 220, 0.05)",
      mountainMid: "rgba(110, 135, 175, 0.08)",
      mountainNear: "rgba(19, 25, 36, 0.72)",
      sunColor: "rgba(226, 181, 84, 0.14)",
      ink: "#f2ead9",
      inkSoft: "rgba(242, 234, 217, 0.72)",
      inkGhost: "rgba(242, 234, 217, 0.16)",
      stainInk: "rgba(218, 198, 152, 0.22)",
      stainAccent: "rgba(232, 72, 60, 0.42)",
      stainGold: "rgba(240, 196, 94, 0.42)",
      slashCore: "#ffffff",
      slashEdge: "#f0c45e",
      slashCrimson: "#ff5548",
      vermilion: "#f05042",
      gold: "#f0c45e",
      playerCore: "#f7f0e0",
      playerScarf: "#f05042",
      playerRing: "rgba(240, 196, 94, 0.48)",
      aimLine: "rgba(240, 196, 94, 0.85)",
      fadeComposite: "rgba(13, 16, 22, 0.016)",
      petals: "rgba(240, 196, 94, 0.55)",
      goldFleck: "rgba(240, 80, 66, 0.45)"
    }
  };

  INK.COMBO_RANKS = [
    { min: 1, title: "一闪" },
    { min: 3, title: "三绝" },
    { min: 5, title: "破军" },
    { min: 8, title: "无双" },
    { min: 12, title: "惊鸿" },
    { min: 18, title: "剑圣" },
    { min: 26, title: "天人合一" }
  ];

  INK.getComboRank = function (combo) {
    let rank = INK.COMBO_RANKS[0].title;
    for (let i = 0; i < INK.COMBO_RANKS.length; i++) {
      if (combo >= INK.COMBO_RANKS[i].min) rank = INK.COMBO_RANKS[i].title;
    }
    return rank;
  };

  INK.BLESSINGS = [
    {
      id: "wind",
      kanji: "风",
      name: "御风行",
      maxLevel: 3,
      desc: "居合斩距 +24%，凝息慢镜持续更久，身法更为飘逸。"
    },
    {
      id: "echo",
      kanji: "影",
      name: "墨影残斩",
      maxLevel: 3,
      desc: "每次居合后在原轨迹留下一道延迟残影剑气，二次斩击路径敌灵。"
    },
    {
      id: "broad",
      kanji: "虹",
      name: "贯虹巨刃",
      maxLevel: 3,
      desc: "剑气斩宽 +30%，更容易一闪多杀，且对首领造成额外暴击伤害。"
    },
    {
      id: "aegis",
      kanji: "钟",
      name: "金钟墨盾",
      maxLevel: 3,
      desc: "立刻回复 1 点气血并每卷获得护体金盾，弹反冲击波范围大幅提升。"
    },
    {
      id: "dragon",
      kanji: "龙",
      name: "龙吟蓄势",
      maxLevel: 3,
      desc: "墨龙奥义充能加速 +38%，三连斩以上额外唤出追踪墨刃。"
    },
    {
      id: "vortex",
      kanji: "聚",
      name: "聚墨引爆",
      maxLevel: 3,
      desc: "斩杀敌灵时将周围墨灵轻微牵引聚拢，并提高爆符灵出现概率。"
    }
  ];

  INK.STORAGE_KEY = "inkblade_save_v1";

  INK.loadSave = function () {
    try {
      const raw = localStorage.getItem(INK.STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { bestScore: 0, bestWave: 1, theme: "xuan", aimMode: "direct", muted: false };
  };

  INK.writeSave = function (data) {
    try {
      localStorage.setItem(INK.STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  };
})(window);
