// 截图场景：?shot=day|night|build|beacon&seed=1。
// 每个场景都是真实世界状态——同样的种子、同样的规则，只是把时间拨到那一刻，
// 把玩家摆到该站的位置，并冻结潮影的追击，方便截到清楚的一帧。

import { DAY, RECIPES } from './config.js';
import { createStructure } from './build.js';
import { createShade } from './entities.js';

export const SHOTS = {
  day: '白天的沙滩采集',
  night: '夜里守着篝火',
  build: '黄昏砌墙',
  beacon: '信标点燃后的最后一夜',
};

const atHour = (hour) => ((hour - 6 + 24) % 24) / 24 * DAY.length;

function nodeOf(world, type) {
  return world.nodes.find((node) => node.type === type && node.depleted <= 0) ?? world.nodes[0];
}

function landNear(world, x, y) {
  if (world.isLand(x, y) && world.coastDist(x, y) > 40) return { x, y };
  for (let r = 20; r < 260; r += 20) {
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (world.isLand(px, py) && world.coastDist(px, py) > 40) return { x: px, y: py };
    }
  }
  return { x: world.centerX, y: world.centerY };
}

function addStructure(world, id, x, y, angle = 0) {
  const spot = landNear(world, x, y);
  const structure = createStructure(id, spot.x, spot.y, angle);
  structure.placedAt = 0;
  world.structures.push(structure);
  return structure;
}

/** 建筑旁边别长树，构图干净一点。 */
function clearAround(world) {
  world.decor = world.decor.filter((d) => {
    if (d.kind !== 'tree' && d.kind !== 'rock') return true;
    return !world.structures.some((s) => Math.hypot(s.x - d.x, s.y - d.y) < 96);
  });
}

function setInventory(player, inventory) {
  player.inventory = { wood: 0, fiber: 0, stone: 0, berry: 0, fish: 0, cooked: 0, core: 0, ...inventory };
}

function toast(game, text, color) {
  game.toasts.push({ text, color, life: 2.4 });
}

