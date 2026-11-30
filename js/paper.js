/* ==========================================================================
   INKBLADE · 断墨一闪 — Procedural Xuan Paper, Ink Mountains & Battle Scroll
   ========================================================================== */
(function (global) {
  const INK = (global.INK = global.INK || {});

  class PaperBackdrop {
    constructor() {
      this.width = 1;
      this.height = 1;
      this.themeId = "xuan";

      // Static textured Xuan Paper + Sumi-e Mountain offscreen layer
      this.bgCanvas = document.createElement("canvas");
      this.bgCtx = this.bgCanvas.getContext("2d");

      // Persistent Battle Ink Stain layer (records slashes & splatters!)
      this.stainCanvas = document.createElement("canvas");
      this.stainCtx = this.stainCanvas.getContext("2d");

      // Drifting ambient petals / gold leaf
      this.drifters = [];
      this.fadeTick = 0;
    }

    resize(w, h, themeId) {
      const prevW = this.width;
      const prevH = this.height;
      this.width = Math.max(1, Math.floor(w));
      this.height = Math.max(1, Math.floor(h));
      this.themeId = themeId || this.themeId;

      // Preserve existing battle stains nicely on resize
      let snapshot = null;
      if (this.stainCanvas.width > 1 && this.stainCanvas.height > 1 && (prevW !== this.width || prevH !== this.height)) {
        snapshot = document.createElement("canvas");
        snapshot.width = this.stainCanvas.width;
        snapshot.height = this.stainCanvas.height;
        snapshot.getContext("2d").drawImage(this.stainCanvas, 0, 0);
      }

      this.bgCanvas.width = this.width;
      this.bgCanvas.height = this.height;
      this.stainCanvas.width = this.width;
      this.stainCanvas.height = this.height;

      this.rebuildPaper();

      if (snapshot) {
        this.stainCtx.drawImage(snapshot, 0, 0, this.width, this.height);
      }

      this.initDrifters();
    }

    setTheme(themeId) {
      if (this.themeId === themeId) return;
      this.themeId = themeId;
      this.rebuildPaper();
    }

    clearStains() {
      this.stainCtx.clearRect(0, 0, this.width, this.height);
    }

    initDrifters() {
      const count = Math.min(34, Math.max(16, Math.floor((this.width * this.height) / 36000)));
      this.drifters = [];
      for (let i = 0; i < count; i++) {
        this.drifters.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          size: 2.2 + Math.random() * 4.5,
          vx: -10 - Math.random() * 18,
          vy: 8 + Math.random() * 16,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 1.8,
          kind: Math.random() < 0.55 ? "petal" : "gold"
        });
      }
    }

    rebuildPaper() {
      const ctx = this.bgCtx;
      const w = this.width;
      const h = this.height;
      const t = INK.THEMES[this.themeId];

      // 1. Base gradient wash
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.35, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.82);
      grad.addColorStop(0, t.paperBg);
      grad.addColorStop(1, t.paperWarm);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 2. Subtle organic Xuan paper fibers & aged mottling
      ctx.save();
      const fiberCount = Math.min(550, Math.floor((w * h) / 2600));
      ctx.strokeStyle = t.paperFiber;
      ctx.lineWidth = 1;
      for (let i = 0; i < fiberCount; i++) {
        const fx = Math.random() * w;
        const fy = Math.random() * h;
        const len = 8 + Math.random() * 28;
        const ang = (Math.random() - 0.5) * 0.6;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
        ctx.stroke();
      }

      // Soft ink wash clouds
      for (let i = 0; i < 6; i++) {
        const cx = Math.random() * w;
        const cy = Math.random() * h * 0.72;
        const r = Math.min(w, h) * (0.18 + Math.random() * 0.25);
        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        cg.addColorStop(0, t.paperFiber);
        cg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Vermilion / Gold Sun Moon Disk in Upper Third
      const sunR = Math.min(w, h) * 0.145;
      const sunX = w * 0.74;
      const sunY = h * 0.24;
      const sunGrad = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR * 1.15);
      sunGrad.addColorStop(0, t.sunColor);
      sunGrad.addColorStop(0.82, t.sunColor);
      sunGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // 4. Layered Sumi-e Mountains (远山含黛)
      this.drawMountainLayer(ctx, w, h, h * 0.73, h * 0.14, 0.0032, 1.3, t.mountainFar);
      this.drawMountainLayer(ctx, w, h, h * 0.81, h * 0.11, 0.0052, 4.1, t.mountainMid);
      this.drawMountainLayer(ctx, w, h, h * 0.89, h * 0.075, 0.0076, 8.7, t.mountainNear);

      // 5. Minimalist Ink Bamboo Silhouette at Left Corner
      this.drawBambooAccent(ctx, w, h, t);
    }

    drawMountainLayer(ctx, w, h, baseY, amp, freq, seed, color) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, h);
      const step = Math.max(8, Math.floor(w / 80));
      for (let x = 0; x <= w + step; x += step) {
        const y =
          baseY -
          Math.sin(x * freq + seed) * amp * 0.65 -
          Math.sin(x * freq * 2.13 + seed * 1.7) * amp * 0.35 -
          Math.cos(x * freq * 0.52 + seed * 0.6) * amp * 0.4;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();

      const mg = ctx.createLinearGradient(0, baseY - amp * 1.4, 0, h);
      mg.addColorStop(0, color);
      mg.addColorStop(0.75, color);
      mg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.restore();
    }

    drawBambooAccent(ctx, w, h, t) {
      ctx.save();
      ctx.strokeStyle = t.mountainMid;
      ctx.fillStyle = t.mountainMid;
      ctx.lineCap = "round";

      const stalks = [
        { x: w * 0.045, lean: 18, height: h * 0.42, width: 4.5 },
        { x: w * 0.085, lean: 28, height: h * 0.31, width: 3.2 }
      ];

      stalks.forEach((s) => {
        const segs = 5;
        let cx = s.x;
        let cy = h;
        for (let i = 0; i < segs; i++) {
          const nx = cx + s.lean / segs;
          const ny = cy - s.height / segs;
          ctx.lineWidth = Math.max(1.5, s.width - i * 0.55);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          // Bamboo node & slender leaf strokes
          if (i >= 1) {
            for (let l = 0; l < 2; l++) {
              const dir = l === 0 ? 1 : -0.6;
              const angle = -0.35 + l * 0.55 + i * 0.06;
              const len = 26 + (segs - i) * 5;
              ctx.save();
              ctx.translate(nx, ny);
              ctx.rotate(angle * dir);
              ctx.beginPath();
              ctx.ellipse(len * 0.5, 0, len * 0.5, 2.4, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
          cx = nx;
          cy = ny;
        }
      });
      ctx.restore();
    }

    // Paint an authentic calligraphic sword stroke onto the persistent stain layer!
    stampSlashStroke(x1, y1, x2, y2, width, isCrimson, isGold) {
      const ctx = this.stainCtx;
      const t = INK.THEMES[this.themeId];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) return;
      const angle = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(x1, y1);
      ctx.rotate(angle);

      // Tapered brush stroke body
      ctx.fillStyle = isGold ? t.stainGold : isCrimson ? t.stainAccent : t.stainInk;
      const halfW = Math.max(2.5, width * 0.35);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(dist * 0.25, -halfW, dist * 0.65, -halfW * 0.55);
      ctx.lineTo(dist, 0);
      ctx.quadraticCurveTo(dist * 0.65, halfW * 0.55, dist * 0.25, halfW);
      ctx.closePath();
      ctx.fill();

      // Dry-brush "飞白" bristles
      ctx.strokeStyle = isGold ? t.stainGold : isCrimson ? t.stainAccent : t.stainInk;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        const offset = (i - 1) * halfW * 0.65;
        ctx.beginPath();
        ctx.moveTo(dist * (0.1 + i * 0.06), offset);
        ctx.lineTo(dist * (0.85 + Math.random() * 0.14), offset * 0.5);
        ctx.stroke();
      }

      // Scattered ink droplets along stroke
      const drops = Math.min(12, Math.floor(dist / 36));
      for (let i = 0; i < drops; i++) {
        const px = dist * (0.15 + Math.random() * 0.85);
        const py = (Math.random() - 0.5) * halfW * 3.8;
        const r = 1 + Math.random() * 2.8;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Paint an organic sumi-e ink splatter on enemy kill
    stampSplatter(x, y, radius, accent = false) {
      const ctx = this.stainCtx;
      const t = INK.THEMES[this.themeId];
      ctx.save();
      ctx.fillStyle = accent ? t.stainAccent : t.stainInk;

      // Central irregular ink blot
      const blobs = 5 + Math.floor(Math.random() * 4);
      for (let i = 0; i < blobs; i++) {
        const ang = (Math.PI * 2 * i) / blobs + Math.random() * 0.5;
        const d = Math.random() * radius * 0.45;
        const r = radius * (0.18 + Math.random() * 0.25);
        ctx.beginPath();
        ctx.arc(x + Math.cos(ang) * d, y + Math.sin(ang) * d, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Flung micro droplets
      const flung = 8 + Math.floor(Math.random() * 7);
      for (let i = 0; i < flung; i++) {
        const ang = Math.random() * Math.PI * 2;
        const d = radius * (0.5 + Math.random() * 1.45);
        const r = 1 + Math.random() * 3.1;
        ctx.beginPath();
        ctx.arc(x + Math.cos(ang) * d, y + Math.sin(ang) * d, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    update(dt) {
      const w = this.width;
      const h = this.height;

      for (let i = 0; i < this.drifters.length; i++) {
        const p = this.drifters[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        if (p.x < -12) p.x = w + 12;
        if (p.y > h + 12) {
          p.y = -12;
          p.x = Math.random() * w;
        }
      }

      // Very gentle fade every ~0.35s so the canvas stays readable yet rich with ink history
      this.fadeTick += dt;
      if (this.fadeTick >= 0.45) {
        this.fadeTick = 0;
        this.stainCtx.save();
        this.stainCtx.globalCompositeOperation = "destination-out";
        this.stainCtx.fillStyle = "rgba(0, 0, 0, 0.014)";
        this.stainCtx.fillRect(0, 0, w, h);
        this.stainCtx.restore();
      }
    }

    render(ctx) {
      ctx.drawImage(this.bgCanvas, 0, 0);
      ctx.drawImage(this.stainCanvas, 0, 0);

      // Ambient drifting petals & gold flakes
      const t = INK.THEMES[this.themeId];
      for (let i = 0; i < this.drifters.length; i++) {
        const p = this.drifters[i];
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.kind === "petal" ? t.petals : t.goldFleck;
        ctx.beginPath();
        if (p.kind === "petal") {
          ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
        } else {
          ctx.rect(-p.size * 0.45, -p.size * 0.45, p.size * 0.9, p.size * 0.9);
        }
        ctx.fill();
        ctx.restore();
      }
    }

    // Export a museum-framed Battle Ink Scroll PNG with red seal & calligraphy!
    exportBattleScroll(stats) {
      const out = document.createElement("canvas");
      const pad = 42;
      const bottomBar = 72;
      out.width = this.width + pad * 2;
      out.height = this.height + pad * 2 + bottomBar;
      const ctx = out.getContext("2d");
      const t = INK.THEMES[this.themeId];

      // Outer mounting silk border
      ctx.fillStyle = this.themeId === "xuan" ? "#dfd1b7" : "#080a0f";
      ctx.fillRect(0, 0, out.width, out.height);

      // Inner frame line
      ctx.strokeStyle = this.themeId === "xuan" ? "rgba(65, 50, 35, 0.35)" : "rgba(226, 181, 84, 0.38)";
      ctx.lineWidth = 2;
      ctx.strokeRect(pad - 8, pad - 8, this.width + 16, this.height + 16);

      // Composite paper + persistent battle strokes
      ctx.drawImage(this.bgCanvas, pad, pad);
      ctx.drawImage(this.stainCanvas, pad, pad);

      // Vertical Calligraphy Signature in top-left of scroll
      ctx.save();
      ctx.fillStyle = t.ink;
      ctx.font = '700 28px "STKaiti", "KaiTi", "Songti SC", Georgia, serif';
      const titleChars = ["断", "墨", "一", "闪"];
      titleChars.forEach((ch, idx) => {
        ctx.fillText(ch, pad + 24, pad + 52 + idx * 34);
      });

      // Red artist chop seal under title
      const sealX = pad + 23;
      const sealY = pad + 178;
      ctx.fillStyle = t.vermilion;
      ctx.fillRect(sealX, sealY, 28, 28);
      ctx.strokeStyle = "rgba(255,245,235,0.5)";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(sealX + 2.5, sealY + 2.5, 23, 23);
      ctx.fillStyle = "#fff6ec";
      ctx.font = '700 15px "STKaiti", "KaiTi", serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("墨", sealX + 14, sealY + 14.5);
      ctx.restore();

      // Bottom inscription strip
      ctx.save();
      ctx.fillStyle = t.ink;
      ctx.font = '600 20px "STKaiti", "KaiTi", "Songti SC", serif';
      ctx.textBaseline = "middle";
      const footerY = pad + this.height + bottomBar * 0.56;
      const waveCn = INK.toChineseNum(stats.wave || 1);
      const rank = INK.getComboRank(stats.maxCombo || 1);
      ctx.fillText(
        `卷${waveCn} · 斩意 ${stats.score || 0} · 极连 ${stats.maxCombo || 0}（${rank}）`,
        pad,
        footerY
      );

      ctx.textAlign = "right";
      ctx.fillStyle = t.inkSoft;
      ctx.font = '500 15px "STKaiti", "KaiTi", serif';
      ctx.fillText("INKBLADE · 战墨真迹", pad + this.width, footerY);
      ctx.restore();

      return out.toDataURL("image/png");
    }
  }

  INK.PaperBackdrop = PaperBackdrop;
})(window);
