// 岛上的活物与碎片：潮影、螃蟹、粒子、飘字。
// 潮影是唯一的敌人——它们怕火，会绕开火光，被墙挡住就拆墙。

import { clamp, dist, dist2 } from './rng.js';

// ---------------------------------------------------------------- 粒子

export function spawnParticle(list, p) {
  list.push({
    x: p.x,
    y: p.y,
    vx: p.vx ?? 0,
    vy: p.vy ?? 0,
    life: p.life ?? 0.6,
    maxLife: p.life ?? 0.6,
    size: p.size ?? 2,
    color: p.color ?? '#fff',
    type: p.type ?? 'dust',
    gravity: p.gravity ?? 0,
    drag: p.drag ?? 0.9,
    spin: p.spin ?? 0,
    angle: p.angle ?? 0,
  });
}

/** 一团向外扩散的粒子，采集、受击、火焰余烬都用它。 */
export function burst(list, x, y, count, options = {}) {
  const { color = '#fff', speed = 60, size = 2, life = 0.5, type = 'dust', spread = Math.PI * 2, angle = 0, gravity = 0 } = options;
  for (let i = 0; i < count; i += 1) {
    const a = angle + (Math.random() - 0.5) * spread;
    const v = speed * (0.35 + Math.random() * 0.65);
    spawnParticle(list, {
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 6,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - (options.lift ?? 0),
      life: life * (0.6 + Math.random() * 0.8),
      size: size * (0.6 + Math.random() * 0.7),
      color,
      type,
      gravity,
      drag: options.drag ?? 0.9,
    });
  }
}

export function updateParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    const damping = Math.pow(p.drag, dt * 60);
    p.vx *= damping;
    p.vy *= damping;
    p.angle += p.spin * dt;
    if (p.type === 'smoke') p.size += dt * 8;
  }
}

// ---------------------------------------------------------------- 飘字

export function addFloater(list, x, y, text, color = '#f2e6cf') {
  list.push({ x, y, text, color, life: 1.25, maxLife: 1.25, vy: -26, drift: (Math.random() - 0.5) * 12 });
}

export function updateFloaters(list, dt) {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const f = list[i];
    f.life -= dt;
    if (f.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    f.y += f.vy * dt;
    f.x += f.drift * dt;
    f.vy *= Math.pow(0.92, dt * 60);
  }
}

// ---------------------------------------------------------------- 潮影

export function createShade(x, y, rng, big = false) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    hp: big ? 8 : 3,
    maxHp: big ? 8 : 3,
    size: big ? 33 : 22,
    big,
    phase: rng.angle(),
    state: 'rise',
    timer: 1.1,
    cooldown: 0,
    hurtFlash: 0,
    dissolve: 1,
    alert: 0,
    facing: 1,
    burn: 0,
    attackAnim: 0,
    core: big ? 2 : 1,
    burnTimer: 0,
  };
}

/** 最近的、能吓退潮影的火光；没有就返回 null。 */
function nearestFire(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of world.structures) {
    const radius = s.lightRadius ?? 0;
    if (radius <= 0) continue;
    const d = dist(x, y, s.x, s.y);
    if (d < radius + 70 && d - radius < bestD) {
      bestD = d - radius;
      best = { structure: s, distance: d, radius };
    }
  }
  return best;
}