export function applyShot(name, game, renderer) {
  const { world, player } = game;
  world.structures.length = 0;
  world.shadeList.length = 0;
  world.drops.length = 0;
  world.decor = world.decor.filter((d) => d.kind !== 'camp');
  // 截图里不要再刷怪，画面只保留安排好的那些
  world.maxShades = () => 0;
  world.spawnTimer = 999;

  if (name === 'day') {
    // 挑一块靠海、且朝东西向的浮木：这样海在一边、陆地在另一边，构图才稳
    let wood = nodeOf(world, 'wood');
    let bestScore = -Infinity;
    for (const node of world.nodes) {
      if (node.type !== 'wood' || node.depleted > 0) continue;
      const outward = Math.atan2(node.y - world.centerY, node.x - world.centerX);
      const sideways = Math.abs(Math.cos(outward));
      const close = 1 - Math.min(world.coastDist(node.x, node.y), 160) / 160;
      // 周围得有点景：树、石头、草丛都算
      let scenery = 0;
      for (const d of world.decor) {
        if (Math.hypot(d.x - node.x, d.y - node.y) < 420) scenery += d.kind === 'tree' ? 3 : 1;
      }
      const score = sideways * 1.4 + close + Math.min(scenery, 14) * 0.09;
      if (score > bestScore) {
        bestScore = score;
        wood = node;
      }
    }
    const outward = Math.atan2(wood.y - world.centerY, wood.x - world.centerX);
    // 往岸里退一点：篝火得生在干沙或草地上，不能搁在浪里
    const spot = landNear(world, wood.x - Math.cos(outward) * 78, wood.y - Math.sin(outward) * 78);
    player.x = spot.x;
    player.y = spot.y;
    player.aim = Math.atan2(wood.y - player.y, wood.x - player.x);
    setInventory(player, { wood: 6, fiber: 4, stone: 2, berry: 5, fish: 1, cooked: 1 });
    player.hunger = 78;
    player.health = 92;
    player.torchUnlocked = true;
    player.torchOn = false;
    world.clock = atHour(9.6);
    addStructure(world, 'campfire', player.x - 110, player.y + 30);
    clearAround(world);
    world.particles.push(
      { x: wood.x, y: wood.y - 6, vx: -10, vy: -34, life: 1.2, maxLife: 1.2, size: 2.4, color: '#d8c98a', type: 'dust', gravity: 120, drag: 0.96, spin: 0, angle: 0 },
      { x: wood.x + 6, y: wood.y - 4, vx: 14, vy: -26, life: 1, maxLife: 1, size: 2, color: '#b98a55', type: 'dust', gravity: 140, drag: 0.96, spin: 0, angle: 0 },
    );
    toast(game, '+2 浮木', '#d8b184');
    game.player.distanceWalked = 1840;
    world.stats = { gathered: 14, kills: 0 };
  }

  if (name === 'night') {
    const base = landNear(world, world.spawn.x, world.spawn.y - 40);
    player.x = base.x;
    player.y = base.y;
    player.aim = -Math.PI / 2 + 0.12;
    setInventory(player, { wood: 9, fiber: 7, stone: 5, berry: 3, fish: 2, cooked: 2, core: 1 });
    player.health = 62;
    player.hunger = 46;
    player.torchUnlocked = true;
    player.torchOn = true;
    player.distanceWalked = 5120;
    world.day = 2;
    world.clock = atHour(22.15);
    world.stats = { gathered: 34, kills: 3 };

    const fire = addStructure(world, 'campfire', player.x - 12, player.y - 96);
    fire.fuel = 120;
    addStructure(world, 'trap', player.x - 132, player.y + 16);
    addStructure(world, 'wall', player.x - 92, player.y - 138, 0.22);
    addStructure(world, 'wall', player.x + 74, player.y - 138, -0.18);
    addStructure(world, 'wall', player.x - 12, player.y - 188, 0.02);
    clearAround(world);

    const positions = [
      [player.x - 168, player.y - 176, 1.06],
      [player.x + 172, player.y - 158, 1.0],
      [player.x + 108, player.y + 128, 0.94],
    ];
    positions.forEach(([x, y, scale], index) => {
      const spot = landNear(world, x, y);
      const shade = createShade(spot.x, spot.y, world.rng, index === 0);
      shade.state = 'charge';
      shade.frozen = true;
      shade.dissolve = 1;
      shade.alert = 1;
      shade.size *= scale;
      shade.phase = index * 2.1;
      world.shadeList.push(shade);
    });

    game.banner = null;
    toast(game, '夜潮来了 · 靠近火堆', '#f0b3a4');
  }

  if (name === 'build') {
    const base = landNear(world, world.spawn.x + 30, world.spawn.y - 90);
    player.x = base.x;
    player.y = base.y;
    player.aim = 0.15;
    setInventory(player, { wood: 11, fiber: 6, stone: 3, berry: 4, fish: 1, cooked: 1 });
    player.health = 74;
    player.hunger = 58;
    player.torchUnlocked = true;
    player.torchOn = false;
    player.distanceWalked = 3260;
    world.clock = atHour(17.15);
    world.stats = { gathered: 26, kills: 1 };

    const fire = addStructure(world, 'campfire', player.x - 92, player.y + 26);
    fire.fuel = 96;
    addStructure(world, 'wall', player.x - 156, player.y - 46, 1.35);
    addStructure(world, 'wall', player.x - 156, player.y + 6, 1.35);
    addStructure(world, 'trap', player.x + 110, player.y + 54);
    clearAround(world);

    const ghost = landNear(world, player.x + 86, player.y - 6);
    game.build = {
      active: true,
      recipe: RECIPES.find((r) => r.id === 'wall'),
      x: ghost.x,
      y: ghost.y,
      angle: 1.32,
      ok: true,
    };
    toast(game, '选个位置放下木墙', '#ffd9a0');
  }

  if (name === 'beacon') {
    const base = landNear(world, world.spawn.x - 20, world.spawn.y - 110);
    player.x = base.x;
    player.y = base.y;
    player.aim = -0.5;
    setInventory(player, { wood: 4, fiber: 3, stone: 2, berry: 6, fish: 1, cooked: 3, core: 1 });
    player.health = 54;
    player.hunger = 38;
    player.torchUnlocked = true;
    player.torchOn = true;
    player.distanceWalked = 8840;
    world.day = 3;
    world.clock = atHour(4.6);
    world.stats = { gathered: 61, kills: 7 };

    const beacon = addStructure(world, 'beacon', player.x + 168, player.y - 58);
    beacon.lit = true;
    world.beaconPlaced = true;
    const fire = addStructure(world, 'campfire', player.x - 78, player.y + 42);
    fire.fuel = 70;
    addStructure(world, 'wall', player.x - 30, player.y - 74, 0.1);
    addStructure(world, 'wall', player.x + 40, player.y - 74, 0.1);
    addStructure(world, 'trap', player.x - 150, player.y + 20);
    clearAround(world);

    [
      [player.x - 186, player.y - 118, 1.0],
      [player.x + 236, player.y - 96, 1.12],
    ].forEach(([x, y, scale], index) => {
      const spot = landNear(world, x, y);
      const shade = createShade(spot.x, spot.y, world.rng, false);
      shade.state = 'charge';
      shade.frozen = true;
      shade.dissolve = 1;
      shade.alert = 1;
      shade.size *= scale;
      shade.phase = index + 1.4;
      world.shadeList.push(shade);
    });

    game.banner = null;
    toast(game, '光柱刺破了夜', '#a9d4ff');
  }

  world.hour = 6 + (world.clock / world.length) * 24;
  world.lastPhase = world.samplePhase();
  world.updateLight();
  renderer.cam.x = player.x;
  renderer.cam.y = player.y;
  // 让镜头对准目标方向一点点，画面重心更好
  renderer.cam.x += Math.cos(player.aim) * 26;
  renderer.cam.y += Math.sin(player.aim) * 26;
  player.invuln = 999;
}
