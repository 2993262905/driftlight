// 全局设定：世界尺寸、昼夜节律、数值平衡、调色板与配方表。
// 所有系统都从这里取值，调平衡只需要改这一个文件。

export const WORLD = {
  size: 2400,
  center: 1200,
  // 海岸线半径的基准值与噪声振幅（像素）
  coast: 860,
  coastNoise: 150,
  // 岛内可通行半径，比海岸线再收一点，避免角色半身入海
  walkable: 30,
};

export const PLAYER = {
  radius: 13,
  speed: 156,
  sprintSpeed: 238,
  accel: 1500,
  friction: 12,
  rollSpeed: 430,
  rollTime: 0.3,
  rollCooldown: 1.15,
  interactRange: 54,
  attackRange: 52,
  attackArc: Math.PI * 0.62,
  attackCooldown: 0.42,
};

export const STATS = {
  maxHealth: 100,
  maxHunger: 100,
  maxStamina: 100,
  // 每秒饥饿下降：一条满饥饿大约撑 4 分钟，逼玩家每天至少进食一次
  hungerDrain: 0.36,
  sprintDrain: 26,
  staminaRegen: 19,
  starveDamage: 3.2,
  // 饱食时缓慢回血
  regenHunger: 55,
  regenRate: 0.55,
  lanternRadius: 132,
  torchRadius: 205,
};

// 一天的秒数：06:00 开局，18:00 入夜，一夜约 105 秒
export const DAY = {
  length: 210,
  startHour: 8,
  dawnHour: 5.5,
  sunriseHour: 6.5,
  sunsetHour: 17.4,
  duskHour: 18.6,
};

export const PALETTE = {
  ink: '#241f2e',
  inkSoft: '#3b3348',
  paper: '#f2e6cf',
  paperDim: '#d8c8ab',
  sand: '#dcc79b',
  sandDark: '#c2a877',
  grass: '#71874b',
  grassDark: '#54693a',
  grassLight: '#8ba05c',
  sea: '#2c6b78',
  seaDeep: '#174250',
  seaLight: '#3d8b91',
  foam: '#dff0e8',
  fire: '#ffb257',
  fireCore: '#fff0c2',
  ember: '#ff7a3c',
  blood: '#d4513f',
  teal: '#3fa7a0',
  amber: '#e8b558',
  violet: '#8d6fd1',
};

export const ITEMS = {
  wood: { name: '浮木', en: 'Driftwood', tint: '#b98a55', desc: '海浪送来的旧木头，烧得旺，也撑得起墙。' },
  fiber: { name: '苇草', en: 'Reed', tint: '#c9b96a', desc: '滩涂上的干苇，捆一捆就能编东西。' },
  stone: { name: '石片', en: 'Stone', tint: '#9aa4ad', desc: '被潮水磨圆的石片，垒火堆的骨架。' },
  berry: { name: '浆果', en: 'Berries', tint: '#c04a63', desc: '酸得皱眉，但能填肚子。' },
  fish: { name: '银鱼', en: 'Raw fish', tint: '#8fc4cc', desc: '生吃也能活，烤过更顶饿。' },
  cooked: { name: '烤鱼', en: 'Grilled fish', tint: '#d9924c', desc: '火边烤到焦香，岛上最好的东西。' },
  core: { name: '夜核', en: 'Night core', tint: '#9b7ae0', desc: '潮影散尽后留下的冷光核，信标的心脏。' },
};

export const RECIPES = [
  {
    id: 'campfire',
    name: '火堆',
    en: 'Campfire',
    cost: { wood: 5, stone: 4 },
    desc: '黑夜里的第一圈光。潮影不敢进，鱼可以烤，火要喂木头。',
    place: true,
    key: '1',
  },
  {
    id: 'torch',
    name: '火把',
    en: 'Torch',
    cost: { wood: 2, fiber: 2 },
    desc: '举在手里的一小团火：照明，也能把潮影敲散。',
    place: false,
    key: '2',
  },
  {
    id: 'wall',
    name: '木墙',
    en: 'Palisade',
    cost: { wood: 4 },
    desc: '一排削尖的木桩。挡住潮影的脚步，挡不住你的。',
    place: true,
    key: '3',
  },
  {
    id: 'trap',
    name: '鱼笼',
    en: 'Fish trap',
    cost: { wood: 4, fiber: 4 },
    desc: '编一个笼子扔在浅滩，每个黎明替你收一条鱼。',
    place: true,
    key: '4',
  },
  {
    id: 'beacon',
    name: '信标',
    en: 'Beacon',
    cost: { wood: 22, stone: 10, fiber: 6, core: 1 },
    desc: '把夜核放进石塔，点燃它。光柱升起，救援船会看见——然后你得活到天亮。',
    place: true,
    key: '5',
    win: true,
  },
];

export const LIGHT = {
  campfire: { radius: 305, color: 'rgba(255,176,92,', fuel: 150 },
  beacon: { radius: 520, color: 'rgba(160,196,255,' },
  trap: { radius: 0, color: '' },
  wall: { radius: 0, color: '' },
  // 火堆的核心排斥半径：潮影进不到这么近
  fireSafe: 0.62,
};