export function updateShades(world, player, dt, hooks) {
  const { shadeList } = world;
  for (let i = shadeList.length - 1; i >= 0; i -= 1) {
    const shade = shadeList[i];
    if (shade.frozen) {
      shade.dissolve = 1;
      shade.alert = 1;
      continue;
    }
    shade.hurtFlash = Math.max(0, shade.hurtFlash - dt);
    shade.alert = Math.max(0, shade.alert - dt);
    shade.attackAnim = Math.max(0, shade.attackAnim - dt);
    shade.cooldown = Math.max(0, shade.cooldown - dt);
    shade.burnTimer = Math.max(0, shade.burnTimer - dt);
    shade.timer -= dt;

    if (shade.state === 'die') {
      shade.dissolve -= dt * 1.6;
      if (shade.dissolve <= 0) {
        shadeList.splice(i, 1);
      }
      continue;
    }

    if (shade.state === 'rise') {
      shade.dissolve = clamp(1 - shade.timer / 1.1, 0, 1);
      if (shade.timer <= 0) {
        shade.state = 'stalk';
        hooks.sound?.('monster');
      }
      continue;
    }

    const toPlayerX = player.x - shade.x;
    const toPlayerY = player.y - shade.y;
    const distance = Math.hypot(toPlayerX, toPlayerY) || 1;
    shade.facing = toPlayerX >= 0 ? 1 : -1;

    // 火光：进得太近就后退，并持续被灼烧
    const fire = nearestFire(world, shade.x, shade.y);
    let fearX = 0;
    let fearY = 0;
    let speed = shade.big ? 74 : 88;
    if (fire) {
      const safe = fire.radius * 0.36;
      if (fire.distance < safe) {
        const nx = (shade.x - fire.structure.x) / (fire.distance || 1);
        const ny = (shade.y - fire.structure.y) / (fire.distance || 1);
        fearX = nx * 1.5;
        fearY = ny * 1.5;
        speed *= 0.78;
        shade.burn = 1;
        if (shade.burnTimer <= 0) {
          shade.hp -= 1;
          shade.burnTimer = 0.9;
          shade.hurtFlash = 0.3;
          hooks.burst?.(shade.x, shade.y - 14, 4, { color: '#ffca7a', speed: 40, type: 'spark', life: 0.4 });
          if (shade.hp <= 0) {
            killShade(world, shade, hooks, player);
            continue;
          }
        }
      }
    }

    // 火把让它们迟疑，但挡不住
    if (player.torchOn && distance < 150) speed *= 0.82;

    // 白天融化
    if (!world.isNight) {
      shade.hp -= dt * 6;
      shade.dissolve = Math.max(0, shade.dissolve - dt * 0.5);
      if (shade.hp <= 0) {
        killShade(world, shade, hooks, player);
        continue;
      }
    }

    let dirX = toPlayerX / distance;
    let dirY = toPlayerY / distance;

    // 只在被看见/靠近时追击，否则在火光外围游荡
    const aggro = distance < 620 || shade.state === 'charge';
    if (aggro) {
      shade.state = 'charge';
      shade.alert = Math.max(shade.alert, 0.6);
    }

    dirX += fearX;
    dirY += fearY;
    const len = Math.hypot(dirX, dirY) || 1;
    dirX /= len;
    dirY /= len;

    // 墙：挡路就拆
    const wall = wallInPath(world.structures, shade.x, shade.y, player.x, player.y);
    if (wall && distance > 40) {
      dirX = wall.x - shade.x;
      dirY = wall.y - shade.y;
      const wl = Math.hypot(dirX, dirY) || 1;
      dirX /= wl;
      dirY /= wl;
      speed *= 0.7;
      wall.hp -= dt * 9;
      if (Math.random() < dt * 5) hooks.burst?.(wall.x, wall.y - 10, 2, { color: '#c9a06a', speed: 30, type: 'dust' });
      if (wall.hp <= 0) {
        world.removeStructure(wall);
        hooks.toast?.('木墙被潮影拆开了', '#e2574a');
      }
    }

    // 互相排斥，避免叠成一坨
    for (let j = 0; j < shadeList.length; j += 1) {
      if (j === i) continue;
      const other = shadeList[j];
      const d = dist2(shade.x, shade.y, other.x, other.y);
      const min = (shade.size + other.size) * 0.8;
      if (d < min * min && d > 1) {
        const dd = Math.sqrt(d);
        dirX += ((shade.x - other.x) / dd) * 0.5;
        dirY += ((shade.y - other.y) / dd) * 0.5;
      }
    }

    shade.vx = dirX * speed;
    shade.vy = dirY * speed;
    shade.x += shade.vx * dt;
    shade.y += shade.vy * dt;
    world.clampToLand(shade, 12);

    // 攻击
    if (distance < 34 && shade.attackAnim <= 0 && shade.cooldown <= 0) {
      shade.attackAnim = 0.45;
      shade.cooldown = 1.35;
      hooks.damage?.(shade.big ? 18 : 11, shade);
      hooks.burst?.(player.x, player.y - 8, 7, { color: '#d4513f', speed: 70, type: 'blood' });
    }
  }
}

