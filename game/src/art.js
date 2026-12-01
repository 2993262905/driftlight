// 全部美术都是代码画的：角色、潮影、螃蟹、漂流物、建筑、图标。
// 统一风格：扁平色块 + 深色墨线 + 一层柔和投影，像一本手绘的岛民日记。

import { PALETTE } from './config.js';

const INK = 'rgba(30,26,40,0.55)';

function ink(ctx, width = 1.7) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function shadow(ctx, x, y, rx, ry, alpha = 0.22) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(20,24,30,${alpha})`;
  ctx.fill();
}

function blob(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) {
    const [cx, cy, x, y] = points[i];
    ctx.quadraticCurveTo(cx, cy, x, y);
  }
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

// ---------------------------------------------------------------- 角色

/**
 * 拾光人：宽檐草帽、青灰斗篷、褪色红围巾，手提一盏小灯。
 * 走路时上下起伏、围巾向后飘；挥击时工具划出弧光。
 */
export function drawPlayer(ctx, player, time) {
  const { x, y, aim, moving, walkPhase, torchOn, attack } = player;
  const bob = moving ? Math.sin(walkPhase * 2) * 1.8 : Math.sin(time * 1.6) * 0.5;
  const flip = Math.cos(aim) < -0.05 ? -1 : 1;
  const lift = player.rolling ? 3 : 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.08, 1.08);
  shadow(ctx, 0, 6, 15, 6, 0.24);

  ctx.save();
  ctx.scale(flip, 1);
  ctx.translate(0, -bob - lift);

  // 腿与圆头皮靴：短腿、走路时前后错开，落地的那只踩实
  const stride = moving ? Math.sin(walkPhase * 2) * 4.4 : 0;
  const footL = moving ? Math.max(0, Math.sin(walkPhase * 2)) * 1.8 : 0;
  const footR = moving ? Math.max(0, -Math.sin(walkPhase * 2)) * 1.8 : 0;
  for (const side of [-1, 1]) {
    const off = side * stride * 0.5;
    const up = side < 0 ? footL : footR;
    const lx = side < 0 ? -7.6 : 1.2;
    ctx.fillStyle = '#2f2a33';
    roundRect(ctx, lx + off, -4 - up, 6.2, 8, 2.6);
    ctx.fill();
    ink(ctx, 1.3);
    ctx.fillStyle = '#6b4a33';
    roundRect(ctx, lx - 1.2 + off, 2.4 - up, 8.4, 5, 2.3);
    ctx.fill();
    ink(ctx, 1.2);
    // 靴口的翻边
    ctx.strokeStyle = 'rgba(214,180,130,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx - 0.9 + off, 3 - up);
    ctx.lineTo(lx + 6.3 + off, 3 - up);
    ctx.stroke();
  }

  // 围巾的飘带：先画，压在斗篷后面
  ctx.beginPath();
  ctx.moveTo(-2.4, -22.6);
  ctx.quadraticCurveTo(-9, -22.6, -15 - Math.sin(time * 3) * 2.4, -18.6 + Math.cos(time * 2.6) * 2.2);
  ctx.quadraticCurveTo(-13.6, -16.4, -10.4, -17.4);
  ctx.quadraticCurveTo(-6, -19, -3.6, -20.4);
  ctx.closePath();
  ctx.fillStyle = '#b0483c';
  ctx.fill();
  ink(ctx, 1);
  ctx.strokeStyle = 'rgba(226,150,120,0.5)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-5, -21);
  ctx.quadraticCurveTo(-10.5, -20.4, -13.5, -18.2);
  ctx.stroke();

  // 斗篷：下摆开个小岔，肩上被雨淋得发亮
  ctx.beginPath();
  ctx.moveTo(-10.2, -23.6);
  ctx.quadraticCurveTo(-14.2, -9, -10.6 + stride * 0.3, 0.4);
  ctx.quadraticCurveTo(-6.4, 3.4, -1.6, 0.6);
  ctx.quadraticCurveTo(0, -0.6, 1.6, 0.6);
  ctx.quadraticCurveTo(6, 3.2, 10.6 - stride * 0.3, 0.4);
  ctx.quadraticCurveTo(14.2, -9, 10.2, -23.6);
  ctx.quadraticCurveTo(0, -28.2, -10.2, -23.6);
  ctx.closePath();
  ctx.fillStyle = player.hurtFlash > 0 ? '#8a5a58' : '#39565c';
  ctx.fill();
  ink(ctx, 1.8);

  // 斗篷的明暗：左肩受光，右腰沉下去
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-10.2, -23.6);
  ctx.quadraticCurveTo(-13.4, -13.6, -8.9, -5.4);
  ctx.quadraticCurveTo(-9.9, 0.6, -8.6, 1.6);
  ctx.quadraticCurveTo(-4.8, 3.8, -1.3, 0.9);
  ctx.quadraticCurveTo(-5.4, -9, -3.6, -22);
  ctx.closePath();
  ctx.fillStyle = 'rgba(150,196,192,0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10.2, -23.6);
  ctx.quadraticCurveTo(13.4, -13.6, 8.9, -5.4);
  ctx.quadraticCurveTo(9.9, 0.6, 8.6, 1.6);
  ctx.quadraticCurveTo(5, 3.4, 1.6, 1.2);
  ctx.quadraticCurveTo(7.2, -9, 5.4, -22);
  ctx.closePath();
  ctx.fillStyle = 'rgba(12,26,34,0.18)';
  ctx.fill();
  ctx.restore();

  // 左肩的一线冷光
  ctx.strokeStyle = 'rgba(178,218,212,0.3)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-9.5, -22.2);
  ctx.quadraticCurveTo(-12.7, -13.6, -8.2, -5.8);
  ctx.stroke();

  // 衣褶：斗篷不是一块板，两道褶子垂到下摆
  ctx.strokeStyle = 'rgba(12,30,36,0.3)';
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  for (const [sx, sy, ex, ey, cx, cy] of [
    [-6.4, -20.2, -6.2, -0.4, -8.2, -11],
    [4.2, -19.4, 5.4, 0.2, 6.2, -10],
  ]) {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
  }

  // 领口：两片翻领扣在锁骨上
  ctx.fillStyle = '#47696d';
  ctx.beginPath();
  ctx.moveTo(-7.6, -22.6);
  ctx.lineTo(-1.4, -14);
  ctx.lineTo(-6.9, -12.3);
  ctx.quadraticCurveTo(-8.9, -17.4, -7.6, -22.6);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.1);
  ctx.beginPath();
  ctx.moveTo(7.4, -22.2);
  ctx.lineTo(1.3, -13.8);
  ctx.lineTo(6.6, -12.4);
  ctx.quadraticCurveTo(8.4, -17.2, 7.4, -22.2);
  ctx.closePath();
  ctx.fill();
  ink(ctx, 1.1);
  // 领口里露出的一截内衫
  ctx.beginPath();
  ctx.moveTo(-1.8, -13.8);
  ctx.quadraticCurveTo(0, -11.6, 1.6, -13.6);
  ctx.closePath();
  ctx.fillStyle = '#d9c7a4';
  ctx.fill();

  // 腰带 + 铜扣
  ctx.beginPath();
  ctx.moveTo(-10.4, -8.6);
  ctx.quadraticCurveTo(0, -5.4, 10.4, -8.6);
  ctx.strokeStyle = '#8a6b46';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.fillStyle = '#e0b45e';
  roundRect(ctx, -2.2, -7.6, 4.4, 3.4, 1.2);
  ctx.fill();
  ink(ctx, 0.9);

  // 腰侧的小皮袋：挂在腰带下，不挡正面
  ctx.fillStyle = '#7d5a3c';
  roundRect(ctx, 4.6, -8.2, 6.4, 6.6, 2);
  ctx.fill();
  ink(ctx, 1.2);
  ctx.strokeStyle = 'rgba(226,180,120,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(5.4, -6.6);
  ctx.lineTo(10.2, -6.6);
  ctx.stroke();

  // 头
  ctx.beginPath();
  ctx.arc(0, -29, 7.9, 0, Math.PI * 2);
  ctx.fillStyle = '#e8bd93';
  ctx.fill();
  ink(ctx, 1.5);
  // 耳
  ctx.beginPath();
  ctx.ellipse(-6.4, -27.6, 1.6, 2.1, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#dfae85';
  ctx.fill();
  ink(ctx, 1);
  // 鬓角
  ctx.fillStyle = '#3a2b2b';
  ctx.beginPath();
  ctx.moveTo(-7, -31);
  ctx.quadraticCurveTo(-7.8, -27, -6.2, -25.4);
  ctx.quadraticCurveTo(-4.6, -27.6, -4.4, -31.4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(6.4, -31.4);
  ctx.quadraticCurveTo(7.6, -27.6, 5.8, -25.8);
  ctx.quadraticCurveTo(4.4, -28, 4.2, -31.6);
  ctx.closePath();
  ctx.fill();

  // 脸：两只眼睛、一点腮红、一条嘴
  ctx.fillStyle = '#2b2430';
  ctx.beginPath();
  ctx.ellipse(3.1, -28.6, 1.2, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-1.6, -28.8, 1.05, 1.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(3.5, -29.1, 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-1.2, -29.3, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,124,104,0.4)';
  ctx.beginPath();
  ctx.ellipse(5.1, -25.8, 1.9, 1.2, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-3.8, -26, 1.6, 1, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,72,58,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0.2, -24.6);
  ctx.quadraticCurveTo(1.4, -23.8, 2.6, -24.6);
  ctx.stroke();
  // 眉毛
  ctx.strokeStyle = 'rgba(74,52,44,0.75)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(2.1, -31.1);
  ctx.quadraticCurveTo(3.4, -31.9, 4.4, -31);
  ctx.moveTo(-2.9, -31.3);
  ctx.quadraticCurveTo(-1.7, -32, -0.7, -31.2);
  ctx.stroke();

  // 草帽：抬高两指，把脸让出来
  ctx.save();
  ctx.translate(0, -37.7);
  ctx.rotate(Math.sin(time * 1.2) * 0.022);
  ctx.beginPath();
  ctx.ellipse(0, 2.2, 13.4, 4.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#d7b374';
  ctx.fill();
  ink(ctx, 1.5);
  // 帽檐的编织纹
  ctx.strokeStyle = 'rgba(168,110,72,0.28)';
  ctx.lineWidth = 0.9;
  for (const rx of [5.2, 9.2]) {
    ctx.beginPath();
    ctx.ellipse(0, 2.2, rx, rx * 0.32, 0, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
  }
  // 帽冠
  ctx.beginPath();
  ctx.moveTo(-8, 1.9);
  ctx.quadraticCurveTo(-6.6, -8.4, 0, -9);
  ctx.quadraticCurveTo(6.6, -8.4, 8, 1.9);
  ctx.closePath();
  ctx.fillStyle = '#eed29a';
  ctx.fill();
  ink(ctx, 1.5);
  // 帽冠上的褶
  ctx.strokeStyle = 'rgba(168,110,72,0.35)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-3.4, -8.2);
  ctx.quadraticCurveTo(-2.6, -3.4, -2.2, 1.4);
  ctx.moveTo(3.2, -8.4);
  ctx.quadraticCurveTo(2.4, -3.6, 2, 1.4);
  ctx.stroke();
  // 帽带
  ctx.beginPath();
  ctx.moveTo(-7.8, -1.4);
  ctx.quadraticCurveTo(0, 0.4, 7.8, -1.4);
  ctx.strokeStyle = '#a8674d';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();

  // 围在脖子上的那一圈围巾
  ctx.beginPath();
  ctx.moveTo(-7, -21.6);
  ctx.quadraticCurveTo(0, -18.8, 6.8, -21.8);
  ctx.quadraticCurveTo(5.6, -18.6, 0, -17.6);
  ctx.quadraticCurveTo(-5.6, -18.4, -7, -21.6);
  ctx.closePath();
  ctx.fillStyle = '#bd4f40';
  ctx.fill();
  ink(ctx, 1);

  // 左手：垂在身侧，提着灯的右手抬起来
  ctx.save();
  ctx.translate(-9.4, -18.4);
  ctx.rotate(Math.sin(time * 1.4 + 2) * 0.05 + (moving ? Math.sin(walkPhase * 2) * 0.3 : 0));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-1.4, 4, -0.6, 7.6);
  ctx.strokeStyle = 'rgba(20,38,44,0.32)';
  ctx.lineWidth = 5.1;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = player.hurtFlash > 0 ? '#8a5a58' : '#46666a';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#2f4c52';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-0.5, 6.2);
  ctx.lineTo(-0.6, 7.2);
  ctx.stroke();
  ctx.fillStyle = '#dda87e';
  ctx.beginPath();
  ctx.arc(-0.6, 8.6, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1.1);
  ctx.restore();

  // 右手 + 提灯
  ctx.save();
  ctx.translate(9.8, -17);
  ctx.rotate(Math.sin(time * 2 + 1) * 0.06 + (moving ? 0.08 - Math.sin(walkPhase * 2) * 0.26 : 0.08));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(2.2, 4.4, 2.4, 8);
  ctx.strokeStyle = 'rgba(20,38,44,0.32)';
  ctx.lineWidth = 5.1;
  ctx.stroke();
  ctx.strokeStyle = player.hurtFlash > 0 ? '#8a5a58' : '#46666a';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#dda87e';
  ctx.beginPath();
  ctx.arc(2.4, 8.8, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1.1);
  // 提灯
  const glow = torchOn ? 1 : 0.5;
  ctx.save();
  ctx.translate(2.6, 11.6);
  if (torchOn) {
    // 灯周一圈暖光，用径向渐变，别是块实心圆
    const halo = ctx.createRadialGradient(0, 4, 1, 0, 4, 13.5);
    halo.addColorStop(0, 'rgba(255,216,146,0.55)');
    halo.addColorStop(0.44, 'rgba(255,192,112,0.2)');
    halo.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 4, 13.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // 提梁
  ctx.strokeStyle = '#3d3833';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0.4, 3.6, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  // 灯体
  ctx.fillStyle = '#4c4340';
  roundRect(ctx, -4.2, 0.2, 8.4, 9.4, 2);
  ctx.fill();
  ink(ctx, 1.1);
  ctx.fillStyle = torchOn ? '#ffcf7a' : 'rgba(255,190,110,0.5)';
  roundRect(ctx, -2.8, 1.6, 5.6, 6.2, 1.4);
  ctx.fill();
  if (torchOn) {
    ctx.fillStyle = 'rgba(255,246,214,0.95)';
    ctx.beginPath();
    ctx.ellipse(0, 5, 1.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 底座
  ctx.fillStyle = '#3d3833';
  roundRect(ctx, -4.2, 8.4, 8.4, 2.2, 1);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 挥击弧光
  if (attack > 0) {
    const p = 1 - attack;
    ctx.save();
    ctx.rotate(aim + (flip < 0 ? Math.PI : 0));
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.9;
    ctx.strokeStyle = torchOn ? 'rgba(255,196,110,0.95)' : 'rgba(240,235,220,0.8)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(6, -13, 22, -1.0 + p * 0.5, 0.7 + p * 0.5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();

  // 受伤红晕
  if (player.hurtFlash > 0) {
    ctx.save();
    ctx.globalAlpha = player.hurtFlash * 0.5;
    ctx.fillStyle = '#e2574a';
    ctx.beginPath();
    ctx.arc(x, y - 12, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 潮影

/** 潮影：从浪里爬上来的瘦长影子，白面具、琥珀色眼，边缘一直在散。 */
export function drawShade(ctx, shade, time) {
  const { x, y, size, facing, hurtFlash, dissolve, phase } = shade;
  const bob = Math.sin(time * 2.2 + phase) * 3;
  const sway = Math.sin(time * 1.4 + phase) * 0.06;
  ctx.save();
  ctx.translate(x, y);
  shadow(ctx, 0, 2, size * 0.9, size * 0.34, 0.3);

  if (dissolve > 0) ctx.globalAlpha = Math.max(0, dissolve);

  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(sway);
  ctx.scale(facing < 0 ? -1 : 1, 1);

  const bodyColor = hurtFlash > 0 ? '#6b3f5c' : '#191627';
  // 身体：下摆是散开的触须
  ctx.beginPath();
  ctx.moveTo(-size * 0.62, -size * 0.2);
  ctx.quadraticCurveTo(-size * 0.9, -size * 1.15, -size * 0.34, -size * 1.5);
  ctx.quadraticCurveTo(0, -size * 1.78, size * 0.34, -size * 1.5);
  ctx.quadraticCurveTo(size * 0.9, -size * 1.15, size * 0.62, -size * 0.2);
  for (let i = 0; i < 5; i += 1) {
    const t = i / 5;
    const px = size * 0.62 - size * 1.24 * t;
    const wob = Math.sin(time * 3.1 + i * 1.7 + phase) * size * 0.16;
    ctx.quadraticCurveTo(px + size * 0.1, size * 0.5 + wob, px - size * 0.1, size * 0.08 + wob * 0.5);
  }
  ctx.closePath();
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = 'rgba(141,111,209,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 手臂
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * size * 0.5, -size * 1.1);
    ctx.quadraticCurveTo(
      side * size * 0.95,
      -size * (0.85 + Math.sin(time * 2.4 + phase + side) * 0.08),
      side * size * 0.78,
      -size * 0.25,
    );
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = size * 0.18;
    ctx.lineCap = 'round';
    ctx.stroke();
    // 爪
    for (let f = -1; f <= 1; f += 1) {
      ctx.beginPath();
      ctx.moveTo(side * size * 0.78, -size * 0.25);
      ctx.lineTo(side * (size * 0.86 + f * 0.05), -size * (0.05 - f * 0.03));
      ctx.strokeStyle = '#0d0a14';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // 白面具
  ctx.beginPath();
  ctx.ellipse(0, -size * 1.42, size * 0.36, size * 0.42, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e9e3d2';
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,28,0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // 眼：两团小灯，夜里先看到的就是它们
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(side * size * 0.13, -size * 1.46, 0, side * size * 0.13, -size * 1.46, size * 0.4);
    glow.addColorStop(0, 'rgba(255,196,110,0.9)');
    glow.addColorStop(0.4, 'rgba(255,150,60,0.35)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(side * size * 0.13, -size * 1.46, size * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ffcf7a';
  ctx.beginPath();
  ctx.ellipse(-size * 0.13, -size * 1.46, size * 0.075, size * 0.07, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(size * 0.13, -size * 1.46, size * 0.075, size * 0.07, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // 面具裂纹
  ctx.strokeStyle = 'rgba(60,48,70,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -size * 1.72);
  ctx.lineTo(size * 0.04, -size * 1.5);
  ctx.lineTo(-size * 0.02, -size * 1.28);
  ctx.stroke();

  ctx.restore();
  ctx.restore();

  if (shade.alert > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, shade.alert) * 0.9;
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - size * 2.5 - 10);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 小动物

export function drawCrab(ctx, crab, time) {
  const { x, y, facing, phase } = crab;
  ctx.save();
  ctx.translate(x, y + Math.sin(time * 6 + phase) * 0.8);
  ctx.scale(facing < 0 ? -1 : 1, 1);
  shadow(ctx, 0, 4, 7, 3, 0.22);
  ctx.strokeStyle = '#7e3f33';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i += 1) {
    const wiggle = Math.sin(time * 9 + i + phase) * 1.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 3, 1);
      ctx.lineTo(side * (7 + i), 3 + wiggle * (i - 1));
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#d0684a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ink(ctx, 1.2);
  // 钳子
  for (const side of [-1, 1]) {
    const open = 0.5 + Math.sin(time * 4 + phase + side) * 0.35;
    ctx.save();
    ctx.translate(side * 8, -2);
    ctx.rotate(side * 0.4);
    ctx.fillStyle = '#dd7a57';
    roundRect(ctx, -1.6, -1.6, 6, 3.4, 1.6);
    ctx.fill();
    ink(ctx, 1);
    ctx.rotate(-open * side);
    roundRect(ctx, 3, -3, 4, 2.4, 1.2);
    ctx.fill();
    ink(ctx, 1);
    ctx.restore();
  }
  // 眼睛
  ctx.fillStyle = '#241f2e';
  ctx.beginPath();
  ctx.arc(-2.4, -3.4, 0.9, 0, Math.PI * 2);
  ctx.arc(2.4, -3.4, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- 采集物

/** node: { type, x, y, variant, sway, hit, depleted } */
// ---------------------------------------------------------------- 石头

/** 把折线多边形的角磨圆：顶点当控制点，边的端点往角上收一点 */
function softPoly(ctx, pts, k = 0.46) {
  const n = pts.length;
  const mix = (a, b) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const first = mix(pts[0], pts[n - 1]);
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 0; i < n; i += 1) {
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const end = mix(cur, next);
    ctx.quadraticCurveTo(cur[0], cur[1], end[0], end[1]);
  }
  ctx.closePath();
}

const shrinkPts = (pts, sx, sy, dx, dy) => pts.map(([x, y]) => [x * sx + dx, y * sy + dy]);

/**
 * 一块石头：暗底 + 用裁切画上去的折面。
 * 折面的边界是直边，切出来才有岩石的平面转折，不会变成一颗套娃蛋。
 * facets 的坐标可以故意画到石头外面，靠 clip 收边。
 */
function rockFace(ctx, pts, k = 0.4, facets = [], grain = [[-6, -9, 1.5], [1, -7, 1.1], [-9, -4.5, 0.9]], lw = 1.5) {
  ctx.save();
  ctx.fillStyle = '#8b9296';
  softPoly(ctx, pts, k);
  ctx.fill();

  ctx.save();
  softPoly(ctx, pts, k);
  ctx.clip();
  for (const f of facets) {
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.moveTo(f.pts[0][0], f.pts[0][1]);
    for (let i = 1; i < f.pts.length; i += 1) ctx.lineTo(f.pts[i][0], f.pts[i][1]);
    ctx.closePath();
    ctx.fill();
  }
  // 贴着地面的那圈暗边：石头是压进草里的，不是浮在上面
  ctx.fillStyle = 'rgba(44,54,62,0.3)';
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(40, 0);
  ctx.lineTo(40, 9);
  ctx.lineTo(-40, 9);
  ctx.closePath();
  ctx.fill();

  // 表面颗粒：几个浅浅的凹坑，免得整块石头像塑料
  ctx.fillStyle = 'rgba(92,102,108,0.26)';
  for (const [gx, gy, gr] of grain) {
    ctx.beginPath();
    ctx.ellipse(gx, gy, gr, gr * 0.72, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  softPoly(ctx, pts, k);
  ink(ctx, lw);
  ctx.restore();
}

/** 脚边的小碎石：一颗暗一颗亮，别让石头孤零零站着 */
function pebble(ctx, x, y, r) {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.78, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#828d94';
  ctx.fill();
  ink(ctx, 1.1);
  ctx.beginPath();
  ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.52, r * 0.4, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(190,200,204,0.6)';
  ctx.fill();
}

/** 石堆：三种组合，位置和角度只差一点点，看起来是同一片地上长出来的 */
function drawStoneCluster(ctx, variant, time, phase) {
  ctx.save();
  // 极小的摆角，只为了不像复制粘贴，不能真的东倒西歪
  ctx.rotate(variant === 1 ? 0.05 : variant === 2 ? -0.04 : 0.015);
  const breathing = 1 + Math.sin(time * 0.9 + phase) * 0.008;
  ctx.scale(breathing, breathing);

  const LIGHT = '#a9afae';
  const CREST = 'rgba(206,211,209,0.36)';

  if (variant === 0) {
    // 一块方正的主石，右下角堆一块小的
    rockFace(
      ctx,
      [[-14, 2.5], [-16, -8], [-9.5, -16.5], [0.5, -18], [10.5, -12.5], [15, -2.5], [10.5, 3]],
      0.12,
      [
        { color: LIGHT, pts: [[-26, -26], [1, -26], [2, -10], [-26, -5]] },
        { color: CREST, pts: [[-24, -24], [-5, -24], [-6, -16], [-21, -13]] },
      ],
    );
    ctx.strokeStyle = 'rgba(58,68,76,0.26)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2.5, -12.6);
    ctx.quadraticCurveTo(5, -8, 5.5, -3.2);
    ctx.stroke();
    pebble(ctx, 17, 2.5, 3.4);
    pebble(ctx, -15.5, 4, 2.1);
  } else if (variant === 1) {
    // 矮胖的两块并排：主石在前，副石缩在后面
    rockFace(
      ctx,
      [[-17, 1], [-16, -7], [-9, -12.5], [0, -14], [7, -9], [9.5, -1.5], [4.5, 3.5]],
      0.14,
      [
        { color: LIGHT, pts: [[-26, -24], [0, -24], [2, -8], [-26, -4]] },
        { color: CREST, pts: [[-24, -22], [-6, -22], [-7, -15], [-21, -12]] },
      ],
    );
    ctx.save();
    ctx.translate(14, -1);
    ctx.scale(0.62, 0.62);
    rockFace(ctx, [[-12, 1.5], [-11, -7], [-3, -13], [6, -9], [10, -1], [3, 4]], 0.16, [
      { color: LIGHT, pts: [[-26, -26], [-1, -26], [-2, -9], [-26, -5]] },
    ]);
    ctx.restore();
    pebble(ctx, 10, 4.5, 2.4);
  } else {
    // 一块高一点的立石，肩膀被风雨磨圆，脚边散着小碎石
    rockFace(
      ctx,
      [[-13, 2.5], [-15, -6], [-10.5, -15.5], [-2, -18.5], [6, -16.5], [11.5, -8.5], [13, 1], [6, 3.5]],
      0.1,
      [
        { color: LIGHT, pts: [[-24, -30], [1, -30], [1, -14], [-8, -11], [-24, -6]] },
        { color: CREST, pts: [[-20, -30], [-3, -30], [-4, -21], [-17, -18]] },
      ],
    );
    ctx.strokeStyle = 'rgba(58,68,76,0.26)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-0.5, -21.6);
    ctx.quadraticCurveTo(1.5, -13, 6, -7.5);
    ctx.stroke();
    pebble(ctx, -14, 3.5, 2.6);
    pebble(ctx, 13, 4, 2);
  }

  // 贴着地面的青苔，只有一处，别每块石头都长
  if (variant !== 1) {
    ctx.fillStyle = 'rgba(96,128,74,0.34)';
    ctx.beginPath();
    ctx.ellipse(-3, 1.5, 7, 2.6, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawNode(ctx, node, time) {
  const { x, y, type } = node;
  const sway = Math.sin(time * 1.6 + node.phase) * 0.03;
  const grow = node.grow ?? 1;
  ctx.save();
  ctx.translate(x, y);
  const fade = node.depleted > 0 ? Math.max(0, 1 - node.depleted) : 1;
  const alpha = fade * grow;
  if (alpha < 1) ctx.globalAlpha = Math.max(0, alpha);
  // 原地长回的资源从干瘪到饱满，别凭空跳出来
  if (grow < 1) ctx.scale(0.7 + grow * 0.3, 0.7 + grow * 0.3);

  if (type === 'wood') {
    const floating = Boolean(node.drift && node.inWater);
    if (floating) {
      // 尾迹要顺着"漂来的方向"拖，而不是跟着木头自转
      const d = node.drift;
      const heading = Math.atan2(d.targetY - d.fromY, d.targetX - d.fromX);
      ctx.save();
      ctx.rotate(heading);
      ctx.lineCap = 'round';
      for (let i = 1; i <= 3; i += 1) {
        const lag = 15 + i * 12;
        const spread = 3.2 + i * 2.2;
        ctx.globalAlpha = 0.42 / i;
        ctx.strokeStyle = 'rgba(236,248,244,0.9)';
        ctx.lineWidth = 2.2 - i * 0.4;
        ctx.beginPath();
        ctx.moveTo(-lag - 14, -spread);
        ctx.quadraticCurveTo(-lag, -spread * 0.2, -lag + 6, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-lag - 14, spread);
        ctx.quadraticCurveTo(-lag, spread * 0.2, -lag + 6, 0);
        ctx.stroke();
      }
      // 船首的一点碎沫
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = 'rgba(240,250,246,0.9)';
      for (let i = 0; i < 3; i += 1) {
        const a = heading + (i - 1) * 0.5;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 22, Math.sin(a) * 22, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (floating) {
      ctx.save();
      ctx.strokeStyle = 'rgba(240,250,246,0.34)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 25, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const rock = node.drift ? Math.sin(time * 2.6 + node.phase) * 0.15 : 0;
    ctx.rotate(node.variant * 0.9 + 0.25 + rock);
    // 漂在水上就不该有落地阴影，换成一点点水下的暗影
    if (floating) shadow(ctx, 0, 3, 20, 5, 0.1);
    else shadow(ctx, 0, 4, 24, 6, 0.2);
    ctx.fillStyle = '#b98a55';
    roundRect(ctx, -21, -7, 42, 13, 6);
    ctx.fill();
    ink(ctx, 1.6);
    ctx.fillStyle = '#d8b184';
    ctx.beginPath();
    ctx.ellipse(20, -0.5, 3.4, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ink(ctx, 1.1);
    ctx.beginPath();
    ctx.ellipse(20, -0.5, 1.4, 2.6, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(90,60,40,0.5)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    // 断枝
    ctx.strokeStyle = '#8a6440';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, -5);
    ctx.lineTo(-12, -14);
    ctx.moveTo(6, -4);
    ctx.lineTo(4, -15);
    ctx.stroke();
  } else if (type === 'fiber') {
    ctx.rotate(sway);
    shadow(ctx, 0, 3, 14, 4, 0.16);
    for (let i = 0; i < 7; i += 1) {
      const t = (i / 6 - 0.5) * 18;
      const h = 30 + (i % 3) * 7;
      ctx.beginPath();
      ctx.moveTo(t * 0.4, 2);
      ctx.quadraticCurveTo(t * 0.9 + 4, -h * 0.6, t + Math.sin(time * 2 + i) * 3, -h);
      ctx.strokeStyle = i % 2 === 0 ? '#b6a75f' : '#9c9152';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      // 穗
      ctx.fillStyle = '#d8c98a';
      ctx.beginPath();
      ctx.ellipse(t + Math.sin(time * 2 + i) * 3, -h - 2, 2, 4.4, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'stone') {
    // 石头要"坐"在地上：影子贴脚、光从左上来、底下压一圈暗缘
    shadow(ctx, 3, 5, 21, 6, 0.2);
    drawStoneCluster(ctx, node.variant % 3, time, node.phase);
  } else if (type === 'berry') {
    ctx.rotate(sway * 0.6);
    shadow(ctx, 0, 4, 17, 5, 0.2);
    ctx.fillStyle = '#40583a';
    blob(ctx, [
      [-14, 0, -12, -12, -2, -13],
      [-2, -13, 10, -14, 13, -3],
      [13, -3, 12, 6, 2, 5],
      [2, 5, -15, 6, -14, 0],
    ]);
    ctx.fill();
    ink(ctx, 1.4);
    ctx.fillStyle = '#4d6a44';
    ctx.beginPath();
    ctx.ellipse(-3, -8, 8, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c04a63';
    const berries = [[-6, -6], [1, -9], [6, -4], [-2, -2], [8, 1], [-9, -1]];
    for (const [bx, by] of berries) {
      ctx.beginPath();
      ctx.arc(bx, by, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  if (node.hit > 0 && node.depleted <= 0) {
    ctx.save();
    ctx.globalAlpha = node.hit * 0.6;
    ctx.strokeStyle = '#fff3d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 6, 20 + (1 - node.hit) * 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 环境装饰

export function drawTree(ctx, tree, time) {
  const sway = Math.sin(time * 0.8 + tree.phase) * 0.022;
  const scale = tree.scale ?? 1.1;
  ctx.save();
  ctx.translate(tree.x, tree.y);
  shadow(ctx, 4, 4, 30 * scale, 10 * scale, 0.24);
  ctx.save();
  ctx.rotate(sway);
  ctx.scale(scale, scale);

  // 树根与主干
  ctx.fillStyle = '#5a4232';
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 2);
  ctx.quadraticCurveTo(-5, -20, -4, -42);
  ctx.quadraticCurveTo(0, -47, 5, -42);
  ctx.quadraticCurveTo(6, -20, 8, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,26,40,0.42)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 树干高光
  ctx.strokeStyle = 'rgba(150,116,80,0.5)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-2, -4);
  ctx.quadraticCurveTo(-1, -24, 1, -38);
  ctx.stroke();

  // 枝
  ctx.strokeStyle = '#54402f';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(1, -36);
  ctx.quadraticCurveTo(16, -44, 25, -56);
  ctx.moveTo(-2, -41);
  ctx.quadraticCurveTo(-18, -49, -24, -60);
  ctx.stroke();

  // 树冠：先深后浅，边缘留碎叶
  const crown = [
    [26, -60, 17, '#415c33'],
    [-25, -64, 16, '#3d572f'],
    [2, -70, 21, '#48653a'],
    [14, -50, 12, '#4d6b3c'],
    [-12, -52, 12, '#435f34'],
  ];
  for (const [lx, ly, r, color] of crown) {
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  // 受光面
  const light = [
    [24, -66, 9, '#5d7d45'],
    [-2, -78, 11, '#648748'],
    [-20, -70, 8, '#587640'],
    [10, -56, 7, '#5a7a43'],
  ];
  for (const [lx, ly, r, color] of light) {
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  // 叶尖的小点
  ctx.fillStyle = 'rgba(120,150,84,0.55)';
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + tree.phase;
    const r = 17 + ((i * 7) % 9);
    ctx.beginPath();
    ctx.arc(2 + Math.cos(a) * r, -66 + Math.sin(a) * r * 0.8, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

export function drawRock(ctx, rock, time) {
  const scale = rock.scale ?? 1;
  const pts = [[-18, 3], [-19.5, -8], [-12, -16.5], [-1, -19], [11, -14], [18, -4], [15.5, 4]];
  ctx.save();
  ctx.translate(rock.x, rock.y);
  shadow(ctx, 4, 5, 22 * scale, 7 * scale, 0.22);
  ctx.scale(scale, scale);
  ctx.rotate(rock.rot ?? 0);
  // 和能采的石头同一套画法：一块大石，正面留一小片被磨亮的棱面
  rockFace(ctx, pts, 0.22, [
    { color: '#a9afae', pts: [[-30, -30], [3, -30], [3, -9], [-30, -4]] },
    { color: 'rgba(206,211,209,0.3)', pts: [[-28, -28], [0, -28], [-1, -18], [-24, -15]] },
  ], [[-7, -10, 1.6], [2, -8, 1.1], [9, -6, 1.3]]);
  // 贴着地面的一层青苔，石头上了年头才会有
  ctx.save();
  softPoly(ctx, pts, 0.22);
  ctx.clip();
  ctx.fillStyle = 'rgba(96,128,74,0.34)';
  ctx.beginPath();
  ctx.ellipse(-7, 0.5, 12, 5, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------- 建筑

export function drawStructure(ctx, s, time, state) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (s.id === 'campfire') drawCampfire(ctx, s, time);
  else if (s.id === 'wall') drawWall(ctx, s, time);
  else if (s.id === 'trap') drawTrap(ctx, s, time);
  else if (s.id === 'beacon') drawBeacon(ctx, s, time, state);
  ctx.restore();
}

function drawCampfire(ctx, s, time) {
  const lit = s.lit;
  shadow(ctx, 0, 4, 26, 8, 0.26);
  // 石圈
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 22, Math.sin(a) * 9 + 2, 5.4, 4, a, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#9aa1a5' : '#848b90';
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,26,40,0.45)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  // 木柴
  ctx.strokeStyle = '#6f4c33';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-12, 3);
  ctx.lineTo(12, -5);
  ctx.moveTo(-12, -5);
  ctx.lineTo(12, 4);
  ctx.stroke();
  ctx.strokeStyle = '#8a6242';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.lineTo(10, -4);
  ctx.stroke();

  if (!lit) {
    // 冷灰 + 一缕残烟
    ctx.fillStyle = 'rgba(90,96,100,0.8)';
    ctx.beginPath();
    ctx.ellipse(0, -2, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const flicker = Math.sin(time * 9) * 0.12 + Math.sin(time * 15.3) * 0.06;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createRadialGradient(0, -8, 2, 0, -8, 44);
  grad.addColorStop(0, 'rgba(255,190,110,0.55)');
  grad.addColorStop(0.5, 'rgba(255,120,50,0.18)');
  grad.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, -8, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 火焰三层
  const layers = [
    { color: '#e2562e', h: 34, w: 13 },
    { color: '#ff8c3a', h: 26, w: 9.6 },
    { color: '#ffe6b4', h: 16, w: 6 },
  ];
  for (const layer of layers) {
    ctx.beginPath();
    ctx.moveTo(-layer.w, 0);
    ctx.quadraticCurveTo(
      -layer.w * 1.1,
      -layer.h * 0.55,
      Math.sin(time * 7) * 2.4,
      -layer.h * (1 + flicker),
    );
    ctx.quadraticCurveTo(layer.w * 1.2, -layer.h * 0.5, layer.w, 0);
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
  }
  // 火星
  for (let i = 0; i < 3; i += 1) {
    const t = (time * 0.7 + i * 0.33) % 1;
    ctx.globalAlpha = (1 - t) * 0.8;
    ctx.fillStyle = '#ffb257';
    ctx.beginPath();
    ctx.arc(Math.sin(time * 2 + i * 2) * 8, -18 - t * 34, 1.5 - t, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWall(ctx, s, time) {
  ctx.rotate(s.angle);
  shadow(ctx, 0, 4, 36, 7, 0.26);
  const stakes = [-26, -17, -8.5, 0, 8.5, 17, 26];
  for (let i = 0; i < stakes.length; i += 1) {
    const px = stakes[i];
    const h = 34 + (i % 2) * 6;
    ctx.beginPath();
    ctx.moveTo(px - 5.2, 3);
    ctx.lineTo(px - 4.2, -h + 7);
    ctx.lineTo(px, -h);
    ctx.lineTo(px + 4.2, -h + 7);
    ctx.lineTo(px + 5.2, 3);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#8a6242' : '#9c724c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,26,40,0.5)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60,40,26,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px - 1, 1);
    ctx.lineTo(px - 1, -h + 8);
    ctx.stroke();
  }
  // 绑绳
  ctx.strokeStyle = '#c9b284';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-28, -9);
  ctx.quadraticCurveTo(0, -6, 28, -9);
  ctx.moveTo(-28, -22);
  ctx.quadraticCurveTo(0, -19, 28, -22);
  ctx.stroke();
  // 底部碎石
  ctx.fillStyle = 'rgba(130,132,128,0.6)';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.ellipse(-22 + i * 14, 3, 3.4, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (s.hp < s.maxHp) {
    ctx.fillStyle = 'rgba(226,87,74,0.85)';
    ctx.beginPath();
    ctx.arc(0, -42, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrap(ctx, s, time) {
  shadow(ctx, 0, 3, 20, 6, 0.2);
  ctx.strokeStyle = '#a98a52';
  ctx.lineWidth = 1.6;
  // 编筐
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 17 - i * 0.6, 8 - i * 0.2, 0, Math.PI * 0.05, Math.PI * 0.95);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.quadraticCurveTo(0, -22, 16, 0);
  ctx.strokeStyle = '#c2a267';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 5, -2);
    ctx.lineTo(i * 3.4, -14);
    ctx.strokeStyle = 'rgba(150,120,70,0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(70,110,110,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (s.fish > 0) {
    ctx.fillStyle = '#9fd0d6';
    ctx.beginPath();
    ctx.ellipse(0, -3, 5, 2.4, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBeacon(ctx, s, time, state) {
  ctx.scale(1.28, 1.28);
  shadow(ctx, 0, 6, 38, 12, 0.34);
  const lit = s.lit;
  const pulse = 0.72 + Math.sin(time * 2.2) * 0.28;

  // ---- 地面铭文环
  ctx.save();
  ctx.strokeStyle = lit ? `rgba(150,205,255,${0.26 + pulse * 0.2})` : 'rgba(150,130,190,0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 4, 42, 13.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + time * (lit ? 0.12 : 0);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 35, 4 + Math.sin(a) * 11.2);
    ctx.lineTo(Math.cos(a) * 41, 4 + Math.sin(a) * 13);
    ctx.stroke();
  }
  ctx.restore();

  // ---- 石基：两层错缝粗石，不用圆角，看着才像从崖上凿下来的
  const stoneRow = (yTop, height, half, widths) => {
    const total = widths.reduce((a, b) => a + b, 0);
    const k = (half * 2) / total;
    const shades = ['#3f464e', '#4b535b', '#383f47', '#464e56', '#343a42'];
    let x = -half;
    widths.forEach((w, i) => {
      const bw = w * k;
      ctx.fillStyle = shades[i % shades.length];
      ctx.beginPath();
      ctx.rect(x, yTop, bw - 1.5, height);
      ctx.fill();
      ctx.strokeStyle = 'rgba(22,25,31,0.62)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 顶棱受光
      ctx.fillStyle = 'rgba(226,238,255,0.10)';
      ctx.fillRect(x + 0.8, yTop + 0.8, bw - 3.2, 1.7);
      x += bw;
    });
  };
  stoneRow(-13, 14, 37, [1, 1.25, 0.85, 1.1, 0.95]);
  stoneRow(-24, 12, 29, [1.15, 0.9, 1.2, 1]);
  stoneRow(-33, 10, 21, [1, 1.2, 1]);

  // ---- 碑身：下宽上窄的整块石头
  const baseY = -42;
  const topY = -90;
  const stoneGrad = ctx.createLinearGradient(-14, 0, 14, 0);
  stoneGrad.addColorStop(0, '#31373e');
  stoneGrad.addColorStop(0.35, '#4d555e');
  stoneGrad.addColorStop(0.62, '#454d56');
  stoneGrad.addColorStop(1, '#2b3036');
  ctx.fillStyle = stoneGrad;
  ctx.beginPath();
  ctx.moveTo(-13.5, baseY);
  ctx.lineTo(-8, topY);
  ctx.lineTo(8, topY);
  ctx.lineTo(13.5, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,23,29,0.7)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 石缝与裂纹
  ctx.strokeStyle = 'rgba(24,27,33,0.45)';
  ctx.lineWidth = 0.9;
  for (const yy of [-52, -63, -74]) {
    const half = 13.5 - ((baseY - yy) / (baseY - topY)) * 5.5;
    ctx.beginPath();
    ctx.moveTo(-half + 1.5, yy);
    ctx.lineTo(half - 1.5, yy);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-4, -46);
  ctx.lineTo(-1.5, -58);
  ctx.lineTo(-3.5, -66);
  ctx.stroke();

  // 符文刻痕：亮起后一道一道透光
  for (let i = 0; i < 4; i += 1) {
    const yy = -49 - i * 10.5;
    const glow = lit ? 0.35 + Math.sin(time * 2.4 + i * 1.3) * 0.22 : 0.06;
    ctx.strokeStyle = lit ? `rgba(168,224,255,${0.35 + glow})` : 'rgba(120,110,160,0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.2, yy);
    ctx.lineTo(0, yy - 3);
    ctx.lineTo(3.2, yy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, yy - 3);
    ctx.lineTo(0, yy + 2.6);
    ctx.stroke();
  }

  // ---- 顶部三只铁爪，托住晶核
  const coreY = -96;
  ctx.strokeStyle = '#33383f';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (const side of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 9, topY + 3);
    ctx.quadraticCurveTo(side * 17, -84, side * 7.5, coreY + 4);
    ctx.stroke();
  }
  // 铁环
  ctx.strokeStyle = '#2c3138';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, topY + 2, 9.5, 3.4, 0, 0, Math.PI * 2);
  ctx.stroke();

  // ---- 晶核
  const cr = lit ? 6.4 + pulse * 1.6 : 5;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const radius = lit ? 26 * pulse : 10;
  const grad = ctx.createRadialGradient(0, coreY, 1, 0, coreY, radius);
  grad.addColorStop(0, lit ? 'rgba(240,251,255,0.98)' : 'rgba(160,130,230,0.7)');
  grad.addColorStop(0.32, lit ? 'rgba(150,208,255,0.62)' : 'rgba(130,100,200,0.35)');
  grad.addColorStop(1, 'rgba(90,140,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, coreY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 菱形晶体
  ctx.save();
  ctx.translate(0, coreY);
  ctx.rotate(Math.sin(time * 0.6) * 0.08);
  const crystal = ctx.createLinearGradient(-cr, -cr * 1.7, cr, cr * 1.7);
  crystal.addColorStop(0, lit ? '#ffffff' : '#d6c6f6');
  crystal.addColorStop(0.5, lit ? '#bfe6ff' : '#b79cf0');
  crystal.addColorStop(1, lit ? '#7fb6e8' : '#8a72c8');
  ctx.fillStyle = crystal;
  ctx.beginPath();
  ctx.moveTo(0, -cr * 1.7);
  ctx.lineTo(cr, -cr * 0.3);
  ctx.lineTo(0, cr * 1.7);
  ctx.lineTo(-cr, -cr * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = lit ? 'rgba(240,252,255,0.85)' : 'rgba(200,190,240,0.5)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // 晶面高光
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(0, -cr * 1.7);
  ctx.lineTo(0, cr * 1.7);
  ctx.stroke();
  ctx.restore();

  // ---- 光柱：夜里最醒目的东西
  if (lit) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beamTop = coreY - 460;
    const beam = ctx.createLinearGradient(0, coreY, 0, beamTop);
    beam.addColorStop(0, `rgba(200,232,255,${0.38 + pulse * 0.14})`);
    beam.addColorStop(0.28, 'rgba(158,208,255,0.17)');
    beam.addColorStop(1, 'rgba(120,180,255,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-7.5, coreY);
    ctx.lineTo(-30, beamTop);
    ctx.lineTo(30, beamTop);
    ctx.lineTo(7.5, coreY);
    ctx.closePath();
    ctx.fill();
    // 柱心
    ctx.fillStyle = `rgba(235,248,255,${0.2 + pulse * 0.12})`;
    ctx.beginPath();
    ctx.moveTo(-2.8, coreY);
    ctx.lineTo(-8, beamTop);
    ctx.lineTo(8, beamTop);
    ctx.lineTo(2.8, coreY);
    ctx.closePath();
    ctx.fill();
    // 绕着柱子的光尘
    for (let i = 0; i < 9; i += 1) {
      const t = ((time * 0.22 + i * 0.11) % 1);
      const yy = coreY - t * 380;
      const xx = Math.sin(time * 1.6 + i * 2.1) * (9 + t * 30);
      ctx.fillStyle = `rgba(212,238,255,${0.55 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(xx, yy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 图标

/** 背包/配方里的小图标，size 是外框边长。 */
export function drawItemIcon(ctx, id, size) {
  ctx.save();
  const s = size / 24;
  ctx.scale(s, s);
  ctx.translate(12, 12);
  if (id === 'wood') {
    ctx.rotate(-0.5);
    ctx.fillStyle = '#b98a55';
    roundRect(ctx, -9, -4, 18, 8, 3.2);
    ctx.fill();
    ink(ctx, 1.2);
    ctx.fillStyle = '#e0bd91';
    ctx.beginPath();
    ctx.ellipse(8, 0, 2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,40,0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(8, 0, 1, 1.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'fiber') {
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 3, 9);
      ctx.quadraticCurveTo(i * 5 + 2, -2, i * 4, -9);
      ctx.strokeStyle = i === 0 ? '#d8c98a' : '#b6a75f';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.strokeStyle = '#8a7c42';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, 3);
    ctx.lineTo(6, 1);
    ctx.stroke();
  } else if (id === 'stone') {
    // 图标跟着地图上的石头走，同一个造型缩到 20px
    rockFace(
      ctx,
      [[-8, 6.5], [-9.5, -2.5], [-4.5, -8.5], [2.5, -9], [8, -3.5], [9, 5.5], [3, 7]],
      0.2,
      [
        { color: '#a9afae', pts: [[-14, -14], [2, -14], [2, -1], [-14, 1]] },
        { color: 'rgba(206,211,209,0.34)', pts: [[-13, -13], [-1, -13], [-2, -5], [-11, -3]] },
      ],
      [[-3.5, -3, 0.9], [1.5, -1.5, 0.7]],
      1.2,
    );
  } else if (id === 'berry') {
    for (const [bx, by] of [[-3.5, 2], [3, 3.4], [0, -3.4]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#c04a63';
      ctx.fill();
      ink(ctx, 1);
    }
    ctx.fillStyle = '#4d6a44';
    ctx.beginPath();
    ctx.ellipse(4.5, -6, 4, 2, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'fish' || id === 'cooked') {
    const body = id === 'cooked' ? '#d9924c' : '#8fc4cc';
    ctx.rotate(-0.2);
    ctx.beginPath();
    ctx.ellipse(-1, 0, 8.5, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = body;
    ctx.fill();
    ink(ctx, 1.2);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(11, -4.5);
    ctx.lineTo(11, 4.5);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();
    ink(ctx, 1.1);
    ctx.fillStyle = '#2b2430';
    ctx.beginPath();
    ctx.arc(-5, -1, 1, 0, Math.PI * 2);
    ctx.fill();
    if (id === 'cooked') {
      ctx.strokeStyle = 'rgba(90,50,20,0.55)';
      ctx.lineWidth = 1;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 3 - 2, -3.5);
        ctx.lineTo(i * 3 + 1, 3.5);
        ctx.stroke();
      }
    }
  } else if (id === 'core') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, 11);
    grad.addColorStop(0, 'rgba(200,180,255,0.9)');
    grad.addColorStop(1, 'rgba(120,90,220,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#b79cf0';
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 7 : 4.6;
      ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ink(ctx, 1);
  }
  ctx.restore();
}

export { roundRect, shadow, ink, blob };
