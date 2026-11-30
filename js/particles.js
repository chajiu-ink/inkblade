/* ==========================================================================
   INKBLADE · 断墨一闪 — Ink Particles, Slash Ribbons, Split Halves & Stamps
   ========================================================================== */
(function (global) {
  const INK = (global.INK = global.INK || {});

  class FXSystem {
    constructor() {
      this.particles = [];
      this.slashes = [];
      this.shockwaves = [];
      this.splitHalves = [];
      this.floatingTexts = [];
      this.dragons = [];
    }

    clear() {
      this.particles.length = 0;
      this.slashes.length = 0;
      this.shockwaves.length = 0;
      this.splitHalves.length = 0;
      this.floatingTexts.length = 0;
      this.dragons.length = 0;
    }

    addSlash(x1, y1, x2, y2, width, kind = "normal") {
      this.slashes.push({
        x1, y1, x2, y2,
        width,
        kind, // normal | crimson | gold | echo
        life: 0,
        maxLife: kind === "echo" ? 0.42 : 0.34
      });
    }

    addShockwave(x, y, maxR, color, lineWidth = 4) {
      this.shockwaves.push({
        x, y,
        r: 8,
        maxR,
        color,
        lineWidth,
        life: 0,
        maxLife: 0.36
      });
    }

    addText(x, y, text, color, scale = 1, isStamp = false) {
      this.floatingTexts.push({
        x, y,
        vy: isStamp ? -26 : -52,
        text,
        color,
        scale,
        isStamp,
        life: 0,
        maxLife: isStamp ? 0.95 : 0.72
      });
    }

    spawnInkBurst(x, y, count, color, speed = 260, sizeMax = 6) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.25 + Math.random() * 0.95);
        this.particles.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 1.8 + Math.random() * sizeMax,
          color,
          drag: 0.91 + Math.random() * 0.05,
          life: 0,
          maxLife: 0.28 + Math.random() * 0.38
        });
      }
    }

    // Visually slice an enemy into two drifting halves perpendicular to slash angle!
    spawnSplitHalves(x, y, radius, slashAngle, color, accentColor) {
      const nx = -Math.sin(slashAngle);
      const ny = Math.cos(slashAngle);
      for (const side of [-1, 1]) {
        const spd = 85 + Math.random() * 65;
        this.splitHalves.push({
          x: x + nx * side * 3,
          y: y + ny * side * 3,
          vx: nx * side * spd + Math.cos(slashAngle) * 40,
          vy: ny * side * spd + Math.sin(slashAngle) * 40,
          radius,
          angle: slashAngle,
          spin: side * (1.8 + Math.random() * 2.2),
          side,
          color,
          accentColor,
          life: 0,
          maxLife: 0.56
        });
      }
    }

    spawnDragonSweep(w, h) {
      // Sweeps a sinuous calligraphy dragon diagonally across the screen
      const pts = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        pts.push({
          x: -w * 0.12 + u * w * 1.24,
          y: h * 0.76 - u * h * 0.52 + Math.sin(u * Math.PI * 3.2) * h * 0.16
        });
      }
      this.dragons.push({
        pts,
        progress: 0,
        life: 0,
        maxLife: 1.15
      });
    }

    update(dt) {
      // Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const damp = Math.pow(p.drag, dt * 60);
        p.vx *= damp;
        p.vy *= damp;
      }

      // Slashes
      for (let i = this.slashes.length - 1; i >= 0; i--) {
        const s = this.slashes[i];
        s.life += dt;
        if (s.life >= s.maxLife) this.slashes.splice(i, 1);
      }

      // Shockwaves
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.life += dt;
        if (sw.life >= sw.maxLife) {
          this.shockwaves.splice(i, 1);
          continue;
        }
        const t = sw.life / sw.maxLife;
        sw.r = 8 + (sw.maxR - 8) * (1 - Math.pow(1 - t, 3));
      }

      // Split Halves
      for (let i = this.splitHalves.length - 1; i >= 0; i--) {
        const sh = this.splitHalves[i];
        sh.life += dt;
        if (sh.life >= sh.maxLife) {
          this.splitHalves.splice(i, 1);
          continue;
        }
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.vx *= Math.pow(0.92, dt * 60);
        sh.vy *= Math.pow(0.92, dt * 60);
        sh.angle += sh.spin * dt;
      }

      // Floating texts
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.life += dt;
        if (ft.life >= ft.maxLife) {
          this.floatingTexts.splice(i, 1);
          continue;
        }
        ft.y += ft.vy * dt;
        ft.vy *= Math.pow(0.95, dt * 60);
      }

      // Ink Dragon Ultimate Visual
      for (let i = this.dragons.length - 1; i >= 0; i--) {
        const d = this.dragons[i];
        d.life += dt;
        d.progress = Math.min(1, d.life / 0.45);
        if (d.life >= d.maxLife) this.dragons.splice(i, 1);
      }
    }

    render(ctx, theme) {
      // 1. Shockwaves
      for (let i = 0; i < this.shockwaves.length; i++) {
        const sw = this.shockwaves[i];
        const alpha = 1 - sw.life / sw.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = sw.lineWidth * (0.3 + alpha * 0.7);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Cut-in-half enemy geometry
      for (let i = 0; i < this.splitHalves.length; i++) {
        const sh = this.splitHalves[i];
        const alpha = 1 - sh.life / sh.maxLife;
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.angle);
        ctx.globalAlpha = alpha;

        ctx.fillStyle = sh.color;
        ctx.beginPath();
        if (sh.side > 0) {
          ctx.arc(0, 0, sh.radius, 0, Math.PI);
        } else {
          ctx.arc(0, 0, sh.radius, Math.PI, Math.PI * 2);
        }
        ctx.closePath();
        ctx.fill();

        // Glowing hot cut edge
        ctx.strokeStyle = sh.accentColor;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-sh.radius, 0);
        ctx.lineTo(sh.radius, 0);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Calligraphic Slash Ribbons
      for (let i = 0; i < this.slashes.length; i++) {
        const s = this.slashes[i];
        const p = s.life / s.maxLife;
        const alpha = Math.pow(1 - p, 1.5);
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const dist = Math.hypot(dx, dy);
        if (dist < 2) continue;
        const ang = Math.atan2(dy, dx);
        const w = s.width * (0.28 + (1 - p) * 0.72);

        ctx.save();
        ctx.translate(s.x1, s.y1);
        ctx.rotate(ang);
        ctx.globalAlpha = alpha;

        // Outer calligraphy aura
        ctx.fillStyle =
          s.kind === "gold"
            ? theme.gold
            : s.kind === "crimson" || s.kind === "echo"
            ? theme.slashCrimson
            : theme.slashEdge;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(dist * 0.35, -w * 0.65, dist * 0.75, -w * 0.25);
        ctx.lineTo(dist + 18, 0);
        ctx.quadraticCurveTo(dist * 0.75, w * 0.25, dist * 0.35, w * 0.65);
        ctx.closePath();
        ctx.fill();

        // Razor white/ivory core flash
        if (p < 0.65) {
          ctx.fillStyle = theme.slashCore;
          const cw = w * 0.28 * (1 - p / 0.65);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(dist * 0.5, -cw, dist + 14, 0);
          ctx.quadraticCurveTo(dist * 0.5, cw, 0, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Ink Dragon Ultimate Brush Sweep
      for (let i = 0; i < this.dragons.length; i++) {
        const d = this.dragons[i];
        const alpha = d.life < 0.55 ? 1 : Math.max(0, 1 - (d.life - 0.55) / (d.maxLife - 0.55));
        const endIdx = Math.max(2, Math.floor(d.progress * d.pts.length));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Outer vermilion/gold glow
        ctx.strokeStyle = theme.vermilion;
        ctx.lineWidth = 44 * alpha;
        ctx.beginPath();
        for (let k = 0; k < endIdx; k++) {
          const pt = d.pts[k];
          if (k === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // Dark calligraphy dragon spine
        ctx.strokeStyle = theme.ink;
        ctx.lineWidth = 24 * alpha;
        ctx.stroke();

        // Gold core calligraphy thread
        ctx.strokeStyle = theme.gold;
        ctx.lineWidth = 6 * alpha;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Particles
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const alpha = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.35 + alpha * 0.65), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Floating Calligraphic Popups / Seals
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        const p = ft.life / ft.maxLife;
        const alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
        const popScale = p < 0.14 ? 0.6 + (p / 0.14) * 0.55 : 1.15 - Math.min(0.15, (p - 0.14) * 0.6);

        ctx.save();
        ctx.translate(ft.x, ft.y);
        ctx.scale(ft.scale * popScale, ft.scale * popScale);
        ctx.globalAlpha = alpha;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        if (ft.isStamp) {
          ctx.font = '900 22px "STKaiti", "KaiTi", "Songti SC", serif';
          const tw = Math.max(46, ctx.measureText(ft.text).width + 18);
          ctx.fillStyle = theme.vermilion;
          ctx.beginPath();
          ctx.roundRect(-tw / 2, -16, tw, 32, 6);
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 244, 232, 0.55)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = "#fff8ee";
          ctx.fillText(ft.text, 0, 1);
        } else {
          ctx.font = '800 19px "STKaiti", "KaiTi", "Songti SC", serif';
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, 0, 0);
        }
        ctx.restore();
      }
    }
  }

  INK.FXSystem = FXSystem;
})(window);