/** 某段墙是否卡在潮影与玩家之间。 */
function wallInPath(walls, sx, sy, px, py) {
  for (const wall of walls) {
    if (wall.id !== 'wall') continue;
    const localX = Math.cos(-wall.angle) * (sx - wall.x) - Math.sin(-wall.angle) * (sy - wall.y);
    const localY = Math.sin(-wall.angle) * (sx - wall.x) + Math.cos(-wall.angle) * (sy - wall.y);
    const playerLocalX = Math.cos(-wall.angle) * (px - wall.x) - Math.sin(-wall.angle) * (py - wall.y);
    const playerLocalY = Math.sin(-wall.angle) * (px - wall.x) + Math.cos(-wall.angle) * (py - wall.y);
    const crosses = Math.sign(localY) !== Math.sign(playerLocalY) || Math.abs(localY) < 12;
    if (!crosses) continue;
    if (Math.abs(localX) < 30 && Math.abs(localY) < 44) return wall;
  }
  return null;
}

export function hitShade(shade, damage, hooks) {
  shade.hp -= damage;
  shade.hurtFlash = 0.22;
  shade.alert = 0.9;
  hooks.burst?.(shade.x, shade.y - shade.size, 8, {
    color: shade.big ? '#b79cf0' : '#8d6fd1',
    speed: 90,
    type: 'spark',
    life: 0.45,
  });
  if (shade.hp <= 0) return true;
  // 被打退半步
  shade.x -= shade.facing * 6;
  return false;
}

export function killShade(world, shade, hooks, player) {
  if (world.stats) world.stats.kills += 1;
  shade.state = 'die';
  shade.dissolve = 1;
  shade.vx = 0;
  shade.vy = 0;
  hooks.burst?.(shade.x, shade.y - shade.size, 16, {
    color: '#8d6fd1',
    speed: 110,
    type: 'spark',
    life: 0.8,
  });
  hooks.burst?.(shade.x, shade.y - shade.size * 0.7, 6, {
    color: '#2a2438',
    speed: 40,
    type: 'smoke',
    life: 1.2,
  });
  if (shade.big) {
    world.spawnCore(shade.x, shade.y, 2);
    hooks.toast?.('潮主散了，掉下两颗夜核', '#b79cf0');
  } else if (Math.random() < 0.28) {
    world.spawnCore(shade.x, shade.y, 1);
  }
  hooks.sound?.('hit');
  void player;
}

// ---------------------------------------------------------------- 螃蟹

export function createCrab(x, y, rng) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    facing: rng.sign(),
    phase: rng.angle(),
    timer: rng.range(0, 2),
    panic: 0,
  };
}

export function updateCrabs(world, player, dt) {
  for (const crab of world.crabs) {
    crab.timer -= dt;
    const d = dist(crab.x, crab.y, player.x, player.y);
    if (d < 74) {
      crab.panic = 1.2;
      crab.facing = crab.x > player.x ? 1 : -1;
    }
    crab.panic = Math.max(0, crab.panic - dt);
    if (crab.panic > 0) {
      crab.x += (crab.x > player.x ? 1 : -1) * 62 * dt;
      crab.y += Math.sin(crab.phase + world.time * 3) * 22 * dt;
    } else if (crab.timer <= 0) {
      crab.timer = 1.4 + Math.random() * 2.4;
      crab.facing = Math.random() < 0.5 ? -1 : 1;
      crab.vx = crab.facing * (6 + Math.random() * 10);
      crab.vy = (Math.random() - 0.5) * 8;
    } else {
      crab.x += crab.vx * dt;
      crab.y += crab.vy * dt;
      crab.vx *= 0.96;
      crab.vy *= 0.96;
    }
    world.clampToLand(crab, 14);
  }
}
