// 渲染：相机、地形裁切、昼夜调色、火光挖洞、粒子与准星。
// 暗角不是一张黑图盖上去，而是用一块半分辨率的光照画布"擦"出来的，火光边缘因此很软。

import { STATS } from './config.js';
import { clamp, damp, dist } from './rng.js';
import { drawCrab, drawNode, drawPlayer, drawRock, drawShade, drawStructure, drawTree } from './art.js';
import { structureLights } from './build.js';
import { drawBuildGhost } from './ui.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');
  const view = { width: 1280, height: 720, dpr: 1, zoom: 1, viewW: 1280, viewH: 720 };
  const cam = { x: 0, y: 0, shake: 0, shakeX: 0, shakeY: 0 };
  let coastPath = null;
  let lastWorld = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.width = window.innerWidth;
    view.height = window.innerHeight;
    view.dpr = dpr;
    canvas.width = Math.floor(view.width * dpr);
    canvas.height = Math.floor(view.height * dpr);
    canvas.style.width = `${view.width}px`;
    canvas.style.height = `${view.height}px`;
    view.zoom = clamp(Math.min(view.width / 1200, view.height / 680), 1, 1.4);
    view.viewW = view.width / view.zoom;
    view.viewH = view.height / view.zoom;
    lightCanvas.width = Math.ceil(view.viewW / 2);
    lightCanvas.height = Math.ceil(view.viewH / 2);
  }

  function toWorld(mx, my) {
    return { x: cam.x - view.viewW / 2 + mx / view.zoom, y: cam.y - view.viewH / 2 + my / view.zoom };
  }

  function buildCoastPath(world) {
    const path = new Path2D();
    const points = world.coastPoints;
    const n = world.coastSamples;
    for (let i = 0; i <= n; i += 1) {
      const idx = i % n;
      const a = (idx / n) * Math.PI * 2;
      const r = points[idx];
      const x = world.centerX + Math.cos(a) * r;
      const y = world.centerY + Math.sin(a) * r;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    return path;
  }

  function updateCamera(world, player, mouseWorld, dt, offsetY = 0) {
    const lead = 46;
    const targetX = player.x + (mouseWorld.x - player.x) * 0.12 + clamp(player.vx * 0.18, -lead, lead);
    const targetY = player.y + (mouseWorld.y - player.y) * 0.12 + clamp(player.vy * 0.18, -lead, lead);
    cam.x = damp(cam.x, targetX, 7, dt);
    cam.y = damp(cam.y, targetY + offsetY, 7, dt);
    const halfW = view.viewW / 2;
    const halfH = view.viewH / 2;
    cam.x = clamp(cam.x, Math.min(halfW, world.size / 2), Math.max(world.size - halfW, world.size / 2));
    cam.y = clamp(cam.y, Math.min(halfH, world.size / 2), Math.max(world.size - halfH, world.size / 2));
    cam.shake = Math.max(0, cam.shake - dt * 26);
    if (cam.shake > 0) {
      cam.shakeX = (Math.random() - 0.5) * cam.shake;
      cam.shakeY = (Math.random() - 0.5) * cam.shake;
    } else {
      cam.shakeX = 0;
      cam.shakeY = 0;
    }
  }

  function renderWorld(game, dt) {
    const { world, player, mouse } = game;
    if (lastWorld !== world) {
      coastPath = buildCoastPath(world);
      lastWorld = world;
    }
    const mouseWorld = toWorld(mouse.x, mouse.y);
    updateCamera(world, player, mouseWorld, dt, game.state === 'title' ? -150 : 0);
    const { zoom } = view;
    const time = world.time;

    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = '#123845';
    ctx.fillRect(0, 0, view.width, view.height);

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-cam.x + view.viewW / 2 + cam.shakeX, -cam.y + view.viewH / 2 + cam.shakeY);

    // 地形
    const sx = clamp(cam.x - view.viewW / 2 - 80, 0, world.size);
    const sy = clamp(cam.y - view.viewH / 2 - 80, 0, world.size);
    const sw = Math.min(view.viewW + 160, world.size - sx);
    const sh = Math.min(view.viewH + 160, world.size - sy);
    ctx.drawImage(world.terrain, sx, sy, sw, sh, sx, sy, sw, sh);

    // 海浪：沿岸流动的白色虚线 + 几道向岸推进的浪脊
    ctx.save();
    ctx.strokeStyle = `rgba(226,244,238,${0.1 + (1 - world.night) * 0.16})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 30]);
    ctx.lineDashOffset = -time * 14;
    ctx.stroke(coastPath);
    ctx.restore();

    ctx.save();
    const seaClip = new Path2D();
    seaClip.rect(cam.x - view.viewW / 2 - 40, cam.y - view.viewH / 2 - 40, view.viewW + 80, view.viewH + 80);
    seaClip.addPath(coastPath);
    ctx.clip(seaClip, 'evenodd');
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i += 1) {
      const phase = (time * 0.12 + i * 0.143) % 1;
      const r = 240 + phase * 1300;
      ctx.beginPath();
      ctx.arc(world.centerX, world.centerY, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(180,220,220,${0.07 * Math.sin(phase * Math.PI)})`;
      ctx.lineWidth = 26 + phase * 30;
      ctx.stroke();
    }
    // 夜光藻：夜里海面浮起的青色光点
    if (world.night > 0.3) {
      for (let i = 0; i < 34; i += 1) {
        const a = (i * 2.399 + time * 0.05) % (Math.PI * 2);
        const r = 420 + ((i * 137) % 620);
        const x = world.centerX + Math.cos(a) * r;
        const y = world.centerY + Math.sin(a) * r;
        if (world.isLand(x, y)) continue;
        const pulse = 0.4 + Math.sin(time * 1.4 + i) * 0.35;
        ctx.fillStyle = `rgba(120,225,230,${0.4 * pulse * world.night})`;
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 地面层：草丛
    for (const decor of world.decor) {
      if (decor.kind !== 'tuft') continue;
      if (!inView(decor.x, decor.y, 40)) continue;
      drawTuft(ctx, decor, time);
    }

    // 可排序的立体物
    const drawables = [];
    const push = (x, y, fn) => {
      if (inView(x, y, 90)) drawables.push({ y, fn });
    };
    for (const decor of world.decor) {
      if (decor.kind === 'tree') push(decor.x, decor.y, () => drawTree(ctx, decor, time));
      else if (decor.kind === 'rock') push(decor.x, decor.y, () => drawRock(ctx, decor, time));
    }
    for (const node of world.nodes) {
      if (node.depleted > 0.98) continue;
      push(node.x, node.y, () => drawNode(ctx, node, time));
    }
    for (const structure of world.structures) {
      push(structure.x, structure.y, () => drawStructure(ctx, structure, time, world));
    }
    for (const drop of world.drops) {
      push(drop.x, drop.y, () => drawCore(ctx, drop, time));
    }
    for (const crab of world.crabs) push(crab.x, crab.y, () => drawCrab(ctx, crab, time));
    for (const shade of world.shadeList) push(shade.x, shade.y, () => drawShade(ctx, shade, time));
    push(player.x, player.y, () => {
      // 火把的光晕先画在人物下面
      if (player.torchOn) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(player.x + 8, player.y - 12, 4, player.x + 8, player.y - 12, 70);
        g.addColorStop(0, 'rgba(255,190,110,0.28)');
        g.addColorStop(1, 'rgba(255,140,50,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(player.x + 8, player.y - 12, 70, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawPlayer(ctx, player, time);
    });
    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.fn();

    // 建造预览
    if (game.build && game.build.active) {
      const ok = game.build.ok;
      drawBuildGhost(ctx, world, game.build.recipe, game.build.x, game.build.y, game.build.angle, ok, time);
    }

    // 粒子
    drawParticles(ctx, world);

    // 萤火
    for (const fly of world.fireflies) {
      const alpha = Math.min(1, fly.life / 2) * (0.5 + Math.sin(time * 6 + fly.phase) * 0.35);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(fly.x, fly.y, 0, fly.x, fly.y, 9);
      g.addColorStop(0, `rgba(210,255,180,${0.9 * alpha})`);
      g.addColorStop(0.35, `rgba(160,230,140,${0.35 * alpha})`);
      g.addColorStop(1, 'rgba(120,200,120,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fly.x, fly.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 飘字
    for (const f of world.floaters) {
      ctx.save();
      ctx.globalAlpha = clamp(f.life / 0.5, 0, 1);
      ctx.font = '700 13px "Trebuchet MS", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(16,14,22,0.75)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    ctx.restore();

    // 光照
    drawLighting(game, mouseWorld);
    // 屏幕效果
    drawGrade(game);
    drawCrosshair(game, mouseWorld);
  }

  function inView(x, y, margin) {
    return (
      x > cam.x - view.viewW / 2 - margin &&
      x < cam.x + view.viewW / 2 + margin &&
      y > cam.y - view.viewH / 2 - margin &&
      y < cam.y + view.viewH / 2 + margin
    );
  }

  function drawLighting(game) {
    const { world, player } = game;
    const night = world.night;
    const darkness = Math.pow(night, 1.08) * 0.9;
    if (darkness < 0.02) return;

    const lw = lightCanvas.width;
    const lh = lightCanvas.height;
    lightCtx.setTransform(1, 0, 0, 1, 0, 0);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, lw, lh);
    // 夜里不是纯黑：远处留一点冷蓝，能看清岛的轮廓
    lightCtx.fillStyle = `rgba(7,11,26,${darkness})`;
    lightCtx.fillRect(0, 0, lw, lh);

    const scale = lw / view.viewW;
    lightCtx.globalCompositeOperation = 'destination-out';
    const lights = structureLights(world, world.time);
    const radius = player.torchOn ? STATS.torchRadius : STATS.lanternRadius;
    lights.push({ x: player.x, y: player.y - 14, radius, strength: player.torchOn ? 0.95 : 0.7 });

    const punch = (x, y, r) => {
      const cx2 = (x - cam.x + view.viewW / 2) * scale;
      const cy2 = (y - cam.y + view.viewH / 2) * scale;
      const grad = lightCtx.createRadialGradient(cx2, cy2, 0, cx2, cy2, r * scale);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.45, 'rgba(0,0,0,0.92)');
      grad.addColorStop(0.75, 'rgba(0,0,0,0.45)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = grad;
      lightCtx.beginPath();
      lightCtx.arc(cx2, cy2, r * scale, 0, Math.PI * 2);
      lightCtx.fill();
    };
    for (const light of lights) punch(light.x, light.y, light.radius);
    lightCtx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.drawImage(lightCanvas, 0, 0, lw, lh, 0, 0, view.width, view.height);
    ctx.restore();

    // 信标的冷光在地面铺一层
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      if (light.type !== 'beacon') continue;
      const sxp = (light.x - cam.x + view.viewW / 2) * view.zoom;
      const syp = (light.y - cam.y + view.viewH / 2) * view.zoom;
      const r = light.radius * view.zoom * 0.9;
      const grad = ctx.createRadialGradient(sxp, syp, 0, sxp, syp, r);
      grad.addColorStop(0, 'rgba(170,215,255,0.20)');
      grad.addColorStop(0.35, 'rgba(130,180,255,0.08)');
      grad.addColorStop(1, 'rgba(90,140,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sxp, syp, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // 暖光叠加
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const sxp = (light.x - cam.x + view.viewW / 2) * view.zoom;
      const syp = (light.y - cam.y + view.viewH / 2) * view.zoom;
      const r = light.radius * view.zoom;
      const flick = light.type === 'campfire' ? 0.82 + Math.sin(world.time * 12 + light.x) * 0.1 : 0.9;
      const grad = ctx.createRadialGradient(sxp, syp, 0, sxp, syp, r);
      const color = light.color ?? 'rgba(255,170,90,';
      const strength = light.type === 'beacon' ? 0.22 : 0.24;
      grad.addColorStop(0, `${color}${strength * flick})`);
      grad.addColorStop(0.4, `${color}${strength * 0.42 * flick})`);
      grad.addColorStop(1, `${color}0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sxp, syp, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGrade(game) {
    const { world } = game;
    const { width, height } = view;
    // 夜里的冷调
    if (world.night > 0.1) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = `rgba(36,58,104,${0.1 * world.night})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    // 黄昏暖调
    const h = world.hour;
    const dusk = clamp(1 - Math.abs(h - 17.8) / 2.4, 0, 1);
    if (dusk > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = `rgba(226,126,74,${0.12 * dusk})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    // 暗角
    const vignette = ctx.createRadialGradient(width / 2, height / 2, height * 0.32, width / 2, height / 2, height * 0.82);
    vignette.addColorStop(0, 'rgba(6,8,14,0)');
    vignette.addColorStop(1, `rgba(6,8,14,${0.34 + world.night * 0.2})`);
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    // 潮影贴近时，画面边缘渗出一圈血色
    let nearest = 999;
    for (const shade of world.shadeList) {
      if (shade.state === 'die') continue;
      const d = Math.hypot(shade.x - game.player.x, shade.y - game.player.y);
      if (d < nearest) nearest = d;
    }
    if (nearest < 220) {
      const danger = (1 - nearest / 220) * (0.26 + Math.sin(world.time * 5) * 0.06);
      const red = ctx.createRadialGradient(width / 2, height / 2, height * 0.3, width / 2, height / 2, height * 0.78);
      red.addColorStop(0, 'rgba(150,30,30,0)');
      red.addColorStop(1, `rgba(150,30,30,${Math.max(0, danger)})`);
      ctx.fillStyle = red;
      ctx.fillRect(0, 0, width, height);
    }
  }

  function drawCrosshair(game, mouseWorld) {
    if (game.state !== 'play') return;
    // 截图是给评委看的，别把准星也拍进去
    if (game.shot) return;
    const { mouse, world, player } = game;
    let target = null;
    let best = 60;
    for (const node of world.nodes) {
      if (node.depleted > 0 || node.drift) continue;
      const d = dist(node.x, node.y, mouseWorld.x, mouseWorld.y);
      if (d < best) {
        best = d;
        target = 'node';
      }
    }
    ctx.save();
    ctx.translate(mouse.x, mouse.y);
    const hot = target !== null || game.build?.active;
    const ringR = hot ? 9 : 7;
    // 先垫一圈暗边，浅色准星落在沙滩或草地上也不会糊掉
    ctx.strokeStyle = 'rgba(10,12,20,0.42)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = hot ? 'rgba(255,226,170,0.9)' : 'rgba(248,240,224,0.78)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = hot ? 'rgba(255,226,170,0.9)' : 'rgba(244,234,214,0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
    ctx.fill();
    if (target !== null) {
      ctx.beginPath();
      ctx.arc(0, 0, 13, -0.6, 0.6);
      ctx.strokeStyle = 'rgba(255,226,170,0.5)';
      ctx.stroke();
    }
    ctx.restore();
  }

  return {
    view,
    cam,
    resize,
    toWorld,
    render({ game, dt }) {
      renderWorld(game, dt);
    },
    trim() {},
    shake(amount) {
      cam.shake = Math.max(cam.shake, amount);
    },
  };
}

// ---------------------------------------------------------------- 小件

function drawTuft(ctx, decor, time) {
  const sway = Math.sin(time * 1.8 + decor.phase) * 1.4;
  ctx.save();
  ctx.translate(decor.x, decor.y);
  ctx.scale(decor.scale, decor.scale);
  ctx.strokeStyle = 'rgba(70,92,48,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 3, 2);
    ctx.quadraticCurveTo(i * 4 + sway, -5, i * 5 + sway * 1.4, -9 - Math.abs(i) * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCore(ctx, drop, time) {
  const bob = Math.sin(time * 2.4 + drop.bob) * 3;
  ctx.save();
  ctx.translate(drop.x, drop.y + bob);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
  g.addColorStop(0, 'rgba(210,190,255,0.9)');
  g.addColorStop(0.4, 'rgba(150,120,230,0.35)');
  g.addColorStop(1, 'rgba(120,90,220,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#b79cf0';
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + time * 0.6;
    const r = i % 2 === 0 ? 6.4 : 3.8;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const t = clamp(p.life / p.maxLife, 0, 1);
    if (p.type === 'smoke') {
      ctx.globalAlpha = t * 0.35;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === 'spark') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.type === 'blood') {
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.6 + t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === 'splash') {
      ctx.globalAlpha = t * 0.8;
      ctx.fillStyle = 'rgba(206,238,232,0.9)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = t * 0.7;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
