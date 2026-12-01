// 玩家：移动、体力、翻滚、饥饿与进食，以及采集/挥击的基础动作。
// 位置用"速度 + 加速度 + 摩擦"积分，手感比直接赋值柔和；翻滚期间有无敌帧。

import { PLAYER, STATS } from './config.js';
import { clamp, damp } from './rng.js';
import { burst } from './entities.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    aim: -Math.PI / 2,
    moving: false,
    walkPhase: 0,
    health: STATS.maxHealth,
    hunger: STATS.maxHunger,
    stamina: STATS.maxStamina,
    inventory: { wood: 0, fiber: 0, stone: 0, berry: 2, fish: 0, cooked: 0, core: 0 },
    torchUnlocked: false,
    torchOn: false,
    attack: 0,
    attackCooldown: 0,
    rolling: 0,
    rollCooldown: 0,
    rollDirX: 0,
    rollDirY: 0,
    invuln: 0,
    hurtFlash: 0,
    lastDamageAt: -99,
    exhausted: false,
    steps: 0,
    distanceWalked: 0,
    alive: true,
  };
}

export function updatePlayer(player, dt, ctx) {
  const { input, world, hooks } = ctx;
  player.attack = Math.max(0, player.attack - dt * 3.4);
  player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  player.rollCooldown = Math.max(0, player.rollCooldown - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.2);
  player.rolling = Math.max(0, player.rolling - dt);

  const axis = input.axis();
  const sprinting = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
  const wantsSprint = sprinting && (axis.x !== 0 || axis.y !== 0) && player.stamina > 4 && player.hunger > 0;

  // 翻滚
  if (input.hasPress('Space') && player.rollCooldown <= 0 && player.rolling <= 0) {
    input.takePress('Space');
    const dx = axis.x !== 0 || axis.y !== 0 ? axis.x : Math.cos(player.aim);
    const dy = axis.x !== 0 || axis.y !== 0 ? axis.y : Math.sin(player.aim);
    player.rollDirX = dx;
    player.rollDirY = dy;
    player.rolling = PLAYER.rollTime;
    player.rollCooldown = PLAYER.rollCooldown;
    player.invuln = 0.26;
    player.stamina = Math.max(0, player.stamina - 12);
    hooks.sound?.('swing');
    burst(world.particles, player.x, player.y + 4, 6, { color: '#e7dcc2', speed: 40, type: 'dust', life: 0.35 });
  }

  let speed;
  if (player.rolling > 0) {
    speed = PLAYER.rollSpeed * (0.55 + 0.45 * (player.rolling / PLAYER.rollTime));
    player.vx = player.rollDirX * speed;
    player.vy = player.rollDirY * speed;
  } else {
    speed = wantsSprint ? PLAYER.sprintSpeed : PLAYER.speed;
    if (player.hunger <= 0) speed *= 0.72;
    const targetX = axis.x * speed;
    const targetY = axis.y * speed;
    const rate = axis.x === 0 && axis.y === 0 ? PLAYER.friction : PLAYER.accel / speed;
    player.vx = damp(player.vx, targetX, rate * 6, dt);
    player.vy = damp(player.vy, targetY, rate * 6, dt);
  }

  if (wantsSprint) {
    player.stamina = Math.max(0, player.stamina - STATS.sprintDrain * dt);
    if (Math.random() < dt * 12) {
      burst(world.particles, player.x - Math.cos(player.aim) * 8, player.y, 1, {
        color: '#e7dcc2',
        speed: 20,
        type: 'dust',
        life: 0.35,
      });
    }
  } else {
    player.stamina = Math.min(STATS.maxStamina, player.stamina + STATS.staminaRegen * dt);
  }

  const dx = player.vx * dt;
  const dy = player.vy * dt;
  player.x += dx;
  player.y += dy;
  player.distanceWalked += Math.hypot(dx, dy);

  const velocity = Math.hypot(player.vx, player.vy);
  player.moving = velocity > 18;
  if (player.moving) player.walkPhase += dt * (6 + velocity * 0.035);

  // 障碍物：树与石头，圆形推开
  for (const decor of world.decor) {
    if (!decor.solid) continue;
    const radius = decor.kind === 'tree' ? 20 : 24;
    const ddx = player.x - decor.x;
    const ddy = player.y - decor.y;
    const d = Math.hypot(ddx, ddy);
    const min = radius + PLAYER.radius * 0.5;
    if (d < min && d > 0.001) {
      player.x = decor.x + (ddx / d) * min;
      player.y = decor.y + (ddy / d) * min;
    }
  }
  world.clampToLand(player, 16);

  // 饥饿与生命
  player.hunger = Math.max(0, player.hunger - STATS.hungerDrain * dt);
  if (player.hunger <= 0) {
    player.health -= STATS.starveDamage * dt;
    player.hurtFlash = Math.max(player.hurtFlash, 0.18);
  } else if (player.hunger > STATS.regenHunger && world.time - player.lastDamageAt > 6) {
    player.health = Math.min(STATS.maxHealth, player.health + STATS.regenRate * dt);
  }
  if (player.health <= 0) {
    player.health = 0;
    player.alive = false;
  }
}

/** 吃最顶饿的那样东西。返回吃掉的物品 id，没得吃返回 null。 */
export function eatBest(player) {
  const order = ['cooked', 'fish', 'berry'];
  for (const item of order) {
    if ((player.inventory[item] ?? 0) > 0) {
      player.inventory[item] -= 1;
      const gain = item === 'cooked' ? 42 : item === 'fish' ? 20 : 14;
      player.hunger = clamp(player.hunger + gain, 0, STATS.maxHunger);
      if (item === 'cooked') player.health = clamp(player.health + 6, 0, STATS.maxHealth);
      return { item, gain };
    }
  }
  return null;
}

export function damagePlayer(player, amount, world, hooks) {
  if (player.invuln > 0 || !player.alive) return false;
  player.health -= amount;
  player.hurtFlash = 1;
  player.invuln = 0.55;
  player.lastDamageAt = world.time;
  hooks?.sound?.('hurt');
  hooks?.shake?.(7, 0.32);
  burst(world.particles, player.x, player.y - 12, 8, { color: '#d4513f', speed: 80, type: 'blood', life: 0.55 });
  if (player.health <= 0) {
    player.health = 0;
    player.alive = false;
    return true;
  }
  return false;
}
