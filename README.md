# 拾光孤岛 · Driftlight

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/2993262905/driftlight/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/2993262905/driftlight/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

> A hand-drawn survival game that runs in a single browser tab, offline.
> 白天捡漂流物，夜里守住那团火，点亮信标等船来。

你醒在一片没有名字的浅滩上。潮水退了，滩上留下浮木、苇草和石片；天黑以后，海会站起来，变成一只只没有脸的潮影。你能做的只有三件事：**捡、造、守**。

---

## 直接玩

```
git clone <this repo>
cd <this repo>
node serve.ts
```

打开 <http://localhost:8080>。桌面 Chrome / Edge / Firefox 均可，键盘 + 鼠标，不联网、不加载任何外部资源。

> 为什么需要这一行命令：Chrome 出于安全策略，不允许 `file://` 页面加载 ES 模块。直接双击 `game/index.html` 会看到一个「还差一步」的提示页，而不是游戏——`serve.ts` 只是把 `game/` 用 HTTP 端出来，没有任何构建步骤。

**没有构建步骤，没有依赖，没有打包器。** `game/` 里就是最终产物。

## 操作

| 键 | 作用 |
| --- | --- |
| `W A S D` | 移动 |
| `Shift` | 冲刺（消耗体力） |
| `Space` | 翻滚（有短暂无敌帧） |
| 鼠标左键 | 挥击 / 放下建筑 |
| `E` | 采集 / 添柴 / 交互 |
| `C` | 手工面板 |
| `T` | 举火把 / 收火把（火把挥击更痛，也照亮身边） |
| `Q` | 吃（浆果、烤鱼） |
| `M` | 静音 |
| 滚轮 | 旋转建筑预览 |
| `Esc` | 取消建造 / 暂停 |
| `R` | 结算后重开 |

## 一局是怎么走的

1. **拾**：浮木、苇草、石片在滩上散着，浆果在草丛里，鱼笼要下水。资源会自己长回来。
2. **造**：火堆（燃料会烧完，要添柴）、木墙（潮影会拆）、鱼笼（黎明收鱼）、火把、信标。
3. **守**：入夜后潮影从浪里爬上来。它们怕火，靠太近会被灼伤，但会绕路、会拆墙、会成群。站在火边它们不敢贴身。
4. **熬**：信标要 22 浮木、10 石片、6 苇草和 1 块夜核——夜核只能从潮影身上掉。点着它之后还得再守到下一个黎明；光柱升起的那一晚，往往是最难的一晚。

一局 6–10 分钟，输了按 `R` 立刻重开。

## 六个必须出现的东西，在截图里的位置

| 要求 | 落在哪张图 | 具体 |
| --- | --- | --- |
| 昼夜世界里的角色 | `1-island.jpg` / `2-night.jpg` | 同一个拾荒者，白天在滩上，夜里在火光里 |
| 血量和饥饿值 | 全部四张，左上角 | 红色生命条 + 琥珀色饥饿条，带数值 |
| 小背包 | 全部四张，左下角 | 8 格，图标 + 数量 |
| 采集到的东西 | `1-island.jpg` | 背包里的浮木/苇草/石片/浆果，滩上的浮木堆 |
| 建造出来的东西 | `2-night.jpg` / `3-build.jpg` | 篝火、三道木墙、建造预览与材料校验 |
| 屏幕上的威胁 | `2-night.jpg` / `4-beacon.jpg` | 三只潮影、右上角「夜潮 · 3 只」计数 |

## 技术说明

- **纯 Canvas 2D**，无第三方库。`vendor/makefun-game.ts` 只被 `main.ts`（交卷脚本）使用，游戏本身不引用它。
- **程序化一切**：地形、海岸线、树木、潮影、火焰、光柱、音效，全部由代码画出来 / 合成出来，仓库里没有一张位图素材。
- **世界**：2400×2400 的岛，用多层 value noise 生成海岸线，一次性烘焙到离屏 canvas；运行时只画可视区。
- **光照**：夜里在一张遮罩上「挖洞」——火堆、火把、信标各挖一个径向渐变，再叠暖色光晕和萤火，画面因此有真实的明暗层次，而不是整体调暗。
- **昼夜**：210 秒一天，晨昏各自插值天空色、地面色和暗角。
- **音效**：WebAudio 现场合成——海浪是滤波噪声的慢包络，火焰是噪声 + 低频抖动，采集是短促的三角波，战斗是带通噪声爆发。没有音频文件。
- **自定义截图**：`?shot=day|night|build|beacon&seed=1` 会摆好场景并冻结，用于生成 `screenshots/`。真实运行，非合成图。

## 仓库结构

```
main.ts                 交卷脚本：把 game/ 和 screenshots/ 打包成 dossier.json
vendor/makefun-game.ts  官方库，原样复制，未改动
serve.ts                本地静态服务器（node serve.ts → localhost:8080）
shots.json              截图定义（名字 + 复现用的 query）
game/
  index.html            唯一入口，含样式与 boot 占位
  src/main.js           游戏主循环、状态机
  src/config.js         所有数值（资源、配方、昼夜、敌人）
  src/world.js          地形生成与烘焙、资源节点、昼夜
  src/render.js         相机、光照、海面、粒子
  src/entities.js       潮影 AI、战斗、掉落
  src/player.js         移动、体力、饥饿、背包
  src/build.js          建造规则、合法性校验
  src/ui.js             HUD、手工面板、标题/暂停/结算
  src/art.js            所有手绘图形（角色、树、建筑、敌人）
  src/audio.js          WebAudio 程序化音效
  src/input.js          键鼠输入
  src/rng.js            确定性随机与噪声
  src/shots.js          截图场景布景
screenshots/            4 张真实运行截图（1440×810 JPEG）
transcript/             未包含在本仓库中
```

## 交卷

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```

产出 `out/dossier.json`（含源码大纲、HTML 结构摘要与 4 张截图）。Node 22，标准库即可，无需 `npm install`。

## 关于 AI 协作

这个游戏由一次持续 13 小时的 AI 会话完成：需求拆解、地形算法、光照方案、敌人 AI、UI 排版、截图迭代都在会话里推进。完整会话记录未包含在本仓库中。

## License

MIT. 见 [LICENSE](LICENSE)。
