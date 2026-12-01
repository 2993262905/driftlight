// 入口：一台"岛上的时钟"。输入、世界、界面都在这一个循环里对齐。
// 状态机：title（标题）→ play（游玩）→ pause（暂停）/ dead（倒下）/ win（获救）。

import { DAY, ITEMS, PLAYER, RECIPES } from './config.js';
import { createWorld } from './world.js';
import { createPlayer, damagePlayer, eatBest, updatePlayer } from './player.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createSound } from './audio.js';
import { addFloater, burst, hitShade, killShade } from './entities.js';
import { canAfford, canPlace, createStructure, feedFire, nearestStructure, placeStructure } from './build.js';
import { drawCraftPanel, drawEnd, drawHUD, drawPause, drawTitle, craftHitTest, craftHover, uiScaleFor } from './ui.js';
import { applyShot, SHOTS } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261130;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const renderer = createRenderer(canvas);
const sound = createSound();
const input = createInput(canvas, () => sound.start());
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

let game = null;

function addToast(text, color = '#f4ead6') {
  game.toasts.push({ text, color, life: 2.2 });
  if (game.toasts.length > 3) game.toasts.shift();
}

function showBanner(title, sub, life = 2.6) {
  game.banner = { title, sub, life, maxLife: life };
}

function giveItem(item, count, x, y) {
  game.player.inventory[item] = (game.player.inventory[item] ?? 0) + count;
  game.ui.itemFlash[item] = 1;
  if (x !== undefined) {
    addFloater(game.world.floaters, x, y, `+${count} ${ITEMS[item].name}`, ITEMS[item].tint);
  }
}

function newGame() {
  const world = createWorld(seed);
  const player = createPlayer(world.spawn.x, world.spawn.y);
  // 开局：昨夜留下的余烬，是这局游戏的第一盏灯
  const fire = createStructure('campfire', world.spawn.x - 6, world.spawn.y - 74);
  fire.fuel = 78;
  world.structures.push(fire);

  const game2 = {
    world,
    player,
    state: shotName ? 'play' : 'title',
    panel: null,
    build: { active: false, recipe: null, x: 0, y: 0, angle: 0, ok: false },
    toasts: [],
    banner: null,
    prompt: null,
    ui: { itemFlash: {} },
    audioMuted: false,
    time: 0,
    mouse: { x: window.innerWidth / 2, y: window.innerHeight / 2 - 60 },
    shot: shotName,
    freezePlayer: Boolean(shotName),
    shake: 0,
  };
  const hooks = {
    sound: (name) => sound.play(name),
    toast: (text, color) => addToast(text, color),
    burst: (x, y, count, options) => burst(world.particles, x, y, count, options),
    shake: (amount) => renderer.shake(amount),
    damage: (amount) => {
      if (damagePlayer(player, amount, world, hooks)) die();
    },
  };
  game2.hooks = hooks;
  world.onDawn = (fishCaught) => {
    if (world.beaconPlaced) {
      game2.state = 'win';
      sound.play('win');
      return;
    }
    addToast(`天亮了，第 ${world.day} 天`, '#ffd9a0');
    player.health = Math.min(100, player.health + 8);
    player.hunger = Math.max(0, player.hunger - 4);
    sound.play('dawn');
    if (fishCaught > 0) addToast(`鱼笼里收了 ${fishCaught} 条银鱼`, '#8fc4cc');
    showBanner(`第 ${world.day} 天`, '潮水退了，趁现在多捡一点。', 2.4);
  };
  world.onNight = (night) => {
    showBanner(`第 ${world.day} 夜 · 夜潮`, night === 1 ? '它们从水里爬上来，怕火。' : '火别灭，天亮就好了。', 3);
    sound.play('monster');
    addToast('夜潮来了 · 靠近火堆', '#f0b3a4');
  };
  world.onBeacon = () => igniteBeacon(game2);

  // 标题画面停在黄昏，火光和萤火一起当背景
  if (!shotName) {
    world.clock = ((17.25 - 6) / 24) * DAY.length;
    world.hour = 17.25;
    world.updateLight();
  }

  renderer.cam.x = player.x;
  renderer.cam.y = player.y;
  return game2;
}

function igniteBeacon(g) {
  const world = g.world;
  showBanner('信标亮了', '光柱刺破夜色，也把潮影引了过来。', 3.2);
  addToast('活到天亮，船就到了', '#a9d4ff');
  sound.play('lit');
  renderer.shake(6);
  // 若还是白天，让夜晚提前到来，立刻进入终局考验
  if (!world.isNight && world.hour < 17) {
    world.clock = ((18.4 - 6) / 24) * DAY.length;
    world.updateLight();
  }
  // 信标周围所有潮影都被激怒
  for (const shade of world.shadeList) {
    shade.alert = 3;
    shade.cooldown = 0;
  }
  world.spawnTimer = 1;
}

