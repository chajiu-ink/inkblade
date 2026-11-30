/* ==========================================================================
   INKBLADE · 断墨一闪 — Player, Enemies, Projectiles, Echoes & Ink Boss
   ========================================================================== */
(function (global) {
  const INK = (global.INK = global.INK || {});

  // Helper: distance from point (px, py) to segment (x1, y1)-(x2, y2)
  INK.pointToSegmentDist = function (px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const wx = px - x1;
    const wy = py - y1;
    const c1 = vx * wx + vy * wy;
    if (c1 <= 0) return Math.hypot(px - x1, py - y1);
    const c2 = vx * vx + vy * vy;
    if (c2 <= c1) return Math.hypot(px - x2, py - y2);
    const b = c1 / c2;
    const bx = x1 + b * vx;
    const by = y1 + b * vy;
    return Math.hypot(px - bx, py - by);
  };

  class Player {
    constructor(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.radius = 16;
      this.facing = 0;
      this.hp = 5;
      this.maxHp = 5;
      this.shield = false;
      this.invuln = 0;
      this.dashInvuln = 0;

      // Ink Stamina (charges)
      this.maxStamina = 3;
      this.stamina = 3;
      this.staminaRegen = 0;

      // Ultimate gauge (0..100)
      this.ult = 0;

      // Scarf trail points
      this.scarf = [];
      for (let i = 0; i < 10; i++) {
        this.scarf.push({ x, y });
      }
    }

    reset(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.hp = 5;
      this.maxHp = 5;
      this.shield = false;
      this.invuln = 0;
      this.dashInvuln = 0;
      this.maxStamina = 3;
      this.stamina = 3;
      this.staminaRegen = 0;
      this.ult = 0;
      this.scarf = [];
      for (let i = 0; i < 10; i++) this.scarf.push({ x, y });
    }

    update(dt, w, h, bulletTime) {
      if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
      if (this.dashInvuln > 0) this.dashInvuln = Math.max(0, this.dashInvuln - dt);

      // Gentle momentum glide after dashing
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const damp = Math.pow(0.86, dt * 60);
      this.vx *= damp;
      this.vy *= damp;

      // Keep cleanly inside arena padding
      const pad = 26;
      if (this.x < pad) { this.x = pad; this.vx = Math.abs(this.vx) * 0.3; }
      if (this.x > w - pad) { this.x = w - pad; this.vx = -Math.abs(this.vx) * 0.3; }
      if (this.y < pad + 42) { this.y = pad + 42; this.vy = Math.abs(this.vy) * 0.3; }
      if (this.y > h - pad - 42) { this.y = h - pad - 42; this.vy = -Math.abs(this.vy) * 0.3; }

      // Stamina passive regeneration (slower during bullet time)
      if (this.stamina < this.maxStamina) {
        const rate = bulletTime ? 0.32 : 0.92;
        this.staminaRegen += dt * rate;
        if (this.staminaRegen >= 1) {
          this.staminaRegen -= 1;
          this.stamina = Math.min(this.maxStamina, this.stamina + 1);
        }
      } else {
        this.staminaRegen = 0;
      }

      // Flowing calligraphy scarf physics
      this.scarf[0].x = this.x;
      this.scarf[0].y = this.y;
      for (let i = 1; i < this.scarf.length; i++) {
        const prev = this.scarf[i - 1];
        const cur = this.scarf[i];
        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const segLen = 5.5;
        if (d > segLen) {
          cur.x = prev.x + (dx / d) * segLen;
          cur.y = prev.y + (dy / d) * segLen;
        }
        // Subtle wind flutter
        cur.x -= 10 * dt;
        cur.y += Math.sin(performance.now() * 0.006 + i * 0.8) * 9 * dt;
      }
    }

    render(ctx, theme, time) {
      ctx.save();

      // Blink briefly when hurt invulnerable
      if (this.invuln > 0 && Math.floor(this.invuln * 18) % 2 === 0) {
        ctx.globalAlpha = 0.45;
      }

      // 1. Flowing Vermilion Scarf
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 1; i < this.scarf.length; i++) {
        const p0 = this.scarf[i - 1];
        const p1 = this.scarf[i];
        const frac = 1 - i / this.scarf.length;
        ctx.strokeStyle = theme.playerScarf;
        ctx.lineWidth = Math.max(1.5, 7 * frac);
        ctx.globalAlpha = 0.88 * frac;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Subtle Breathing Ink Aura Ring
      const pulse = 1 + Math.sin(time * 4.5) * 0.08;
      ctx.strokeStyle = this.shield ? theme.gold : theme.playerRing;
      ctx.lineWidth = this.shield ? 2.6 : 1.4;
      ctx.beginPath();
      ctx.arc(this.x, this.y, (this.radius + 7) * pulse, 0, Math.PI * 2);
      ctx.stroke();

      if (this.shield) {
        ctx.strokeStyle = theme.gold;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 3. Bamboo-Hat Swordsman Silhouette (斗笠墨客)
      ctx.translate(this.x, this.y);
      ctx.rotate(this.facing);

      // Sheathed katana sticking cleanly across back
      ctx.strokeStyle = theme.gold;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-21, -7);
      ctx.lineTo(18, 8);
      ctx.stroke();

      // Conical Bamboo Hat (top-down calligraphy disc)
      ctx.fillStyle = theme.playerCore;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();

      // Hat rim ring & vermilion crown knot
      ctx.strokeStyle = theme.gold;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius - 2.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = theme.vermilion;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Forward direction glint
      ctx.fillStyle = theme.slashCore;
      ctx.beginPath();
      ctx.arc(this.radius * 0.55, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  class Enemy {
    constructor(type, x, y, wave) {
      this.type = type; // crow | shield | archer | bomb | boss
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0;
      this.age = 0;
      this.dead = false;
      this.hitFlash = 0;
      this.shieldBroken = false;

      const speedScale = 1 + Math.min(0.85, (wave - 1) * 0.065);

      if (type === "crow") {
        this.radius = 16;
        this.hp = 1;
        this.maxHp = 1;
        this.speed = (108 + Math.random() * 28) * speedScale;
        this.score = 100;
      } else if (type === "shield") {
        this.radius = 21;
        this.hp = 2;
        this.maxHp = 2;
        this.speed = 68 * speedScale;
        this.score = 220;
      } else if (type === "archer") {
        this.radius = 19;
        this.hp = 1;
        this.maxHp = 1;
        this.speed = 58 * speedScale;
        this.score = 180;
        this.fireTimer = 1.3 + Math.random() * 0.9;
        this.telegraph = 0;
        this.aimAngle = 0;
      } else if (type === "bomb") {
        this.radius = 18;
        this.hp = 1;
        this.maxHp = 1;
        this.speed = 32;
        this.score = 150;
      } else if (type === "boss") {
        this.radius = 34;
        this.hp = 10 + Math.floor(wave * 1.6);
        this.maxHp = this.hp;
        this.speed = 92 + wave * 2.5;
        this.score = 1500;
        this.fireTimer = 2.0;
        this.dashCooldown = 3.6;
        this.segments = [];
        for (let i = 0; i < 12; i++) {
          this.segments.push({ x, y });
        }
      }
    }

    update(dt, player, w, h, spawnProjectile) {
      this.age += dt;
      if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);

      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const dist = Math.hypot(dx, dy) || 1;
      const targetAngle = Math.atan2(dy, dx);

      if (this.type === "crow") {
        // Swooping ink crow with sinusoidal weave
        const weave = Math.sin(this.age * 5.2 + this.x * 0.02) * 0.48;
        const moveAng = targetAngle + weave;
        this.angle = moveAng;
        this.vx = Math.cos(moveAng) * this.speed;
        this.vy = Math.sin(moveAng) * this.speed;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
      } else if (this.type === "shield") {
        // Slowly rotates bronze shield toward player
        let diff = targetAngle - this.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.angle += Math.sign(diff) * Math.min(Math.abs(diff), 2.3 * dt);
        this.x += Math.cos(targetAngle) * this.speed * dt;
        this.y += Math.sin(targetAngle) * this.speed * dt;
      } else if (this.type === "archer") {
        // Maintains medium orbit distance, telegraphs, then fires parryable orb
        const idealDist = Math.min(w, h) * 0.34;
        let moveX = 0, moveY = 0;
        if (dist > idealDist + 35) {
          moveX = dx / dist;
          moveY = dy / dist;
        } else if (dist < idealDist - 40) {
          moveX = -dx / dist;
          moveY = -dy / dist;
        } else {
          // Orbit sideways
          moveX = -dy / dist * 0.7;
          moveY = dx / dist * 0.7;
        }
        const moveFactor = this.telegraph > 0 ? 0.2 : 1;
        this.x += moveX * this.speed * moveFactor * dt;
        this.y += moveY * this.speed * moveFactor * dt;

        // Keep gently inside bounds
        this.x = Math.max(30, Math.min(w - 30, this.x));
        this.y = Math.max(70, Math.min(h - 70, this.y));

        this.fireTimer -= dt;
        if (this.fireTimer <= 0.95 && this.fireTimer > 0) {
          this.telegraph = 1 - this.fireTimer / 0.95;
          if (this.telegraph < 0.75) this.aimAngle = targetAngle;
        } else if (this.fireTimer <= 0) {
          this.fireTimer = 2.6 + Math.random() * 0.9;
          this.telegraph = 0;
          spawnProjectile(this.x, this.y, Math.cos(this.aimAngle) * 265, Math.sin(this.aimAngle) * 265, false);
        }
      } else if (this.type === "bomb") {
        // Drifts toward center / player softly, enticing chains
        this.angle += dt * 1.4;
        this.x += (dx / dist) * this.speed * dt;
        this.y += (dy / dist) * this.speed * dt;
      } else if (this.type === "boss") {
        // Sinuous Calligraphy Ink Serpent Boss
        const sway = Math.sin(this.age * 2.1) * 0.72;
        const moveAng = targetAngle + sway;
        this.angle = moveAng;
        this.x += Math.cos(moveAng) * this.speed * dt;
        this.y += Math.sin(moveAng) * this.speed * dt;

        this.x = Math.max(44, Math.min(w - 44, this.x));
        this.y = Math.max(84, Math.min(h - 84, this.y));

        // Update trailing ink serpent spine
        this.segments[0].x = this.x;
        this.segments[0].y = this.y;
        for (let i = 1; i < this.segments.length; i++) {
          const prev = this.segments[i - 1];
          const cur = this.segments[i];
          const sdx = cur.x - prev.x;
          const sdy = cur.y - prev.y;
          const sd = Math.hypot(sdx, sdy) || 0.001;
          const gap = 18;
          if (sd > gap) {
            cur.x = prev.x + (sdx / sd) * gap;
            cur.y = prev.y + (sdy / sd) * gap;
          }
        }

        // Boss fires fan of 3 parryable vermilion orbs
        this.fireTimer -= dt;
        if (this.fireTimer <= 0) {
          this.fireTimer = 2.4;
          for (const offset of [-0.32, 0, 0.32]) {
            const a = targetAngle + offset;
            spawnProjectile(this.x, this.y, Math.cos(a) * 250, Math.sin(a) * 250, false);
          }
        }
      }
    }

    render(ctx, theme, time) {
      ctx.save();

      if (this.type === "boss") {
        // Draw sinuous calligraphic ink serpent segments from tail to head
        for (let i = this.segments.length - 1; i >= 1; i--) {
          const seg = this.segments[i];
          const frac = 1 - i / this.segments.length;
          const r = 10 + frac * 22;
          ctx.fillStyle = this.hitFlash > 0 ? theme.vermilion : theme.ink;
          ctx.beginPath();
          ctx.arc(seg.x, seg.y, r, 0, Math.PI * 2);
          ctx.fill();

          if (i % 3 === 0) {
            ctx.fillStyle = theme.gold;
            ctx.beginPath();
            ctx.arc(seg.x, seg.y, r * 0.32, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Serpent Head
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.fillStyle = this.hitFlash > 0 ? "#ffffff" : theme.ink;
        ctx.beginPath();
        ctx.moveTo(this.radius + 10, 0);
        ctx.quadraticCurveTo(4, -this.radius, -this.radius, -this.radius * 0.55);
        ctx.lineTo(-this.radius * 0.7, 0);
        ctx.lineTo(-this.radius, this.radius * 0.55);
        ctx.quadraticCurveTo(4, this.radius, this.radius + 10, 0);
        ctx.closePath();
        ctx.fill();

        // Horns & Glowing Crimson Eyes
        ctx.strokeStyle = theme.gold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-6, -12);
        ctx.lineTo(-26, -28);
        ctx.moveTo(-6, 12);
        ctx.lineTo(-26, 28);
        ctx.stroke();

        ctx.fillStyle = theme.vermilion;
        ctx.beginPath();
        ctx.arc(8, -9, 4.5, 0, Math.PI * 2);
        ctx.arc(8, 9, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      // Archer laser sight telegraph
      if (this.type === "archer" && this.telegraph > 0) {
        ctx.save();
        ctx.strokeStyle = theme.vermilion;
        ctx.globalAlpha = 0.25 + this.telegraph * 0.65;
        ctx.lineWidth = 1.4 + this.telegraph * 1.6;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(this.x, this.y);
        ctx.lineTo(this.x + Math.cos(this.aimAngle) * 420, this.y + Math.sin(this.aimAngle) * 420);
        ctx.stroke();
        ctx.restore();
      }

      ctx.translate(this.x, this.y);

      if (this.type === "crow") {
        ctx.rotate(this.angle);
        const flap = Math.sin(time * 16 + this.x) * 8;
        ctx.fillStyle = theme.ink;
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.quadraticCurveTo(2, -8, -8, -18 + flap);
        ctx.quadraticCurveTo(-5, -4, -14, 0);
        ctx.quadraticCurveTo(-5, 4, -8, 18 - flap);
        ctx.quadraticCurveTo(2, 8, 18, 0);
        ctx.closePath();
        ctx.fill();

        // Sharp vermilion eye dot
        ctx.fillStyle = theme.vermilion;
        ctx.beginPath();
        ctx.arc(8, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === "shield") {
        ctx.rotate(this.angle);
        // Origami angular body
        ctx.fillStyle = this.hitFlash > 0 ? theme.vermilion : theme.ink;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-4, -17);
        ctx.lineTo(-16, 0);
        ctx.lineTo(-4, 17);
        ctx.closePath();
        ctx.fill();

        // Inner gold emblem
        ctx.strokeStyle = theme.gold;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Front Bronze Shield Arc (if not broken!)
        if (!this.shieldBroken) {
          ctx.strokeStyle = theme.gold;
          ctx.lineWidth = 5.5;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(0, 0, this.radius + 4, -Math.PI * 0.42, Math.PI * 0.42);
          ctx.stroke();
        }
      } else if (this.type === "archer") {
        const bob = Math.sin(time * 5 + this.x) * 3;
        ctx.translate(0, bob);
        // Traditional Vermilion Spirit Lantern
        ctx.fillStyle = theme.vermilion;
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 17, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dark ink caps & ribs
        ctx.fillStyle = theme.ink;
        ctx.fillRect(-8, -19, 16, 4);
        ctx.fillRect(-7, 15, 14, 4);

        ctx.strokeStyle = "rgba(255, 240, 205, 0.65)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 16, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Glowing core when charging
        if (this.telegraph > 0) {
          ctx.fillStyle = "#fff6d8";
          ctx.beginPath();
          ctx.arc(0, 0, 4 + this.telegraph * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (this.type === "bomb") {
        const pulse = 1 + Math.sin(time * 8) * 0.08;
        ctx.scale(pulse, pulse);
        ctx.rotate(Math.sin(time * 3) * 0.16);

        // Glowing aura
        ctx.strokeStyle = theme.gold;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(0, 0, 23, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Golden Taoist Explosive Paper Talisman (爆符)
        ctx.fillStyle = "#f7d47c";
        ctx.strokeStyle = theme.vermilion;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-12, -17, 24, 34, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.vermilion;
        ctx.font = '900 17px "STKaiti", "KaiTi", serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("爆", 0, 1);
      }

      ctx.restore();
    }
  }

  class Projectile {
    constructor(x, y, vx, vy, reflected = false) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.reflected = reflected;
      this.radius = reflected ? 11 : 9;
      this.life = 0;
      this.maxLife = 4.2;
      this.dead = false;
    }

    update(dt) {
      this.life += dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.life >= this.maxLife) this.dead = true;
    }

    render(ctx, theme) {
      ctx.save();
      const ang = Math.atan2(this.vy, this.vx);
      ctx.translate(this.x, this.y);
      ctx.rotate(ang);

      // Flame tail
      ctx.fillStyle = this.reflected ? theme.gold : theme.vermilion;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(-10, 0, 14, this.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Core orb
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.reflected ? theme.gold : theme.vermilion;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fff9eb";
      ctx.beginPath();
      ctx.arc(1.5, 0, this.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  class HomingBlade {
    constructor(x, y, angle) {
      this.x = x;
      this.y = y;
      this.vx = Math.cos(angle) * 460;
      this.vy = Math.sin(angle) * 460;
      this.life = 0;
      this.maxLife = 1.6;
      this.dead = false;
    }

    update(dt, enemies) {
      this.life += dt;
      if (this.life >= this.maxLife) {
        this.dead = true;
        return;
      }
      // Seek nearest alive enemy
      let nearest = null;
      let bestD = 520;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.dead) continue;
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }
      if (nearest) {
        const desired = Math.atan2(nearest.y - this.y, nearest.x - this.x);
        const cur = Math.atan2(this.vy, this.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const nextAng = cur + Math.sign(diff) * Math.min(Math.abs(diff), 9 * dt);
        const spd = 560;
        this.vx = Math.cos(nextAng) * spd;
        this.vy = Math.sin(nextAng) * spd;
      }
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    render(ctx, theme) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(Math.atan2(this.vy, this.vx));
      ctx.fillStyle = theme.gold;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(-8, -5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  INK.Player = Player;
  INK.Enemy = Enemy;
  INK.Projectile = Projectile;
  INK.HomingBlade = HomingBlade;
})(window);
