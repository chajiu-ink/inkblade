/* ==========================================================================
   INKBLADE · 断墨一闪 — Core Combat Engine, Wave Director & Input Handling
   ========================================================================== */
(function (global) {
  const INK = (global.INK = global.INK || {});

  class GameEngine {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.cb = callbacks || {};

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.save = INK.loadSave();
      this.themeId = this.save.theme || "xuan";
      this.aimMode = this.save.aimMode || "direct"; // "direct" | "drag"

      this.paper = new INK.PaperBackdrop();
      this.fx = new INK.FXSystem();
      this.player = new INK.Player(this.width * 0.5, this.height * 0.5);

      this.enemies = [];
      this.projectiles = [];
      this.homingBlades = [];
      this.pendingEchoes = [];

      // Game State: title | playing | blessing | paused | gameover
      this.state = "title";
      this.time = 0;
      this.lastFrame = 0;

      // Combat & Juice
      this.score = 0;
      this.wave = 1;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.kills = 0;
      this.parries = 0;
      this.hitStop = 0;
      this.shakeMag = 0;

      // Wave spawner
      this.waveQueue = [];
      this.spawnTimer = 0;
      this.waveBannerTimer = 0;
      this.waveClearedWait = 0;
      this.bossRef = null;

      // Roguelite Blessings
      this.blessings = {}; // id -> level

      // Aiming / Bullet-Time Pointer State
      this.aiming = false;
      this.pointerId = null;
      this.pointerStart = { x: 0, y: 0 };
      this.pointerNow = { x: 0, y: 0 };
      this.aimTarget = { x: 0, y: 0 };
      this.bulletTimeEnergy = 1; // 0..1

      // Title screen ambient flourish timer
      this.attractTimer = 1.2;

      INK.sound.setMuted(!!this.save.muted);
      this.resize();
      this.bindInputs();
    }

    get theme() {
      return INK.THEMES[this.themeId];
    }

    getBlessingLevel(id) {
      return this.blessings[id] || 0;
    }

    getDashRange() {
      const base = Math.min(340, Math.max(230, Math.min(this.width, this.height) * 0.44));
      return base * (1 + this.getBlessingLevel("wind") * 0.24);
    }

    getSlashWidth() {
      return 34 * (1 + this.getBlessingLevel("broad") * 0.3);
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      this.paper.resize(this.width, this.height, this.themeId);
      if (this.state === "title") {
        this.player.reset(this.width * 0.5, this.height * 0.55);
      }
    }

    setTheme(themeId) {
      this.themeId = themeId;
      document.body.setAttribute("data-theme", themeId);
      this.paper.setTheme(themeId);
      this.save.theme = themeId;
      INK.writeSave(this.save);
    }

    setAimMode(mode) {
      this.aimMode = mode;
      this.save.aimMode = mode;
      INK.writeSave(this.save);
    }

    toggleMute() {
      const next = !INK.sound.muted;
      INK.sound.setMuted(next);
      this.save.muted = next;
      INK.writeSave(this.save);
      return next;
    }

    startNewRun() {
      INK.sound.init();
      this.paper.clearStains();
      this.fx.clear();
      this.enemies = [];
      this.projectiles = [];
      this.homingBlades = [];
      this.pendingEchoes = [];
      this.blessings = {};
      this.score = 0;
      this.wave = 1;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboTimer = 0;
      this.kills = 0;
      this.parries = 0;
      this.hitStop = 0;
      this.shakeMag = 0;
      this.aiming = false;
      this.pointerId = null;
      this.bulletTimeEnergy = 1;
      this.bossRef = null;

      this.player.reset(this.width * 0.5, this.height * 0.52);
      this.state = "playing";
      this.startWave(1);
      this.emitHUD();
    }

    startWave(waveNum) {
      this.wave = waveNum;
      this.waveQueue = [];
      this.spawnTimer = 0.45;
      this.waveBannerTimer = 1.65;
      this.waveClearedWait = 0;
      this.bossRef = null;

      // Refresh Aegis shield each wave if owned
      if (this.getBlessingLevel("aegis") > 0) {
        this.player.shield = true;
      }

      const isBossWave = waveNum % 5 === 0;
      const baseCount = 5 + Math.floor(waveNum * 2.1);
      const bombBonus = this.getBlessingLevel("vortex") * 0.08;

      if (isBossWave) {
        this.waveQueue.push("boss");
        for (let i = 0; i < 4 + Math.floor(waveNum * 0.6); i++) {
          this.waveQueue.push(Math.random() < 0.3 ? "bomb" : Math.random() < 0.45 ? "archer" : "crow");
        }
      } else {
        for (let i = 0; i < baseCount; i++) {
          const r = Math.random();
          if (r < 0.12 + bombBonus) {
            this.waveQueue.push("bomb");
          } else if (waveNum >= 3 && r < 0.32 + bombBonus) {
            this.waveQueue.push("shield");
          } else if (waveNum >= 2 && r < 0.54 + bombBonus) {
            this.waveQueue.push("archer");
          } else {
            this.waveQueue.push("crow");
          }
        }
      }

      INK.sound.playTaiko(isBossWave);
      this.fx.addText(
        this.width * 0.5,
        this.height * 0.3,
        isBossWave ? `第${INK.toChineseNum(waveNum)}卷 · 墨蛟现世` : `第${INK.toChineseNum(waveNum)}卷`,
        this.theme.vermilion,
        1.25,
        true
      );
      this.emitHUD();
    }

    spawnEdgePosition() {
      const side = Math.floor(Math.random() * 4);
      const m = 34;
      if (side === 0) return { x: Math.random() * this.width, y: -m };
      if (side === 1) return { x: this.width + m, y: Math.random() * this.height };
      if (side === 2) return { x: Math.random() * this.width, y: this.height + m };
      return { x: -m, y: Math.random() * this.height };
    }

    spawnEnemy(type) {
      const pos = this.spawnEdgePosition();
      const enemy = new INK.Enemy(type, pos.x, pos.y, this.wave);
      this.enemies.push(enemy);
      if (type === "boss") {
        this.bossRef = enemy;
      }
    }

    // Bind Unified Pointer + Keyboard Controls (PC & Mobile seamless)
    bindInputs() {
      const c = this.canvas;

      c.addEventListener("pointerdown", (e) => {
        if (this.state !== "playing") return;
        if (e.button === 2) {
          this.triggerUltimate();
          return;
        }
        INK.sound.init();
        if (this.pointerId !== null) return;
        this.pointerId = e.pointerId;
        c.setPointerCapture?.(e.pointerId);

        const rect = c.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        this.pointerStart = { x, y };
        this.pointerNow = { x, y };
        this.aiming = true;
        this.updateAimTarget();
        INK.sound.setBulletTime(true);
        this.cb.onBulletTime?.(true);
      });

      c.addEventListener("pointermove", (e) => {
        if (!this.aiming || e.pointerId !== this.pointerId) return;
        const rect = c.getBoundingClientRect();
        this.pointerNow = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top
        };
        this.updateAimTarget();
      });

      const endAim = (e) => {
        if (!this.aiming || e.pointerId !== this.pointerId) return;
        this.aiming = false;
        this.pointerId = null;
        INK.sound.setBulletTime(false);
        this.cb.onBulletTime?.(false);

        if (this.state === "playing") {
          this.executeDashSlash();
        }
      };

      c.addEventListener("pointerup", endAim);
      c.addEventListener("pointercancel", endAim);
      c.addEventListener("contextmenu", (e) => e.preventDefault());

      window.addEventListener("keydown", (e) => {
        if (e.code === "Space") {
          if (this.state === "playing") {
            e.preventDefault();
            this.triggerUltimate();
          }
        } else if (e.code === "Escape" || e.code === "KeyP") {
          if (this.state === "playing") this.pause();
          else if (this.state === "paused") this.resume();
        } else if (e.code === "KeyR" && (this.state === "gameover" || this.state === "paused")) {
          this.cb.onQuickRestart?.();
        }
      });
    }

    updateAimTarget() {
      const range = this.getDashRange();
      let dx, dy;

      if (this.aimMode === "drag") {
        // Virtual drag-vector: drag from touch start in desired direction
        dx = this.pointerNow.x - this.pointerStart.x;
        dy = this.pointerNow.y - this.pointerStart.y;
        const dragDist = Math.hypot(dx, dy);
        if (dragDist < 10) {
          // Fallback to pointing toward touch location if user just tapped
          dx = this.pointerNow.x - this.player.x;
          dy = this.pointerNow.y - this.player.y;
        } else {
          const scaled = Math.min(range, Math.max(90, dragDist * 2.1));
          dx = (dx / dragDist) * scaled;
          dy = (dy / dragDist) * scaled;
        }
      } else {
        // Direct Point-to-Target: intuitive on both mouse and touch
        dx = this.pointerNow.x - this.player.x;
        dy = this.pointerNow.y - this.player.y;
      }

      const dist = Math.hypot(dx, dy) || 1;
      const clamped = Math.min(range, Math.max(70, dist));
      let tx = this.player.x + (dx / dist) * clamped;
      let ty = this.player.y + (dy / dist) * clamped;

      // Clamp cleanly inside arena
      tx = Math.max(26, Math.min(this.width - 26, tx));
      ty = Math.max(68, Math.min(this.height - 68, ty));

      this.aimTarget.x = tx;
      this.aimTarget.y = ty;
      this.player.facing = Math.atan2(ty - this.player.y, tx - this.player.x);
    }

    executeDashSlash() {
      if (this.player.stamina <= 0) {
        this.fx.addText(this.player.x, this.player.y - 26, "墨气未复", this.theme.inkSoft, 0.85, false);
        return;
      }

      const x1 = this.player.x;
      const y1 = this.player.y;
      const x2 = this.aimTarget.x;
      const y2 = this.aimTarget.y;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist < 18) return;

      const angle = Math.atan2(dy, dx);
      this.player.stamina = Math.max(0, this.player.stamina - 1);
      this.player.x = x2;
      this.player.y = y2;
      this.player.facing = angle;
      this.player.vx = Math.cos(angle) * 165;
      this.player.vy = Math.sin(angle) * 165;
      this.player.dashInvuln = 0.28;

      const slashW = this.getSlashWidth();
      INK.sound.playSlash(Math.min(1.4, dist / 200));

      // Perform sweep hit detection
      const result = this.resolveSlashSegment(x1, y1, x2, y2, slashW, angle, false);

      // Paint visual ribbon + permanent Xuan paper calligraphy stroke!
      const isCritVisual = result.kills >= 2 || result.parries > 0;
      const isGoldVisual = result.kills >= 4;
      this.fx.addSlash(x1, y1, x2, y2, slashW * (isCritVisual ? 1.25 : 0.95), isGoldVisual ? "gold" : isCritVisual ? "crimson" : "normal");
      this.paper.stampSlashStroke(x1, y1, x2, y2, slashW, isCritVisual && !isGoldVisual, isGoldVisual);
      this.fx.spawnInkBurst(x1, y1, 8, this.theme.ink, 170, 4);
      this.fx.spawnInkBurst(x2, y2, 10, isCritVisual ? this.theme.vermilion : this.theme.ink, 210, 4.5);

      // Chain Stamina Refund! Killing ANY enemy or parrying ANY orb refunds stamina immediately!
      if (result.kills > 0 || result.parries > 0 || result.bossHits > 0) {
        this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + 1);
        this.bulletTimeEnergy = Math.min(1, this.bulletTimeEnergy + 0.42);
      }

      // Multi-kill calligraphy stamp & Dragon homing blades
      if (result.kills >= 2) {
        const stampText =
          result.kills >= 5 ? "破天一闪" : result.kills >= 4 ? "四绝斩" : result.kills === 3 ? "三连绝杀" : "双斩";
        this.fx.addText((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 16, stampText, this.theme.vermilion, 1.15, true);
        this.shakeMag = Math.max(this.shakeMag, 8 + result.kills * 2.2);
        this.hitStop = Math.max(this.hitStop, 0.045 + Math.min(0.035, result.kills * 0.008));
      }

      // Blessing: 墨影残斩 (Delayed Echo Slash)
      const echoLv = this.getBlessingLevel("echo");
      if (echoLv > 0) {
        this.pendingEchoes.push({
          x1, y1, x2, y2,
          angle,
          width: slashW * (0.78 + echoLv * 0.14),
          delay: 0.36
        });
      }

      // Blessing: 龙吟蓄势 (Homing ink blades on 3+ combo)
      const dragonLv = this.getBlessingLevel("dragon");
      if (dragonLv > 0 && result.kills > 0 && this.combo >= 3) {
        const bladeCount = dragonLv;
        for (let b = 0; b < bladeCount; b++) {
          this.homingBlades.push(new INK.HomingBlade(x2, y2, angle + (b - (bladeCount - 1) / 2) * 0.7));
        }
      }

      this.emitHUD();
    }

    resolveSlashSegment(x1, y1, x2, y2, slashW, angle, isEcho) {
      let kills = 0;
      let parries = 0;
      let bossHits = 0;
      const halfHit = slashW * 0.62;

      // 1. Deflect / Parry enemy projectiles!
      for (let i = 0; i < this.projectiles.length; i++) {
        const pr = this.projectiles[i];
        if (pr.dead || pr.reflected) continue;
        const d = INK.pointToSegmentDist(pr.x, pr.y, x1, y1, x2, y2);
        if (d <= halfHit + pr.radius + 10) {
          pr.reflected = true;
          pr.life = 0;
          // Reflect smoothly along slash direction at blazing speed
          const spd = Math.hypot(pr.vx, pr.vy) * 2.35;
          pr.vx = Math.cos(angle) * spd;
          pr.vy = Math.sin(angle) * spd;

          parries++;
          this.parries++;
          this.incrementCombo(1);
          this.addScore(180);
          this.addUlt(12);

          INK.sound.playParry();
          this.hitStop = Math.max(this.hitStop, 0.055);
          this.shakeMag = Math.max(this.shakeMag, 9);
          const waveR = 75 * (1 + this.getBlessingLevel("aegis") * 0.5);
          this.fx.addShockwave(pr.x, pr.y, waveR, this.theme.gold, 4.5);
          this.fx.spawnInkBurst(pr.x, pr.y, 14, this.theme.gold, 310, 5);
          this.fx.addText(pr.x, pr.y - 18, "弹反！", this.theme.gold, 1.1, false);

          // Aegis parry shockwave clears nearby ink crows
          if (this.getBlessingLevel("aegis") > 0) {
            this.detonateArea(pr.x, pr.y, waveR, angle, false);
          }
        }
      }

      // 2. Slice Enemies
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead) continue;
        const d = INK.pointToSegmentDist(e.x, e.y, x1, y1, x2, y2);
        if (d <= halfHit + e.radius) {
          // Check Shield Warden front block
          if (e.type === "shield" && !e.shieldBroken && !isEcho) {
            const incomingAngle = Math.atan2(y1 - e.y, x1 - e.x);
            let diff = incomingAngle - e.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) < Math.PI * 0.44) {
              // Crack the shield dramatically!
              e.shieldBroken = true;
              e.hitFlash = 0.22;
              INK.sound.playParry();
              this.hitStop = Math.max(this.hitStop, 0.04);
              this.shakeMag = Math.max(this.shakeMag, 6);
              this.fx.spawnInkBurst(e.x, e.y, 14, this.theme.gold, 260, 5);
              this.fx.addText(e.x, e.y - 22, "破盾！", this.theme.gold, 1, false);
              bossHits++; // refunds stamina so combat flows!
              continue;
            }
          }

          const dmg = e.type === "boss" ? 1 + this.getBlessingLevel("broad") : 2;
          e.hp -= dmg;
          e.hitFlash = 0.2;

          if (e.hp <= 0) {
            this.killEnemy(e, angle);
            kills++;
          } else {
            // Boss damaged
            bossHits++;
            this.incrementCombo(1);
            this.addScore(120);
            this.addUlt(9);
            INK.sound.playKillPluck(this.combo);
            this.fx.spawnInkBurst(e.x, e.y, 16, this.theme.vermilion, 280, 5.5);
            this.paper.stampSplatter(e.x, e.y, 26, true);
            this.hitStop = Math.max(this.hitStop, 0.035);
            this.shakeMag = Math.max(this.shakeMag, 7);
          }
        }
      }

      return { kills, parries, bossHits };
    }

    killEnemy(e, slashAngle) {
      if (e.dead) return;
      e.dead = true;
      this.kills++;
      this.incrementCombo(1);

      const mult = 1 + Math.min(3, Math.floor(this.combo / 3) * 0.25);
      const pts = Math.round(e.score * mult);
      this.addScore(pts);
      this.addUlt(e.type === "boss" ? 40 : 10);

      INK.sound.playKillPluck(this.combo - 1);

      const isAccent = e.type === "archer" || e.type === "bomb" || e.type === "boss";
      this.paper.stampSplatter(e.x, e.y, e.radius * 1.45, isAccent);
      this.fx.spawnInkBurst(e.x, e.y, e.type === "boss" ? 42 : 16, isAccent ? this.theme.vermilion : this.theme.ink, 290, 6);
      this.fx.spawnSplitHalves(
        e.x,
        e.y,
        e.radius,
        slashAngle,
        e.type === "archer" ? this.theme.vermilion : this.theme.ink,
        this.theme.gold
      );

      // Explosive Talisman chain blast!
      if (e.type === "bomb") {
        INK.sound.playBoom(true);
        const blastR = 165;
        this.fx.addShockwave(e.x, e.y, blastR, this.theme.vermilion, 6);
        this.fx.addShockwave(e.x, e.y, blastR * 0.72, this.theme.gold, 3.5);
        this.fx.addText(e.x, e.y - 20, "爆符连破！", this.theme.vermilion, 1.18, true);
        this.shakeMag = Math.max(this.shakeMag, 14);
        this.hitStop = Math.max(this.hitStop, 0.06);
        this.detonateArea(e.x, e.y, blastR, slashAngle, true);
      }

      if (e.type === "boss") {
        INK.sound.playBoom(true);
        this.fx.addShockwave(e.x, e.y, 240, this.theme.gold, 7);
        this.fx.addText(e.x, e.y - 24, "斩蛟成功！", this.theme.vermilion, 1.4, true);
        this.shakeMag = 18;
        this.hitStop = 0.09;
        this.bossRef = null;
      }

      // Blessing: 聚墨引爆 (Pull nearby enemies gently inward)
      const vortexLv = this.getBlessingLevel("vortex");
      if (vortexLv > 0) {
        const pullR = 170 + vortexLv * 45;
        for (let i = 0; i < this.enemies.length; i++) {
          const other = this.enemies[i];
          if (other.dead || other === e || other.type === "boss") continue;
          const dx = e.x - other.x;
          const dy = e.y - other.y;
          const d = Math.hypot(dx, dy);
          if (d > 10 && d < pullR) {
            other.x += (dx / d) * (24 + vortexLv * 12);
            other.y += (dy / d) * (24 + vortexLv * 12);
          }
        }
      }
    }

    detonateArea(cx, cy, radius, angle, hurtBoss) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead) continue;
        const d = Math.hypot(e.x - cx, e.y - cy);
        if (d <= radius + e.radius) {
          if (e.type === "boss") {
            if (hurtBoss) {
              e.hp -= 3;
              e.hitFlash = 0.25;
              if (e.hp <= 0) this.killEnemy(e, angle);
            }
          } else {
            this.killEnemy(e, Math.atan2(e.y - cy, e.x - cx));
          }
        }
      }
    }

    triggerUltimate() {
      if (this.state !== "playing" || this.player.ult < 100) return;
      this.player.ult = 0;
      this.player.stamina = this.player.maxStamina;
      this.player.dashInvuln = 0.85;

      INK.sound.playUltimate();
      this.fx.spawnDragonSweep(this.width, this.height);
      this.fx.addShockwave(this.player.x, this.player.y, Math.max(this.width, this.height) * 0.72, this.theme.gold, 8);
      this.fx.addText(this.width * 0.5, this.height * 0.42, "墨龙破苍穹", this.theme.vermilion, 1.55, true);
      this.paper.stampSlashStroke(
        this.width * 0.08,
        this.height * 0.78,
        this.width * 0.92,
        this.height * 0.22,
        66,
        false,
        true
      );
      this.shakeMag = 20;
      this.hitStop = 0.085;

      // Clear all enemy projectiles & obliterate/heavily damage all enemies!
      this.projectiles.length = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead) continue;
        if (e.type === "boss") {
          e.hp -= 6;
          e.hitFlash = 0.35;
          this.fx.spawnInkBurst(e.x, e.y, 26, this.theme.gold, 340, 6);
          if (e.hp <= 0) this.killEnemy(e, -0.4);
        } else {
          this.killEnemy(e, -0.4);
        }
      }

      this.emitHUD();
    }

    incrementCombo(amount) {
      this.combo += amount;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = 3.2;
      this.cb.onCombo?.(this.combo);
    }

    addScore(pts) {
      this.score += pts;
    }

    addUlt(amount) {
      const mult = 1 + this.getBlessingLevel("dragon") * 0.38;
      this.player.ult = Math.min(100, this.player.ult + amount * mult);
    }

    damagePlayer(srcX, srcY) {
      if (this.player.invuln > 0 || this.player.dashInvuln > 0) return;

      if (this.player.shield) {
        this.player.shield = false;
        this.player.invuln = 1.0;
        INK.sound.playParry();
        this.fx.addShockwave(this.player.x, this.player.y, 130, this.theme.gold, 5);
        this.fx.addText(this.player.x, this.player.y - 26, "金钟护体", this.theme.gold, 1.1, false);
        this.shakeMag = 10;
        this.emitHUD();
        return;
      }

      this.player.hp -= 1;
      this.player.invuln = 1.15;
      this.combo = 0;
      this.comboTimer = 0;
      this.cb.onCombo?.(0);

      INK.sound.playHurt();
      this.shakeMag = 15;
      this.hitStop = 0.06;
      this.fx.spawnInkBurst(this.player.x, this.player.y, 20, this.theme.vermilion, 260, 5.5);
      this.fx.addShockwave(this.player.x, this.player.y, 95, this.theme.vermilion, 4);

      // Gentle knockback away from danger
      const ang = Math.atan2(this.player.y - srcY, this.player.x - srcX);
      this.player.vx = Math.cos(ang) * 280;
      this.player.vy = Math.sin(ang) * 280;

      if (this.player.hp <= 0) {
        this.endRun();
      }
      this.emitHUD();
    }

    applyBlessing(blessingId) {
      this.blessings[blessingId] = (this.blessings[blessingId] || 0) + 1;
      if (blessingId === "aegis") {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
        this.player.shield = true;
      }
      INK.sound.playClick();
      this.state = "playing";
      this.startWave(this.wave + 1);
    }

    getBlessingChoices() {
      const pool = INK.BLESSINGS.filter((b) => this.getBlessingLevel(b.id) < b.maxLevel);
      const shuffled = pool.slice().sort(() => Math.random() - 0.5);
      return shuffled.slice(0, 3);
    }

    pause() {
      if (this.state !== "playing") return;
      this.state = "paused";
      this.aiming = false;
      this.pointerId = null;
      INK.sound.setBulletTime(false);
      this.cb.onBulletTime?.(false);
      this.cb.onPause?.(true);
    }

    resume() {
      if (this.state !== "paused") return;
      this.state = "playing";
      this.cb.onPause?.(false);
    }

    endRun() {
      this.state = "gameover";
      this.aiming = false;
      this.pointerId = null;
      INK.sound.setBulletTime(false);
      this.cb.onBulletTime?.(false);

      if (this.score > (this.save.bestScore || 0)) this.save.bestScore = this.score;
      if (this.wave > (this.save.bestWave || 1)) this.save.bestWave = this.wave;
      INK.writeSave(this.save);

      const scrollDataUrl = this.paper.exportBattleScroll({
        score: this.score,
        wave: this.wave,
        maxCombo: this.maxCombo
      });

      this.cb.onGameOver?.({
        score: this.score,
        wave: this.wave,
        maxCombo: this.maxCombo,
        kills: this.kills,
        parries: this.parries,
        scrollDataUrl
      });
    }

    exportCurrentScroll() {
      return this.paper.exportBattleScroll({
        score: this.score,
        wave: this.wave,
        maxCombo: this.maxCombo
      });
    }

    emitHUD() {
      this.cb.onHUD?.({
        score: this.score,
        wave: this.wave,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        shield: this.player.shield,
        stamina: this.player.stamina,
        maxStamina: this.player.maxStamina,
        staminaRegen: this.player.staminaRegen,
        ult: this.player.ult,
        boss: this.bossRef && !this.bossRef.dead ? { hp: this.bossRef.hp, maxHp: this.bossRef.maxHp } : null
      });
    }

    startLoop() {
      this.lastFrame = performance.now();
      const tick = (now) => {
        const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
        this.lastFrame = now;
        this.update(rawDt);
        this.render();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    update(rawDt) {
      this.time += rawDt;

      // Title attract ambient ink strokes
      if (this.state === "title") {
        this.paper.update(rawDt);
        this.fx.update(rawDt);
        this.attractTimer -= rawDt;
        if (this.attractTimer <= 0) {
          this.attractTimer = 2.4 + Math.random() * 1.6;
          const x1 = this.width * (0.15 + Math.random() * 0.7);
          const y1 = this.height * (0.2 + Math.random() * 0.6);
          const ang = (Math.random() - 0.5) * Math.PI;
          const len = 140 + Math.random() * 190;
          const x2 = x1 + Math.cos(ang) * len;
          const y2 = y1 + Math.sin(ang) * len;
          this.fx.addSlash(x1, y1, x2, y2, 24, Math.random() < 0.35 ? "crimson" : "normal");
          this.paper.stampSlashStroke(x1, y1, x2, y2, 22, Math.random() < 0.3, false);
        }
        return;
      }

      if (this.state !== "playing") {
        this.paper.update(rawDt * 0.35);
        this.fx.update(rawDt * 0.35);
        return;
      }

      // Hit-stop freeze frame for juicy sword impacts
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - rawDt);
        this.shakeMag *= Math.pow(0.84, rawDt * 60);
        return;
      }

      // Bullet-time dilation while aiming (drains energy slowly)
      let inBulletTime = false;
      if (this.aiming && this.bulletTimeEnergy > 0.04) {
        inBulletTime = true;
        const drainRate = 0.42 / (1 + this.getBlessingLevel("wind") * 0.35);
        this.bulletTimeEnergy = Math.max(0, this.bulletTimeEnergy - rawDt * drainRate);
      } else if (!this.aiming) {
        this.bulletTimeEnergy = Math.min(1, this.bulletTimeEnergy + rawDt * 0.55);
      }

      const timeScale = inBulletTime ? 0.14 : 1.0;
      const dt = rawDt * timeScale;

      this.paper.update(rawDt);
      this.fx.update(rawDt * (inBulletTime ? 0.42 : 1));
      this.shakeMag *= Math.pow(0.82, rawDt * 60);
      if (this.shakeMag < 0.25) this.shakeMag = 0;

      // Combo decay
      if (this.combo > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.combo = 0;
          this.cb.onCombo?.(0);
        }
      }

      // Player update
      this.player.update(dt, this.width, this.height, inBulletTime);

      // Delayed Echo Slashes (墨影残斩)
      for (let i = this.pendingEchoes.length - 1; i >= 0; i--) {
        const ec = this.pendingEchoes[i];
        ec.delay -= dt;
        if (ec.delay <= 0) {
          this.pendingEchoes.splice(i, 1);
          this.fx.addSlash(ec.x1, ec.y1, ec.x2, ec.y2, ec.width, "echo");
          this.resolveSlashSegment(ec.x1, ec.y1, ec.x2, ec.y2, ec.width, ec.angle, true);
        }
      }

      // Homing Ink Blades (龙吟)
      for (let i = this.homingBlades.length - 1; i >= 0; i--) {
        const hb = this.homingBlades[i];
        hb.update(dt, this.enemies);
        if (hb.dead) {
          this.homingBlades.splice(i, 1);
          continue;
        }
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.dead) continue;
          if (Math.hypot(e.x - hb.x, e.y - hb.y) <= e.radius + 12) {
            hb.dead = true;
            e.hp -= 1;
            e.hitFlash = 0.16;
            if (e.hp <= 0) this.killEnemy(e, Math.atan2(hb.vy, hb.vx));
            else this.fx.spawnInkBurst(e.x, e.y, 8, this.theme.gold, 200, 4);
            break;
          }
        }
      }

      // Wave Spawner
      if (this.waveQueue.length > 0) {
        this.spawnTimer -= dt;
        const activeCap = Math.min(14, 5 + Math.floor(this.wave * 1.1));
        if (this.spawnTimer <= 0 && this.enemies.length < activeCap) {
          const nextType = this.waveQueue.shift();
          this.spawnEnemy(nextType);
          this.spawnTimer = Math.max(0.32, 0.92 - this.wave * 0.045);
        }
      }

      // Enemies update & collision with player
      const spawnProj = (x, y, vx, vy, reflected) => {
        this.projectiles.push(new INK.Projectile(x, y, vx, vy, reflected));
      };

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.dead) {
          this.enemies.splice(i, 1);
          continue;
        }
        e.update(dt, this.player, this.width, this.height, spawnProj);

        // Collision with player (bombs do not hurt on contact — they are friendly chain props!)
        if (e.type !== "bomb") {
          const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
          if (d < e.radius + this.player.radius - 4) {
            this.damagePlayer(e.x, e.y);
          }
        }
      }

      // Projectiles update & collisions
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.update(dt);
        if (
          pr.dead ||
          pr.x < -60 ||
          pr.x > this.width + 60 ||
          pr.y < -60 ||
          pr.y > this.height + 60
        ) {
          this.projectiles.splice(i, 1);
          continue;
        }

        if (pr.reflected) {
          // Reflected orb tears through enemies!
          for (let j = 0; j < this.enemies.length; j++) {
            const e = this.enemies[j];
            if (e.dead) continue;
            if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.radius + pr.radius + 5) {
              if (e.type === "boss") {
                e.hp -= 3;
                e.hitFlash = 0.25;
                pr.dead = true;
                this.fx.addShockwave(pr.x, pr.y, 70, this.theme.gold, 4);
                if (e.hp <= 0) this.killEnemy(e, Math.atan2(pr.vy, pr.vx));
              } else {
                this.killEnemy(e, Math.atan2(pr.vy, pr.vx));
              }
            }
          }
        } else {
          // Enemy orb hits player
          if (Math.hypot(pr.x - this.player.x, pr.y - this.player.y) <= pr.radius + this.player.radius - 3) {
            pr.dead = true;
            this.damagePlayer(pr.x, pr.y);
          }
        }
      }

      // Check Wave Completion
      if (this.waveQueue.length === 0 && this.enemies.length === 0) {
        this.waveClearedWait += rawDt;
        if (this.waveClearedWait >= 0.65) {
          this.waveClearedWait = 0;
          // Offer Roguelite Scroll Blessing every 2 waves (Wave 2, 4, 6...) or after every Boss (Wave 5, 10...)
          const choices = this.getBlessingChoices();
          if ((this.wave % 2 === 0 || this.wave % 5 === 0) && choices.length > 0) {
            this.state = "blessing";
            this.aiming = false;
            this.pointerId = null;
            INK.sound.setBulletTime(false);
            this.cb.onBulletTime?.(false);
            this.cb.onShowBlessings?.(choices, this.wave);
          } else {
            this.startWave(this.wave + 1);
          }
        }
      }

      this.emitHUD();
    }

    render() {
      const ctx = this.ctx;
      const t = this.theme;

      ctx.save();
      if (this.shakeMag > 0.3) {
        const sx = (Math.random() - 0.5) * this.shakeMag;
        const sy = (Math.random() - 0.5) * this.shakeMag;
        ctx.translate(sx, sy);
      }

      // 1. Xuan Paper + Mountains + Persistent Ink Stains + Petals
      this.paper.render(ctx);

      if (this.state === "title") {
        this.fx.render(ctx, t);
        ctx.restore();
        return;
      }

      // 2. Aiming Trajectory Guide (when holding in Bullet-Time)
      if (this.aiming && this.state === "playing") {
        this.renderAimGuide(ctx, t);
      }

      // 3. Enemies
      for (let i = 0; i < this.enemies.length; i++) {
        this.enemies[i].render(ctx, t, this.time);
      }

      // 4. Projectiles & Homing Blades
      for (let i = 0; i < this.projectiles.length; i++) {
        this.projectiles[i].render(ctx, t);
      }
      for (let i = 0; i < this.homingBlades.length; i++) {
        this.homingBlades[i].render(ctx, t);
      }

      // 5. Player
      this.player.render(ctx, t, this.time);

      // 6. Slashes, Split Halves, Ink Bursts, Shockwaves, Dragon, Floating Seals
      this.fx.render(ctx, t);

      ctx.restore();
    }

    renderAimGuide(ctx, t) {
      const px = this.player.x;
      const py = this.player.y;
      const tx = this.aimTarget.x;
      const ty = this.aimTarget.y;
      const range = this.getDashRange();
      const slashW = this.getSlashWidth();

      ctx.save();

      // Subtle max dash range ink circle
      ctx.strokeStyle = t.inkGhost;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(px, py, range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Bullet-time focus gauge arc around player
      ctx.strokeStyle = t.vermilion;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, this.player.radius + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.bulletTimeEnergy);
      ctx.stroke();

      // Highlight enemies & projectiles that WILL be sliced!
      const halfHit = slashW * 0.62;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead) continue;
        if (INK.pointToSegmentDist(e.x, e.y, px, py, tx, ty) <= halfHit + e.radius) {
          ctx.strokeStyle = t.vermilion;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.radius + 8, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      for (let i = 0; i < this.projectiles.length; i++) {
        const pr = this.projectiles[i];
        if (pr.dead || pr.reflected) continue;
        if (INK.pointToSegmentDist(pr.x, pr.y, px, py, tx, ty) <= halfHit + pr.radius + 10) {
          ctx.strokeStyle = t.gold;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, pr.radius + 9, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Broad preview corridor + crisp red aim thread
      ctx.strokeStyle = t.vermilion;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = slashW;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.globalAlpha = 0.88;
      ctx.strokeStyle = t.aimLine;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Target Reticle (generous 32px halo so visible even under a mobile fingertip!)
      ctx.strokeStyle = t.vermilion;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, 30, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = t.vermilion;
      ctx.beginPath();
      ctx.arc(tx, ty, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  INK.GameEngine = GameEngine;
})(window);