function die() {
  if (game.state === 'dead') return;
  game.state = 'dead';
  sound.play('hurt');
}

function restart() {
  game = newGame();
  game.state = 'play';
  showBanner(`第 1 天`, '先从岸边的浮木开始。', 2.6);
  addToast('你在余烬边醒来', '#ffd9a0');
}

// ---------------------------------------------------------------- 动作

function nearestNodeInRange(range = PLAYER.interactRange, cone = 2.4) {
  const { world, player } = game;
  let best = null;
  let bestD = range;
  for (const node of world.nodes) {
    if (node.depleted > 0 || node.drift) continue;
    const d = Math.hypot(node.x - player.x, node.y - player.y);
    if (d > bestD) continue;
    if (d > 26) {
      const a = Math.atan2(node.y - player.y, node.x - player.x);
      let diff = Math.abs(a - player.aim) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > cone) continue;
    }
    best = node;
    bestD = d;
  }
  return best;
}

function chopNode(node) {
  const { world, player } = game;
  const result = world.harvest(node);
  sound.play('chop');
  renderer.shake(1.5);
  if (!result) return;
  if (result.partial) return;
  for (const [item, count] of Object.entries(result.gains)) {
    giveItem(item, count, node.x, node.y - 18);
  }
}

function swing() {
  const { player, world } = game;
  if (player.attackCooldown > 0 || player.rolling > 0) return;
  player.attack = 1;
  player.attackCooldown = PLAYER.attackCooldown;
  sound.play(player.torchUnlocked && player.torchOn ? 'hit' : 'swing');

  let hitSomething = false;
  for (const shade of world.shadeList) {
    if (shade.state === 'die') continue;
    const d = Math.hypot(shade.x - player.x, shade.y - player.y);
    if (d > PLAYER.attackRange + shade.size) continue;
    const a = Math.atan2(shade.y - player.y, shade.x - player.x);
    let diff = Math.abs(a - player.aim) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > PLAYER.attackArc) continue;
    const damage = player.torchOn ? 2 : 1;
    hitSomething = true;
    renderer.shake(3);
    if (hitShade(shade, damage, game.hooks)) {
      killShade(world, shade, game.hooks, player);
    }
  }
  if (hitSomething) return;

  const node = nearestNodeInRange(70, 1.2);
  if (node) chopNode(node);
}

function interact() {
  const { world, player } = game;
  const fire = nearestStructure(world, player.x, player.y, 112, (s) => s.id === 'campfire');
  if (fire && fire.structure.fuel < fire.structure.maxFuel - 8) {
    if ((player.inventory.wood ?? 0) > 0) {
      feedFire(world, fire.structure, player.inventory);
      sound.play('place');
      addFloater(world.floaters, fire.structure.x, fire.structure.y - 26, '火更旺了', '#ffb257');
      burst(world.particles, fire.structure.x, fire.structure.y - 12, 8, { color: '#ffb257', speed: 50, type: 'spark', life: 0.6 });
    } else {
      addToast('需要一根浮木', '#e8a08f');
    }
    return;
  }
  const trap = nearestStructure(world, player.x, player.y, 64, (s) => s.id === 'trap' && s.fish > 0);
  if (trap) {
    giveItem('fish', trap.structure.fish, trap.structure.x, trap.structure.y - 22);
    trap.structure.fish = 0;
    sound.play('pick');
    return;
  }
  const node = nearestNodeInRange();
  if (node) {
    chopNode(node);
    player.attack = 1;
    player.attackCooldown = PLAYER.attackCooldown * 0.8;
  }
}

function eat() {
  const result = eatBest(game.player);
  if (!result) {
    addToast('背包里没有吃的', '#e8a08f');
    return;
  }
  sound.play('eat');
  addToast(`吃掉了${ITEMS[result.item].name} · 饱食 +${result.gain}`, '#ffd9a0');
  addFloater(game.world.floaters, game.player.x, game.player.y - 30, `+${result.gain} 饱食`, '#e8b558');
}

function toggleTorch() {
  const { player } = game;
  if (!player.torchUnlocked) {
    addToast('还没有火把，按 C 手工编一个', '#e8a08f');
    return;
  }
  player.torchOn = !player.torchOn;
  sound.play(player.torchOn ? 'lit' : 'deny');
  addToast(player.torchOn ? '火把点着了' : '火把熄了', player.torchOn ? '#ffd9a0' : '#9aa1a8');
}

