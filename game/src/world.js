// 世界：一座用噪声长出来的小岛、昼夜节律、会重生的漂流物、以及散落的光。
// 地形只烘焙一次（2400×2400 的画布），运行时按相机裁一块画出来，帧率稳定。

import { DAY, WORLD } from './config.js';
import { clamp, createNoise, createRandom, dist, lerp } from './rng.js';
import { addFloater, burst, createCrab, createShade, spawnParticle, updateCrabs, updateFloaters, updateParticles, updateShades } from './entities.js';
import { settleDawn, structureLights, updateStructures } from './build.js';

const NODE_TYPES = {
  // respawn 是"消失之后多久回来"的秒数；drift 的资源会换个落点、从海里漂上岸
  wood: { hp: 2, yields: { wood: [2, 3] }, respawn: [12, 22], drift: true },
  fiber: { hp: 2, yields: { fiber: [2, 3] }, respawn: [18, 30] },
  stone: { hp: 2, yields: { stone: [1, 2] }, respawn: [22, 36] },
  berry: { hp: 1, yields: { berry: [2, 3] }, respawn: [14, 24] },
};

const NODE_PLAN = [
  { type: 'wood', count: 11, minCoast: 12, maxCoast: 120 },
  { type: 'fiber', count: 13, minCoast: 8, maxCoast: 140 },
  { type: 'stone', count: 10, minCoast: 20, maxCoast: 260 },
  { type: 'berry', count: 9, minCoast: 150, maxCoast: 520 },
];

