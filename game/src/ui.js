// HUD 与所有界面：血量/饥饿、昼夜盘、背包、目标卡、手工面板、标题与结算。
// 全部画在同一张 canvas 上，截图和玩家看到的是同一套像素。

import { ITEMS, RECIPES, STATS } from './config.js';
import { clamp, smoothstep } from './rng.js';
import { drawItemIcon, drawStructure, roundRect } from './art.js';
import { canAfford } from './build.js';

const SERIF = '"Palatino Linotype", "Songti SC", "STSong", "SimSun", serif';
const SANS = '"Trebuchet MS", "Microsoft YaHei", "PingFang SC", sans-serif';
const INK = '#f4ead6';
const INK_DIM = 'rgba(244,234,214,0.62)';
const PANEL = 'rgba(26,24,36,0.62)';
const PANEL_EDGE = 'rgba(240,226,198,0.22)';

export function uiScaleFor(width, height) {
  return clamp(Math.min(width / 1280, height / 720), 0.76, 1.3);
}

function panel(ctx, x, y, w, h, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, value, x, y, { size = 13, color = INK, font = SANS, align = 'left', weight = '400', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
  ctx.restore();
}

function bar(ctx, x, y, w, h, ratio, colors, glow = false) {
  const r = Math.min(ratio, 1);
  ctx.save();
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(10,12,18,0.6)';
  ctx.fill();
  if (r > 0) {
    ctx.save();
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.clip();
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(1, colors[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, Math.max(h, w * r), h);
    if (glow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x, y, Math.max(h, w * r), h * 0.45);
    }
    ctx.restore();
  }
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.strokeStyle = 'rgba(240,226,198,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function clockText(world) {
  const totalMinutes = Math.floor(world.hour * 60);
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function untilText(world) {
  // 白天数到 18:00，夜里数到次日 06:00
  let minutes = world.isNight ? (30 - world.hour) * 60 : (18 - world.hour) * 60;
  if (minutes < 0) minutes += 24 * 60;
  if (!world.isNight && minutes > 12 * 60) minutes = 0;
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  if (h <= 0) return `${m} 分钟`;
  return `${h} 小时 ${String(m).padStart(2, '0')} 分`;
}

function minimapIcon(ctx, x, y, size, type) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  if (type === 'health') {
    ctx.fillStyle = '#e2604b';
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.bezierCurveTo(-8, -1, -4, -8, 0, -3.4);
    ctx.bezierCurveTo(4, -8, 8, -1, 0, 5);
    ctx.fill();
  } else if (type === 'hunger') {
    ctx.fillStyle = '#e8b558';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.2, 4.4, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f6e2b0';
    ctx.beginPath();
    ctx.ellipse(-1.4, -1.2, 2.6, 1.4, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8b558';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(5.4, -3);
    ctx.lineTo(8, -4.4);
    ctx.stroke();
  } else if (type === 'sun') {
    ctx.strokeStyle = '#f2c96a';
    ctx.fillStyle = '#f2c96a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 5.4, Math.sin(a) * 5.4);
      ctx.lineTo(Math.cos(a) * 7.4, Math.sin(a) * 7.4);
      ctx.stroke();
    }
  } else if (type === 'moon') {
    ctx.fillStyle = '#cfe0f5';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(26,24,36,1)';
    ctx.beginPath();
    ctx.arc(3, -1.6, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPortrait(ctx, x, y, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(58,74,72,0.9)';
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  // 肩
  ctx.fillStyle = '#39565c';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.75, r * 0.85, r * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // 脸
  ctx.fillStyle = '#e8bd93';
  ctx.beginPath();
  ctx.arc(x, y + 1, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2b2b';
  ctx.beginPath();
  ctx.arc(x - 1, y - 2, r * 0.4, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b2430';
  ctx.beginPath();
  ctx.arc(x - 4, y + 2, 1.4, 0, Math.PI * 2);
  ctx.arc(x + 5, y + 2, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // 草帽
  ctx.fillStyle = '#dfbe7c';
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.42, r * 0.78, r * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eed29a';
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.58, r * 0.42, r * 0.36, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a8674d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.4, y - r * 0.34);
  ctx.quadraticCurveTo(x, y - r * 0.24, x + r * 0.4, y - r * 0.34);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(240,226,198,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- 主 HUD

export function drawHUD(ctx, view) {
  const { width, height, player, world, toasts, prompt, build, panels, ui } = view;
  const s = view.scale;
  const margin = 18 * s;

  // ---- 左上：生命 / 饥饿 ----
  const cardW = 236 * s;
  const cardH = 86 * s;
  panel(ctx, margin, margin, cardW, cardH);
  drawPortrait(ctx, margin + 42 * s, margin + 43 * s, 26 * s);
  text(ctx, '拾光人', margin + 76 * s, margin + 22 * s, { size: 14 * s, font: SERIF, weight: '700' });
  text(ctx, `第 ${world.day} 天 · ${world.phase}`, margin + 76 * s, margin + 39 * s, { size: 10.5 * s, color: INK_DIM, font: SANS });

  const barX = margin + 76 * s;
  const barW = cardW - 92 * s;
  minimapIcon(ctx, barX + 3 * s, margin + 57 * s, 10 * s, 'health');
  bar(ctx, barX + 12 * s, margin + 53 * s, barW - 12 * s, 8 * s, player.health / STATS.maxHealth, ['#b6433a', '#e2604b'], true);
  text(ctx, `${Math.ceil(player.health)}`, margin + cardW - 10 * s, margin + 57 * s, { size: 10 * s, align: 'right', color: INK, weight: '700' });
  minimapIcon(ctx, barX + 3 * s, margin + 73 * s, 10 * s, 'hunger');
  bar(ctx, barX + 12 * s, margin + 69 * s, barW - 12 * s, 8 * s, player.hunger / STATS.maxHunger, ['#b4803a', '#e8b558']);
  text(ctx, `${Math.ceil(player.hunger)}`, margin + cardW - 10 * s, margin + 73 * s, { size: 10 * s, align: 'right', color: INK, weight: '700' });

  // 体力条：只在没满时出现，细线
  if (player.stamina < STATS.maxStamina - 1) {
    bar(ctx, margin + 12 * s, margin + cardH - 6 * s, cardW - 24 * s, 3 * s, player.stamina / STATS.maxStamina, ['#2f8f8a', '#63c6b6']);
  }

  // ---- 顶部中间：昼夜盘 ----
  const dialR = 30 * s;
  const dialX = width / 2;
  const dialY = margin + dialR + 2 * s;
  ctx.save();
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(26,24,36,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,226,198,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 昼夜弧
  const startA = -Math.PI / 2;
  const progress = world.clock / world.length;
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR - 5 * s, startA, startA + Math.PI * 2 * progress);
  ctx.strokeStyle = world.isNight ? 'rgba(150,180,230,0.85)' : 'rgba(242,201,106,0.9)';
  ctx.lineWidth = 3 * s;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(dialX, dialY, dialR - 5 * s, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(240,226,198,0.12)';
  ctx.lineWidth = 2 * s;
  ctx.stroke();
  minimapIcon(ctx, dialX, dialY - 1 * s, 17 * s, world.isNight ? 'moon' : 'sun');
  ctx.restore();
  text(ctx, `第 ${world.day} ${world.isNight ? '夜' : '天'}`, dialX, dialY + dialR + 11 * s, {
    size: 11 * s,
    align: 'center',
    color: INK,
    weight: '700',
    font: SERIF,
  });
  text(ctx, `${clockText(world)} · ${world.isNight ? '距黎明' : '入夜还有'} ${untilText(world)}`, dialX, dialY + dialR + 26 * s, {
    size: 9.5 * s,
    align: 'center',
    color: INK_DIM,
  });

  // ---- 右上：目标 ----
  const objW = 232 * s;
  const objX = width - margin - objW;
  const beacon = RECIPES.find((r) => r.id === 'beacon');
  const showBuild = !world.beaconPlaced;
  const objH = showBuild ? 96 * s : 76 * s;
  panel(ctx, objX, margin, objW, objH);
  text(ctx, showBuild ? '目标 · 点亮信标' : '信标已点燃', objX + 12 * s, margin + 16 * s, {
    size: 12 * s,
    weight: '700',
    font: SERIF,
    color: world.beaconPlaced ? '#a9d4ff' : INK,
  });
  if (showBuild) {
    let cy2 = margin + 38 * s;
    for (const [item, need] of Object.entries(beacon.cost)) {
      const have = player.inventory[item] ?? 0;
      const ok = have >= need;
      drawItemIconAt(ctx, item, objX + 18 * s, cy2, 15 * s);
      text(ctx, ITEMS[item].name, objX + 32 * s, cy2, { size: 10.5 * s, color: INK_DIM });
      text(ctx, `${have}/${need}`, objX + objW - 14 * s, cy2, {
        size: 10.5 * s,
        align: 'right',
        color: ok ? '#9fd6b4' : '#e8a08f',
        weight: '700',
      });
      cy2 += 17 * s;
    }
  } else {
    text(ctx, '守住光，活到天亮。', objX + 12 * s, margin + 38 * s, { size: 11 * s, color: '#cfe3f5' });
    text(ctx, `第 ${world.day} 天 · 等待救援`, objX + 12 * s, margin + 56 * s, { size: 10 * s, color: INK_DIM });
  }

  // 威胁提示
  const threat = view.threat;
  if (threat > 0) {
    const chipW = 118 * s;
    const chipX = objX + objW - chipW;
    const chipY = margin + objH + 8 * s;
    const pulse = 0.65 + Math.sin(world.time * 4) * 0.2;
    panel(ctx, chipX, chipY, chipW, 26 * s);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#e2604b';
    ctx.beginPath();
    ctx.arc(chipX + 12 * s, chipY + 13 * s, 3.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    text(ctx, `夜潮 · ${threat} 只`, chipX + 22 * s, chipY + 13 * s, { size: 10.5 * s, weight: '700', color: '#f0b3a4' });
  }

  // ---- 左下：背包 ----
  if (panels.inventory) drawInventory(ctx, view, margin, height - margin);

  // ---- 底部中间：交互提示 / 建造提示 ----
  if (build && build.active) drawBuildHint(ctx, view, build);
  else if (prompt && !panels.craft) drawPrompt(ctx, view, prompt);

  // ---- 右下：按键说明 ----
  const hintLines = ['WASD 移动 · Shift 疾走', '左键 采集/挥击 · E 互动', 'C 手工 · T 火把 · Space 翻滚'];
  ctx.save();
  ctx.globalAlpha = 0.62;
  for (let i = 0; i < hintLines.length; i += 1) {
    text(ctx, hintLines[i], width - margin, height - margin - (hintLines.length - 1 - i) * 15 * s, {
      size: 9.5 * s,
      align: 'right',
      color: 'rgba(244,234,214,0.75)',
    });
  }
  ctx.restore();

  // ---- 飘字提示 ----
  let ty = height - 104 * s;
  const quiet = view.banner || panels.craft || (view.build && view.build.active);
  for (const toast of (quiet ? [] : [...toasts].reverse())) {
    const life = clamp(toast.life / 0.5, 0, 1);
    ctx.save();
    ctx.globalAlpha = smoothstep(0, 0.4, toast.life) * life;
    ctx.font = `700 ${12 * s}px ${SANS}`;
    const w = ctx.measureText(toast.text).width + 26 * s;
    roundRect(ctx, width / 2 - w / 2, ty - 12 * s, w, 24 * s, 12 * s);
    ctx.fillStyle = 'rgba(22,20,30,0.78)';
    ctx.fill();
    ctx.strokeStyle = `${toast.color}66`;
    ctx.stroke();
    ctx.fillStyle = toast.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(toast.text, width / 2, ty + 0.5 * s);
    ctx.restore();
    ty -= 30 * s;
  }

  // 夜袭横幅
  if (view.banner && view.banner.life > 0 && !panels.craft) {
    const b = view.banner;
    const appear = smoothstep(0, 0.35, b.life) * smoothstep(0, 1.2, b.maxLife - b.life + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.min(1, appear);
    const by = height * 0.2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 16 * s;
    text(ctx, b.title, width / 2, by, { size: 38 * s, align: 'center', font: SERIF, weight: '700', color: '#f6ecd9' });
    ctx.restore();
    text(ctx, b.sub, width / 2, by + 30 * s, { size: 12 * s, align: 'center', color: 'rgba(240,210,180,0.85)' });
    ctx.strokeStyle = 'rgba(242,201,106,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 90 * s, by - 32 * s);
    ctx.lineTo(width / 2 + 90 * s, by - 32 * s);
    ctx.stroke();
    ctx.restore();
  }

  // 受伤红晕
  if (player.hurtFlash > 0.05) {
    const g = ctx.createRadialGradient(width / 2, height / 2, height * 0.25, width / 2, height / 2, height * 0.75);
    g.addColorStop(0, 'rgba(180,40,30,0)');
    g.addColorStop(1, `rgba(180,40,30,${0.45 * player.hurtFlash})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  // 静音标记
  if (view.audioMuted) {
    text(ctx, '静音', width - margin, margin + 12 * s, { size: 10 * s, align: 'right', color: 'rgba(244,234,214,0.55)' });
  }
}

function drawItemIconAt(ctx, id, x, y, size) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  drawItemIcon(ctx, id, size);
  ctx.restore();
}

function drawInventory(ctx, view, marginX, bottomY) {
  const { player, world, ui } = view;
  const s = view.scale;
  const order = ['wood', 'fiber', 'stone', 'berry', 'fish', 'cooked', 'core'];
  const cols = 4;
  const cell = 40 * s;
  const gap = 6 * s;
  const rows = 2;
  const pad = 10 * s;
  const w = cols * cell + (cols - 1) * gap + pad * 2;
  const h = rows * cell + gap + pad * 2 + 16 * s;
  const x = marginX;
  const y = bottomY - h;
  panel(ctx, x, y, w, h);
  text(ctx, '背包', x + pad, y + 12 * s, { size: 10.5 * s, font: SERIF, weight: '700', color: INK });
  text(ctx, 'PACK', x + w - pad, y + 12 * s, { size: 8 * s, align: 'right', color: 'rgba(244,234,214,0.4)' });

  order.forEach((id, index) => {
    const cx = x + pad + (index % cols) * (cell + gap);
    const cy = y + 24 * s + Math.floor(index / cols) * (cell + gap);
    const count = player.inventory[id] ?? 0;
    const flash = ui.itemFlash[id] ?? 0;
    ctx.save();
    roundRect(ctx, cx, cy, cell, cell, 6 * s);
    ctx.fillStyle = count > 0 ? 'rgba(255,244,220,0.10)' : 'rgba(255,244,220,0.035)';
    ctx.fill();
    ctx.strokeStyle = flash > 0 ? `rgba(255,236,180,${0.4 + flash * 0.5})` : 'rgba(240,226,198,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (count > 0) {
      drawItemIconAt(ctx, id, cx + cell / 2, cy + cell / 2 - 2 * s, 26 * s);
    }
    text(ctx, String(count), cx + cell - 5 * s, cy + cell - 8 * s, {
      size: 10 * s,
      align: 'right',
      color: count > 0 ? INK : 'rgba(244,234,214,0.3)',
      weight: '700',
    });
    ctx.restore();
  });

  // 第八格：火把状态
  const torchX = x + pad + 3 * (cell + gap);
  const torchY = y + 24 * s + (cell + gap);
  ctx.save();
  roundRect(ctx, torchX, torchY, cell, cell, 6 * s);
  ctx.fillStyle = player.torchUnlocked ? 'rgba(255,180,90,0.14)' : 'rgba(255,244,220,0.035)';
  ctx.fill();
  ctx.strokeStyle = player.torchUnlocked ? 'rgba(255,200,120,0.5)' : 'rgba(240,226,198,0.16)';
  ctx.stroke();
  if (player.torchUnlocked) {
    ctx.translate(torchX + cell / 2, torchY + cell / 2);
    ctx.rotate(-0.4);
    ctx.strokeStyle = '#8a5f3c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-4, 10);
    ctx.lineTo(2, -6);
    ctx.stroke();
    ctx.fillStyle = player.torchOn ? '#ffb257' : '#7a6a58';
    ctx.beginPath();
    ctx.ellipse(3, -9, 4.6, 6.4, 0.1, 0, Math.PI * 2);
    ctx.fill();
    if (player.torchOn) {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(3, -9, 1, 3, -9, 16);
      g.addColorStop(0, 'rgba(255,200,120,0.7)');
      g.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(3, -9, 16, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    text(ctx, '未解锁', torchX + cell / 2, torchY + cell / 2, { size: 8 * s, align: 'center', color: 'rgba(244,234,214,0.3)' });
  }
  ctx.restore();
  if (player.torchUnlocked) {
    text(ctx, player.torchOn ? '亮' : '灭', torchX + cell - 5 * s, torchY + cell - 8 * s, {
      size: 9 * s,
      align: 'right',
      color: player.torchOn ? '#ffcf7a' : 'rgba(244,234,214,0.4)',
      weight: '700',
    });
  }
  void world;
}

function drawPrompt(ctx, view, prompt) {
  const { width, height, scale } = view;
  const s = scale;
  ctx.save();
  ctx.font = `600 ${12 * s}px ${SANS}`;
  const w = ctx.measureText(prompt.text).width + 54 * s;
  const h = 32 * s;
  const x = width / 2 - w / 2;
  const y = height - 62 * s;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(22,20,30,0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,226,198,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 键帽
  roundRect(ctx, x + 8 * s, y + 7 * s, 20 * s, 18 * s, 4 * s);
  ctx.fillStyle = 'rgba(242,230,207,0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,230,207,0.4)';
  ctx.stroke();
  ctx.fillStyle = '#f4ead6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${10 * s}px ${SANS}`;
  ctx.fillText(prompt.key ?? 'E', x + 18 * s, y + h / 2);
  ctx.textAlign = 'left';
  ctx.font = `600 ${12 * s}px ${SANS}`;
  ctx.fillStyle = prompt.color ?? '#f4ead6';
  ctx.fillText(prompt.text, x + 36 * s, y + h / 2);
  ctx.restore();
}

function drawBuildHint(ctx, view, build) {
  const { width, height, scale, player } = view;
  const s = scale;
  const textValue = `左键 放下 ${build.recipe.name} · 滚轮 旋转 · Esc 取消`;
  ctx.save();
  ctx.font = `600 ${12 * s}px ${SANS}`;
  const w = ctx.measureText(textValue).width + 32 * s;
  const x = width / 2 - w / 2;
  const y = height - 62 * s;
  roundRect(ctx, x, y, w, 32 * s, 16 * s);
  ctx.fillStyle = 'rgba(22,20,30,0.8)';
  ctx.fill();
  ctx.strokeStyle = build.ok ? 'rgba(143,200,150,0.5)' : 'rgba(226,87,74,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = build.ok ? '#d8ecd4' : '#f0b3a4';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(textValue, width / 2, y + 16 * s);
  // 花费
  let cx = x + 16 * s;
  const costY = y - 16 * s;
  ctx.textAlign = 'left';
  for (const [item, need] of Object.entries(build.recipe.cost)) {
    const have = player.inventory[item] ?? 0;
    const ok = have >= need;
    drawItemIconAt(ctx, item, cx + 7 * s, costY, 15 * s);
    ctx.fillStyle = ok ? 'rgba(220,240,220,0.9)' : '#f0b3a4';
    ctx.font = `700 ${10 * s}px ${SANS}`;
    ctx.fillText(`${ITEMS[item].name} ${have}/${need}`, cx + 17 * s, costY);
    cx += 88 * s;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 手工面板

const panelState = { hover: -1 };

export function drawCraftPanel(ctx, view) {
  const { width, height, scale, player, time } = view;
  const s = scale;
  const w = Math.min(700 * s, width - 80 * s);
  const rowH = 64 * s;
  const h = 92 * s + RECIPES.length * (rowH + 8 * s);
  const x = width / 2 - w / 2;
  const y = height / 2 - h / 2 + 10 * s;

  ctx.save();
  ctx.fillStyle = 'rgba(8,10,16,0.45)';
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  roundRect(ctx, x, y, w, h, 14 * s);
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, 'rgba(34,32,44,0.96)');
  bg.addColorStop(1, 'rgba(22,21,30,0.96)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,226,198,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();

  text(ctx, '手工', x + 24 * s, y + 30 * s, { size: 22 * s, font: SERIF, weight: '700' });
  text(ctx, '凡是夜里能救命的，都得自己编。', x + 78 * s, y + 31 * s, { size: 11 * s, color: INK_DIM });
  text(ctx, 'C / Esc 关闭', x + w - 24 * s, y + 30 * s, { size: 10 * s, color: INK_DIM, align: 'right' });

  RECIPES.forEach((recipe, index) => {
    const rx = x + 20 * s;
    const ry = y + 50 * s + index * (rowH + 8 * s);
    const rw = w - 40 * s;
    const afford = canAfford(player.inventory, recipe);
    const hover = panelState.hover === index;
    roundRect(ctx, rx, ry, rw, rowH, 9 * s);
    ctx.fillStyle = hover ? 'rgba(255,238,208,0.12)' : 'rgba(255,244,220,0.05)';
    ctx.fill();
    ctx.strokeStyle = hover ? 'rgba(242,201,106,0.55)' : 'rgba(240,226,198,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 图标
    roundRect(ctx, rx + 10 * s, ry + 10 * s, 44 * s, 44 * s, 8 * s);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,226,198,0.12)';
    ctx.stroke();
    drawRecipeIcon(ctx, recipe, rx + 32 * s, ry + 32 * s, 34 * s, time);

    text(ctx, recipe.name, rx + 66 * s, ry + 22 * s, { size: 15 * s, font: SERIF, weight: '700' });
    text(ctx, recipe.en, rx + 66 * s + 40 * s, ry + 22 * s, { size: 9 * s, color: 'rgba(244,234,214,0.4)' });
    text(ctx, recipe.desc, rx + 66 * s, ry + 44 * s, { size: 10 * s, color: INK_DIM });

    // 花费
    let costX = rx + rw - 210 * s;
    for (const [item, need] of Object.entries(recipe.cost)) {
      const have = player.inventory[item] ?? 0;
      const ok = have >= need;
      drawItemIconAt(ctx, item, costX, ry + 22 * s, 18 * s);
      text(ctx, `${have}/${need}`, costX + 12 * s, ry + 22 * s, {
        size: 10 * s,
        color: ok ? '#cfe6c9' : '#e8a08f',
        weight: '700',
      });
      costX += 52 * s;
    }
    text(ctx, afford ? '可制作' : '材料不足', rx + rw - 18 * s, ry + 46 * s, {
      size: 10 * s,
      align: 'right',
      color: afford ? '#9fd6a8' : 'rgba(232,160,143,0.8)',
      weight: '700',
    });
    roundRect(ctx, rx + rw - 30 * s, ry + 10 * s, 18 * s, 18 * s, 4 * s);
    ctx.fillStyle = 'rgba(242,230,207,0.10)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,230,207,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, recipe.key, rx + rw - 21 * s, ry + 19 * s, { size: 9.5 * s, align: 'center', color: 'rgba(244,234,214,0.72)', weight: '700' });
  });

  text(ctx, `背包：木 ${player.inventory.wood} · 苇 ${player.inventory.fiber} · 石 ${player.inventory.stone} · 浆果 ${player.inventory.berry} · 鱼 ${player.inventory.fish + player.inventory.cooked} · 夜核 ${player.inventory.core}`, x + 24 * s, y + h - 14 * s, {
    size: 9.5 * s,
    color: 'rgba(244,234,214,0.45)',
  });

  panelState.rows = RECIPES.map((recipe, index) => ({
    recipe,
    x: x + 20 * s,
    y: y + 50 * s + index * (rowH + 8 * s),
    w: w - 40 * s,
    h: rowH,
  }));
}

function drawRecipeIcon(ctx, recipe, x, y, size, time) {
  ctx.save();
  ctx.translate(x, y);
  if (recipe.id === 'torch') {
    ctx.rotate(-0.35);
    ctx.strokeStyle = '#8a5f3c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3, 10);
    ctx.lineTo(2, -4);
    ctx.stroke();
    ctx.fillStyle = '#ffb257';
    ctx.beginPath();
    ctx.ellipse(3, -8, 4.6, 6.4, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe6b0';
    ctx.beginPath();
    ctx.ellipse(3, -7, 2.2, 3.6, 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.scale(size / 66, size / 66);
    ctx.translate(0, 16);
    drawStructure(ctx, { id: recipe.id, x: 0, y: 0, angle: 0, lit: recipe.id !== 'beacon', fuel: 1, hp: 1, maxHp: 1, fish: 0 }, time, null);
  }
  ctx.restore();
}

export function craftHitTest(mx, my) {
  for (const row of panelState.rows ?? []) {
    if (mx >= row.x && mx <= row.x + row.w && my >= row.y && my <= row.y + row.h) return row.recipe;
  }
  return null;
}

export function craftHover(mx, my) {
  panelState.hover = -1;
  const rows = panelState.rows ?? [];
  rows.forEach((row, index) => {
    if (mx >= row.x && mx <= row.x + row.w && my >= row.y && my <= row.y + row.h) panelState.hover = index;
  });
}

// ---------------------------------------------------------------- 建造预览

export function drawBuildGhost(ctx, world, recipe, x, y, angle, ok, time) {
  ctx.save();
  ctx.globalAlpha = 0.8;
  const fake = { id: recipe.id, x, y, angle, lit: true, fuel: 1, hp: 1, maxHp: 1, fish: 0 };
  if (recipe.id === 'campfire') fake.lit = true;
  drawStructure(ctx, fake, time, world);
  ctx.restore();
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = ok ? 'rgba(170,235,180,0.95)' : 'rgba(240,110,96,0.95)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(x, y, recipe.id === 'campfire' ? 34 : recipe.id === 'beacon' ? 46 : 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  ctx.save();
  ctx.font = `700 11px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = ok ? 'rgba(214,242,214,0.95)' : 'rgba(246,180,168,0.95)';
  ctx.strokeStyle = 'rgba(16,14,22,0.7)';
  ctx.lineWidth = 3;
  ctx.strokeText(recipe.name, x, y - 46);
  ctx.fillText(recipe.name, x, y - 46);
  ctx.restore();
  if (!ok) {
    ctx.save();
    ctx.fillStyle = 'rgba(226,87,74,0.85)';
    ctx.font = `700 12px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('×', x, y - 42);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 大屏界面

export function drawTitle(ctx, view) {
  const { width, height, scale, time } = view;
  const s = scale;
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, 'rgba(10,14,22,0.1)');
  g.addColorStop(0.55, 'rgba(10,14,22,0.45)');
  g.addColorStop(1, 'rgba(10,14,22,0.82)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height * 0.3;
  text(ctx, 'DRIFTLIGHT', cx, cy - 62 * s, { size: 13 * s, align: 'center', color: 'rgba(242,230,207,0.55)', font: SANS });
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18 * s;
  text(ctx, '拾光孤岛', cx, cy, { size: 78 * s, align: 'center', color: '#f6ecd7', font: SERIF, weight: '700' });
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(242,201,106,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 116 * s, cy + 42 * s);
  ctx.lineTo(cx + 116 * s, cy + 42 * s);
  ctx.stroke();
  ctx.restore();
  text(ctx, '白天捡拾漂流物，夜里守住那团火。', cx, cy + 68 * s, { size: 13 * s, align: 'center', color: 'rgba(248,238,218,0.92)' });

  const pulse = 0.6 + Math.sin(time * 2.4) * 0.3;
  text(ctx, '按 任 意 键 开 始', cx, height * 0.5, { size: 15 * s, align: 'center', color: `rgba(255,226,170,${pulse})`, font: SERIF, weight: '700' });

  const controls = ['WASD 移动 · Shift 疾走 · Space 翻滚', '左键 采集 / 挥击 · E 互动 · C 手工', 'T 火把 · Q 进食 · M 静音 · Esc 暂停'];
  controls.forEach((line, i) => {
    text(ctx, line, cx, height - (92 - i * 18) * s, { size: 10.5 * s, align: 'center', color: 'rgba(244,234,214,0.55)' });
  });
}

export function drawPause(ctx, view) {
  const { width, height, scale } = view;
  const s = scale;
  ctx.fillStyle = 'rgba(8,10,16,0.6)';
  ctx.fillRect(0, 0, width, height);
  text(ctx, '暂停', width / 2, height / 2 - 16 * s, { size: 42 * s, align: 'center', font: SERIF, weight: '700' });
  text(ctx, '潮水也停下来等你一会儿。', width / 2, height / 2 + 22 * s, { size: 12 * s, align: 'center', color: INK_DIM });
  text(ctx, 'Esc 继续 · R 重新开始', width / 2, height / 2 + 54 * s, { size: 10.5 * s, align: 'center', color: 'rgba(244,234,214,0.6)' });
}

export function drawEnd(ctx, view, win) {
  const { width, height, scale, stats } = view;
  const s = scale;
  const g = ctx.createLinearGradient(0, 0, 0, height);
  if (win) {
    g.addColorStop(0, 'rgba(30,44,60,0.55)');
    g.addColorStop(1, 'rgba(8,12,20,0.9)');
  } else {
    g.addColorStop(0, 'rgba(40,12,18,0.55)');
    g.addColorStop(1, 'rgba(8,8,14,0.92)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  text(ctx, win ? '天亮了，船来了' : '潮水把你留下了', width / 2, height * 0.3, {
    size: 54 * s,
    align: 'center',
    font: SERIF,
    weight: '700',
    color: win ? '#f4e7cc' : '#f0c4b8',
  });
  text(ctx, win ? '信标的光柱穿过晨雾，救援船循着它靠岸。你活过了这一夜。' : '你倒在沙滩上，潮声盖过了最后一盏灯。', width / 2, height * 0.3 + 44 * s, {
    size: 13 * s,
    align: 'center',
    color: 'rgba(246,238,222,0.88)',
  });

  ctx.save();
  roundRect(ctx, width / 2 - 300 * s, height * 0.46, 600 * s, 116 * s, 12 * s);
  ctx.fillStyle = 'rgba(8,9,14,0.45)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,226,198,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  const items = [
    ['活过', `${stats.days} 天`],
    ['采集', `${stats.gathered} 份`],
    ['散去的潮影', `${stats.kills} 只`],
    ['走过', `${Math.round(stats.distance)} 步`],
  ];
  const cardW = 132 * s;
  items.forEach(([label, value], index) => {
    const x = width / 2 - (items.length * cardW) / 2 + index * cardW;
    text(ctx, value, x + cardW / 2, height * 0.52, { size: 26 * s, align: 'center', font: SERIF, weight: '700', color: '#f8efdb' });
    text(ctx, label, x + cardW / 2, height * 0.52 + 26 * s, { size: 10.5 * s, align: 'center', color: 'rgba(244,234,214,0.72)' });
  });

  text(ctx, '按 R 再试一次', width / 2, height * 0.76, { size: 15 * s, align: 'center', color: 'rgba(255,232,180,0.95)', font: SERIF, weight: '700' });
}

export { text, panel, bar };