function craft(recipe) {
  const { player } = game;
  if (!canAfford(player.inventory, recipe)) {
    sound.play('deny');
    const missing = Object.entries(recipe.cost)
      .filter(([item, need]) => (player.inventory[item] ?? 0) < need)
      .map(([item, need]) => `${ITEMS[item].name} ${need - (player.inventory[item] ?? 0)}`)
      .join('、');
    addToast(`还差 ${missing}`, '#e8a08f');
    return;
  }
  if (recipe.place) {
    game.panel = null;
    game.build = {
      active: true,
      recipe,
      x: game.mouseWorld.x,
      y: game.mouseWorld.y,
      angle: recipe.id === 'wall' ? player.aim + Math.PI / 2 : 0,
      ok: false,
    };
    addToast(`选个位置放下${recipe.name}`, '#ffd9a0');
    return;
  }
  // 火把：立刻生效
  for (const [item, need] of Object.entries(recipe.cost)) player.inventory[item] -= need;
  if (recipe.id === 'torch') {
    player.torchUnlocked = true;
    player.torchOn = true;
  }
  sound.play('craft');
  addToast(`${recipe.name}做好了`, '#ffd9a0');
  game.panel = null;
}

function placeBuild() {
  const build = game.build;
  if (!build.active) return;
  const { world, player } = game;
  const check = canPlace(world, build.recipe.id, build.x, build.y);
  if (!check.ok) {
    sound.play('deny');
    addToast(check.reason, '#e8a08f');
    return;
  }
  if (!canAfford(player.inventory, build.recipe)) {
    sound.play('deny');
    addToast('材料不够了', '#e8a08f');
    build.active = false;
    return;
  }
  const structure = placeStructure(world, build.recipe.id, build.x, build.y, build.angle, player.inventory, game.hooks);
  if (!structure) return;
  addFloater(world.floaters, build.x, build.y - 28, build.recipe.name, '#f4ead6');
  if (build.recipe.id === 'wall' && canAfford(player.inventory, build.recipe)) {
    // 连续砌墙
    return;
  }
  build.active = false;
}

// ---------------------------------------------------------------- 每帧

function update(dt) {
  game.time += dt;
  // 准星要贴着真实指针走：每帧把输入层的坐标同步过来
  game.mouse.x = input.mouse.x;
  game.mouse.y = input.mouse.y;
  game.mouseWorld = renderer.toWorld(input.mouse.x, input.mouse.y);

  for (const toast of game.toasts) toast.life -= dt;
  game.toasts = game.toasts.filter((toast) => toast.life > 0);
  if (game.banner) {
    game.banner.life -= dt;
    if (game.banner.life <= 0) game.banner = null;
  }
  for (const key of Object.keys(game.ui.itemFlash)) {
    game.ui.itemFlash[key] = Math.max(0, game.ui.itemFlash[key] - dt * 2.4);
  }
  if (game.state !== 'play') game.panel = null;

  // 标题：让海面与火自己动
  if (game.state === 'title') {
    game.world.time += dt;
    game.world.updateLight();
    game.player.aim = -Math.PI / 2 + Math.sin(game.time * 0.3) * 0.5;
    game.player.moving = false;
    if (input.hasAnyPress() || input.mouse.pressed) {
      input.takeClick();
      game.state = 'play';
      sound.start();
      game.world.clock = ((8 - 6) / 24) * DAY.length;
      game.world.hour = 8;
      game.world.lastPhase = '白天';
      game.world.updateLight();
      showBanner('第 1 天', '先捡浮木和石片，天黑前把火生起来。', 3);
      addToast('你在余烬边醒来', '#ffd9a0');
    }
    return;
  }

  if (game.state === 'pause') {
    if (input.hasPress('Escape')) {
      input.takePress('Escape');
      game.state = 'play';
    }
    if (input.hasPress('KeyR')) restart();
    return;
  }

  if (game.state === 'dead' || game.state === 'win') {
    game.world.time += dt;
    if (input.hasPress('KeyR')) restart();
    return;
  }

  // 手工面板打开时时间也停下（但火焰继续晃）
  if (game.panel === 'craft') {
    game.world.time += dt;
    craftHover(input.mouse.x, input.mouse.y);
    if (input.takePress('Escape') || input.takePress('KeyC')) {
      game.panel = null;
    } else if (input.takeClick()) {
      const recipe = craftHitTest(input.mouse.x, input.mouse.y);
      if (recipe) craft(recipe);
    } else {
      const keys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
      for (let i = 0; i < keys.length; i += 1) {
        if (input.takePress(keys[i])) craft(RECIPES[i]);
      }
    }
    return;
  }

  // ---- 游玩 ----
  if (input.takePress('KeyC')) {
    game.panel = 'craft';
    game.build.active = false;
    return;
  }
  if (input.takePress('KeyT')) toggleTorch();
  if (input.takePress('KeyQ')) eat();
  if (input.takePress('KeyM')) {
    game.audioMuted = sound.toggleMute();
    addToast(game.audioMuted ? '静音' : '声音开启', '#9aa1a8');
  }
  if (input.takePress('Escape')) {
    if (game.build.active) {
      game.build.active = false;
      addToast('取消建造', '#9aa1a8');
    } else {
      game.state = 'pause';
      return;
    }
  }

  const { player, world } = game;
  if (!game.freezePlayer) {
    player.aim = Math.atan2(game.mouseWorld.y - player.y, game.mouseWorld.x - player.x);
  }

  if (!game.freezePlayer) {
    updatePlayer(player, dt, { input, world, hooks: game.hooks });
  } else {
    player.moving = false;
  }

  world.update(dt, player, game.hooks);

  // 采集/攻击（建造模式下左键是放置）
  if (game.build.active) {
    if (!game.freezePlayer) {
      game.build.x = game.mouseWorld.x;
      game.build.y = game.mouseWorld.y;
    }
    if (game.build.recipe.id === 'wall') {
      const wheel = input.takeWheel();
      if (wheel !== 0) game.build.angle += wheel * 0.16;
    } else {
      input.takeWheel();
    }
    game.build.ok = canPlace(world, game.build.recipe.id, game.build.x, game.build.y).ok;
    if (input.takeClick()) placeBuild();
  } else {
    input.takeWheel();
    if (input.takeClick() && !game.freezePlayer) swing();
    if (input.hasPress('KeyE') && !game.freezePlayer) {
      input.takePress('KeyE');
      interact();
    }
  }

  // 提示
  game.prompt = null;
  if (!game.build.active) {
    const fire = nearestStructure(world, player.x, player.y, 112, (s) => s.id === 'campfire' && s.fuel < s.maxFuel - 8);
    const trap = nearestStructure(world, player.x, player.y, 64, (s) => s.id === 'trap' && s.fish > 0);
    const node = nearestNodeInRange(66, 2.6);
    if (fire) game.prompt = { key: 'E', text: `添柴 · 火堆 ${(fire.structure.fuel / 60).toFixed(1)} 分钟` };
    else if (trap) game.prompt = { key: 'E', text: '收起鱼笼里的银鱼' };
    else if (node) {
      const label = { wood: '浮木', fiber: '苇草', stone: '石片', berry: '浆果' }[node.type];
      game.prompt = { key: 'E', text: `采集 ${label}` };
    }
  }

  if (!player.alive) die();

  // 屏幕状态栏（给读屏器）
  const threat = world.shadeList.filter((s) => s.state !== 'die').length;
  status.textContent = `第 ${world.day} 天，${world.phase}。生命 ${Math.ceil(player.health)}，饱食 ${Math.ceil(player.hunger)}。${
    threat > 0 ? `附近有 ${threat} 只潮影。` : ''
  }`;
}