export function createWorld(seed) {
  const rng = createRandom(seed);
  const noise = createNoise(seed ^ 0x9e3779b9);
  const size = WORLD.size;
  const cx = WORLD.center;
  const cy = WORLD.center;
  const samples = 720;
  const coast = new Float32Array(samples);
  for (let i = 0; i < samples; i += 1) {
    const a = (i / samples) * Math.PI * 2;
    const nx = Math.cos(a) * 1.45 + 3.2;
    const ny = Math.sin(a) * 1.45 + 7.9;
    const lobes = noise.fbm(nx, ny, 3, 0.52);
    const detail = noise.fbm(nx * 4.2 + 11, ny * 4.2 - 5, 2, 0.5) - 0.5;
    coast[i] = WORLD.coast + (lobes - 0.5) * 2 * WORLD.coastNoise + detail * 46;
  }

  const angleIndex = (angle) => {
    const a = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return (a / (Math.PI * 2)) * samples;
  };
  const coastRadius = (angle) => {
    const f = angleIndex(angle);
    const i0 = Math.floor(f) % samples;
    const i1 = (i0 + 1) % samples;
    const t = f - Math.floor(f);
    return lerp(coast[i0], coast[i1], t);
  };
  const coastDist = (x, y) => coastRadius(Math.atan2(y - cy, x - cx)) - dist(x, y, cx, cy);
  const isLand = (x, y) => coastDist(x, y) > 6;

  const world = {
    seed,
    size,
    length: DAY.length,
    centerX: cx,
    centerY: cy,
    time: 0,
    clock: ((DAY.startHour - 6) / 24) * DAY.length,
    day: 1,
    hour: 8,
    night: 0,
    isNight: false,
    phase: '白天',
    structures: [],
    nodes: [],
    drops: [],
    particles: [],
    floaters: [],
    shadeList: [],
    crabs: [],
    decor: [],
    fireflies: [],
    spawnTimer: 2.5,
    beaconPlaced: false,
    stats: { gathered: 0, kills: 0 },
    beaconLitAt: 0,
    dawnCount: 0,
    nightIndex: 0,
    lastPhase: '白天',
    rng,
    noise,
    coastRadius,
    coastDist,
    coastPoints: coast,
    coastSamples: samples,
    isLand,
    /** 地形烘焙完成后由渲染层和放置系统共用。 */
    terrain: null,
    onDawn: null,
    onNight: null,
    onBeacon: null,
    onWin: null,
    lastToast: '',
  };

  world.clampToLand = (entity, margin = 10) => {
    const d = dist(entity.x, entity.y, cx, cy);
    const maxR = coastRadius(Math.atan2(entity.y - cy, entity.x - cx)) - margin;
    if (d > maxR) {
      const a = Math.atan2(entity.y - cy, entity.x - cx);
      entity.x = cx + Math.cos(a) * maxR;
      entity.y = cy + Math.sin(a) * maxR;
    }
  };

  world.canPlaceOn = (x, y) => {
    for (const d of world.decor) {
      if (d.solid && dist(x, y, d.x, d.y) < (d.kind === 'tree' ? 40 : 30)) return false;
    }
    return true;
  };

  world.removeStructure = (structure) => {
    const index = world.structures.indexOf(structure);
    if (index >= 0) world.structures.splice(index, 1);
    burst(world.particles, structure.x, structure.y - 10, 14, { color: '#8a6242', speed: 90, type: 'dust', life: 0.7 });
  };

  world.spawnCore = (x, y, count) => {
    for (let i = 0; i < count; i += 1) {
      world.drops.push({
        id: 'core',
        x: x + (rng.next() - 0.5) * 26,
        y: y + (rng.next() - 0.5) * 18,
        bob: rng.angle(),
      });
    }
  };

  // ---------------- 地形烘焙 ----------------
  const terrain = document.createElement('canvas');
  terrain.width = size;
  terrain.height = size;
  const t = terrain.getContext('2d');
  paintSea(t, cx, cy, size, coast, samples, noise);
  paintIsland(t, cx, cy, coast, samples, coastRadius, noise, rng);
  paintDetails(t, cx, cy, coastRadius, coastDist, noise, rng);
  world.terrain = terrain;

  // ---------------- 装饰物 ----------------
  const trees = 15;
  for (let i = 0; i < trees; i += 1) {
    const p = sampleRing(rng, cx, cy, coastRadius, 210, 470);
    if (dist(p.x, p.y, world.centerX, world.centerY + 300) < 90) continue;
    world.decor.push({
      kind: 'tree',
      x: p.x,
      y: p.y,
      phase: rng.angle(),
      scale: rng.range(0.95, 1.3),
      tint: rng.chance(0.5) ? '#5d7a43' : '#67854a',
      tint2: rng.chance(0.5) ? '#4c6838' : '#557440',
      solid: true,
    });
  }
  for (let i = 0; i < 19; i += 1) {
    const p = sampleRing(rng, cx, cy, coastRadius, 60, 620);
    // 石头是长在地里的，只给一点点角度差，别转成东倒西歪的碎瓦
    world.decor.push({ kind: 'rock', x: p.x, y: p.y, rot: rng.range(-0.11, 0.11), scale: rng.range(0.72, 0.98), solid: true });
  }
  for (let i = 0; i < 150; i += 1) {
    const p = sampleRing(rng, cx, cy, coastRadius, 24, 640);
    world.decor.push({ kind: 'tuft', x: p.x, y: p.y, phase: rng.angle(), scale: rng.range(0.7, 1.3), solid: false });
  }

  // ---------------- 采集点 ----------------
  for (const plan of NODE_PLAN) {
    let placed = 0;
    let guard = 0;
    while (placed < plan.count && guard < 900) {
      guard += 1;
      const p = sampleRing(rng, cx, cy, coastRadius, plan.minCoast, plan.maxCoast);
      if (!isLand(p.x, p.y)) continue;
      if (world.nodes.some((n) => dist(n.x, n.y, p.x, p.y) < 62)) continue;
      if (world.decor.some((d) => d.solid && dist(d.x, d.y, p.x, p.y) < 46)) continue;
      world.nodes.push({
        type: plan.type,
        x: p.x,
        y: p.y,
        variant: rng.int(0, 2),
        phase: rng.angle(),
        hp: NODE_TYPES[plan.type].hp,
        hit: 0,
        depleted: 0,
        respawn: 0,
        grow: 1,
        drift: null,
      });
      placed += 1;
    }
  }

  // 出生点：南岸沙滩，背对海，面向岛心
  const spawnAngle = Math.PI / 2;
  const spawnR = coastRadius(spawnAngle) - 150;
  world.spawn = { x: cx + Math.cos(spawnAngle) * spawnR, y: cy + Math.sin(spawnAngle) * spawnR };

  for (let i = 0; i < 7; i += 1) {
    const p = sampleRing(rng, cx, cy, coastRadius, 30, 160);
    world.crabs.push(createCrab(p.x, p.y, rng));
  }

  // ---------------- 节点采集 ----------------
  world.harvest = (node) => {
    const config = NODE_TYPES[node.type];
    if (!config || node.depleted > 0 || node.drift) return null;
    node.hp -= 1;
    node.hit = 1;
    burst(world.particles, node.x, node.y - 8, 5, {
      color: node.type === 'berry' ? '#c04a63' : node.type === 'stone' ? '#aab3b8' : '#d8c98a',
      speed: 55,
      type: 'dust',
      life: 0.5,
    });
    if (node.hp > 0) return { partial: true, gains: {} };
    const gains = {};
    for (const [item, [min, max]] of Object.entries(config.yields)) {
      gains[item] = rng.int(min, max);
    }
    node.depleted = 0.02;
    node.grow = 1;
    node.respawn = rng.range(config.respawn[0], config.respawn[1]);
    node.hp = config.hp;
    world.stats.gathered += Object.values(gains).reduce((sum, n) => sum + n, 0);
    return { partial: false, gains };
  };

  // ---------------- 昼夜 ----------------
  world.updateClock = (dt) => {
    world.clock += dt;
    if (world.clock >= DAY.length) {
      world.clock -= DAY.length;
      world.day += 1;
      world.dawnCount += 1;
      const caught = settleDawn(world);
      for (const trap of caught) {
        addFloater(world.floaters, trap.x, trap.y - 26, '+1 银鱼', '#8fc4cc');
      }
      world.onDawn?.(caught.length);
    }
    world.hour = 6 + (world.clock / DAY.length) * 24;
  };

  world.samplePhase = () => {
    const h = world.hour;
    if (h < 5.6 || h >= 19.2) return '夜晚';
    if (h < 7.2) return '黎明';
    if (h < 16.4) return '白天';
    return '黄昏';
  };

  world.updateLight = () => {
    const h = world.hour;
    let light = 0;
    if (h >= 6 && h <= 18) {
      light = Math.sin(((h - 6) / 12) * Math.PI);
    }
    world.sunHeight = light;
    world.daylight = clamp(light * 1.65 + 0.06, 0, 1);
    world.night = 1 - world.daylight;
    const night = h >= 19.2 || h < 5.6;
    world.isNight = night;
    const phase = world.samplePhase();
    if (phase !== world.lastPhase) {
      if (phase === '夜晚') {
        world.nightIndex += 1;
        world.onNight?.(world.nightIndex);
      }
      world.lastPhase = phase;
    }
    world.phase = phase;
  };

  world.maxShades = () => {
    if (!world.isNight) return 0;
    // 第一夜两只，之后每夜 +1，封顶 7；第 4 夜起多一只潮主
    return Math.min(7, 1 + world.nightIndex);
  };

  world.spawnShade = (big = false) => {
    const angle = rng.angle();
    const r = coastRadius(angle) - rng.range(18, 60);
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    const shade = createShade(x, y, rng, big);
    world.shadeList.push(shade);
    burst(world.particles, x, y, 12, { color: '#9fb7c4', speed: 70, type: 'splash', life: 0.7 });
    return shade;
  };

  // ---------------- 节点重生 ----------------
  /** 浮木换个落点、从外海漂进来；其余资源在原地慢慢长回。 */
  const respawnNode = (node) => {
    const config = NODE_TYPES[node.type];
    if (!config.drift) {
      node.depleted = 0;
      node.grow = 0;
      return;
    }
    // 落点：随机一段海岸，往岸内收 8~56 的沙滩带
    let angle = rng.angle();
    let targetX = 0;
    let targetY = 0;
    for (let tries = 0; tries < 10; tries += 1) {
      const r = coastRadius(angle) - rng.range(8, 56);
      targetX = cx + Math.cos(angle) * r;
      targetY = cy + Math.sin(angle) * r;
      if (coastDist(targetX, targetY) > 4) break;
      angle = rng.angle();
    }
    // 起点放在同一方向的外海，漂过的距离决定时长
    const startR = coastRadius(angle) + rng.range(150, 260);
    const fromX = cx + Math.cos(angle) * startR;
    const fromY = cy + Math.sin(angle) * startR;
    const travel = Math.hypot(targetX - fromX, targetY - fromY);
    node.x = fromX;
    node.y = fromY;
    node.depleted = 0;
    node.grow = 1;
    node.inWater = true;
    node.variant = rng.int(0, 2);
    node.drift = {
      t: 0,
      dur: Math.max(2.6, travel / rng.range(58, 78)),
      fromX,
      fromY,
      targetX,
      targetY,
      spin: rng.range(-0.9, 0.9),
      bob: rng.range(0, Math.PI * 2),
    };
  };

  // ---------------- 每帧 ----------------
  world.update = (dt, player, hooks) => {
    world.time += dt;
    world.updateClock(dt);
    world.updateLight();

    for (const node of world.nodes) {
      node.hit = Math.max(0, node.hit - dt * 3);

      // 从海上漂来的浮木：位置、起伏、落水都在这儿推进
      if (node.drift) {
        const d = node.drift;
        d.t += dt;
        const p = Math.min(1, d.t / d.dur);
        const e = p * p * (3 - 2 * p);
        node.x = lerp(d.fromX, d.targetX, e);
        node.y = lerp(d.fromY, d.targetY, e) + Math.sin(d.t * 2.4 + d.bob) * (2.5 + 7 * (1 - p));
        node.inWater = coastDist(node.x, node.y) < 2;
        if (p >= 1) {
          node.x = d.targetX;
          node.y = d.targetY;
          node.drift = null;
          node.inWater = false;
          // 靠岸那一下：一圈水花
          burst(world.particles, node.x, node.y, 8, { color: '#dff0ea', speed: 36, type: 'dust', life: 0.55 });
        }
        continue;
      }

      if (node.depleted > 0) {
        if (node.depleted < 1) {
          node.depleted = Math.min(1, node.depleted + dt / 0.4);
        } else {
          node.respawn -= dt;
          if (node.respawn <= 0) {
            node.respawn = 0;
            respawnNode(node);
          }
        }
      } else if (node.grow < 1) {
        // 原地长回：慢慢撑开，别一秒就冒出来
        node.grow = Math.min(1, node.grow + dt * 2.2);
        if (node.grow >= 1) {
          burst(world.particles, node.x, node.y - 6, 4, { color: '#9ab06a', speed: 30, type: 'dust', life: 0.5 });
        }
      }
    }

    updateStructures(world, dt, hooks);

    // 夜潮
    if (world.isNight) {
      world.spawnTimer -= dt;
      const alive = world.shadeList.filter((s) => s.state !== 'die').length;
      if (world.spawnTimer <= 0 && alive < world.maxShades()) {
        world.spawnShade();
        if (world.nightIndex >= 4 && alive === 0 && rng.chance(0.45)) world.spawnShade(true);
        world.spawnTimer = Math.max(1.6, 4.4 - world.nightIndex * 0.3);
      }
    }

    updateShades(world, player, dt, hooks);
    updateCrabs(world, player, dt);
    updateParticles(world.particles, dt);
    updateFloaters(world.floaters, dt);

    // 拾取夜核
    for (let i = world.drops.length - 1; i >= 0; i -= 1) {
      const drop = world.drops[i];
      const d = dist(drop.x, drop.y, player.x, player.y);
      if (d < 30) {
        player.inventory.core = (player.inventory.core ?? 0) + 1;
        addFloater(world.floaters, drop.x, drop.y - 14, '+1 夜核', '#b79cf0');
        hooks.sound?.('pick');
        burst(world.particles, drop.x, drop.y, 8, { color: '#b79cf0', speed: 50, type: 'spark', life: 0.5 });
        world.drops.splice(i, 1);
      }
    }

    // 环境粒子：萤火、浪花、落叶
    if (world.isNight && world.fireflies.length < 26 && rng.chance(dt * 3)) {
      const a = rng.angle();
      const r = rng.range(90, 420);
      world.fireflies.push({
        x: player.x + Math.cos(a) * r,
        y: player.y + Math.sin(a) * r,
        phase: rng.angle(),
        speed: rng.range(4, 12),
        life: rng.range(5, 11),
        maxLife: 11,
        size: rng.range(0.9, 1.8),
      });
    }
    for (let i = world.fireflies.length - 1; i >= 0; i -= 1) {
      const fly = world.fireflies[i];
      fly.life -= dt;
      fly.x += Math.cos(world.time * fly.speed + fly.phase) * 12 * dt;
      fly.y += Math.sin(world.time * fly.speed * 1.3 + fly.phase) * 9 * dt;
      if (fly.life <= 0) world.fireflies.splice(i, 1);
    }
    if (rng.chance(dt * 1.6) && world.particles.length < 260) {
      const a = rng.angle();
      const r = rng.range(300, 700);
      spawnParticle(world.particles, {
        x: player.x + Math.cos(a) * r,
        y: player.y + Math.sin(a) * r,
        vx: -8 - Math.random() * 10,
        vy: 4 + Math.random() * 8,
        life: 2.2,
        size: 1.6,
        color: world.isNight ? '#9fb7c4' : '#e9dcb6',
        type: 'mote',
        drag: 0.99,
      });
    }
  };

  // 潮影在岸上生成后仍可能被推到水里，直接用 clampToLand 兜底
  return world;
}

