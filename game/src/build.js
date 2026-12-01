// 建造系统：火堆、火把、木墙、鱼笼、信标。
// 负责生成建筑实例、判断能不能放下、每晚的燃料与渔获结算，以及给渲染层提供光源列表。

import { LIGHT, RECIPES } from './config.js';
import { dist } from './rng.js';

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) ?? null;
}

export function canAfford(inventory, recipe) {
  return Object.entries(recipe.cost).every(([item, n]) => (inventory[item] ?? 0) >= n);
}

export function payCost(inventory, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) inventory[item] -= n;
}

export function missingCost(inventory, recipe) {
  return Object.entries(recipe.cost)
    .filter(([item, n]) => (inventory[item] ?? 0) < n)
    .map(([item, n]) => `${item}:${n - (inventory[item] ?? 0)}`);
}

export function createStructure(id, x, y, angle = 0) {
  const base = { id, x, y, angle, placedAt: 0, hp: 1, maxHp: 1, lightRadius: 0 };
  if (id === 'campfire') {
    return { ...base, lit: true, fuel: LIGHT.campfire.fuel, maxFuel: LIGHT.campfire.fuel, lightRadius: LIGHT.campfire.radius, hp: 60, maxHp: 60 };
  }
  if (id === 'wall') {
    return { ...base, hp: 95, maxHp: 95, length: 48 };
  }
  if (id === 'trap') {
    return { ...base, fish: 0, hp: 40, maxHp: 40 };
  }
  if (id === 'beacon') {
    return { ...base, lit: true, hp: 200, maxHp: 200, lightRadius: LIGHT.beacon.radius, charge: 0 };
  }
  return base;
}

/** 放置合法性：在陆地上、离别的建筑有点距离、不压着玩家。 */
export function canPlace(world, id, x, y) {
  if (!world.isLand(x, y)) return { ok: false, reason: '这里不是陆地' };
  if (world.coastDist(x, y) < (id === 'trap' ? 4 : 26)) return { ok: false, reason: '离海太近了' };
  for (const s of world.structures) {
    const min = id === 'wall' || s.id === 'wall' ? 26 : 46;
    if (dist(s.x, s.y, x, y) < min) return { ok: false, reason: '这里已经有东西了' };
  }
  for (const node of world.nodes) {
    if (node.depleted <= 0 && dist(node.x, node.y, x, y) < 30) return { ok: false, reason: '挡着采集点了' };
  }
  if (!world.canPlaceOn(x, y)) return { ok: false, reason: '地面不平' };
  return { ok: true, reason: '' };
}

export function placeStructure(world, id, x, y, angle, inventory, hooks) {
  const recipe = recipeById(id);
  if (!recipe || !canAfford(inventory, recipe)) return null;
  const check = canPlace(world, id, x, y);
  if (!check.ok) {
    hooks?.toast?.(check.reason, '#e2574a');
    return null;
  }
  payCost(inventory, recipe);
  const structure = createStructure(id, x, y, angle);
  structure.placedAt = world.clock;
  world.structures.push(structure);
  if (id === 'beacon') {
    world.beaconPlaced = true;
    world.onBeacon?.();
  }
  hooks?.sound?.('place');
  hooks?.burst?.(x, y, 10, { color: '#d9c8a6', speed: 60, type: 'dust', life: 0.5 });
  return structure;
}

/** 火堆喂一根木头，续 90 秒。 */
export function feedFire(world, structure, inventory) {
  if ((inventory.wood ?? 0) < 1) return false;
  inventory.wood -= 1;
  structure.fuel = Math.min(structure.maxFuel, structure.fuel + 90);
  structure.lit = true;
  return true;
}

export function updateStructures(world, dt, hooks) {
  for (let i = world.structures.length - 1; i >= 0; i -= 1) {
    const s = world.structures[i];
    if (s.id === 'campfire') {
      if (s.fuel > 0) {
        s.fuel -= dt;
        s.lit = true;
        if (Math.random() < dt * 2.2) {
          world.particles.push({
            x: s.x + (Math.random() - 0.5) * 8,
            y: s.y - 20,
            vx: (Math.random() - 0.5) * 14,
            vy: -22 - Math.random() * 16,
            life: 1.4,
            maxLife: 1.4,
            size: 2.4,
            color: '#6f6a72',
            type: 'smoke',
            gravity: 0,
            drag: 0.98,
            spin: 0,
            angle: 0,
          });
        }
      } else if (s.lit) {
        s.lit = false;
        hooks?.toast?.('火堆熄了，添些木头', '#ffb257');
      }
      s.lightRadius = s.lit ? LIGHT.campfire.radius * (s.fuel < 25 ? 0.72 : 1) : 0;
    } else if (s.id === 'beacon') {
      s.charge += dt;
      s.lightRadius = s.lit ? LIGHT.beacon.radius : 0;
      if (Math.random() < dt * 6) {
        world.particles.push({
          x: s.x + (Math.random() - 0.5) * 10,
          y: s.y - 44,
          vx: (Math.random() - 0.5) * 12,
          vy: -30 - Math.random() * 20,
          life: 1.6,
          maxLife: 1.6,
          size: 1.8,
          color: '#bcdcff',
          type: 'spark',
          gravity: 0,
          drag: 0.98,
          spin: 0,
          angle: 0,
        });
      }
    }
  }
}

/** 黎明结算：鱼笼收鱼。 */
export function settleDawn(world) {
  const caught = [];
  for (const s of world.structures) {
    if (s.id === 'trap' && s.fish < 3) {
      s.fish += 1;
      caught.push(s);
    }
  }
  return caught;
}

export function nearestStructure(world, x, y, range, filter = () => true) {
  let best = null;
  let bestD = range;
  for (const s of world.structures) {
    if (!filter(s)) continue;
    const d = dist(x, y, s.x, s.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best ? { structure: best, distance: bestD } : null;
}

/** 夜里所有会发光的建筑，渲染层拿去挖暗角。 */
export function structureLights(world, time) {
  const lights = [];
  for (const s of world.structures) {
    if (!s.lightRadius) continue;
    const flicker = s.id === 'campfire' ? 0.94 + Math.sin(time * 11 + s.x) * 0.04 + Math.sin(time * 17) * 0.02 : 1;
    lights.push({
      x: s.x,
      y: s.y - (s.id === 'beacon' ? 42 : 8),
      radius: s.lightRadius * flicker,
      color: s.id === 'campfire' ? 'rgba(255,168,86,' : 'rgba(150,196,255,',
      strength: s.id === 'beacon' ? 1 : 0.95,
      type: s.id,
    });
  }
  return lights;
}