function viewState() {
  const threat = game.world.shadeList.filter((s) => s.state !== 'die').length;
  return {
    width: renderer.view.width,
    height: renderer.view.height,
    scale: uiScaleFor(renderer.view.width, renderer.view.height),
    player: game.player,
    world: game.world,
    toasts: game.toasts,
    prompt: game.prompt,
    build: game.build,
    panels: { inventory: true, craft: game.panel === 'craft' },
    ui: game.ui,
    threat,
    banner: game.banner,
    time: game.world.time,
    audioMuted: game.audioMuted,
    stats: {
      days: game.world.day,
      gathered: game.world.stats.gathered,
      kills: game.world.stats.kills,
      distance: game.player.distanceWalked / 10,
    },
  };
}

function draw() {
  renderer.render({ game, dt: 1 / 60 });
  ctx.setTransform(renderer.view.dpr, 0, 0, renderer.view.dpr, 0, 0);
  const view = viewState();

  if (game.state === 'title') {
    drawTitle(ctx, view);
  } else {
    if (game.state !== 'dead' && game.state !== 'win') drawHUD(ctx, view);
    if (game.panel === 'craft') drawCraftPanel(ctx, view);
    if (game.state === 'pause') drawPause(ctx, view);
    if (game.state === 'dead') drawEnd(ctx, view, false);
    if (game.state === 'win') drawEnd(ctx, view, true);
  }
}

// ---------------------------------------------------------------- 启动

game = newGame();

if (shotName && SHOTS[shotName]) {
  applyShot(shotName, game, renderer);
  game.state = 'play';
  game.panel = null;
  // 预热几帧，让粒子、光照、相机都到位
  for (let i = 0; i < 30; i += 1) {
    game.world.time += 1 / 60;
    game.world.updateLight();
  }
  game.shotFrames = 0;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  update(dt);
  draw();
  if (shotName) {
    game.shotFrames = (game.shotFrames ?? 0) + 1;
    if (game.shotFrames > 3) window.__shotReady = true;
  }
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 调试口：在控制台里能看一眼状态
window.__driftlight = { get game() { return game; }, renderer, sound };