// ---------------------------------------------------------------- 烘焙辅助

function sampleRing(rng, cx, cy, coastRadius, minCoast, maxCoast) {
  const a = rng.angle();
  const r = coastRadius(a) - rng.range(minCoast, maxCoast);
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}

function coastPath(ctx, cx, cy, coast, samples, inset = 0) {
  ctx.beginPath();
  for (let i = 0; i <= samples; i += 1) {
    const idx = i % samples;
    const a = (idx / samples) * Math.PI * 2;
    const r = coast[idx] - inset;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** 沿噪声海岸线画一条会起伏的路径，用来做草地/沙滩的自然交界。 */
function organicCoastPath(ctx, cx, cy, coast, samples, inset, amp, freq, phase) {
  ctx.beginPath();
  for (let i = 0; i <= samples; i += 1) {
    const idx = i % samples;
    const a = (idx / samples) * Math.PI * 2;
    const wobble =
      Math.sin(a * freq + phase) * amp * 0.45 +
      Math.sin(a * (freq * 2.7) + phase * 1.7) * amp * 0.22 +
      Math.sin(a * (freq * 5.3) + phase * 0.6) * amp * 0.12;
    const r = coast[idx] - inset + wobble;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function paintSea(ctx, cx, cy, size, coast, samples, noise) {
  const grad = ctx.createRadialGradient(cx, cy, 300, cx, cy, size * 0.78);
  grad.addColorStop(0, '#3b7f89');
  grad.addColorStop(0.55, '#2b6774');
  grad.addColorStop(1, '#123845');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 深海暗斑
  for (let i = 0; i < 90; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const r = 1000 + Math.random() * 260;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const n = noise.noise2(x * 0.004, y * 0.004);
    ctx.beginPath();
    ctx.ellipse(x, y, 60 + n * 90, 26 + n * 40, a, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(10,40,52,${0.05 + n * 0.07})`;
    ctx.fill();
  }

  // 碎浪：一道道短弧，比同心圆更像被风推着的水面
  for (let i = 0; i < 900; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const r = 420 + Math.random() * 1180;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const len = 12 + Math.random() * 46;
    const tilt = a + Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, len, tilt - 0.5, tilt + 0.5);
    ctx.strokeStyle = `rgba(212,238,236,${0.03 + Math.random() * 0.055})`;
    ctx.lineWidth = 1 + Math.random() * 1.4;
    ctx.stroke();
  }
  // 远处一条条平行的涌浪带，只在深海出现
  for (let band = 0; band < 7; band += 1) {
    const baseR = 1120 + band * 78;
    ctx.beginPath();
    for (let i = 0; i <= 140; i += 1) {
      const a = (i / 140) * Math.PI * 2;
      const wob = Math.sin(a * 6 + band * 2.1) * 16 + Math.sin(a * 15 - band) * 7;
      const x = cx + Math.cos(a) * (baseR + wob);
      const y = cy + Math.sin(a) * (baseR + wob);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(200,230,230,${0.028 + band * 0.004})`;
    ctx.lineWidth = 5 + band;
    ctx.stroke();
  }

  // 近岸浅水
  coastPath(ctx, cx, cy, coast, samples, -4);
  ctx.strokeStyle = 'rgba(150,214,206,0.55)';
  ctx.lineWidth = 34;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(206,238,228,0.35)';
  ctx.lineWidth = 10;
  ctx.stroke();
}

function paintIsland(ctx, cx, cy, coast, samples, coastRadius, noise, rng) {
  // 沙滩
  coastPath(ctx, cx, cy, coast, samples, 2);
  const sandGrad = ctx.createRadialGradient(cx, cy, 180, cx, cy, 1000);
  sandGrad.addColorStop(0, '#e7d4aa');
  sandGrad.addColorStop(0.55, '#ddc79a');
  sandGrad.addColorStop(0.86, '#d2b887');
  sandGrad.addColorStop(1, '#c3a878');
  ctx.fillStyle = sandGrad;
  ctx.fill();

  // 草地：边缘用噪声路径，别是一条尺子画的弧
  organicCoastPath(ctx, cx, cy, coast, samples, 96, 46, 7, 1.2);
  const grassGrad = ctx.createRadialGradient(cx - 70, cy - 130, 90, cx, cy, 850);
  grassGrad.addColorStop(0, '#879c5c');
  grassGrad.addColorStop(0.45, '#748a4e');
  grassGrad.addColorStop(0.8, '#647a45');
  grassGrad.addColorStop(1, '#5a7040');
  ctx.fillStyle = grassGrad;
  ctx.fill();

  // 草地边缘压一圈干草色，再撒几撮探出头的草
  organicCoastPath(ctx, cx, cy, coast, samples, 96, 46, 7, 1.2);
  ctx.strokeStyle = 'rgba(188,188,116,0.16)';
  ctx.lineWidth = 26;
  ctx.lineJoin = 'round';
  ctx.stroke();
  for (let i = 0; i < 260; i += 1) {
    const a = rng.angle();
    const r = coastRadius(a) - 96 - rng.range(-14, 46);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    ctx.beginPath();
    ctx.ellipse(x, y, rng.range(6, 18), rng.range(3, 9), a, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(198,192,126,${rng.range(0.06, 0.16)})`;
    ctx.fill();
  }
  // 长到沙滩上的草
  for (let i = 0; i < 170; i += 1) {
    const a = rng.angle();
    const r = coastRadius(a) - 96 + rng.range(0, 26);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    ctx.strokeStyle = rng.chance(0.6) ? 'rgba(96,118,60,0.55)' : 'rgba(142,156,92,0.5)';
    ctx.lineWidth = 1.2;
    for (let k = -1; k <= 1; k += 1) {
      ctx.beginPath();
      ctx.moveTo(x + k * 2, y + 2);
      ctx.quadraticCurveTo(x + k * 3, y - 5, x + k * 4 + rng.range(-1, 1), y - 9);
      ctx.stroke();
    }
  }

  // 草色斑：小、碎、低对比，远看是绒毛不是水渍
  for (let i = 0; i < 1100; i += 1) {
    const a = rng.angle();
    const r = rng.range(0, 800);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (coastRadius(a) - r < 120) continue;
    const n = noise.noise2(x * 0.005, y * 0.005);
    ctx.beginPath();
    ctx.ellipse(x, y, 8 + n * 26, 5 + n * 15, rng.angle(), 0, Math.PI * 2);
    ctx.fillStyle = n > 0.53 ? `rgba(54,74,38,${0.05 + n * 0.06})` : `rgba(172,190,118,${0.04 + n * 0.05})`;
    ctx.fill();
  }
  // 几块苔藓/阴影，给地面一点体积
  for (let i = 0; i < 34; i += 1) {
    const a = rng.angle();
    const r = rng.range(120, 760);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (coastRadius(a) - r < 150) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, rng.range(22, 58), rng.range(12, 30), rng.angle(), 0, Math.PI * 2);
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(58,82,44,0.10)' : 'rgba(40,58,34,0.08)';
    ctx.fill();
  }

  // 短草：全部是两三个像素的小笔画
  for (let i = 0; i < 7600; i += 1) {
    const x = rng.range(0, 2400);
    const y = rng.range(0, 2400);
    const d = coastRadius(Math.atan2(y - 1200, x - 1200)) - Math.hypot(x - 1200, y - 1200);
    if (d < 104) continue;
    const lean = rng.range(-0.7, 0.7);
    const height = rng.range(1.6, 5);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + lean * 3.4, y - height);
    ctx.strokeStyle = rng.chance(0.55) ? 'rgba(48,70,35,0.22)' : 'rgba(168,190,116,0.30)';
    ctx.lineWidth = rng.chance(0.2) ? 1.4 : 1;
    ctx.stroke();
  }
  // 小花
  for (let i = 0; i < 220; i += 1) {
    const a = rng.angle();
    const r = rng.range(140, 780);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (coastRadius(a) - r < 150) continue;
    const tint = rng.chance(0.55) ? '#f2ecc9' : rng.chance(0.5) ? '#e8c46a' : '#cfd6ef';
    ctx.fillStyle = tint;
    ctx.globalAlpha = rng.range(0.5, 0.85);
    ctx.beginPath();
    ctx.arc(x, y, rng.range(0.9, 1.7), 0, Math.PI * 2);
    ctx.fill();
    if (rng.chance(0.5)) {
      ctx.beginPath();
      ctx.arc(x + 2, y + 1, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 沙面：砾石、贝壳、干裂
  for (let i = 0; i < 3600; i += 1) {
    const x = rng.range(0, 2400);
    const y = rng.range(0, 2400);
    const d = coastRadius(Math.atan2(y - 1200, x - 1200)) - Math.hypot(x - 1200, y - 1200);
    if (d < 3 || d > 128) continue;
    const roll = rng.next();
    if (roll < 0.72) {
      ctx.beginPath();
      ctx.arc(x, y, rng.range(0.4, 1.3), 0, Math.PI * 2);
      ctx.fillStyle = rng.chance(0.35) ? 'rgba(150,126,90,0.3)' : 'rgba(250,244,226,0.4)';
      ctx.fill();
    } else if (roll < 0.94) {
      ctx.beginPath();
      ctx.ellipse(x, y, rng.range(1.6, 3.4), rng.range(0.8, 1.6), rng.angle(), 0, Math.PI * 2);
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(240,224,196,0.4)' : 'rgba(170,148,112,0.28)';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 4, y + 2, x + 9, y - 1);
      ctx.strokeStyle = 'rgba(176,152,114,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // 高潮线：一条深色的碎屑带
  for (let i = 0; i < 420; i += 1) {
    const a = rng.angle();
    const r = coastRadius(a) - rng.range(34, 78);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    ctx.beginPath();
    ctx.ellipse(x, y, rng.range(1, 4.5), rng.range(0.6, 2), a, 0, Math.PI * 2);
    ctx.fillStyle = rng.chance(0.4) ? 'rgba(96,92,64,0.28)' : 'rgba(120,108,76,0.2)';
    ctx.fill();
  }
}

function paintDetails(ctx, cx, cy, coastRadius, coastDist, noise, rng) {
  // 一条通向沙滩的浅色小径：软边、时断时续
  for (let pass = 0; pass < 3; pass += 1) {
    const width = [30, 18, 8][pass];
    const alpha = [0.1, 0.12, 0.1][pass];
    ctx.beginPath();
    for (let i = 0; i <= 30; i += 1) {
      const t = i / 30;
      const y = cy + 140 + t * 540;
      const x = cx + Math.sin(t * 2.6) * 46 + Math.sin(t * 7.1 + pass) * 16 + pass * 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(212,192,150,${alpha})`;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  for (let i = 0; i < 160; i += 1) {
    const t = rng.next();
    const x = cx + Math.sin(t * 2.6) * 46 + rng.range(-18, 18);
    const y = cy + 140 + t * 540 + rng.range(-14, 14);
    ctx.beginPath();
    ctx.ellipse(x, y, rng.range(2, 7), rng.range(1, 3), rng.angle(), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(198,178,138,${rng.range(0.08, 0.18)})`;
    ctx.fill();
  }

  // 草地上的小花：一簇一簇的，远看像纹理，近看有颜色
  for (let i = 0; i < 190; i += 1) {
    const a = rng.angle();
    const r = rng.range(150, 760);
    if (coastRadius(a) - r < 110) continue;
    const gx = cx + Math.cos(a) * r;
    const gy = cy + Math.sin(a) * r;
    const kind = rng.next();
    const petal = kind < 0.45 ? 'rgba(248,246,232,0.9)' : kind < 0.78 ? 'rgba(246,214,150,0.9)' : 'rgba(214,190,236,0.85)';
    const clump = 2 + Math.floor(rng.next() * 4);
    for (let k = 0; k < clump; k += 1) {
      const fx = gx + rng.range(-9, 9);
      const fy = gy + rng.range(-6, 6);
      ctx.fillStyle = 'rgba(96,120,58,0.5)';
      ctx.fillRect(fx - 0.4, fy, 0.8, 2.6);
      ctx.fillStyle = petal;
      ctx.beginPath();
      ctx.arc(fx, fy - 0.6, rng.range(0.9, 1.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 滩上的贝壳与海星：小东西，但凑近了看才觉得这岛住过人
  for (let i = 0; i < 150; i += 1) {
    const a = rng.angle();
    const r = coastRadius(a) - rng.range(24, 108);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (coastDist(x, y) < 14) continue;
    const kind = rng.next();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng.angle());
    if (kind < 0.58) {
      // 扇贝：半圆壳 + 放射纹
      const w = rng.range(3.4, 6.6);
      ctx.fillStyle = `rgba(252,242,232,${rng.range(0.5, 0.86)})`;
      ctx.beginPath();
      ctx.arc(0, 0, w, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(196,164,152,0.45)';
      ctx.lineWidth = 0.7;
      for (let k = -2; k <= 2; k += 1) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(Math.PI + k * 0.3) * w, Math.sin(Math.PI + k * 0.3) * w);
        ctx.stroke();
      }
    } else if (kind < 0.86) {
      // 小螺：一圈压一圈
      const w = rng.range(2.6, 4.4);
      ctx.fillStyle = `rgba(248,232,214,${rng.range(0.5, 0.8)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, w, w * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,156,140,0.5)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(w * 0.22, 0, w * 0.5, 0, Math.PI * 1.7);
      ctx.stroke();
    } else {
      // 海星：五只角
      const w = rng.range(4, 7.5);
      ctx.fillStyle = `rgba(232,150,120,${rng.range(0.4, 0.68)})`;
      ctx.beginPath();
      for (let k = 0; k < 10; k += 1) {
        const ang = (k / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = k % 2 === 0 ? w : w * 0.42;
        const px = Math.cos(ang) * rr;
        const py = Math.sin(ang) * rr;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 潮湿的岸线泡沫
  for (let i = 0; i < 420; i += 1) {
    const a = rng.angle();
    const r = coastRadius(a) - rng.range(1, 16);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (coastDist(x, y) > 20) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, rng.range(4, 20), rng.range(1, 3.2), a, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(238,248,242,${rng.range(0.06, 0.24)})`;
    ctx.fill();
  }

  // 北侧石滩：深色碎石
  for (let i = 0; i < 180; i += 1) {
    const a = -Math.PI / 2 + rng.range(-0.55, 0.55);
    const r = coastRadius(a) - rng.range(20, 210);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const n = noise.noise2(x * 0.01, y * 0.01);
    ctx.beginPath();
    ctx.ellipse(x, y, 2.5 + n * 7, 1.8 + n * 3.6, rng.angle(), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(92,96,100,${0.14 + n * 0.26})`;
    ctx.fill();
  }
}
