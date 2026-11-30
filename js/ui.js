/* ==========================================================================
   INKBLADE · 断墨一闪 — Responsive HUD, Overlays & Scroll Export Controller
   ========================================================================== */
(function (global) {
  const INK = (global.INK = global.INK || {});

  document.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);

    const els = {
      canvas: $("gameCanvas"),
      btBorder: $("btBorder"),
      hudTop: $("hudTop"),
      hudBottom: $("hudBottom"),
      waveNum: $("waveNum"),
      scoreValue: $("scoreValue"),
      hpBar: $("hpBar"),
      bossBar: $("bossBar"),
      bossFill: $("bossFill"),
      comboDisplay: $("comboDisplay"),
      comboRank: $("comboRank"),
      comboNum: $("comboNum"),
      staminaDots: $("staminaDots"),
      controlHint: $("controlHint"),
      btnUlt: $("btnUlt"),
      ultRingFill: $("ultRingFill"),
      ultSub: $("ultSub"),

      titleOverlay: $("titleOverlay"),
      blessingOverlay: $("blessingOverlay"),
      blessingGrid: $("blessingGrid"),
      blessingSub: $("blessingSub"),
      pauseOverlay: $("pauseOverlay"),
      pauseBlessings: $("pauseBlessings"),
      gameoverOverlay: $("gameoverOverlay"),

      btnStart: $("btnStart"),
      btnThemeTitle: $("btnThemeTitle"),
      themeLabelTitle: $("themeLabelTitle"),
      btnAimMode: $("btnAimMode"),
      aimModeLabel: $("aimModeLabel"),
      btnAudioTitle: $("btnAudioTitle"),
      audioLabelTitle: $("audioLabelTitle"),
      bestRecord: $("bestRecord"),

      btnThemeHud: $("btnThemeHud"),
      btnAudioHud: $("btnAudioHud"),
      audioGlyph: $("audioGlyph"),
      btnPause: $("btnPause"),

      btnResume: $("btnResume"),
      btnAimPause: $("btnAimPause"),
      aimModePause: $("aimModePause"),
      btnExportPause: $("btnExportPause"),
      btnRestartPause: $("btnRestartPause"),

      scrollPreviewImg: $("scrollPreviewImg"),
      goScore: $("goScore"),
      goWave: $("goWave"),
      goCombo: $("goCombo"),
      goKills: $("goKills"),
      goSeal: $("goSeal"),
      btnRestart: $("btnRestart"),
      btnSaveScroll: $("btnSaveScroll"),
      btnBackTitle: $("btnBackTitle"),
      toast: $("toast")
    };

    let lastScrollDataUrl = "";
    let toastTimer = null;

    // Cache HUD state to prevent per-frame DOM thrashing
    const hudCache = {
      score: -1,
      wave: -1,
      hpKey: "",
      staminaKey: "",
      ultPct: -1,
      bossVisible: false,
      bossPct: -1
    };

    function showToast(msg) {
      els.toast.textContent = msg;
      els.toast.classList.remove("hidden");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        els.toast.classList.add("hidden");
      }, 1900);
    }

    function downloadScrollPng(dataUrl, waveNum, score) {
      if (!dataUrl) return;
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `断墨一闪-卷${waveNum}-${score}分.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("战墨画卷已保存！");
    }

    const game = new INK.GameEngine(els.canvas, {
      onBulletTime(active) {
        els.btBorder.classList.toggle("active", active);
      },

      onCombo(combo) {
        if (combo >= 2) {
          els.comboRank.textContent = INK.getComboRank(combo);
          els.comboNum.textContent = String(combo);
          els.comboDisplay.classList.remove("hidden");
          // Re-trigger pop animation cleanly
          els.comboDisplay.style.animation = "none";
          void els.comboDisplay.offsetWidth;
          els.comboDisplay.style.animation = "";
        } else {
          els.comboDisplay.classList.add("hidden");
        }
      },

      onHUD(data) {
        if (hudCache.score !== data.score) {
          hudCache.score = data.score;
          els.scoreValue.textContent = String(data.score);
        }

        if (hudCache.wave !== data.wave) {
          hudCache.wave = data.wave;
          els.waveNum.textContent = INK.toChineseNum(data.wave);
        }

        const hpKey = `${data.hp}/${data.maxHp}/${data.shield}`;
        if (hudCache.hpKey !== hpKey) {
          hudCache.hpKey = hpKey;
          els.hpBar.innerHTML = "";
          for (let i = 0; i < data.maxHp; i++) {
            const heart = document.createElement("span");
            heart.className = "hp-heart" + (i >= data.hp ? " lost" : "");
            els.hpBar.appendChild(heart);
          }
          if (data.shield) {
            const sh = document.createElement("span");
            sh.className = "hp-heart shield";
            sh.title = "金钟墨盾";
            els.hpBar.appendChild(sh);
          }
        }

        const chargingIdx = data.stamina < data.maxStamina ? data.stamina : -1;
        const staminaKey = `${data.stamina}/${data.maxStamina}/${chargingIdx}`;
        if (hudCache.staminaKey !== staminaKey) {
          hudCache.staminaKey = staminaKey;
          els.staminaDots.innerHTML = "";
          for (let i = 0; i < data.maxStamina; i++) {
            const dot = document.createElement("span");
            let cls = "stamina-orb";
            if (i >= data.stamina) {
              cls += i === chargingIdx ? " charging" : " empty";
            }
            dot.className = cls;
            els.staminaDots.appendChild(dot);
          }
        }

        const ultPct = Math.floor(data.ult);
        if (hudCache.ultPct !== ultPct) {
          hudCache.ultPct = ultPct;
          const circ = 238.76;
          els.ultRingFill.style.strokeDashoffset = String(circ * (1 - ultPct / 100));
          const ready = ultPct >= 100;
          els.btnUlt.disabled = !ready;
          els.btnUlt.classList.toggle("ready", ready);
          els.ultSub.textContent = ready ? "释印!" : `${ultPct}%`;
        }

        if (data.boss) {
          const pct = Math.max(0, Math.min(100, (data.boss.hp / data.boss.maxHp) * 100));
          if (!hudCache.bossVisible) {
            hudCache.bossVisible = true;
            els.bossBar.classList.remove("hidden");
          }
          if (Math.abs(hudCache.bossPct - pct) > 0.4) {
            hudCache.bossPct = pct;
            els.bossFill.style.width = `${pct}%`;
          }
        } else if (hudCache.bossVisible) {
          hudCache.bossVisible = false;
          els.bossBar.classList.add("hidden");
        }
      },

      onShowBlessings(choices, clearedWave) {
        els.blessingSub.textContent = `已破第${INK.toChineseNum(clearedWave)}卷，择一道心法真意铭入墨锋`;
        els.blessingGrid.innerHTML = "";
        choices.forEach((b) => {
          const curLv = game.getBlessingLevel(b.id);
          const card = document.createElement("button");
          card.className = "blessing-card";
          card.innerHTML = `
            <div class="blessing-kanji">${b.kanji}</div>
            <div>
              <div class="blessing-name">${b.name}</div>
              <div class="blessing-level">第 ${INK.toChineseNum(curLv + 1)} 重</div>
              <div class="blessing-desc">${b.desc}</div>
            </div>
          `;
          card.addEventListener("click", () => {
            els.blessingOverlay.classList.add("hidden");
            game.applyBlessing(b.id);
          });
          els.blessingGrid.appendChild(card);
        });
        els.blessingOverlay.classList.remove("hidden");
      },

      onPause(paused) {
        if (paused) {
          els.pauseBlessings.innerHTML = "";
          const owned = INK.BLESSINGS.filter((b) => game.getBlessingLevel(b.id) > 0);
          if (owned.length === 0) {
            els.pauseBlessings.innerHTML = '<span class="blessing-pill">尚未习得心法秘卷</span>';
          } else {
            owned.forEach((b) => {
              const pill = document.createElement("span");
              pill.className = "blessing-pill";
              pill.textContent = `${b.name} · ${INK.toChineseNum(game.getBlessingLevel(b.id))}重`;
              els.pauseBlessings.appendChild(pill);
            });
          }
          els.pauseOverlay.classList.remove("hidden");
        } else {
          els.pauseOverlay.classList.add("hidden");
        }
      },

      onGameOver(stats) {
        lastScrollDataUrl = stats.scrollDataUrl;
        els.scrollPreviewImg.src = lastScrollDataUrl;
        els.goScore.textContent = String(stats.score);
        els.goWave.textContent = `卷${INK.toChineseNum(stats.wave)}`;
        els.goCombo.textContent = `${stats.maxCombo}`;
        els.goKills.textContent = `${stats.kills} / ${stats.parries}`;
        els.goSeal.textContent = INK.getComboRank(stats.maxCombo || 1);

        els.hudTop.classList.add("hidden");
        els.hudBottom.classList.add("hidden");
        els.comboDisplay.classList.add("hidden");
        els.gameoverOverlay.classList.remove("hidden");
        refreshBestRecord();
      },

      onQuickRestart() {
        startGameFlow();
      }
    });

    function syncThemeUI() {
      document.body.setAttribute("data-theme", game.themeId);
      const label = INK.THEMES[game.themeId].label;
      els.themeLabelTitle.textContent = label;
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute("content", INK.THEMES[game.themeId].paperBg);
    }

    function syncAimModeUI() {
      const label = game.aimMode === "direct" ? "指点直斩" : "拉弓蓄斩";
      els.aimModeLabel.textContent = label;
      els.aimModePause.textContent = label;
      const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      els.controlHint.textContent =
        game.aimMode === "direct"
          ? isTouch
            ? "按住目标凝息 · 松手瞬斩"
            : "左键按住凝息 · 松手一闪 · 空格放龙"
          : "按住拖拽定方向 · 松手一闪";
    }

    function syncAudioUI() {
      const muted = INK.sound.muted;
      els.audioLabelTitle.textContent = muted ? "静音" : "开启";
      els.btnAudioHud.classList.toggle("muted", muted);
    }

    function refreshBestRecord() {
      const bestScore = game.save.bestScore || 0;
      const bestWave = game.save.bestWave || 1;
      els.bestRecord.textContent = `最高斩意：${bestScore} · 最高卷数：第${INK.toChineseNum(bestWave)}卷`;
    }

    function startGameFlow() {
      els.titleOverlay.classList.add("hidden");
      els.pauseOverlay.classList.add("hidden");
      els.gameoverOverlay.classList.add("hidden");
      els.blessingOverlay.classList.add("hidden");
      els.hudTop.classList.remove("hidden");
      els.hudBottom.classList.remove("hidden");
      els.comboDisplay.classList.add("hidden");

      // Reset HUD cache
      hudCache.score = -1;
      hudCache.wave = -1;
      hudCache.hpKey = "";
      hudCache.staminaKey = "";
      hudCache.ultPct = -1;
      hudCache.bossVisible = false;

      game.startNewRun();
    }

    // Bind UI Controls
    els.btnStart.addEventListener("click", () => {
      INK.sound.init();
      INK.sound.playClick();
      startGameFlow();
    });

    els.btnRestart.addEventListener("click", () => {
      INK.sound.playClick();
      startGameFlow();
    });

    els.btnRestartPause.addEventListener("click", () => {
      INK.sound.playClick();
      startGameFlow();
    });

    els.btnBackTitle.addEventListener("click", () => {
      INK.sound.playClick();
      els.gameoverOverlay.classList.add("hidden");
      els.titleOverlay.classList.remove("hidden");
      game.state = "title";
      game.paper.clearStains();
      refreshBestRecord();
    });

    const toggleTheme = () => {
      INK.sound.init();
      INK.sound.playClick();
      const next = game.themeId === "xuan" ? "midnight" : "xuan";
      game.setTheme(next);
      syncThemeUI();
      showToast(`已切换：${INK.THEMES[next].label}`);
    };
    els.btnThemeTitle.addEventListener("click", toggleTheme);
    els.btnThemeHud.addEventListener("click", toggleTheme);

    const toggleAim = () => {
      INK.sound.init();
      INK.sound.playClick();
      const next = game.aimMode === "direct" ? "drag" : "direct";
      game.setAimMode(next);
      syncAimModeUI();
      showToast(next === "direct" ? "操控：指点直斩" : "操控：拉弓蓄斩");
    };
    els.btnAimMode.addEventListener("click", toggleAim);
    els.btnAimPause.addEventListener("click", toggleAim);

    const toggleAudio = () => {
      INK.sound.init();
      const muted = game.toggleMute();
      syncAudioUI();
      if (!muted) INK.sound.playClick();
      showToast(muted ? "音效已静音" : "雅乐已开启");
    };
    els.btnAudioTitle.addEventListener("click", toggleAudio);
    els.btnAudioHud.addEventListener("click", toggleAudio);

    els.btnPause.addEventListener("click", () => {
      INK.sound.playClick();
      game.pause();
    });

    els.btnResume.addEventListener("click", () => {
      INK.sound.playClick();
      game.resume();
    });

    els.btnUlt.addEventListener("click", (e) => {
      e.stopPropagation();
      game.triggerUltimate();
    });

    els.btnSaveScroll.addEventListener("click", () => {
      downloadScrollPng(lastScrollDataUrl, game.wave, game.score);
    });

    els.btnExportPause.addEventListener("click", () => {
      const url = game.exportCurrentScroll();
      downloadScrollPng(url, game.wave, game.score);
    });

    window.addEventListener("resize", () => game.resize());

    // Initial UI Sync & Kick off 60fps Loop
    syncThemeUI();
    syncAimModeUI();
    syncAudioUI();
    refreshBestRecord();
    game.startLoop();

    // Expose handle cleanly for debugging/inspection
    INK.instance = game;
  });
})(window);
