import {
  COLLECTIBLE_META,
  getLevelConfig,
  TILE_SIZE,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  type CollectibleId,
  type LevelConfig,
  type PlatformDef,
} from '../data/levels';
import type { AudioController } from '../audio/AudioController';
import type { SessionStore } from '../state/SessionStore';
import type { AssetKey, AssetStore } from './AssetLoader';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  invulnTimer: number;
  knockbackTimer: number;
  walkAnimTimer: number;
  walkFrame: number;
  defeated: boolean;
  defeatTimer: number;
}

interface ActivePest {
  type: 'snail' | 'whitefly';
  x: number;
  y: number;
  baseY: number;
  w: number;
  h: number;
  minX: number;
  maxX: number;
  speed: number;
  dir: 1 | -1;
  animTimer: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
}

interface InputState {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpQueued: boolean;
}

const FIXED_DT = 1 / 60;
const GRAVITY = 1520;
const MOVE_SPEED = 258;
const JUMP_VELOCITY = -605;
const MAX_FALL_SPEED = 780;
const COYOTE_TIME = 0.095;
const JUMP_BUFFER_TIME = 0.11;
const INVULN_DURATION = 1.05;

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export class LevelEngine {
  private ctx: CanvasRenderingContext2D;
  private assets: AssetStore;
  private store: SessionStore;
  private audio: AudioController;

  private level: LevelConfig = getLevelConfig(1);
  private platformRects: Rect[] = [];
  private waterRects: Rect[] = [];
  private pests: ActivePest[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private hudPopTimers = new Map<CollectibleId, number>();

  private player: PlayerState;
  private cameraX = 0;
  private elapsedTime = 0;
  private bannerMessage: { text: string; timer: number } | null = null;
  private lockedPromptCooldown = 0;
  private chestOpeningTimer = 0;
  private chestVisualOpen = false;
  private hasMovedOnce = false;

  private input: InputState = { left: false, right: false, jumpHeld: false, jumpQueued: false };
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;

  constructor(
    canvas: HTMLCanvasElement,
    assets: AssetStore,
    store: SessionStore,
    audio: AudioController
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not obtain 2D canvas context');
    this.ctx = ctx;
    this.assets = assets;
    this.store = store;
    this.audio = audio;

    this.player = this.createPlayerAt(2.5 * TILE_SIZE, 7.5 * TILE_SIZE);
    this.bindInputs();
  }

  private createPlayerAt(x: number, y: number): PlayerState {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      w: 28,
      h: 46,
      facing: 1,
      onGround: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      invulnTimer: 0,
      knockbackTimer: 0,
      walkAnimTimer: 0,
      walkFrame: 0,
      defeated: false,
      defeatTimer: 0,
    };
  }

  loadLevel(levelId: 1 | 2 | 3): void {
    this.level = getLevelConfig(levelId);
    this.platformRects = this.level.platforms.map((p) => ({
      x: p.col * TILE_SIZE,
      y: p.row * TILE_SIZE,
      w: p.width * TILE_SIZE,
      h: p.height * TILE_SIZE,
    }));
    this.waterRects = this.level.waterZones.map((w) => ({
      x: w.col * TILE_SIZE,
      y: (w.row ?? 9.35) * TILE_SIZE,
      w: w.width * TILE_SIZE,
      h: VIEW_HEIGHT - (w.row ?? 9.35) * TILE_SIZE + 80,
    }));

    this.resetEntitiesForLevelStart();
    this.clearInputs();
    this.bannerMessage = {
      text: `Level ${this.level.id}: ${this.level.methodDisplay} (${this.level.label})`,
      timer: 2.3,
    };
  }

  private resetEntitiesForLevelStart(): void {
    this.player = this.createPlayerAt(
      this.level.spawn.col * TILE_SIZE,
      this.level.spawn.row * TILE_SIZE
    );
    this.cameraX = 0;
    this.particles = [];
    this.floatingTexts = [];
    this.hudPopTimers.clear();
    this.chestOpeningTimer = 0;
    this.chestVisualOpen = false;
    this.lockedPromptCooldown = 0;

    this.pests = this.level.pests.map((p) => {
      if (p.type === 'snail') {
        const w = 44;
        const h = 30;
        const startCol = p.startDir === -1 ? p.maxCol : p.minCol;
        return {
          type: 'snail',
          x: startCol * TILE_SIZE,
          y: p.row * TILE_SIZE - h,
          baseY: p.row * TILE_SIZE - h,
          w,
          h,
          minX: p.minCol * TILE_SIZE,
          maxX: p.maxCol * TILE_SIZE,
          speed: p.speed,
          dir: p.startDir ?? -1,
          animTimer: Math.random() * 2,
        };
      } else {
        const w = 40;
        const h = 30;
        const startCol = p.startDir === -1 ? p.maxCol : p.minCol;
        const baseY = p.row * TILE_SIZE - h / 2;
        return {
          type: 'whitefly',
          x: startCol * TILE_SIZE,
          y: baseY,
          baseY,
          w,
          h,
          minX: p.minCol * TILE_SIZE,
          maxX: p.maxCol * TILE_SIZE,
          speed: p.speed,
          dir: p.startDir ?? 1,
          animTimer: Math.random() * 2,
        };
      }
    });
  }

  startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const frame = (now: number) => {
      const rawDt = Math.min(0.1, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;

      // Only step simulation during active adventure gameplay
      if (this.store.scene === 'adventure') {
        this.accumulator += rawDt;
        while (this.accumulator >= FIXED_DT) {
          this.step(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
      }

      // Render level scene behind adventure, paused, reward, benefits overlays
      if (
        this.store.scene === 'adventure' ||
        this.store.scene === 'paused' ||
        this.store.scene === 'reward' ||
        this.store.scene === 'benefits'
      ) {
        this.render();
      }

      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  clearInputs(): void {
    this.input.left = false;
    this.input.right = false;
    this.input.jumpHeld = false;
    this.input.jumpQueued = false;
  }

  setTouchInput(action: 'left' | 'right' | 'jump', pressed: boolean): void {
    if (this.store.scene !== 'adventure') {
      this.clearInputs();
      return;
    }
    this.audio.unlock();
    if (action === 'left') this.input.left = pressed;
    if (action === 'right') this.input.right = pressed;
    if (action === 'jump') {
      if (pressed && !this.input.jumpHeld) {
        this.input.jumpQueued = true;
      }
      this.input.jumpHeld = pressed;
    }
  }

  private bindInputs(): void {
    const preventKeys = new Set([
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Space',
      ' ',
    ]);

    window.addEventListener('keydown', (e) => {
      // Prevent page scroll during gameplay
      if (this.store.scene === 'adventure' && preventKeys.has(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'm' || e.key === 'M') {
        if (this.store.scene === 'adventure' || this.store.scene === 'paused') {
          this.audio.toggleMute();
          this.store.audioMuted = this.audio.isMuted();
          this.store.emit();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (this.store.scene === 'adventure') {
          this.clearInputs();
          this.store.setScene('paused');
        } else if (this.store.scene === 'paused') {
          this.store.setScene('adventure');
        }
        return;
      }

      if (this.store.scene !== 'adventure') return;
      this.audio.unlock();

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.input.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.input.right = true;
      } else if (
        e.key === ' ' ||
        e.key === 'ArrowUp' ||
        e.key === 'w' ||
        e.key === 'W'
      ) {
        if (!e.repeat && !this.input.jumpHeld) {
          this.input.jumpQueued = true;
        }
        this.input.jumpHeld = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.input.left = false;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.input.right = false;
      } else if (
        e.key === ' ' ||
        e.key === 'ArrowUp' ||
        e.key === 'w' ||
        e.key === 'W'
      ) {
        this.input.jumpHeld = false;
      }
    });

    window.addEventListener('blur', () => {
      this.clearInputs();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clearInputs();
      }
    });
  }

  private step(dt: number): void {
    this.elapsedTime += dt;

    if (this.lockedPromptCooldown > 0) this.lockedPromptCooldown -= dt;
    if (this.bannerMessage) {
      this.bannerMessage.timer -= dt;
      if (this.bannerMessage.timer <= 0) this.bannerMessage = null;
    }

    for (const [k, t] of this.hudPopTimers.entries()) {
      const next = t - dt;
      if (next <= 0) this.hudPopTimers.delete(k);
      else this.hudPopTimers.set(k, next);
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Chest opening beat before showing the Congratulations overlay
    if (this.chestOpeningTimer > 0) {
      this.chestOpeningTimer -= dt;
      if (this.chestOpeningTimer <= 0) {
        this.store.triggerChestReward();
      }
      return;
    }

    // Defeat animation before respawning at level entrance
    if (this.player.defeated) {
      this.player.defeatTimer -= dt;
      this.player.vy = Math.min(MAX_FALL_SPEED, this.player.vy + GRAVITY * dt);
      this.player.y += this.player.vy * dt;
      if (this.player.defeatTimer <= 0) {
        this.store.respawnCurrentLevel();
        this.resetEntitiesForLevelStart();
        this.audio.playRespawn();
        this.bannerMessage = { text: 'Respawned! Collect all items to open the chest.', timer: 2.2 };
      }
      return;
    }

    this.updatePlayer(dt);
    this.updatePests(dt);
    this.checkCollectibles();
    this.checkHazards();
    this.checkChest();
    this.updateCamera(dt);
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.knockbackTimer > 0) p.knockbackTimer = Math.max(0, p.knockbackTimer - dt);

    // Horizontal input
    if (p.knockbackTimer <= 0) {
      let moveDir = 0;
      if (this.input.left) moveDir -= 1;
      if (this.input.right) moveDir += 1;
      p.vx = moveDir * MOVE_SPEED;
      if (moveDir !== 0) {
        p.facing = moveDir > 0 ? 1 : -1;
        this.hasMovedOnce = true;
      }
    } else {
      // Gentle friction during brief knockback
      p.vx *= 0.92;
    }

    // Jump buffer & coyote time (strictly one jump per grounded take-off!)
    if (this.input.jumpQueued) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
      this.input.jumpQueued = false;
    } else if (p.jumpBufferTimer > 0) {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (p.onGround) {
      p.coyoteTimer = COYOTE_TIME;
    } else if (p.coyoteTimer > 0) {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = JUMP_VELOCITY;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      this.hasMovedOnce = true;
      this.audio.playJump();
      this.spawnDust(p.x + p.w / 2, p.y + p.h, 5);
    }

    // Variable jump height if jump released early while ascending
    if (!this.input.jumpHeld && p.vy < -220) {
      p.vy *= 0.88;
    }

    // Gravity
    p.vy = Math.min(MAX_FALL_SPEED, p.vy + GRAVITY * dt);

    // Horizontal move + collision
    p.x += p.vx * dt;
    const worldW = this.level.worldCols * TILE_SIZE;
    if (p.x < 4) {
      p.x = 4;
      p.vx = 0;
    } else if (p.x + p.w > worldW - 4) {
      p.x = worldW - 4 - p.w;
      p.vx = 0;
    }

    for (const plat of this.platformRects) {
      if (rectsOverlap(p, plat)) {
        if (p.vx > 0) {
          p.x = plat.x - p.w;
        } else if (p.vx < 0) {
          p.x = plat.x + plat.w;
        }
        p.vx = 0;
      }
    }

    // Vertical move + collision
    p.y += p.vy * dt;
    p.onGround = false;
    for (const plat of this.platformRects) {
      if (rectsOverlap(p, plat)) {
        if (p.vy > 0) {
          p.y = plat.y - p.h;
          p.vy = 0;
          p.onGround = true;
        } else if (p.vy < 0) {
          p.y = plat.y + plat.h;
          p.vy = 0;
        }
      }
    }

    // Walk animation
    if (p.onGround && Math.abs(p.vx) > 20) {
      p.walkAnimTimer += dt;
      if (p.walkAnimTimer >= 0.14) {
        p.walkAnimTimer = 0;
        p.walkFrame = (p.walkFrame + 1) % 2;
      }
    } else {
      p.walkFrame = 0;
      p.walkAnimTimer = 0;
    }
  }

  private updatePests(dt: number): void {
    for (const pest of this.pests) {
      pest.animTimer += dt;
      pest.x += pest.dir * pest.speed * dt;
      if (pest.x <= pest.minX) {
        pest.x = pest.minX;
        pest.dir = 1;
      } else if (pest.x + pest.w >= pest.maxX) {
        pest.x = pest.maxX - pest.w;
        pest.dir = -1;
      }
      if (pest.type === 'whitefly') {
        pest.y = pest.baseY + Math.sin(pest.animTimer * 4.2) * 8;
      }
    }
  }

  private checkCollectibles(): void {
    const pRect: Rect = { x: this.player.x, y: this.player.y, w: this.player.w, h: this.player.h };
    for (const item of this.level.collectibles) {
      if (this.store.collectedItemIds.has(item.id)) continue;
      const cx = item.col * TILE_SIZE;
      const cy = item.row * TILE_SIZE;
      const iRect: Rect = { x: cx - 22, y: cy - 22, w: 44, h: 44 };
      if (rectsOverlap(pRect, iRect)) {
        const added = this.store.collectItem(item.id);
        if (added) {
          this.audio.playPickup();
          this.hudPopTimers.set(item.id, 0.45);
          this.spawnSparkles(cx, cy, 14, '#FFE32C');
          const meta = COLLECTIBLE_META[item.id];
          this.floatingTexts.push({
            x: cx,
            y: cy - 20,
            text: `+ ${meta.label}!`,
            life: 1.1,
            maxLife: 1.1,
            color: '#FFE32C',
          });
          if (this.store.hasAllRequiredItems()) {
            this.bannerMessage = {
              text: 'All items collected! Reach the treasure box!',
              timer: 2.6,
            };
          }
        }
      }
    }
  }

  private checkHazards(): void {
    const p = this.player;

    // 1. Water & out-of-bounds fall check
    const inWater = this.waterRects.some((w) =>
      rectsOverlap({ x: p.x + 4, y: p.y + 8, w: p.w - 8, h: p.h - 6 }, w)
    );
    const fellOffMap = p.y > VIEW_HEIGHT + 36;

    if (inWater || fellOffMap) {
      this.audio.playSplash();
      this.spawnSparkles(p.x + p.w / 2, Math.min(p.y + p.h, VIEW_HEIGHT - 20), 12, '#62B1DB');
      const { died } = this.store.applyDamage();
      if (died) {
        this.triggerDefeat();
      } else {
        this.returnToNearestSafeCheckpoint();
      }
      return;
    }

    // 2. Pest collision (avoidance only; invulnerability protects from rapid multi-hits)
    if (p.invulnTimer > 0) return;

    const pBox: Rect = { x: p.x + 3, y: p.y + 4, w: p.w - 6, h: p.h - 6 };
    for (const pest of this.pests) {
      const insetX = pest.w * 0.18;
      const insetY = pest.h * 0.18;
      const pestBox: Rect = {
        x: pest.x + insetX,
        y: pest.y + insetY,
        w: pest.w - insetX * 2,
        h: pest.h - insetY * 2,
      };
      if (rectsOverlap(pBox, pestBox)) {
        this.audio.playDamage();
        const { died } = this.store.applyDamage();
        const pushDir = p.x + p.w / 2 < pest.x + pest.w / 2 ? -1 : 1;
        this.spawnSparkles(p.x + p.w / 2, p.y + p.h / 2, 10, '#F45B35');
        this.floatingTexts.push({
          x: p.x + p.w / 2,
          y: p.y - 10,
          text: '-1 ♥',
          life: 0.9,
          maxLife: 0.9,
          color: '#FF7355',
        });

        if (died) {
          this.triggerDefeat();
        } else {
          p.invulnTimer = INVULN_DURATION;
          p.knockbackTimer = 0.22;
          p.vx = pushDir * 210;
          p.vy = -290;
          p.onGround = false;
        }
        return;
      }
    }
  }

  private returnToNearestSafeCheckpoint(): void {
    const p = this.player;
    let best = this.level.safeCheckpoints[0];
    for (const cp of this.level.safeCheckpoints) {
      if (cp.col * TILE_SIZE <= p.x + TILE_SIZE) {
        best = cp;
      }
    }
    p.x = best.col * TILE_SIZE;
    p.y = best.row * TILE_SIZE;
    p.vx = 0;
    p.vy = 0;
    p.invulnTimer = INVULN_DURATION;
    this.floatingTexts.push({
      x: p.x + p.w / 2,
      y: p.y - 12,
      text: '-1 ♥',
      life: 0.95,
      maxLife: 0.95,
      color: '#FF7355',
    });
  }

  private triggerDefeat(): void {
    this.player.defeated = true;
    this.player.defeatTimer = 0.9;
    this.player.vx = 0;
    this.player.vy = -340;
    this.clearInputs();
    this.bannerMessage = { text: 'Out of health! Respawning...', timer: 1.0 };
  }

  private checkChest(): void {
    if (this.store.chestOpened || this.chestOpeningTimer > 0) return;
    const chestW = 62;
    const chestH = 44;
    const chestX = this.level.chest.col * TILE_SIZE - chestW / 2;
    const chestY = this.level.chest.row * TILE_SIZE - chestH;
    const chestRect: Rect = { x: chestX, y: chestY, w: chestW, h: chestH };

    if (rectsOverlap(this.player, chestRect)) {
      if (this.store.hasAllRequiredItems()) {
        this.chestVisualOpen = true;
        this.chestOpeningTimer = 0.35;
        this.clearInputs();
        this.player.vx = 0;
        this.audio.playChestOpen();
        this.spawnSparkles(chestX + chestW / 2, chestY + 10, 26, '#FFE32C');
      } else if (this.lockedPromptCooldown <= 0) {
        const missing = this.store.missingItemCount();
        this.lockedPromptCooldown = 2.0;
        this.audio.playLocked();
        this.bannerMessage = {
          text: `Collect the remaining items! (${missing} left)`,
          timer: 2.2,
        };
        this.floatingTexts.push({
          x: chestX + chestW / 2,
          y: chestY - 14,
          text: 'Collect all items first!',
          life: 1.3,
          maxLife: 1.3,
          color: '#FFFFFF',
        });
      }
    }
  }

  private updateCamera(dt: number): void {
    const worldW = this.level.worldCols * TILE_SIZE;
    const lookAhead = this.player.facing * 75;
    const target = this.player.x + this.player.w / 2 - VIEW_WIDTH * 0.42 + lookAhead;
    const clamped = Math.max(0, Math.min(worldW - VIEW_WIDTH, target));
    this.cameraX += (clamped - this.cameraX) * Math.min(1, dt * 8.5);
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 2,
        vx: (Math.random() - 0.5) * 70,
        vy: -20 - Math.random() * 45,
        life: 0.32,
        maxLife: 0.32,
        size: 3 + Math.random() * 3,
        color: '#EEEAD7',
      });
    }
  }

  private spawnSparkles(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 65 + Math.random() * 145;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 45,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        size: 4 + Math.random() * 4,
        color,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 34 * dt;
    }
  }

  // =========================================================================
  // RENDERING
  // =========================================================================
  render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    // 1. Parallax forest background (matching storyboard cream/olive forest)
    this.renderBackground(ctx);

    // 2. World layer (translated by cameraX)
    ctx.save();
    ctx.translate(-Math.round(this.cameraX), 0);

    this.renderWater(ctx);
    this.renderProps(ctx);
    this.renderPlatforms(ctx);
    this.renderChest(ctx);
    this.renderCollectibles(ctx);
    this.renderPests(ctx);
    this.renderPlayer(ctx);
    this.renderParticles(ctx);
    this.renderFloatingTexts(ctx);

    ctx.restore();

    // 3. Screen-space HUD (upper-left heart + objective text + item icons)
    this.renderHUD(ctx);
  }

  private renderBackground(ctx: CanvasRenderingContext2D): void {
    // Pale cream fallback base
    ctx.fillStyle = '#EEEAD7';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    ctx.imageSmoothingEnabled = true;
    const forest = this.assets.get('bg/forest');
    // Scale forest smoothly to cover 540px height, tiled seamlessly with parallax
    const drawH = VIEW_HEIGHT;
    const drawW = Math.round((forest.width / forest.height) * drawH);
    const parallaxX = Math.floor(this.cameraX * 0.28) % drawW;

    for (let x = -parallaxX; x < VIEW_WIDTH + drawW; x += drawW) {
      ctx.drawImage(forest, x, 0, drawW, drawH);
    }
  }

  private renderWater(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    const waterFrame = Math.floor(this.elapsedTime * 2.5) % 2 === 0 ? 'tiles/water-1' : 'tiles/water-2';
    const tileImg = this.assets.get(waterFrame);

    for (const wz of this.level.waterZones) {
      const startX = wz.col * TILE_SIZE;
      const topY = Math.round((wz.row ?? 9.35) * TILE_SIZE);
      for (let c = 0; c < wz.width; c++) {
        const x = startX + c * TILE_SIZE;
        ctx.drawImage(tileImg, x, topY, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = '#3F86E4';
        ctx.fillRect(x, topY + TILE_SIZE - 2, TILE_SIZE, VIEW_HEIGHT - topY);
      }
      // Gentle bright water crest highlight
      const shimmer = Math.sin(this.elapsedTime * 4 + wz.col) * 3;
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(startX + 4, topY + 2 + shimmer * 0.3, wz.width * TILE_SIZE - 8, 4);
    }
  }

  private renderPlatforms(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    const grassSingle = this.assets.get('tiles/grass-single');
    const grassLeft = this.assets.get('tiles/grass-left');
    const grassRight = this.assets.get('tiles/grass-right');
    const grassMids = [
      this.assets.get('tiles/grass-mid1'),
      this.assets.get('tiles/grass-mid2'),
      this.assets.get('tiles/grass-mid3'),
      this.assets.get('tiles/grass-mid4'),
    ];
    const dirtLeft = this.assets.get('tiles/dirt-left');
    const dirtRight = this.assets.get('tiles/dirt-right');
    const dirtMid = this.assets.get('tiles/dirt-mid');

    for (const p of this.level.platforms) {
      this.drawPlatform(ctx, p, grassSingle, grassLeft, grassRight, grassMids, dirtLeft, dirtRight, dirtMid);
    }
  }

  private drawPlatform(
    ctx: CanvasRenderingContext2D,
    p: PlatformDef,
    grassSingle: HTMLImageElement,
    grassLeft: HTMLImageElement,
    grassRight: HTMLImageElement,
    grassMids: HTMLImageElement[],
    dirtLeft: HTMLImageElement,
    dirtRight: HTMLImageElement,
    dirtMid: HTMLImageElement
  ): void {
    for (let r = 0; r < p.height; r++) {
      for (let c = 0; c < p.width; c++) {
        const x = (p.col + c) * TILE_SIZE;
        const y = (p.row + r) * TILE_SIZE;
        if (x + TILE_SIZE < this.cameraX - 48 || x > this.cameraX + VIEW_WIDTH + 48) continue;

        let img: HTMLImageElement;
        if (r === 0) {
          if (p.width === 1) img = grassSingle;
          else if (c === 0) img = grassLeft;
          else if (c === p.width - 1) img = grassRight;
          else img = grassMids[(p.col + c) % grassMids.length];
        } else {
          if (c === 0) img = dirtLeft;
          else if (c === p.width - 1) img = dirtRight;
          else img = dirtMid;
        }
        ctx.drawImage(img, x, y, TILE_SIZE, TILE_SIZE);
      }
    }
  }

  private renderProps(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    for (const prop of this.level.props) {
      const key = `sprites/${prop.type}` as AssetKey;
      const img = this.assets.get(key);
      const scale = prop.scale ?? 1;
      const dw = Math.round(img.width * scale);
      const dh = Math.round(img.height * scale);
      const x = Math.round(prop.col * TILE_SIZE - dw / 2);
      const y = Math.round(prop.row * TILE_SIZE - dh);
      if (x + dw < this.cameraX - 80 || x > this.cameraX + VIEW_WIDTH + 80) continue;
      ctx.drawImage(img, x, y, dw, dh);
    }
  }

  private renderChest(ctx: CanvasRenderingContext2D): void {
    const chestW = 68;
    const chestH = this.chestVisualOpen ? 42 : 48;
    const x = Math.round(this.level.chest.col * TILE_SIZE - chestW / 2);
    const y = Math.round(this.level.chest.row * TILE_SIZE - chestH);

    // Golden glow when ready to open!
    if (this.store.hasAllRequiredItems() && !this.chestVisualOpen) {
      const pulse = 0.55 + Math.sin(this.elapsedTime * 5) * 0.25;
      const grad = ctx.createRadialGradient(
        x + chestW / 2,
        y + chestH / 2,
        6,
        x + chestW / 2,
        y + chestH / 2,
        48
      );
      grad.addColorStop(0, `rgba(255, 227, 44, ${pulse})`);
      grad.addColorStop(1, 'rgba(255, 227, 44, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x + chestW / 2, y + chestH / 2, 48, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.imageSmoothingEnabled = false;
    const img = this.assets.get(this.chestVisualOpen ? 'sprites/chest-open' : 'sprites/chest-closed');
    ctx.drawImage(img, x, y, chestW, chestH);
  }

  private renderCollectibles(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = true;
    for (const item of this.level.collectibles) {
      if (this.store.collectedItemIds.has(item.id)) continue;
      const cx = item.col * TILE_SIZE;
      const bob = Math.sin(this.elapsedTime * 3.4 + item.col) * 5;
      const cy = item.row * TILE_SIZE + bob;

      // Soft bright halo so collectibles pop crisply against forest foliage
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 32);
      grad.addColorStop(0, 'rgba(255, 252, 225, 0.85)');
      grad.addColorStop(1, 'rgba(255, 252, 225, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.fill();

      const img = this.assets.get(`items/${item.id}` as AssetKey);
      const size = 46;
      ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
    }
  }

  private renderPests(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    for (const pest of this.pests) {
      if (pest.x + pest.w < this.cameraX - 60 || pest.x > this.cameraX + VIEW_WIDTH + 60) continue;

      let img: HTMLImageElement;
      if (pest.type === 'snail') {
        const frameIdx = (Math.floor(pest.animTimer * 5) % 4) + 1;
        img = this.assets.get(`sprites/snail-${frameIdx}` as AssetKey);
      } else {
        const frameIdx = (Math.floor(pest.animTimer * 12) % 2) + 1;
        img = this.assets.get(`sprites/whitefly-${frameIdx}` as AssetKey);
      }

      // Base sprites face LEFT; flip horizontally when moving RIGHT (dir === 1)
      ctx.save();
      ctx.translate(Math.round(pest.x + pest.w / 2), Math.round(pest.y + pest.h / 2));
      if (pest.dir === 1) {
        ctx.scale(-1, 1);
      }
      ctx.drawImage(img, -pest.w / 2, -pest.h / 2, pest.w, pest.h);
      ctx.restore();
    }
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    // Blink during invulnerability
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 16) % 2 === 0) {
      return;
    }

    ctx.imageSmoothingEnabled = false;
    let img: HTMLImageElement;
    if (!p.onGround) {
      img = this.assets.get('sprites/player-walk1');
    } else if (Math.abs(p.vx) > 20) {
      img = this.assets.get(p.walkFrame === 0 ? 'sprites/player-walk1' : 'sprites/player-walk2');
    } else {
      img = this.assets.get('sprites/player-idle');
    }

    const drawW = 38;
    const drawH = 54;
    const drawX = Math.round(p.x + p.w / 2);
    const drawY = Math.round(p.y + p.h);

    ctx.save();
    ctx.translate(drawX, drawY);
    if (p.defeated) {
      ctx.rotate(Math.sin(this.elapsedTime * 20) * 0.35);
      ctx.globalAlpha = 0.75;
    }
    if (p.facing === -1) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, -drawW / 2, -drawH + 2, drawW, drawH);
    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.font = '700 16px "Fredoka", "Nunito", sans-serif';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(32, 24, 14, 0.85)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private renderHUD(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.imageSmoothingEnabled = true;

    // Soft translucent backdrop pill for readability against bright canopy
    const itemCount = this.level.requiredItems.length;
    const panelW = Math.max(296, 118 + itemCount * 52);
    ctx.fillStyle = 'rgba(32, 46, 22, 0.52)';
    this.roundRect(ctx, 14, 12, panelW, 92, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 1. Heart icon + numeric health (upper-left, matching storyboard)
    const heart = this.assets.get('ui/heart');
    ctx.drawImage(heart, 24, 22, 34, 32);

    ctx.font = '700 24px "Fredoka", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2B1A0D';
    ctx.strokeText(`${this.store.health}`, 64, 39);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${this.store.health}`, 64, 39);

    // Level + cooking method chip
    ctx.font = '700 13px "Nunito", sans-serif';
    ctx.fillStyle = '#FFE32C';
    ctx.fillText(
      `Level ${this.level.id} · ${this.level.methodDisplay} (${this.level.label})`,
      96,
      28
    );

    // Objective text (exact PRD wording: "Find this item to complete level X")
    ctx.font = '700 14px "Nunito", sans-serif';
    ctx.fillStyle = '#FFFDF5';
    ctx.fillText(this.level.hudText, 96, 46);

    // 2. Objective item icons: white-outline before pickup -> full colour after pickup
    const startX = 28;
    const iconY = 60;
    const iconSize = 36;
    const gap = 14;

    this.level.requiredItems.forEach((id, idx) => {
      const collected = this.store.collectedItemIds.has(id);
      const pop = this.hudPopTimers.get(id) ?? 0;
      const scale = 1 + (pop > 0 ? Math.sin((pop / 0.45) * Math.PI) * 0.32 : 0);
      const cx = startX + idx * (iconSize + gap) + iconSize / 2;
      const cy = iconY + iconSize / 2;

      // Subtle slot circle
      ctx.fillStyle = collected ? 'rgba(139, 214, 67, 0.32)' : 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fill();

      const key = (collected ? `items/${id}` : `items/${id}-outline`) as AssetKey;
      const img = this.assets.get(key);
      const s = iconSize * scale;
      ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
    });

    // Collected count badge on right side of HUD pill
    const collectedCount = this.level.requiredItems.filter((id) =>
      this.store.collectedItemIds.has(id)
    ).length;
    ctx.font = '700 14px "Fredoka", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = collectedCount === itemCount ? '#9EF26B' : '#EAE4CC';
    ctx.fillText(`${collectedCount}/${itemCount}`, 14 + panelW - 14, 78);

    // 3. Transient feedback banner (top-center)
    if (this.bannerMessage) {
      const alpha = Math.min(1, this.bannerMessage.timer * 2.5);
      ctx.globalAlpha = alpha;
      ctx.font = '700 18px "Fredoka", sans-serif';
      const textW = ctx.measureText(this.bannerMessage.text).width;
      const bw = textW + 38;
      const bx = (VIEW_WIDTH - bw) / 2;
      const by = 18;
      ctx.fillStyle = 'rgba(64, 42, 20, 0.88)';
      this.roundRect(ctx, bx, by, bw, 38, 19);
      ctx.fill();
      ctx.strokeStyle = '#E0B973';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFDF5';
      ctx.fillText(this.bannerMessage.text, VIEW_WIDTH / 2, by + 19);
      ctx.globalAlpha = 1;
    }

    // 4. Subtle first-run controls hint on Level 1 before moving
    if (this.level.id === 1 && !this.hasMovedOnce) {
      const isTouch =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia('(pointer: coarse)').matches;
      const hint = isTouch
        ? 'Use ◀ ▶ to move   ·   Tap ▲ to jump'
        : 'Move: ← → or A / D   ·   Jump: Space / ↑ / W';
      ctx.font = '700 14px "Nunito", sans-serif';
      const w = ctx.measureText(hint).width + 32;
      const x = (VIEW_WIDTH - w) / 2;
      const y = VIEW_HEIGHT - 44;
      ctx.fillStyle = 'rgba(28, 38, 22, 0.72)';
      this.roundRect(ctx, x, y, w, 30, 15);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFDF5';
      ctx.fillText(hint, VIEW_WIDTH / 2, y + 15);
    }

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
