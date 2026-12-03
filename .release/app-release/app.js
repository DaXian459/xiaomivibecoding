(() => {
  'use strict';

  const WIDTH = 960;
  const HEIGHT = 600;
  const BED = 563;
  const economy = AquariumEconomy;
  const STEPS_PER_SECOND = economy.stepsPerSecond;
  const STEP_MS = 1000 / STEPS_PER_SECOND;
  const SAVE_INTERVAL = 10 * STEPS_PER_SECOND;
  const FOOD_LIFE = economy.foodLife;
  const FOOD_LIMIT = 12;
  const FOOD_PER_FEED = TankMotion.pelletsPerFeed;
  const SAVE_KEY = 'my-aquarium.save';
  const SAVE_VERSION = 3;
  const COOLDOWN = { feed: STEPS_PER_SECOND, water: 5 * STEPS_PER_SECOND, clean: 5 * STEPS_PER_SECOND };
  const fishColorTints = [null, '#ffbf805e', '#80ddf65c', '#80599758'];
  const SPECIES = [
    { id: 'guppy', name: '孔雀鱼', group: 'surface', price: economy.starterPrice, speed: 78, sprite: 0,
      habits: '多在上层水域活动，会松散结伴游动。', traits: '扇形尾鳍宽大，缸内可见不同配色。',
      swim: { depth: 153, spread: 68, attraction: 0.37, alignment: 0.22, burst: 0.26 },
      tailRoot: -16, tailSwing: 0.26, flex: 4.6, size: 0.99, color: '#74c9b3' },
    { id: 'neon', name: '霓虹灯鱼', group: 'school', price: 25, speed: 100, sprite: 4,
      habits: '偏好中层水域，常随同类一起转向。', traits: '身体有醒目的蓝色亮带和红色尾段。',
      swim: { depth: 286, spread: 51, attraction: 0.96, alignment: 0.98, burst: 0.32 },
      tailRoot: -17, tailSwing: 0.22, flex: 4.35, size: 0.84, color: '#61d5f3' },
    { id: 'zebra', name: '斑马鱼', group: 'school', price: 30, speed: 119, sprite: 2,
      habits: '常在中上层快速穿梭，喜欢随同类游动。', traits: '细长的鱼身上有多道纵向条纹。',
      swim: { depth: 187, spread: 70, attraction: 0.83, alignment: 1.12, burst: 0.46 },
      tailRoot: -20, tailSwing: 0.24, flex: 5.1, size: 0.97, color: '#98c5da' },
    { id: 'rasbora', name: '三角灯鱼', group: 'school', price: 35, speed: 88, sprite: 6,
      habits: '常在中上层结队巡游，转向较平缓。', traits: '橙铜色鱼身后半部有深色三角斑。',
      swim: { depth: 234, spread: 57, attraction: 0.94, alignment: 0.93, burst: 0.27 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.8, size: 0.93, color: '#e5a277' },
    { id: 'cherry', name: '樱桃鲃', group: 'cover', price: 40, speed: 92, sprite: 7,
      habits: '多在中下层游动，会在水草附近停留。', traits: '鱼身呈樱桃红色，体侧有较深的细带。',
      swim: { depth: 370, spread: 61, attraction: 0.5, alignment: 0.35, burst: 0.29, habitat: 'cover' },
      tailRoot: -18, tailSwing: 0.24, flex: 4.3, size: 0.94, color: '#e67b70' },
    { id: 'rummy', name: '红鼻剪刀鱼', group: 'school', price: 45, speed: 109, sprite: 5,
      habits: '多在中层紧密结队，常同步加速和转向。', traits: '红色头部与黑白相间的尾鳍很醒目。',
      swim: { depth: 319, spread: 44, attraction: 1.13, alignment: 1.35, burst: 0.53 },
      tailRoot: -19, tailSwing: 0.23, flex: 5, size: 0.91, color: '#d9d8be' },
    { id: 'skirt', name: '黑裙灯鱼', group: 'school', price: 50, speed: 84, sprite: 8,
      habits: '常在中层活动，会与同类保持松散队形。', traits: '深色臀鳍向下展开，形似裙摆。',
      swim: { depth: 267, spread: 82, attraction: 0.71, alignment: 0.57, burst: 0.29 },
      tailRoot: -18, tailSwing: 0.23, flex: 3, size: 1.02, color: '#98aebc' },
    { id: 'panda', name: '熊猫鼠鱼', group: 'bottom', price: 55, speed: 68, sprite: 9,
      habits: '喜欢贴底活动，在沙面附近走走停停。', traits: '浅色鱼身配有黑色眼斑和尾斑。',
      swim: { depth: 520, spread: 15, attraction: 0.53, alignment: 0.25, burst: 0.37, habitat: 'bottom' },
      tailRoot: -20, tailSwing: 0.29, flex: 3.7, size: 1, color: '#ddd5b8' },
    { id: 'angel', name: '神仙鱼', group: 'cover', price: 60, speed: 55, sprite: 3,
      habits: '在中层缓慢巡游，常在水草附近停留。', traits: '身体侧扁，背鳍与臀鳍高而长。',
      swim: { depth: 296, spread: 75, attraction: 0.53, alignment: 0.29, burst: 0.15, habitat: 'cover' },
      tailRoot: -15, tailSwing: 0.22, flex: 1.9, size: 1.09, color: '#e8c486' },
    { id: 'oto', name: '小精灵鱼', group: 'graze', price: 65, speed: 59, sprite: 10,
      habits: '常在中下层巡游，会停下来啃食表面。', traits: '身形细小，体侧有深色长带。',
      swim: { depth: 461, spread: 56, attraction: 0.3, alignment: 0.18, burst: 0.29, habitat: 'graze' },
      tailRoot: -22, tailSwing: 0.29, flex: 4.6, size: 0.9, color: '#a6aa79' },
    { id: 'gourami', name: '丽丽鱼', group: 'surface', price: 75, speed: 62, sprite: 11,
      habits: '多在上层缓游，偶尔浮到水面换气。', traits: '侧扁的鱼身带有彩色条纹。',
      swim: { depth: 137, spread: 48, attraction: 0.21, alignment: 0.15, burst: 0.14, air: true },
      tailRoot: -19, tailSwing: 0.22, flex: 2.75, size: 1.13, color: '#7ab9d9' },
    { id: 'betta', name: '暹罗斗鱼', group: 'territory', price: 85, speed: 49, sprite: 12,
      habits: '偏好上层，通常单独活动，会与同类保持距离，也会上浮换气。', traits: '尾鳍宽大，游动时像扇面一样展开。',
      swim: { depth: 126, spread: 55, attraction: 0, alignment: 0, burst: 0.18, habitat: 'territory', air: true },
      tailRoot: -17, tailSwing: 0.28, flex: 4.2, size: 1.05, color: '#7f9beb' },
    { id: 'discus', name: '七彩神仙鱼', group: 'cover', price: 120, speed: 50, sprite: 13,
      habits: '多在中下层缓游，常在水草附近停留或靠近同类。', traits: '鱼身圆而扁，体侧有彩色纹路。',
      swim: { depth: 351, spread: 63, attraction: 0.89, alignment: 0.35, burst: 0.13, habitat: 'cover' },
      tailRoot: -21, tailSwing: 0.19, flex: 2.1, size: 1.17, color: '#e8a77c' },
    { id: 'cardinal', name: '宝莲灯鱼', group: 'school', price: 78, speed: 103, sprite: 14,
      habits: '喜欢在中层成群巡游，遇到转向时常迅速跟上同伴。', traits: '下半身从头后到尾柄都有红带，上方有明亮的蓝色横纹。',
      swim: { depth: 294, spread: 47, attraction: 1.05, alignment: 1.13, burst: 0.39 },
      tailRoot: -18, tailSwing: 0.22, flex: 4.1, size: 0.90, color: '#44c8ef' },
    { id: 'glowlight', name: '红线灯鱼', group: 'school', price: 36, speed: 81, sprite: 15,
      habits: '在中层结成小群，常沿水草边缘平缓巡游。', traits: '半透明的银褐色身体上有一条橙红色亮线。',
      swim: { depth: 318, spread: 50, attraction: 0.84, alignment: 0.72, burst: 0.23 },
      tailRoot: -18, tailSwing: 0.21, flex: 3.6, size: 0.82, color: '#ed9660' },
    { id: 'ember', name: '火焰灯鱼', group: 'cover', price: 28, speed: 72, sprite: 16,
      habits: '常在中层水草间结伴活动，游一小段就放慢速度。', traits: '体形小巧，呈半透明的琥珀橙色。',
      swim: { depth: 264, spread: 48, attraction: 0.89, alignment: 0.63, burst: 0.26, habitat: 'cover' },
      tailRoot: -17, tailSwing: 0.24, flex: 3.1, size: 0.67, color: '#f58f48' },
    { id: 'lemon', name: '柠檬灯鱼', group: 'school', price: 56, speed: 83, sprite: 17,
      habits: '常在中层成群巡游，也会转向附近的植被。', traits: '浅柠檬色体侧配有红色眼上缘和深边黄鳍。',
      swim: { depth: 281, spread: 56, attraction: 0.85, alignment: 0.70, burst: 0.29 },
      tailRoot: -18, tailSwing: 0.22, flex: 3.3, size: 0.93, color: '#e8d777' },
    { id: 'blackneon', name: '黑霓虹灯鱼', group: 'school', price: 52, speed: 90, sprite: 18,
      habits: '多在中上层和同伴并行，队形较松散。', traits: '体侧的银白亮线下方有一条宽黑色横带。',
      swim: { depth: 224, spread: 54, attraction: 0.80, alignment: 0.91, burst: 0.31 },
      tailRoot: -18, tailSwing: 0.23, flex: 4, size: 0.86, color: '#a5c9bb' },
    { id: 'serpae', name: '小红莓灯鱼', group: 'school', price: 65, speed: 91, sprite: 19,
      habits: '常成小群在中下层活动，转向比多数灯鱼急促。', traits: '红橙色体侧有黑色肩斑，背鳍颜色较深。',
      swim: { depth: 345, spread: 61, attraction: 0.68, alignment: 0.58, burst: 0.44 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.4, size: 0.98, color: '#da6950' },
    { id: 'bleedingheart', name: '红心灯鱼', group: 'cover', price: 105, speed: 76, sprite: 20,
      habits: '多在中下层结伴缓游，喜欢在遮蔽处附近停留。', traits: '银粉色身体的鳃盖后方有明显红斑。',
      swim: { depth: 346, spread: 58, attraction: 0.79, alignment: 0.61, burst: 0.22, habitat: 'cover' },
      tailRoot: -19, tailSwing: 0.22, flex: 2.9, size: 1.12, color: '#df9397' },
    { id: 'congo', name: '刚果灯鱼', group: 'school', price: 230, speed: 106, sprite: 21,
      habits: '喜欢在开阔的中层集体巡游，转向时鳍随水流摆动。', traits: '体侧带有金蓝虹彩，雄鱼的尾鳍中段延伸。',
      swim: { depth: 252, spread: 67, attraction: 0.95, alignment: 0.91, burst: 0.32 },
      tailRoot: -17, tailSwing: 0.25, flex: 3.6, size: 1.22, color: '#9bafda' },
    { id: 'pearldanio', name: '珍珠斑马鱼', group: 'school', price: 38, speed: 112, sprite: 22,
      habits: '在上层和中上层频繁往返，会与同伴一起加速。', traits: '细长体侧有淡蓝紫光泽，尾柄附近带橙色线。',
      swim: { depth: 159, spread: 61, attraction: 0.78, alignment: 0.92, burst: 0.47 },
      tailRoot: -21, tailSwing: 0.24, flex: 4.8, size: 0.94, color: '#acaddb' },
    { id: 'celestial', name: '银河斑马鱼', group: 'cover', price: 102, speed: 66, sprite: 23,
      habits: '常在中下层草丛附近短距离穿梭，容易停下来观察周围。', traits: '深蓝灰色体侧散布浅色圆点，鳍带橙红与黑纹。',
      swim: { depth: 360, spread: 52, attraction: 0.47, alignment: 0.33, burst: 0.29, habitat: 'cover' },
      tailRoot: -18, tailSwing: 0.25, flex: 3.5, size: 0.72, color: '#819bae' },
    { id: 'chili', name: '辣椒灯鱼', group: 'cover', price: 65, speed: 72, sprite: 24,
      habits: '小群多在中上层草边活动，转向快，巡游距离短。', traits: '成体小巧，朱红色体侧有深色细带。',
      swim: { depth: 227, spread: 43, attraction: 0.89, alignment: 0.74, burst: 0.36, habitat: 'cover' },
      tailRoot: -18, tailSwing: 0.23, flex: 3.6, size: 0.63, color: '#e85f55' },
    { id: 'scissortail', name: '剪刀尾波鱼', group: 'school', price: 75, speed: 112, sprite: 25,
      habits: '在中上层开阔水域成群巡游，停下时也会轻摆尾鳍。', traits: '银白色细长身形，分叉尾鳍上有醒目的黑白斑。',
      swim: { depth: 211, spread: 64, attraction: 0.88, alignment: 0.98, burst: 0.40 },
      tailRoot: -21, tailSwing: 0.27, flex: 4.8, size: 1.02, color: '#b3cdd2' },
    { id: 'tigerbarb', name: '虎皮鱼', group: 'school', price: 58, speed: 108, sprite: 26,
      habits: '常在中层与同伴追逐，短距离冲刺和变向很明显。', traits: '金黄体侧有四道黑色竖纹，鳍端带橙红色。',
      swim: { depth: 261, spread: 73, attraction: 0.78, alignment: 0.71, burst: 0.58 },
      tailRoot: -18, tailSwing: 0.25, flex: 3.9, size: 1, color: '#edaf60' },
    { id: 'denison', name: '一眉道人鱼', group: 'school', price: 210, speed: 124, sprite: 27,
      habits: '常在中层同向快速巡游，偏好开阔的游动路线。', traits: '银色长身侧面有黑色长线，吻端至前半身有红线，尾鳍有黑黄斑。',
      swim: { depth: 267, spread: 58, attraction: 1.04, alignment: 1.08, burst: 0.51 },
      tailRoot: -21, tailSwing: 0.24, flex: 4.5, size: 1.23, color: '#babfb8' },
    { id: 'rosybarb', name: '玫瑰鲃', group: 'school', price: 74, speed: 99, sprite: 28,
      habits: '多在中层群游，会短暂散开后再聚拢。', traits: '雄鱼常呈玫瑰红，尾柄附近有深色圆斑。',
      swim: { depth: 286, spread: 78, attraction: 0.67, alignment: 0.61, burst: 0.39 },
      tailRoot: -18, tailSwing: 0.23, flex: 3.5, size: 1.06, color: '#d68975' },
    { id: 'platy', name: '月光鱼', group: 'surface', price: 34, speed: 77, sprite: 29,
      habits: '在中上层缓游，常松散结伴并在草叶附近短暂停留。', traits: '身体短而圆，游戏中采用橙红体色与深色尾斑。',
      swim: { depth: 203, spread: 67, attraction: 0.33, alignment: 0.26, burst: 0.26 },
      tailRoot: -17, tailSwing: 0.24, flex: 3.5, size: 0.96, color: '#ec884f' },
    { id: 'swordtail', name: '剑尾鱼', group: 'surface', price: 62, speed: 104, sprite: 30,
      habits: '多在中上层来回游动，偶尔快速追逐同伴。', traits: '雄鱼尾鳍下缘拉出剑状长条，体侧可见红褐色细线。',
      swim: { depth: 175, spread: 77, attraction: 0.44, alignment: 0.35, burst: 0.43 },
      tailRoot: -16, tailSwing: 0.23, flex: 4.4, size: 1.06, color: '#b7c487' },
    { id: 'molly', name: '短鳍摩利鱼', group: 'surface', price: 76, speed: 76, sprite: 31,
      habits: '从上层到中层缓慢游动，也会靠近植被和附着面。', traits: '身体厚实，游戏中采用深黑体色与宽圆尾。',
      swim: { depth: 199, spread: 80, attraction: 0.39, alignment: 0.30, burst: 0.22 },
      tailRoot: -18, tailSwing: 0.25, flex: 3.2, size: 1.1, color: '#526375' },
    { id: 'pearlgourami', name: '珍珠马甲鱼', group: 'surface', price: 155, speed: 60, sprite: 32,
      habits: '常在水草附近缓游，偶尔上浮到水面换气。', traits: '体表布满珠点，长丝状腹鳍伸向鱼身下方。',
      swim: { depth: 196, spread: 52, attraction: 0.30, alignment: 0.20, burst: 0.16, habitat: 'cover', air: true },
      tailRoot: -18, tailSwing: 0.21, flex: 2.6, size: 1.20, color: '#c6b998' },
    { id: 'bronzecory', name: '青铜鼠鱼', group: 'bottom', price: 92, speed: 66, sprite: 33,
      habits: '常结伴在底砂上翻找食物，往前游一段便停下来。', traits: '身体有青铜色反光，嘴边有短须。',
      swim: { depth: 527, spread: 14, attraction: 0.61, alignment: 0.33, burst: 0.36, habitat: 'bottom' },
      tailRoot: -20, tailSwing: 0.27, flex: 3.4, size: 1.08, color: '#b9a376' },
    { id: 'kuhli', name: '库利鳅', group: 'bottom', price: 138, speed: 73, sprite: 34,
      habits: '偏好底层，会在砂地与遮蔽物之间扭动穿行。', traits: '身体细长如鳗，金黄底色上有一段段深褐色宽环。',
      swim: { depth: 533, spread: 13, attraction: 0.41, alignment: 0.23, burst: 0.41, habitat: 'bottom' },
      tailRoot: -24, tailSwing: 0.32, flex: 6.7, size: 1.07, color: '#d8ad74' },
    { id: 'bristlenose', name: '胡子异型鱼', group: 'graze', price: 145, speed: 53, sprite: 35,
      habits: '贴着底部和沉木活动，常停下来刮食附着面。', traits: '身体低平，吻部较宽，成年雄鱼的头部常有须状突起。',
      swim: { depth: 475, spread: 43, attraction: 0.18, alignment: 0.14, burst: 0.20, habitat: 'graze' },
      tailRoot: -21, tailSwing: 0.24, flex: 3.45, size: 1.20, color: '#95897a' },
    { id: 'boesemani', name: '双色虹鱼', group: 'school', price: 320, speed: 113, sprite: 36,
      habits: '在中上层结伴游弋，喜欢沿开阔水道往返。', traits: '成年雄鱼的前半身偏蓝紫，后半身呈明亮金橙色。',
      swim: { depth: 213, spread: 67, attraction: 0.92, alignment: 0.94, burst: 0.40 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.8, size: 1.27, color: '#bd9aa4' },
    { id: 'whitecloud', name: '白云金丝鱼', group: 'school', price: 48, speed: 96, sprite: 40,
      habits: '喜欢沿中上层水道结伴穿行。', traits: '侧线有浅金色亮带，尾鳍带红斑。',
      swim: { depth: 185, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -21, tailSwing: 0.24, flex: 3.6, size: 0.84, color: '#b9daa9' },
    { id: 'goldbarb', name: '金丝鲃', group: 'school', price: 70, speed: 86, sprite: 41,
      habits: '常在中下层小群巡游，转向时会靠近同伴。', traits: '金黄色的侧腹上散布深色碎斑。',
      swim: { depth: 325, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 1.06, color: '#e2b74d' },
    { id: 'odessabarb', name: '敖德萨鲃', group: 'school', price: 98, speed: 108, sprite: 42,
      habits: '在中层积极追随同伴，短距离加速明显。', traits: '银灰体侧横贯红带，鳃后和尾柄带黑斑。',
      swim: { depth: 275, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 1.02, color: '#b3aca1' },
    { id: 'silvertip', name: '银尖灯鱼', group: 'school', price: 57, speed: 98, sprite: 43,
      habits: '在开阔中层结伴游动，转向灵活。', traits: '铜色身躯配有醒目的浅色鳍尖。',
      swim: { depth: 285, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 0.84, color: '#d6a55c' },
    { id: 'xray', name: '玻璃灯鱼', group: 'school', price: 72, speed: 86, sprite: 44,
      habits: '会在中层跟随同伴，常保持平缓队形。', traits: '鱼身半透明，背鳍有黑黄相间的斑纹。',
      swim: { depth: 300, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 0.93, color: '#c8cdb0' },
    { id: 'penguin', name: '企鹅灯鱼', group: 'school', price: 94, speed: 87, sprite: 45,
      habits: '在中上层结队，停游时头部略向上。', traits: '黑带从体侧斜延到下尾叶。',
      swim: { depth: 254, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -21, tailSwing: 0.24, flex: 3.6, size: 0.94, color: '#cdd7c6' },
    { id: 'diamond', name: '钻石灯鱼', group: 'school', price: 130, speed: 82, sprite: 46,
      habits: '在中层缓慢结群，常随同伴转向。', traits: '较高的身躯覆有银紫色反光鳞片。',
      swim: { depth: 310, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 1.08, color: '#c7c8d4' },
    { id: 'hatchet', name: '银燕子鱼', group: 'surface', price: 114, speed: 76, sprite: 47,
      habits: '沿水面下方结伴游动，活动水层较浅。', traits: '背线平直，腹部向下突出，轮廓像小斧头。',
      swim: { depth: 113, spread: 42, attraction: 0.34, alignment: 0.29, burst: 0.2 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 0.93, color: '#d3dbcb' },
    { id: 'pencil', name: '红铅笔鱼', group: 'surface', price: 86, speed: 74, sprite: 48,
      habits: '在中上层草边短程巡游，常停下来悬游。', traits: '鱼身细似铅笔，黑色纵带边缘透红。',
      swim: { depth: 166, spread: 42, attraction: 0.34, alignment: 0.29, burst: 0.2 },
      tailRoot: -21, tailSwing: 0.24, flex: 3.6, size: 0.86, color: '#dfc291' },
    { id: 'neonrainbow', name: '电光美人鱼', group: 'school', price: 154, speed: 104, sprite: 49,
      habits: '在中上层成群游弋，常以相近速度并行。', traits: '蓝银体侧闪光，红色鳍缘与身体对比分明。',
      swim: { depth: 238, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 1.04, color: '#81cef0' },
    { id: 'honey', name: '蜜丽丽鱼', group: 'surface', price: 96, speed: 54, sprite: 50,
      habits: '在上层缓游，间歇浮近水面换气。', traits: '体色蜜黄，腹部有一对细丝状腹鳍。',
      swim: { depth: 155, spread: 42, attraction: 0.34, alignment: 0.29, burst: 0.2, air: true },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 0.93, color: '#e4b65b' },
    { id: 'paradise', name: '中国斗鱼', group: 'territory', price: 138, speed: 67, sprite: 51,
      habits: '多在中上层守住一片区域，也会上浮换气。', traits: '体侧有蓝红相间的竖纹，尾鳍分叉延长。',
      swim: { depth: 158, spread: 55, attraction: 0, alignment: 0, burst: 0.22, habitat: 'territory', air: true },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 1.14, color: '#99a8a0' },
    { id: 'krib', name: '红肚凤凰鱼', group: 'territory', price: 147, speed: 66, sprite: 52,
      habits: '常在下层洞穴附近往返，与同类保持距离。', traits: '乳黄色侧面有深色横带，腹部呈紫红色。',
      swim: { depth: 425, spread: 55, attraction: 0, alignment: 0, burst: 0.22, habitat: 'territory' },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 1.05, color: '#bfaf7f' },
    { id: 'ram', name: '荷兰凤凰鱼', group: 'cover', price: 125, speed: 62, sprite: 53,
      habits: '在下层草边缓游，会停在遮蔽处附近。', traits: '眼部有黑色纵带，体侧点缀蓝色亮斑。',
      swim: { depth: 401, spread: 50, attraction: 0.46, alignment: 0.34, burst: 0.22, habitat: 'cover' },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 0.98, color: '#e6bb6d' },
    { id: 'peppercory', name: '花鼠鱼', group: 'bottom', price: 80, speed: 65, sprite: 54,
      habits: '常结伴贴着底砂游动，间歇停下翻找食物。', traits: '体侧布有不规则灰黑斑，嘴边有短须。',
      swim: { depth: 520, spread: 17, attraction: 0.45, alignment: 0.32, burst: 0.27, habitat: 'bottom' },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 0.99, color: '#aeaba0' },
    { id: 'glasscat', name: '玻璃猫鱼', group: 'school', price: 164, speed: 73, sprite: 55,
      habits: '喜欢在中层与同伴并排悬游。', traits: '细长身体近乎透明，脊线和两根长须很醒目。',
      swim: { depth: 324, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -21, tailSwing: 0.24, flex: 3.6, size: 1.11, color: '#c4d7ce' },
    { id: 'hillstream', name: '虎纹吸鳅', group: 'graze', price: 165, speed: 56, sprite: 56,
      habits: '在底部石面间短距离换位，停下刮食附着物。', traits: '身形低平，展开的胸鳍宽大，背上有网状细纹。',
      swim: { depth: 483, spread: 41, attraction: 0.22, alignment: 0.16, burst: 0.19, habitat: 'graze' },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 0.9, color: '#b9af75' },
    { id: 'clownpleco', name: '小丑异型鱼', group: 'graze', price: 192, speed: 51, sprite: 57,
      habits: '贴近沉木和底部活动，常停在附着面上。', traits: '褐色身体与尾鳍上有奶黄色窄环。',
      swim: { depth: 478, spread: 41, attraction: 0.22, alignment: 0.16, burst: 0.19, habitat: 'graze' },
      tailRoot: -18, tailSwing: 0.24, flex: 3.6, size: 1.02, color: '#9d7854' },
    { id: 'koi', name: '锦鲤', group: 'school', large: true, price: 160, speed: 68, sprite: 58,
      habits: '在开阔水域成群缓游，靠近同伴时会调整航向。', traits: '宽厚背部有红白斑块，口角带短须。',
      swim: { depth: 329, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 1.85, color: '#eee2cc' },
    { id: 'bala', name: '银鲨', group: 'school', large: true, price: 210, speed: 104, sprite: 59,
      habits: '在中层开阔水道结群巡游，能随同伴一起变向。', traits: '银色长身配高三角背鳍，各鳍有宽黑边。',
      swim: { depth: 264, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 1.72, color: '#cbd6d0' },
    { id: 'tinfoil', name: '红尾锡箔鲃', group: 'school', large: true, price: 245, speed: 91, sprite: 60,
      habits: '常在中层与同种鱼列队巡游。', traits: '宽阔的银色体侧衬着红尾，尾叶有深色边线。',
      swim: { depth: 290, spread: 65, attraction: 0.93, alignment: 0.97, burst: 0.34 },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 1.85, color: '#dddccc' },
    { id: 'flagtail', name: '飞凤鱼', group: 'graze', large: true, price: 295, speed: 82, sprite: 61,
      habits: '在中下层巡游，也会靠近石面刮食。', traits: '银色体侧过渡到黑橙相间的条纹尾鳍。',
      swim: { depth: 410, spread: 41, attraction: 0.22, alignment: 0.16, burst: 0.19, habitat: 'graze' },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 1.68, color: '#c3c8ac' },
    { id: 'clownloach', name: '三间鼠鱼', group: 'bottom', large: true, price: 230, speed: 83, sprite: 62,
      habits: '在底层成群来往，常在砂面短暂停留。', traits: '金橙色身体横跨三道黑色粗带。',
      swim: { depth: 497, spread: 17, attraction: 0.9, alignment: 0.75, burst: 0.27, habitat: 'bottom' },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 1.69, color: '#f4b655' },
    { id: 'oscar', name: '地图鱼', group: 'territory', large: true, price: 310, speed: 61, sprite: 63,
      habits: '在中下层巡视熟悉的区域，同类靠近时会拉开距离。', traits: '暗色身躯带橙色不规则纹，尾柄有眼斑。',
      swim: { depth: 345, spread: 55, attraction: 0, alignment: 0, burst: 0.22, habitat: 'territory' },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 1.85, color: '#786c50' },
    { id: 'arowana', name: '银龙鱼', group: 'surface', large: true, price: 450, speed: 76, sprite: 64,
      habits: '沿上层水面下方作长距离巡游。', traits: '上翘的嘴端伸出一对短须，背鳍和臀鳍沿尾部延伸。',
      swim: { depth: 116, spread: 42, attraction: 0.07, alignment: 0.04, burst: 0.2 },
      tailRoot: -21, tailSwing: 0.19, flex: 4.1, size: 2.12, color: '#cbd8c1' },
    { id: 'arapaima', name: '巨骨舌鱼', group: 'surface', large: true, price: 720, speed: 59, sprite: 65,
      habits: '在中上层宽幅巡游，并定期浮向水面换气。', traits: '身体粗长，后半身的大鳞片带红色边缘。',
      swim: { depth: 180, spread: 42, attraction: 0.34, alignment: 0.29, burst: 0.2, air: true },
      tailRoot: -21, tailSwing: 0.19, flex: 4.1, size: 2.42, color: '#859987' },
    { id: 'redtailcat', name: '红尾鲶', group: 'bottom', large: true, price: 490, speed: 62, sprite: 66,
      habits: '多沿底层缓慢搜索，靠近缸边时宽幅转向。', traits: '宽头两侧伸出长须，白色侧带延伸到鲜红尾鳍。',
      swim: { depth: 480, spread: 17, attraction: 0.45, alignment: 0.32, burst: 0.27, habitat: 'bottom' },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 2.15, color: '#84938a' },
    { id: 'sailfinpleco', name: '豹纹翼甲鲶', group: 'graze', large: true, price: 340, speed: 54, sprite: 67,
      habits: '在沉木与底层石面间移动，常停下来刮食。', traits: '高背鳍像展开的帆，身体有深色豹纹。',
      swim: { depth: 474, spread: 41, attraction: 0.22, alignment: 0.16, burst: 0.19, habitat: 'graze' },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 1.82, color: '#b49b73' },
    { id: 'alligatorgar', name: '鳄雀鳝', group: 'surface', large: true, price: 585, speed: 57, sprite: 68,
      habits: '常在上层缓慢悬游，偶尔浮向水面。', traits: '身体长而近圆筒形，宽扁长吻向前伸出。',
      swim: { depth: 172, spread: 42, attraction: 0.07, alignment: 0.04, burst: 0.2, air: true },
      tailRoot: -21, tailSwing: 0.19, flex: 1.8, size: 2.25, color: '#a9aa81' },
    { id: 'giantgourami', name: '大丝足鲈', group: 'surface', large: true, price: 390, speed: 55, sprite: 69,
      habits: '在中上层从容巡游，会浮到水面换气。', traits: '身体高厚，额头隆起，腹鳍延长成丝。',
      swim: { depth: 187, spread: 42, attraction: 0.34, alignment: 0.29, burst: 0.2, air: true },
      tailRoot: -18, tailSwing: 0.19, flex: 2.7, size: 1.95, color: '#c8bca2' },
  ].sort((left, right) => left.price - right.price);
  const speciesById = new Map(SPECIES.map((species) => [species.id, species]));
  const speciesOrder = [...speciesById.keys()];
  const habitNames = { school: '结群巡游', surface: '上层巡游', cover: '草间活动', bottom: '底栖觅食', graze: '附着刮食', territory: '领地活动' };
  const photoCategories = {
    whitecloud: 'Tanichthys_albonubes', goldbarb: 'Barbodes_semifasciolatus', odessabarb: 'Pethia_padamya',
    silvertip: 'Hasemania_nana', xray: 'Pristella_maxillaris', penguin: 'Thayeria_boehlkei',
    diamond: 'Moenkhausia_pittieri', hatchet: 'Gasteropelecus_sternicla', pencil: 'Nannostomus_beckfordi',
    neonrainbow: 'Melanotaenia_praecox', honey: 'Trichogaster_chuna', paradise: 'Macropodus_opercularis',
    krib: 'Pelvicachromis_pulcher', ram: 'Mikrogeophagus_ramirezi', peppercory: 'Corydoras_paleatus',
    glasscat: 'Kryptopterus_vitreolus', hillstream: 'Sewellia_lineolata', clownpleco: 'Panaqolus_maccus',
    koi: 'Koi', bala: 'Balantiocheilos_melanopterus', tinfoil: 'Barbonymus_schwanenfeldii',
    flagtail: 'Semaprochilodus_insignis', clownloach: 'Chromobotia_macracanthus', oscar: 'Astronotus_ocellatus',
    arowana: 'Osteoglossum_bicirrhosum', arapaima: 'Arapaima_gigas', redtailcat: 'Phractocephalus_hemioliopterus',
    sailfinpleco: 'Pterygoplichthys_gibbiceps', alligatorgar: 'Atractosteus_spatula', giantgourami: 'Osphronemus_goramy',
    guppy: 'Poecilia_reticulata', neon: 'Paracheirodon_innesi', zebra: 'Danio_rerio',
    rasbora: 'Trigonostigma_heteromorpha', cherry: 'Puntius_titteya', rummy: 'Petitella_bleheri',
    skirt: 'Gymnocorymbus_ternetzi', panda: 'Corydoras_panda', angel: 'Pterophyllum_scalare',
    oto: 'Otocinclus', gourami: 'Trichogaster_lalius', betta: 'Betta_splendens', discus: 'Symphysodon',
    cardinal: 'Paracheirodon_axelrodi', glowlight: 'Hemigrammus_erythrozonus', ember: 'Hyphessobrycon_amandae',
    lemon: 'Hyphessobrycon_pulchripinnis', blackneon: 'Hyphessobrycon_herbertaxelrodi', serpae: 'Hyphessobrycon_eques',
    bleedingheart: 'Hyphessobrycon_erythrostigma', congo: 'Phenacogrammus_interruptus',
    pearldanio: 'Danio_albolineatus', celestial: 'Danio_margaritatus', chili: 'Boraras_brigittae',
    scissortail: 'Rasbora_trilineata', tigerbarb: 'Puntius_tetrazona', denison: 'Puntius_denisonii',
    rosybarb: 'Pethia_conchonius', platy: 'Xiphophorus_maculatus', swordtail: 'Xiphophorus_hellerii',
    molly: 'Poecilia_sphenops', pearlgourami: 'Trichopodus_leerii', bronzecory: 'Corydoras_aeneus',
    kuhli: 'Pangio_kuhlii', bristlenose: 'Ancistrus_cirrhosus', boesemani: 'Melanotaenia_boesemani',
  };
  const denisonAndRasboraVideo = 'Wuppertal - Zoo - Puntius denisonii+Trigonostigma heteromorpha 01 (0) ies.webm';
  const speciesVideos = {
    guppy: 'Guppies (Poecilia reticulata) in an aquarium.webm',
    neon: 'Neon tetra (Paracheirodon innesi) in an aquarium.webm',
    rasbora: denisonAndRasboraVideo,
    platy: 'Southern platyfish (Xiphophorus maculatus).webm',
    denison: denisonAndRasboraVideo,
    boesemani: 'Wuppertal - Zoo - Melanotaenia boesemani + Melanotaenia maccullochi 02 (0) ies.webm',
  };
  const canvas = document.getElementById('tank');
  const ctx = canvas.getContext('2d');
  const fishList = document.getElementById('fish-list');
  const shopList = document.getElementById('shop-list');
  const feedback = document.getElementById('feedback');
  const storageNotice = document.getElementById('storage-notice');
  const stats = {
    coins: document.getElementById('coins'),
    water: document.getElementById('water'),
    clean: document.getElementById('cleanliness'),
    capacity: document.getElementById('capacity'),
    variety: document.getElementById('shop-variety'),
  };
  const controls = {
    feed: { button: document.getElementById('feed'), detail: document.getElementById('feed-detail'), hint: '3 粒鱼食' },
    water: { button: document.getElementById('change-water'), detail: document.getElementById('water-detail'), hint: '补满水质' },
    clean: { button: document.getElementById('clean'), detail: document.getElementById('clean-detail'), hint: '清除污渍' },
  };
  const debugControls = {
    toggle: document.getElementById('debug-toggle'),
    panel: document.getElementById('debug-panel'),
    time: document.getElementById('debug-time'),
    food: document.getElementById('debug-food'),
    adults: document.getElementById('debug-adults'),
    pause: document.getElementById('debug-pause'),
    step: document.getElementById('debug-step'),
    speed: document.getElementById('debug-speed'),
    coins: document.getElementById('debug-coins'),
    growth: document.getElementById('debug-growth'),
    dirty: document.getElementById('debug-dirty'),
    forceGlow: document.getElementById('debug-force-glow'),
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const statValue = (value) => Math.round(clamp(value, 0, 100) * 100) / 100;
  const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const whole = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
  const random = (min, max) => min + Math.random() * (max - min);
  const { fishScale } = TankMotion;
  const formatStat = (value) => Number(value.toFixed(2)).toString();
  const grazingSpots = [[92, 461], [151, 492], [221, 443], [294, 444], [339, 510],
    [706, 490], [761, 454], [817, 476], [888, 503], [926, 458]];

  const motion = TankMotion.create({
    width: WIDTH, bed: BED, speciesById, grazingSpots, stepsPerSecond: STEPS_PER_SECOND, foodLife: FOOD_LIFE,
  });

  function createFish(id, species, tick, x = random(235, 725), y, angle = random(-Math.PI, Math.PI)) {
    const { depth, spread } = speciesById.get(species).swim;
    y ??= depth + random(-spread, spread) * 0.72;
    return motion.addMotion({ id, species, x, y, angle, hunger: 20, health: 100, growth: 0, adult: false }, tick);
  }

  function initialGame() {
    return {
      tick: 0,
      coins: 30,
      water: 100,
      clean: 100,
      ...economy.fields(Date.now()),
      readyAt: { feed: 0, water: 0, clean: 0 },
      fish: [createFish(1, 'guppy', 0, 305, 225, 0.25), createFish(2, 'guppy', 0, 640, 340, Math.PI + 0.18)],
      food: [],
    };
  }

  let loadNotice = '';
  let storageAvailable = true;
  let lastSnapshot = null;
  let upgradingBreeding = false;

  function validGame(game, version) {
    if (!game || !whole(game.tick, 0, Number.MAX_SAFE_INTEGER - 2e6) ||
        !whole(game.coins, 0, Number.MAX_SAFE_INTEGER) || !between(game.water, 0, 100) ||
        !between(game.clean, 0, 100) || !Array.isArray(game.fish) ||
        !Array.isArray(game.food) || game.food.length > FOOD_LIMIT || !game.readyAt) return false;
    const capacity = version === 1 || game.capacity === undefined ? economy.initialCapacity : game.capacity;
    if (!economy.capacityLevels.includes(capacity) || game.fish.length > capacity) return false;

    function validFish(fish) {
      return fish && whole(fish.id, 1, Number.MAX_SAFE_INTEGER) && speciesById.has(fish.species) &&
        between(fish.x, 0, WIDTH) && between(fish.y, 0, HEIGHT) && between(fish.angle, -2 * Math.PI, 2 * Math.PI) &&
        between(fish.hunger, 0, 100) && between(fish.health, 0, 100) && between(fish.growth, 0, 100) &&
        (fish.colorVariant === undefined || whole(fish.colorVariant, 0, fishColorTints.length - 1)) &&
        (fish.glow === undefined || typeof fish.glow === 'boolean') &&
        (fish.glowColor === undefined || (fish.glow === true && economy.glowColors.includes(fish.glowColor))) &&
        fish.adult === (fish.growth === 100);
    }
    const foodValid = game.food.every(food => food && between(food.x, 0, WIDTH) && between(food.y, 0, BED) &&
      between(food.speed, 18, 36) && between(food.phase, 0, 2 * Math.PI) &&
      whole(food.born, Math.max(0, game.tick - FOOD_LIFE + 1), game.tick));
    if (!foodValid || !game.fish.every(validFish) ||
        !Object.keys(COOLDOWN).every(key => whole(game.readyAt[key], 0, game.tick + COOLDOWN[key]))) return false;

    if (version === 1) return game.fish.length >= 2 &&
      game.fish.every((fish, i) => fish.id === i + 1 && whole(fish.healthySteps, 0, 1799)) &&
      game.adultCount === game.fish.filter(fish => fish.adult).length;

    if ((version !== 2 && version !== SAVE_VERSION) || !Array.isArray(game.reserve) ||
        !game.reserve.every(fish => validFish(fish) && (version === SAVE_VERSION || fish.adult)) || !Array.isArray(game.catalog) ||
        !game.catalog.every(id => speciesById.has(id)) || new Set(game.catalog).size !== game.catalog.length ||
        !game.exhibits || !whole(game.hall, 0, 2) || !whole(game.legacyTier, 0, 4) ||
        typeof game.feeder !== 'boolean' || typeof game.filter !== 'boolean' ||
        !whole(game.coinUnits, 0, economy.unitsPerCoin - 1) || !whole(game.savedAt, 0, Number.MAX_SAFE_INTEGER) ||
        !whole(game.nextId, 1, Number.MAX_SAFE_INTEGER)) return false;
    if (game.tankCount !== undefined &&
        (!Number.isSafeInteger(game.tankCount) || game.tankCount < 0 ||
         !game.reserve.every(fish => whole(fish.slot, 0, game.tankCount * economy.tankSize - 1)) ||
         new Set(game.reserve.map(fish => fish.slot)).size !== game.reserve.length)) return false;
    const all = [...game.fish, ...game.reserve];
    if (version === SAVE_VERSION) {
      if (!Number.isSafeInteger(game.tankCount) || !Array.isArray(game.breeding) || !whole(game.birthSeed, 0, 0xffffffff)) return false;
      const tanks = economy.tankResidents(game);
      const seen = new Set();
      for (const group of game.breeding) {
        if (!group || !whole(group.tank, 0, game.tankCount) || !speciesById.has(group.species) ||
            !whole(group.seconds, 0, Math.floor(game.tick / STEPS_PER_SECOND))) return false;
        const key = group.tank + '/' + group.species;
        if (seen.has(key) || (economy.matureCounts(tanks.get(group.tank) || [])[group.species] || 0) < 2) return false;
        seen.add(key);
      }
    }
    return new Set(all.map(fish => fish.id)).size === all.length &&
      all.every(fish => fish.id < game.nextId && (!fish.adult || game.catalog.includes(fish.species))) &&
      ['school', 'bottom'].every(key => game.exhibits[key] === null ||
        (Array.isArray(game.exhibits[key]) && game.exhibits[key].length <= capacity &&
         game.exhibits[key].every(fish => fish && whole(fish.id, 1, game.nextId - 1) && speciesById.has(fish.species))));
  }

  function loadGame() {
    upgradingBreeding = false;
    let saved;
    try {
      saved = window.localStorage.getItem(SAVE_KEY);
      lastSnapshot = saved;
    } catch {
      storageAvailable = false;
      return initialGame();
    }
    if (saved === null) return initialGame();

    try {
      const { version, game } = JSON.parse(saved);
      if (validGame(game, version)) {
        if (version === 1) {
          economy.migrate(game, Date.now());
          loadNotice = '原有鱼群、金币和育成记录已迁入展馆。';
        }
        game.capacity ??= economy.initialCapacity;
        if (game.tankCount === undefined) {
          game.tankCount = Math.ceil(game.reserve.length / economy.tankSize);
          game.reserve.forEach((fish, index) => { fish.slot = index; });
        }
        if (version === 2) Object.assign(game, economy.breedingFields());
        for (const fish of [...game.fish, ...game.reserve]) {
          if (fish.glow) fish.glowColor ??= 'jade';
        }
        upgradingBreeding = version < SAVE_VERSION;
        game.fish = game.fish.map((fish) => motion.addMotion(fish, game.tick));
        return game;
      }
    } catch {
      // A malformed snapshot is handled like an unsupported save version.
    }
    loadNotice = '存档损坏或版本不兼容，已加载初始鱼缸。';
    return initialGame();
  }

  let game = loadGame();
  let debugSession = null;

  function showStorageNotice() {
    const availability = storageAvailable ? '' : '无法使用本地存储，当前进度仅保留在本次会话中。';
    const message = [loadNotice, availability].filter(Boolean).join(' ');
    storageNotice.hidden = !message;
    setText(storageNotice, message);
  }

  function saveGame() {
    if (debugSession) return;

    const pack = ({ id, species, x, y, angle, hunger, health, growth, adult, colorVariant, glow, glowColor }) =>
      ({ id, species, x, y, angle, hunger, health, growth, adult, colorVariant, glow, glowColor });
    const snapshot = { version: SAVE_VERSION, game: { ...game, fish: game.fish.map(pack), reserve: game.reserve.map(fish => ({ ...pack(fish), slot: fish.slot })) } };
    try {
      const serialized = JSON.stringify(snapshot);
      window.localStorage.setItem(SAVE_KEY, serialized);
      lastSnapshot = serialized;
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
    showStorageNotice();
  }

  function setText(element, value) {
    const text = String(value);
    if (element.textContent !== text) element.textContent = text;
  }

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function shape(context, color, path) {
    context.beginPath();
    path(context);
    context.closePath();
    context.fillStyle = color;
    context.fill();
  }

  function ellipse(context, x, y, rx, ry, color, rotation = 0) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, rotation, 0, 2 * Math.PI);
    context.fill();
  }

  const fishTileSize = 192;
  const fishFrameSize = 80;
  const fishTileCenter = fishFrameSize / 2;
  const fishTileScale = fishTileSize / fishFrameSize;
  const fishLayers = { body: 0, tail: 1, fins: 2, pectoral: 3 };
  const fishHeadStart = 13;
  const fishBodyEdges = [-32, -23, -14, -5, 4, fishHeadStart];
  let fishTexture = null;
  // Local bounds include the longest tail at full flex; both aquariums draw sequentially.
  const poseBounds = { left: -76, top: -48, width: 120, height: 96 };
  const poseScales = [1, 1.5, 2, fishTileScale];
  const adultPoseScales = [...poseScales, 3, 4, fishTileScale * 2];
  const poseLayers = new Map();
  function poseLayerFor(pixelScale, highDetail) {
    const levels = highDetail ? adultPoseScales : poseScales;
    const scale = levels.find(level => level >= pixelScale) ?? levels[levels.length - 1];
    if (poseLayers.has(scale)) return poseLayers.get(scale);
    const art = makeLightingLayer(Math.ceil(poseBounds.width * scale), Math.ceil(poseBounds.height * scale));
    art.scale(art.canvas.width / poseBounds.width, art.canvas.height / poseBounds.height);
    art.translate(-poseBounds.left, -poseBounds.top);
    poseLayers.set(scale, art);
    return art;
  }
  const flankLight = makeLightingLayer(96, 64);
  const sheen = flankLight.createRadialGradient(48, 32, 0, 48, 32, 32);
  sheen.addColorStop(0, '#efffe48c');
  sheen.addColorStop(.42, '#dcf8e25e');
  sheen.addColorStop(.8, '#ccefe51a');
  sheen.addColorStop(1, '#ccefe500');
  flankLight.fillStyle = sheen;
  flankLight.fillRect(0, 0, 96, 64);
  const maxCachedColorTextures = 56;
  const fishColorTextures = new Map();
  let cachedTextureUnits = 0;
  const waitingFishIcons = [];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function glowPalette(name, back, flank, fin, light, core) {
    const art = makeLightingLayer(64, 64);
    const falloff = art.createRadialGradient(32, 32, 0, 32, 32, 32);
    falloff.addColorStop(0, core);
    falloff.addColorStop(.17, light + 'cf');
    falloff.addColorStop(.46, flank + '67');
    falloff.addColorStop(1, flank + '00');
    art.fillStyle = falloff;
    art.fillRect(0, 0, 64, 64);
    return { name, back, flank, fin, light, core, bloom: art.canvas };
  }

  const glowPalettes = {
    jade:   glowPalette('翡翠', '#227077', '#35c99a', '#6bb9a5', '#98ffe0', '#ecfff1'),
    amber:  glowPalette('琥珀', '#ad472e', '#f1a934', '#da6840', '#ffcf70', '#fff4c2'),
    rose:   glowPalette('蔷薇', '#934669', '#ed6e99', '#e49c76', '#ffadc1', '#fff0e5'),
    violet: glowPalette('紫晶', '#57488f', '#af78ec', '#7778cf', '#d6abff', '#f8eaff'),
    azure:  glowPalette('钴蓝', '#344c9a', '#548fe9', '#4cbccc', '#94dcff', '#e3fbff'),
    pearl:  glowPalette('月白', '#7583aa', '#b4c7cb', '#d0a1b9', '#ffe4cd', '#fffaf3'),
  };
  const fishImage = new Image();
  const pelletImage = new Image();
  pelletImage.src = 'assets/fish-food.svg';
  fishImage.addEventListener('load', () => {
    const layer = document.createElement('canvas');
    layer.width = fishImage.naturalWidth;
    layer.height = fishImage.naturalHeight;
    const art = layer.getContext('2d');
    art.drawImage(fishImage, 0, 0);
    shadeFishAtlas(art);
    fishTexture = layer;
    for (const { icon, species, variant, colorVariant } of waitingFishIcons) drawFishIcon(icon, species, variant, colorVariant);
    waitingFishIcons.length = 0;
  }, { once: true });
  fishImage.addEventListener('error', () => { waitingFishIcons.length = 0; }, { once: true });
  fishImage.src = 'fish-sprites.svg';

  let adultAtlasRequested = false;
  let adultAtlas = null;
  function requestAdultAtlas() {
    if (adultAtlasRequested) return;
    adultAtlasRequested = true;
    const image = new Image();
    image.onload = () => {
      // The SVG view isolates the two columns and six rows for sprites 58–69.
      const tile = fishTileSize * 2;
      const art = makeLightingLayer(8 * tile, 6 * tile);
      art.drawImage(image, 0, 0, art.canvas.width, art.canvas.height);
      shadeFishAtlas(art, tile);
      adultAtlas = art.canvas;
    };
    image.onerror = () => { adultAtlasFailed = true; };
    image.src = 'fish-sprites.svg#large-adults';
  }

  let adultAtlasFailed = false;

  // Paint into the opaque atlas layers once so each luminous mark bends with its fin or body strip.
  function addLuminousMarkings(art, palette) {
    art.save();
    art.translate(fishTileSize / 2, fishTileSize / 2);
    art.scale(fishTileScale, fishTileScale);
    art.lineCap = 'round';
    art.beginPath();
    art.moveTo(-17, 1);
    art.bezierCurveTo(-11, .4, -5, -2.6, 2, -2.4);
    art.moveTo(5, -2.2);
    art.quadraticCurveTo(8, -2.1, 11, -1.1);
    for (const [width, color] of [[5, palette.flank + '36'], [2.6, palette.light + '9c'], [.85, palette.core + 'db']]) {
      art.lineWidth = width;
      art.strokeStyle = color;
      art.stroke();
    }
    for (const [x, y, r] of [[-13, 2, 1], [-8, .7, 1.25], [-2, .15, 1.5], [4, .6, 1.8], [9, 1.4, 1.1]]) {
      art.drawImage(palette.bloom, x - 2.6 * r, y - 2.6 * r, 5.2 * r, 5.2 * r);
      ellipse(art, x, y, r * .65, r * .44, palette.core);
    }
    art.translate(fishFrameSize, 0);
    // The tail tile has its own origin at the joint. Preserve the gaps of forked tails.
    for (const tip of [-7, 5]) {
      art.beginPath();
      art.moveTo(-3, tip * .15);
      art.quadraticCurveTo(-10, tip * .38, -18, tip);
      art.strokeStyle = palette.light + '60';
      art.lineWidth = 3;
      art.stroke();
      art.strokeStyle = palette.core + 'cc';
      art.lineWidth = .9;
      art.stroke();
    }
    art.restore();
  }

  function fishArtwork(sprite, colorVariant = 0, palette, highDetail = false) {
    // Each bank holds two species per row, with four independently animated tiles per species.
    const tile = highDetail ? fishTileSize * 2 : fishTileSize;
    const texture = highDetail ? adultAtlas : fishTexture;
    const column = highDetail ? sprite % 2 : 2 * Math.floor(sprite / 40) + sprite % 2;
    const row = highDetail ? Math.floor((sprite - 58) / 2) : Math.floor(sprite % 40 / 2);
    const atlasX = column * 4 * tile;
    const atlasY = row * tile;
    if (!colorVariant && !palette) return { texture, x: atlasX, y: atlasY, tile };

    const key = [sprite, colorVariant, palette?.name || '', tile].join('/');
    let artwork = fishColorTextures.get(key);
    if (artwork) {
      fishColorTextures.delete(key);
    } else {
      const width = 4 * tile;
      const art = makeLightingLayer(width, tile);
      art.drawImage(texture, atlasX, atlasY, width, tile, 0, 0, width, tile);
      art.globalCompositeOperation = 'source-atop';
      if (colorVariant) {
        art.fillStyle = fishColorTints[colorVariant];
        art.fillRect(0, 0, width, tile);
      }
      if (palette) {
        // Color blend keeps the original scales, eye and stripe luminance. Restore the atlas alpha afterwards.
        const pigment = art.createLinearGradient(0, tile * .36, 0, tile * .65);
        pigment.addColorStop(0, palette.back);
        pigment.addColorStop(.52, palette.flank);
        pigment.addColorStop(1, palette.fin);
        art.globalCompositeOperation = 'color';
        art.fillStyle = pigment;
        art.fillRect(0, 0, tile, tile);
        art.fillStyle = palette.fin;
        art.fillRect(tile, 0, width - tile, tile);
        art.globalCompositeOperation = 'destination-in';
        art.drawImage(texture, atlasX, atlasY, width, tile, 0, 0, width, tile);
        art.globalCompositeOperation = 'source-atop';
        art.scale(tile / fishTileSize, tile / fishTileSize);
        addLuminousMarkings(art, palette);
      }
      artwork = { texture: art.canvas, x: 0, y: 0, tile };
      // Charge double-resolution variants for their fourfold pixel area.
      cachedTextureUnits += (tile / fishTileSize) ** 2;
      while (cachedTextureUnits > maxCachedColorTextures) {
        const oldest = fishColorTextures.keys().next().value;
        cachedTextureUnits -= (fishColorTextures.get(oldest).tile / fishTileSize) ** 2;
        fishColorTextures.delete(oldest);
      }
    }
    fishColorTextures.set(key, artwork);
    return artwork;
  }

  function drawFishTile(context, artwork, layer, left = -fishTileCenter, top = -fishTileCenter,
    right = fishTileCenter, bottom = fishTileCenter) {
    const width = right - left;
    const height = bottom - top;
    const scale = artwork.tile / fishFrameSize;
    const sourceX = layer * artwork.tile + (left + fishTileCenter) * scale;
    const sourceY = (top + fishTileCenter) * scale;
    const sourceWidth = width * scale;
    const sourceHeight = height * scale;
    context.drawImage(artwork.texture, artwork.x + sourceX, artwork.y + sourceY, sourceWidth, sourceHeight, left, top, width, height);
  }

  function fishSpinePoint(x, { phase, strength, tailRoot }) {
    const progress = clamp((fishHeadStart - x) / (fishHeadStart - tailRoot), 0, 1);
    const wave = phase - 2.05 * progress;
    const flex = strength * progress ** 1.85;
    return { x: x + 0.24 * flex * Math.cos(wave + 0.42), y: flex * Math.sin(wave) };
  }

  function drawFishBody(context, artwork, pose) {
    const overlap = 0.31;
    let left = fishBodyEdges[0];
    let start = fishSpinePoint(left, pose);
    // Adjacent strips share their endpoints so the flank markings follow the same traveling bend.
    for (let index = 1; index < fishBodyEdges.length; index++) {
      const right = fishBodyEdges[index];
      const end = fishSpinePoint(right, pose);
      const stretch = (end.x - start.x) / (right - left);
      const shear = (end.y - start.y) / (right - left);
      context.save();
      context.transform(stretch, shear, 0, 1, start.x - left * stretch, start.y - left * shear);
      drawFishTile(context, artwork, fishLayers.body, left - overlap, -25, right + overlap, 26);
      context.restore();
      left = right;
      start = end;
    }
    drawFishTile(context, artwork, fishLayers.body, fishHeadStart - overlap, -25, 34, 26);
  }

  function drawBodyFin(context, artwork, pose, dorsal) {
    const hingeX = dorsal ? -7 : -5;
    const hingeY = dorsal ? -5 : 5;
    const hinge = fishSpinePoint(hingeX, pose);
    const pulse = pose.phase * (dorsal ? 0.88 : 0.97) - (dorsal ? 0.62 : 1.81);
    const opening = Math.sin(pulse);
    context.save();
    context.translate(hinge.x, hinge.y + hingeY);
    context.rotate(Math.sin(pulse - 0.46) * (dorsal ? 0.075 : 0.069));
    context.scale(1 + 0.038 * opening, 1 + 0.14 * opening);
    context.translate(-hingeX, -hingeY);
    drawFishTile(context, artwork, fishLayers.fins, -32,
      dorsal ? -fishTileCenter : 0, 25, dorsal ? 0 : fishTileCenter);
    context.restore();
  }

  function drawPectoral(context, artwork, pose) {
    const hinge = pose ? fishSpinePoint(7, pose) : { x: 7, y: 0 };
    context.save();
    context.translate(hinge.x, hinge.y + 1.35);
    if (pose) {
      const paddle = pose.phase * 1.61 + 0.77;
      context.rotate(0.38 * Math.sin(paddle) - 0.08);
      context.scale(0.88 + 0.15 * Math.cos(paddle), 0.8 + 0.23 * Math.cos(paddle - 0.44));
    }
    drawFishTile(context, artwork, fishLayers.pectoral, -20, -4, 4, 14);
    context.restore();
  }

  function paintFish(context, species, variant, colorVariant, phase = null, effort = 1, reflection = null, palette, emission = .8, pixelScale = 1, largeAdult = false) {
    if (largeAdult) requestAdultAtlas();
    if (!fishTexture || (largeAdult && !adultAtlas && !adultAtlasFailed)) return;
    const beat = phase === null ? 0 : Math.sin(phase - 2.45);
    if (palette) {
      context.save();
      context.globalCompositeOperation = 'screen';
      context.globalAlpha *= emission;
      context.drawImage(palette.bloom, -32, -16, 66, 32);
      context.drawImage(palette.bloom, species.tailRoot - 23, -13 + 2 * beat, 34, 26);
      context.restore();
    }
    const sprite = species.id === 'guppy' && variant % 2 === 1 ? 1 : species.sprite;
    const highDetail = largeAdult && adultAtlas !== null;
    const artwork = fishArtwork(sprite, colorVariant, palette, highDetail);
    const pose = phase === null ? null : { phase, strength: species.flex * effort, tailRoot: species.tailRoot };
    if (pose && reflection) {
      const { left, top, width, height } = poseBounds;
      const poseArt = poseLayerFor(highDetail ? Math.max(fishTileScale, pixelScale) : pixelScale, highDetail);
      poseArt.clearRect(left, top, width, height);
      drawFishPose(poseArt, artwork, species, pose, beat);
      // Source-atop preserves the assembled pose's alpha, including translucent fins.
      poseArt.save();
      poseArt.globalCompositeOperation = 'source-atop';
      poseArt.globalAlpha = clamp(reflection.strength, 0, 1);
      poseArt.drawImage(flankLight.canvas, reflection.center - 48, -21, 96, 32);
      poseArt.restore();
      context.drawImage(poseArt.canvas, left, top, width, height);
      return;
    }
    drawFishPose(context, artwork, species, pose, beat);
  }

  function drawFishPose(context, artwork, species, pose, beat) {
    context.save();
    if (pose) {
      const hinge = fishSpinePoint(species.tailRoot, pose);
      const front = fishSpinePoint(species.tailRoot + 2, pose);
      context.translate(hinge.x, hinge.y);
      context.rotate(Math.atan2(front.y - hinge.y, front.x - hinge.x) + beat * species.tailSwing);
    } else {
      context.translate(species.tailRoot, 0);
    }
    context.scale(1 - beat ** 2 * 0.16, 1 + beat ** 2 * 0.055);
    drawFishTile(context, artwork, fishLayers.tail);
    context.restore();
    if (pose) {
      drawBodyFin(context, artwork, pose, true);
      drawBodyFin(context, artwork, pose, false);
      drawFishBody(context, artwork, pose);
    } else {
      drawFishTile(context, artwork, fishLayers.fins);
      drawFishTile(context, artwork, fishLayers.body);
    }
    drawPectoral(context, artwork, pose);
  }

  function drawFishIcon(icon, species, variant, colorVariant) {
    const art = icon.getContext('2d');
    art.resetTransform();
    art.clearRect(0, 0, icon.width, icon.height);
    art.translate(65, 43);
    art.scale(1.13, 1.05);
    paintFish(art, species, variant, colorVariant, null, 1, null, glowPalettes[icon.dataset.glowColor]);
  }

  function fishIcon(species, variant, colorVariant = 0, glowColor) {
    const icon = element('canvas', 'fish-icon');
    if (glowColor) {
      icon.classList.add('glowing');
      icon.dataset.glowColor = glowColor;
    }
    icon.width = 120;
    icon.height = 84;
    icon.setAttribute('aria-hidden', 'true');
    drawFishIcon(icon, species, variant, colorVariant);
    if (!fishImage.complete) waitingFishIcons.push({ icon, species, variant, colorVariant });
    return icon;
  }

  const fishRows = new Map();
  const shopRows = new Map();
  const fishTooltip = document.getElementById('fish-tooltip');
  const [fishTooltipTitle, fishTooltipHabits, fishTooltipTraits] = fishTooltip.children;
  let tooltipSpecies = null;
  let tooltipPoint = null;
  let tankPointer = null;
  const buyTank = document.getElementById('buy-tank');
  const upgradeCapacity = document.getElementById('upgrade-capacity');
  const capacityUpgradeDetail = document.getElementById('capacity-upgrade-detail');
  const reserveList = document.getElementById('reserve-list');
  const mainBreeding = document.getElementById('main-breeding');
  const autoNursery = document.getElementById('auto-nursery');
  const nurseryGlowOnly = document.getElementById('nursery-glow-only');
  for (const [input, key] of [[autoNursery, 'autoNursery'], [nurseryGlowOnly, 'nurseryGlowOnly']]) {
    input.addEventListener('change', () => {
      game[key] = input.checked;
      commitAction('已更新满缸繁育设置。');
    });
  }
  const reserveFeedback = document.getElementById('reserve-feedback');
  const transferDialog = document.getElementById('transfer-dialog');
  const transferTank = document.getElementById('transfer-tank');
  let transferId = null;
  const saleControls = document.getElementById('sale-controls');
  const saleToggle = document.getElementById('sale-toggle');
  const saleOrder = document.getElementById('sale-order');
  const salePreview = document.getElementById('sale-preview');
  const saleReceipt = document.getElementById('sale-receipt');
  const selectSalePool = document.getElementById('select-sale-pool');
  const sellSelected = document.getElementById('sell-selected');
  const saleSelection = new Set();
  let salePool = 'fish';
  const shopPriceOf = id => speciesById.get(id).price;
  const ui = Object.fromEntries(['income-rate', 'operations-rate', 'operations-coins', 'catalog-progress', 'offline-limit', 'care-bonus', 'care-reasons', 'reserve-count',
    'catalog-count', 'catalog-list', 'exhibit-count', 'theme-list', 'investments', 'return-report', 'return-results',
    'return-next'].map(id => [id, document.getElementById(id)]));
  const investmentRows = new Map();
  const themeRows = {};
  const catalogItems = new Map();
  const catalogGroups = new Map();
  const filters = {};
  for (const area of ['fish', 'reserve', 'shop', 'catalog']) {
    const bar = document.getElementById(area + '-filter');
    const select = element('select');
    const label = element('label', '', '习性 ');
    const large = element('input');
    large.type = 'checkbox';
    const largeLabel = element('label');
    largeLabel.append(large, '仅大型鱼');
    for (const [value, text] of Object.entries({ all: '全部习性', ...habitNames })) select.add(new Option(text, value));
    const status = element('span', 'filter-count');
    status.setAttribute('role', 'status');
    label.append(select);
    bar.append(label, largeLabel, status);
    const ownedList = area === 'fish' || area === 'reserve';
    const search = ownedList ? element('input') : null;
    const stage = ownedList ? element('select') : null;
    const glow = ownedList ? element('select') : null;
    let reset;
    if (ownedList) {
      bar.classList.add('roster-filter');
      search.type = 'search';
      search.placeholder = '搜索鱼种或 #编号';
      search.setAttribute('aria-label', '搜索鱼种或编号');
      const options = element('details', 'roster-options');
      const fields = element('div', 'roster-fields');
      const stageLabel = element('label', '', '阶段 ');
      const glowLabel = element('label', '', '外观 ');
      for (const [value, name] of [['all', '全部阶段'], ['adult', '成鱼'], ['young', '幼鱼']]) stage.add(new Option(name, value));
      for (const [value, name] of [['all', '全部外观'], ['glow', '发光'], ['plain', '普通']]) glow.add(new Option(name, value));
      stageLabel.append(stage);
      glowLabel.append(glow);
      fields.append(label, stageLabel, glowLabel, largeLabel);
      options.append(element('summary', '', '筛选条件'), fields);
      reset = element('button', 'debug-toggle', '清除筛选');
      reset.type = 'button';
      bar.replaceChildren(search, status, options, reset);
      search.addEventListener('input', () => renderPanel());
      reset.addEventListener('click', () => {
        search.value = '';
        select.value = stage.value = glow.value = 'all';
        large.checked = false;
        renderPanel();
        search.focus();
      });
    }
    filters[area] = {
      matches(species, fish) {
        if ((select.value !== 'all' && select.value !== species.group) || (large.checked && !species.large)) return false;
        if (!ownedList) return true;
        const query = search.value.trim();
        return (!query || species.name.includes(query) || String(fish.id) === query.replace(/^#/, '')) &&
          (stage.value === 'all' || (stage.value === 'adult') === Boolean(fish.adult)) &&
          (glow.value === 'all' || (glow.value === 'glow') === Boolean(fish.glow));
      },
      filtered: () => select.value !== 'all' || large.checked || Boolean(ownedList && (search.value.trim() || stage.value !== 'all' || glow.value !== 'all')),
      count(n) {
        setText(status, n ? n + (ownedList ? ' 条' : ' 种') : '暂无符合条件的鱼');
        if (reset) reset.hidden = !this.filtered();
      },
    };
    bar.addEventListener('change', () => renderPanel());
  }
  const aquariumView = document.getElementById('aquarium');
  const marineView = document.getElementById('marine');
  const marine = MarineAquarium(marineView, { fishIcon, createFishTraits, drawSwimmingFish, drawPellets });
  const schoolTag = document.getElementById('school-tag');

  function speciesTraits(species) {
    const notes = [species.traits];
    if (economy.schoolSpecies.includes(species.id)) notes.push('同缸有至少 3 条同种成鱼时，该组展览收入 ×1.4。');
    if (economy.bottomSpecies.includes(species.id)) notes.push('成鱼在展时，清洁度的自然消耗减半。');
    return notes.join('');
  }

  function clearFishHover() {
    tankPointer = null;
    tooltipPoint = null;
    fishTooltip.hidden = true;
  }

  function showFishTooltip(species, point) {
    if (!species) {
      if (!fishTooltip.hidden) fishTooltip.hidden = true;
      return;
    }
    if (!fishTooltip.hidden && tooltipSpecies === species && tooltipPoint === point) return;
    if (tooltipSpecies !== species) {
      setText(fishTooltipTitle, species.name);
      setText(fishTooltipHabits, `习性 · ${species.habits}`);
      setText(fishTooltipTraits, `特点 · ${speciesTraits(species)}`);
      tooltipSpecies = species;
    }
    tooltipPoint = point;
    fishTooltip.hidden = false;
    const gap = 12;
    const { offsetWidth: width, offsetHeight: height } = fishTooltip;
    const x = point.clientX + gap + width <= window.innerWidth - gap
      ? point.clientX + gap : point.clientX - gap - width;
    const y = point.clientY + gap + height <= window.innerHeight - gap
      ? point.clientY + gap : point.clientY - gap - height;
    fishTooltip.style.left = `${clamp(x, gap, Math.max(gap, window.innerWidth - width - gap))}px`;
    fishTooltip.style.top = `${clamp(y, gap, Math.max(gap, window.innerHeight - height - gap))}px`;
  }

  function speciesSummary(ids) {
    const counts = new Map();
    for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
    return [...counts].map(([id, count]) => speciesById.get(id).name + (count > 1 ? ' ×' + count : '')).join('、');
  }

  function signed(value) {
    return (value < 0 ? '−' : '+') + formatStat(Math.abs(value));
  }

  function commitAction(message) {
    setText(feedback, message);
    renderPanel();
    saveGame();
  }

  const tankName = tank => tank ? '小鱼缸 ' + tank : '主缸';

  function resetNotice(resets) {
    if (!resets.length) return '';
    return resets.map(g => tankName(g.tank) + '的' + speciesById.get(g.species).name).join('、') + '繁育进度已清零。';
  }

  function transferOptions(fish, tanks) {
    const choices = [];
    for (let tank = 1; tank <= game.tankCount; tank++) {
      const residents = tanks.get(tank) || [];
      const free = economy.tankSize - residents.length;
      if (!free) continue;
      const adults = residents.filter(f => f.adult && f.species === fish.species).length;
      choices.push({ tank, label: `${tankName(tank)} · 已有 ${adults} 条成年${speciesById.get(fish.species).name} · 剩余 ${free} 位` });
    }
    return choices;
  }

  function renderTransferChoices(choices) {
    const selected = transferTank.value;
    for (const [i, choice] of choices.entries()) {
      const option = transferTank.options[i] || transferTank.appendChild(element('option'));
      option.value = String(choice.tank);
      setText(option, choice.label);
    }
    transferTank.length = choices.length;
    if (transferDialog.open || choices.some(choice => String(choice.tank) === selected)) transferTank.value = selected;
    transferDialog.querySelector('[type="submit"]').disabled = !choices.length;
  }

  function transferFish(id, destination) {
    if (document.hidden || pageSuspended) return;
    const toReserve = game.fish.some(item => item.id === id);
    if (toReserve && destination === undefined) {
      const fish = game.fish.find(item => item.id === id);
      const choices = transferOptions(fish, economy.tankResidents(game));
      if (!choices.length) return;
      if (choices.length > 1) {
        transferId = id;
        setText(document.getElementById('transfer-title'), '为' + speciesById.get(fish.species).name + '选择小缸');
        renderTransferChoices(choices);
        transferDialog.showModal();
        return;
      }
      destination = choices[0].tank;
    }
    const resets = [];
    if (!economy.moveExhibitFish(game, id, toReserve, destination, resets)) return;
    if (!toReserve) {
      const index = game.fish.length - 1;
      game.fish[index] = motion.addMotion(game.fish[index], game.tick);
    }
    const message = (toReserve ? '已转入' + tankName(destination) + '。' : '已调回主缸，开始计收展览收入。') + resetNotice(resets);
    setText(reserveFeedback, message);
    commitAction(message);
  }

  document.getElementById('transfer-cancel').addEventListener('click', () => transferDialog.close());
  document.getElementById('transfer-form').addEventListener('submit', event => {
    event.preventDefault();
    if (transferTank.value && game.fish.some(f => f.id === transferId)) transferFish(transferId, Number(transferTank.value));
    if (transferDialog.open) transferDialog.close();
  });

  function setSaleMode(open) {
    saleSelection.clear();
    saleOrder.hidden = !open;
    saleToggle.setAttribute('aria-expanded', String(open));
    setText(saleToggle, open ? '取消出售' : '出售鱼群');
    setText(saleReceipt, '');
  }

  function renderSaleControls(currentRate = economy.rate(game)) {
    const pool = visibleSalePool();
    const inReserve = salePool === 'reserve';
    saleToggle.disabled = saleOrder.hidden && !pool.length && (inReserve || !game.reserve.length);
    if (saleOrder.hidden) return;

    const offer = economy.quoteSale(game, saleSelection, shopPriceOf);
    sellSelected.disabled = Boolean(offer.blocked);
    selectSalePool.disabled = !pool.length;
    const selectedHere = pool.filter(fish => saleSelection.has(fish.id)).length;
    const allSelected = pool.length && selectedHere === pool.length;
    setText(selectSalePool, (allSelected ? '取消全选' : '全选') + (filters[salePool].filtered() ? '筛选结果' : inReserve ? '候展鱼' : '在展鱼'));
    const selectedElsewhere = offer.count - selectedHere;
    const extra = selectedElsewhere ? ` · 含 ${selectedElsewhere} 条${inReserve ? '在展鱼' : '候展鱼'}` : '';
    const summary = `已选 ${offer.count} 条 · 售价 ${offer.value} 金币${extra} · 出售后收入 ${formatStat(offer.rateAfter)} / 分钟（${signed(offer.rateAfter - currentRate)}）`;
    setText(salePreview, offer.count ? [summary, offer.blocked].filter(Boolean).join('。') : offer.blocked);
  }

  saleToggle.addEventListener('click', () => {
    setSaleMode(saleOrder.hidden);
    renderPanel();
  });
  selectSalePool.addEventListener('click', () => {
    const pool = visibleSalePool();
    const clear = pool.every(fish => saleSelection.has(fish.id));
    for (const fish of pool) {
      if (clear) saleSelection.delete(fish.id);
      else saleSelection.add(fish.id);
    }
    renderPanel();
  });
  sellSelected.addEventListener('click', () => {
    if (document.hidden || pageSuspended || saleOrder.hidden) return;
    const resets = [];
    const offer = economy.sellFish(game, saleSelection, shopPriceOf, resets);
    if (!offer) {
      renderPanel();
      return;
    }
    setSaleMode(false);
    const message = `已出售 ${offer.count} 条鱼，获得 ${offer.value} 金币。` + resetNotice(resets);
    setText(saleReceipt, message);
    commitAction(message);
    const focusTarget = saleToggle.disabled ? document.getElementById(salePool === 'reserve' ? 'reserve-shop' : 'fish-tab') : saleToggle;
    focusTarget.focus();
  });

  function createFishTraits(row, species) {
    const details = element('details', 'fish-traits');
    details.append(element('summary', '', '习性与特点'), element('p', '', `习性 · ${species.habits}`),
      element('p', '', `特点 · ${speciesTraits(species)}`));
    row.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' && !event.buttons) showFishTooltip(details.open ? null : species, event);
    });
    row.addEventListener('pointerleave', clearFishHover);
    return details;
  }

  function visibleSalePool() {
    return game[salePool].filter(fish => filters[salePool].matches(speciesById.get(fish.species), fish));
  }

  function classification(species) {
    return element('small', 'species-class', (species.large ? '大型 · ' : '') + habitNames[species.group]);
  }

  function appendFish(fish) {
    const species = speciesById.get(fish.species);
    const colorVariant = fish.colorVariant ?? 0;
    const row = element('li', 'fish-card');
    const heading = element('div', 'fish-card-header');
    const stage = element('span', 'fish-life');
    const icon = fishIcon(species, fish.id, colorVariant, fish.glowColor);
    heading.append(icon, element('h3', '', species.name));
    if (fish.glow) {
      const palette = glowPalettes[fish.glowColor];
      row.style.setProperty('--fish-glow', palette.light);
      heading.append(element('span', 'fish-glow-badge', '发光 · ' + palette.name));
    }
    heading.append(stage);

    const metrics = element('div', 'fish-stats');
    const meters = {};
    for (const [key, label] of [['growth', '成长'], ['hunger', '饥饿'], ['health', '健康']]) {
      const metric = element('div', 'fish-stat');
      const text = element('div', 'fish-stat-label');
      const value = element('span', 'fish-stat-value');
      const track = element('div', 'meter-track');
      const fill = element('div', 'meter-fill');
      track.setAttribute('aria-hidden', 'true');
      text.append(element('span', '', label), value);
      track.appendChild(fill);
      metric.append(text, track);
      metrics.appendChild(metric);
      meters[key] = { value, fill };
    }
    const action = element('button', 'buy-button transfer');
    action.type = 'button';
    action.addEventListener('click', () => transferFish(fish.id));
    const choice = element('label', 'sale-choice');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    const priceLabel = element('span');
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) saleSelection.add(fish.id);
      else saleSelection.delete(fish.id);
      renderSaleControls();
    });
    choice.append(checkbox, priceLabel);
    row.append(heading, classification(species), metrics, createFishTraits(row, species), action, choice);
    fishRows.set(fish.id, { row, stage, meters, metrics, action, choice, checkbox, priceLabel, species: fish.species, colorVariant, glowColor: fish.glowColor });
  }

  function appendShopItem(species) {
    const row = element('li', 'shop-card');
    const name = element('div');
    const detail = element('p', 'shop-detail');
    detail.id = `shop-${species.id}-detail`;
    name.append(element('h3', '', species.name), classification(species), detail);

    const button = element('button', 'buy-button');
    button.type = 'button';
    button.setAttribute('aria-label', `购买${species.name}，${species.price} 金币`);
    button.setAttribute('aria-describedby', detail.id);
    const price = element('span', 'price');
    const coin = element('span', 'coin');
    coin.setAttribute('aria-hidden', 'true');
    price.append(coin, element('span', '', species.price));
    button.append(element('span', '', '购买'), price);
    button.addEventListener('click', () => buyFish(species));
    row.append(fishIcon(species, 2), name, button, createFishTraits(row, species));
    shopList.appendChild(row);
    shopRows.set(species.id, { row, detail, button });
  }

  function shopRestriction(species) {
    if (game.fish.length >= game.capacity) {
      return game.capacity < economy.maxCapacity ? '鱼缸已满，可扩容' : '鱼缸已满';
    }
    if (game.coins < species.price) return `还差 ${species.price - game.coins} 金币`;
    return '';
  }

  function careRestriction(action) {
    const remaining = Math.ceil((game.readyAt[action] - game.tick) / STEPS_PER_SECOND);
    if (remaining > 0) return `冷却 ${remaining} 秒`;
    if (action === 'feed' && game.food.length > FOOD_LIMIT - FOOD_PER_FEED) return '鱼食已满';
    return '';
  }

  function renderBreeding(list, tank, residents) {
    const adults = economy.matureCounts(residents);
    const totals = new Map();
    for (const fish of residents) totals.set(fish.species, (totals.get(fish.species) || 0) + 1);
    let i = 0;
    for (const [species, total] of totals) {
      const name = speciesById.get(species).name;
      const count = adults[species] || 0;
      let status;
      if (count < 2) {
        if (total < 2) status = count ? '还需 1 条同种成鱼' : '还需同种伙伴并长成';
        else status = count ? '等待第 2 条' + name + '成年' : '等待 2 条幼鱼成年';
      } else {
        const elapsed = game.breeding.find(group => group.tank === tank && group.species === species)?.seconds || 0;
        const remaining = Math.max(0, economy.breedingSeconds - elapsed);
        const nurseryAvailable = tank === 0 && game.autoNursery === true && game.reserve.length < game.tankCount * economy.tankSize;
        const full = residents.length >= (tank ? economy.tankSize : game.capacity) && !nurseryAvailable;
        if (remaining) {
          const percent = Math.floor(elapsed * 100 / economy.breedingSeconds);
          const duration = `${Math.floor(remaining / 60)} 分 ${remaining % 60} 秒`;
          status = full ? `${percent}% · ${duration}后待产，需腾出空位` : `${percent}% · 预计 ${duration}后出生`;
        } else {
          status = full ? '100% · 已满缸，腾出 1 个位置即可出生' : '100% · 即将出生';
        }
      }
      const row = list.children[i++] || list.appendChild(element('li'));
      setText(row, `${name} · ${count} 条成鱼 · ${status}`);
    }
    while (list.children.length > i) list.lastElementChild.remove();
  }

  function renderPanel() {
    autoNursery.checked = game.autoNursery === true;
    nurseryGlowOnly.checked = game.nurseryGlowOnly === true;
    nurseryGlowOnly.disabled = !autoNursery.checked;
    setText(stats.coins, game.coins.toFixed(1));
    setText(stats.water, game.water.toFixed(1));
    setText(stats.clean, game.clean.toFixed(1));
    setText(stats.capacity, `${game.fish.length} / ${game.capacity}`);
    const { price, blocked, nextCapacity } = economy.investment(game, 'capacity');
    upgradeCapacity.disabled = Boolean(blocked) || game.coins < price;
    setText(upgradeCapacity, blocked || `扩容 · ${price} 金币`);
    let upgradeDetail = `容量上限 ${economy.maxCapacity} 条`;
    if (nextCapacity) {
      upgradeDetail = `${game.capacity} → ${nextCapacity} 条 · 最高 ${economy.maxCapacity} 条`;
      if (game.coins < price) upgradeDetail += ` · 还差 ${price - game.coins} 金币`;
    }
    setText(capacityUpgradeDetail, upgradeDetail);
    for (const [action, control] of Object.entries(controls)) {
      const restriction = careRestriction(action);
      control.button.disabled = Boolean(restriction);
      setText(control.detail, restriction || control.hint);
    }
    const counts = economy.matureCounts(game.fish);
    const currentRate = economy.rate(game, game.fish, counts);
    setText(ui['income-rate'], currentRate.toFixed(1));
    setText(ui['operations-rate'], currentRate.toFixed(1));
    setText(ui['operations-coins'], game.coins.toFixed(1));
    setText(ui['reserve-count'], game.reserve.length);
    buyTank.disabled = game.coins < economy.tankPrice + (!game.fish.length && !game.reserve.length ? economy.starterPrice : 0);
    setText(buyTank, `购买 · ${economy.tankPrice} 金币`);
    while (reserveList.children.length > game.tankCount) reserveList.lastElementChild.remove();
    while (reserveList.children.length < game.tankCount) {
      const tank = element('section', 'holding-tank');
      const breeding = element('ul', 'breeding-list');
      breeding.setAttribute('aria-label', '本缸繁育');
      tank.append(element('h3'), breeding, element('ul', 'fish-list'));
      reserveList.append(tank);
    }
    const tanks = economy.tankResidents(game);
    renderBreeding(mainBreeding, 0, game.fish);
    Array.from(reserveList.children).forEach((tank, i) => {
      const residents = tanks.get(i + 1) || [];
      setText(tank.firstElementChild, `小鱼缸 ${i + 1} · ${residents.length} / ${economy.tankSize}`);
      renderBreeding(tank.querySelector('.breeding-list'), i + 1, residents);
    });
    if (transferDialog.open) {
      const fish = game.fish.find(f => f.id === transferId);
      if (fish) renderTransferChoices(transferOptions(fish, tanks));
      else transferDialog.close();
    }
    const activeIds = new Set(game.fish.map(fish => fish.id));
    const owned = new Map([...game.fish, ...game.reserve].map(fish => [fish.id, fish]));
    for (const id of saleSelection) {
      const fish = owned.get(id);
      if (!fish || !filters[activeIds.has(id) ? 'fish' : 'reserve'].matches(speciesById.get(fish.species), fish)) saleSelection.delete(id);
    }
    renderSaleControls(currentRate);
    for (const [id, entry] of fishRows) {
      const fish = owned.get(id);
      if (!fish || fish.species !== entry.species || (fish.colorVariant ?? 0) !== entry.colorVariant || fish.glowColor !== entry.glowColor) {
        entry.row.remove();
        fishRows.delete(id);
      }
    }
    let visibleMain = 0;
    let visibleReserve = 0;
    for (const fish of owned.values()) {
      if (!fishRows.has(fish.id)) appendFish(fish);
      const { row, stage, meters, metrics, action, choice, checkbox, priceLabel } = fishRows.get(fish.id);
      const active = activeIds.has(fish.id);
      row.hidden = !filters[active ? 'fish' : 'reserve'].matches(speciesById.get(fish.species), fish);
      if (!row.hidden) {
        if (active) visibleMain++;
        else visibleReserve++;
      }
      const list = active ? fishList : reserveList.children[Math.floor(fish.slot / economy.tankSize)].lastElementChild;
      if (row.parentElement !== list) list.appendChild(row);
      const school = active && fish.adult && economy.schooling(fish.species, counts);
      const life = school ? '成鱼 · 群游 ×1.4' : fish.adult ? '成鱼' : '幼鱼';
      setText(stage, life);
      metrics.hidden = !active && fish.adult;
      action.hidden = !fish.adult || !saleOrder.hidden;
      choice.hidden = saleOrder.hidden;
      if (!saleOrder.hidden) {
        const price = economy.salePrice(fish, shopPriceOf(fish.species));
        checkbox.checked = saleSelection.has(fish.id);
        setText(priceLabel, `出售 · ${price} 金币`);
        checkbox.setAttribute('aria-label', `出售${speciesById.get(fish.species).name} #${fish.id}，${price} 金币`);
      }
      if (fish.adult) {
        const projected = active ? game.fish.filter(item => item.id !== fish.id) : [...game.fish, fish];
        const delta = economy.rate(game, projected) - currentRate;
        action.disabled = active ? game.reserve.length >= game.tankCount * economy.tankSize : game.fish.length >= game.capacity;
        setText(action, action.disabled ? (active ? '需购买小鱼缸' : '展位已满') :
          `${active ? '转为候展' : '调回展出'} · ${signed(delta)} / 分钟`);
        action.setAttribute('aria-label', `${speciesById.get(fish.species).name} #${fish.id}，${action.textContent}`);
      }
      if (!metrics.hidden) for (const [key, meter] of Object.entries(meters)) {
        meter.value.closest('.fish-stat').hidden = !active && key !== 'growth';
        setText(meter.value, formatStat(fish[key]));
        meter.fill.style.width = `${fish[key]}%`;
      }
    }
    filters.fish.count(visibleMain);
    filters.reserve.count(visibleReserve);
    let visibleShop = 0;
    for (const species of SPECIES) {
      const { row, detail, button } = shopRows.get(species.id);
      row.hidden = !filters.shop.matches(species);
      if (!row.hidden) visibleShop++;
      const restriction = shopRestriction(species);
      button.disabled = Boolean(restriction);
      const candidate = { species: species.id, adult: false, hunger: 20, health: 100 };
      const projected = [...game.fish, candidate];
      const now = economy.rate(game, projected) - currentRate;
      candidate.adult = true;
      const later = economy.rate(game, projected) - currentRate;
      setText(detail, `即时 ${signed(now)} · 成年 ${signed(later)} / 分钟${restriction ? ' · ' + restriction : ''}`);
    }
    filters.shop.count(visibleShop);
    renderExhibits(counts);
    renderDebugPanel();
  }

  function setupExhibits() {
    for (const [key, title, description] of [
      ['feeder', '定量喂食器', '饥饿达到 55 时自动喂食，离线也生效。'],
      ['filter', '循环过滤器', '自然下降的水质和清洁度维持在 65%，残饵仍会污染水质。'],
      ['hall', '展厅改造', '']
    ]) {
      const row = element('div', 'investment');
      const copy = element('div');
      const detail = element('p', 'panel-detail', description);
      const button = element('button', 'buy-button');
      button.type = 'button';
      button.addEventListener('click', () => {
        if (!document.hidden && !pageSuspended && economy.invest(game, key)) commitAction(title + '已完成。');
      });
      copy.append(element('h3', '', title), detail);
      row.append(copy, button);
      ui.investments.append(row);
      investmentRows.set(key, { detail, button, title });
    }
    for (const [key, title] of [['school', '群游主题展'], ['bottom', '溪底主题展']]) {
      const row = element('article', 'theme');
      const status = element('p', 'theme-status');
      const detail = element('p', 'panel-detail');
      row.append(element('h3', '', title), status, detail);
      ui['theme-list'].append(row);
      themeRows[key] = { row, status, detail };
    }
    for (const [group, name] of Object.entries(habitNames)) {
      const section = element('section', 'catalog-group');
      const heading = element('h3', '', name);
      const list = element('ul', 'catalog-list');
      section.append(heading, list);
      ui['catalog-list'].append(section);
      catalogGroups.set(group, { section, list, heading });
    }
    for (const species of SPECIES) {
      const item = element('li');
      const details = element('div');
      const stage = element('small');
      const traits = createFishTraits(item, species);
      const media = element('div', 'catalog-media');
      media.append(element('small', '', '图片参考 · Wikimedia Commons Category:' + photoCategories[species.id]));
      if (Object.hasOwn(speciesVideos, species.id)) {
        media.append(element('small', '', '视频参考 · Wikimedia Commons File:' + speciesVideos[species.id]));
      }
      traits.append(media);
      details.append(element('strong', '', species.name), classification(species), stage);
      item.append(fishIcon(species, 2), details, traits);
      catalogGroups.get(species.group).list.append(item);
      catalogItems.set(species.id, { item, stage });
    }
  }

  function renderExhibits(counts) {
    const visibleSchools = economy.schoolSpecies.filter(id => economy.schooling(id, counts));
    schoolTag.hidden = !visibleSchools.length;
    if (visibleSchools.length) setText(schoolTag, '同种成群 · ' + speciesSummary(visibleSchools));
    const limit = economy.offlineLimit(game);
    setText(ui['offline-limit'], '离线上限 ' + (limit === 1800 ? '30 分钟' : (limit / 3600) + ' 小时'));
    const good = game.fish.filter(fish => economy.goodCare(game, fish)).length;
    setText(ui['care-bonus'], `${good} / ${game.fish.length} 条享受加成`);
    const actions = [];
    if (game.water < 60) actions.push('换水');
    if (game.clean < 60) actions.push('清洁缸壁');
    if (game.fish.some(fish => fish.hunger >= 60)) actions.push('投喂饥饿的鱼');
    if (game.fish.some(fish => fish.health < 60)) actions.push('保持良好环境，等待健康恢复');
    let message = '良好照料使收入提高 25%，幼鱼成长速度翻倍。';
    if (actions.length) message = '恢复照料加成：' + actions.join('、') + '。';
    if (counts.panda || counts.oto) message += ' 底栖成鱼使清洁度消耗减半。';
    setText(ui['care-reasons'], message);
    for (const [key, { detail, button, title }] of investmentRows) {
      const { price, blocked } = economy.investment(game, key);
      if (key === 'hall') setText(detail, game.hall === 0 ? '一级 · 离线经营延长至 8 小时' :
        game.hall === 1 ? '二级 · 全缸展览收入增加 25%' : '全缸收入 ×1.25 · 离线上限 8 小时');
      button.disabled = Boolean(blocked) || game.coins < price;
      setText(button, blocked || price + ' 金币');
      button.setAttribute('aria-label', title + '，' + button.textContent);
    }
    for (const [key, { row, status, detail }] of Object.entries(themeRows)) {
      const lineup = game.exhibits[key];
      row.classList.toggle('complete', Boolean(lineup));
      if (lineup) {
        setText(status, '已完成 · ' + (key === 'school' ? '离线上限已延长' : '溪底展已登记'));
        setText(detail, '首次阵容 · ' + speciesSummary(lineup.map(fish => fish.species)));
      } else if (key === 'school') {
        const best = Math.max(...economy.schoolSpecies.map(id => counts[id] || 0));
        setText(status, `首育 ${Math.min(game.catalog.length, 3)}/3 种 · 同种群游成鱼 ${Math.min(best, 3)}/3 条`);
        setText(detail, economy.schoolSpecies.map(id => speciesById.get(id).name).join('、') + '。完成后离线经营延长至 2 小时。');
      } else {
        setText(status, `首育 ${Math.min(game.catalog.length, 5)}/5 种 · 底栖成鱼 ${Number(!!counts.panda) + Number(!!counts.oto)}/2 种`);
        setText(detail, '同时展出成年熊猫鼠鱼和小精灵鱼。完成两个主题展即可改造展厅。');
      }
    }
    setText(ui['exhibit-count'], Object.values(game.exhibits).filter(Boolean).length + ' / 2');
    ui['catalog-progress'].max = SPECIES.length;
    ui['catalog-progress'].value = game.catalog.length;
    setText(ui['catalog-count'], game.catalog.length + ' / ' + SPECIES.length);
    const visibleGroups = {};
    let visibleCatalog = 0;
    for (const species of SPECIES) {
      const collected = game.catalog.includes(species.id);
      const { item, stage } = catalogItems.get(species.id);
      item.hidden = !filters.catalog.matches(species);
      if (!item.hidden) {
        visibleGroups[species.group] = (visibleGroups[species.group] || 0) + 1;
        visibleCatalog++;
      }
      item.classList.toggle('collected', collected);
      setText(stage, collected ? '已育成' : '待育成');
    }
    for (const [key, { section, heading }] of catalogGroups) {
      section.hidden = !visibleGroups[key];
      setText(heading, habitNames[key] + ' · ' + (visibleGroups[key] || 0) + ' 种');
    }
    filters.catalog.count(visibleCatalog);
  }

  function showReturn(summary) {
    if (summary.seconds < 1 && !summary.born.length) return;
    const minutes = Math.floor(summary.seconds / 60);
    const duration = (minutes ? minutes + ' 分 ' : '') + summary.seconds % 60 + ' 秒';
    const grown = summary.grown.length ? '长成了' + speciesSummary(summary.grown) : '本次没有新成鱼';
    const glowCount = summary.born.filter(birth => birth.fish.glow).length;
    setText(ui['return-results'], `实际经营 ${duration}，到账 ${summary.coins} 金币。${grown}。新生 ${summary.born.length} 条，其中 ${glowCount} 条发光。`);
    const equipment = ['feeder', 'filter', 'hall'].find(key => {
      const { price, blocked } = economy.investment(game, key);
      return !blocked && price <= game.coins;
    });
    const available = SPECIES.find(item => !game.catalog.includes(item.id) && !shopRestriction(item));
    let next = '投喂鱼群，查看本缸的照料加成。';
    if (equipment) next = '可投资' + investmentRows.get(equipment).title + '。';
    else if (available) next = '可购买' + available.name + '，继续收集图鉴。';
    else if (game.fish.length === game.capacity) {
      const { price, blocked } = economy.investment(game, 'capacity');
      if (!blocked && game.coins >= price) next = '可在商店扩容主鱼缸，增加展位。';
      else if (game.reserve.length < game.tankCount * economy.tankSize && game.fish.some(fish => fish.adult)) {
        next = '可将一条成鱼转入候展，腾出展位。';
      }
    }
    setText(ui['return-next'], next);
    ui['return-report'].hidden = false;
    ui['return-report'].open = true;
  }

  function renderDebugPanel() {
    if (!debugSession) return;
    setText(debugControls.time, `${Math.floor(game.tick / STEPS_PER_SECOND)} 秒`);
    setText(debugControls.food, `${game.food.length} / ${FOOD_LIMIT}`);
    setText(debugControls.adults, game.fish.filter(fish => fish.adult).length);
    setText(debugControls.pause, debugSession.paused ? '继续模拟' : '暂停模拟');
    debugControls.step.disabled = !debugSession.paused;
    debugControls.growth.disabled = game.fish.every(fish => fish.adult);
  }

  function toggleDebug() {
    swimRunner.cancel();
    setSaleMode(false);
    setText(reserveFeedback, '');
    if (debugSession) {
      game = debugSession.normalGame;
      timeRemainder = debugSession.normalRemainder;
      debugSession = null;
      game.savedAt = Math.max(game.savedAt, Date.now());
      saveGame();
      setText(feedback, '已退出调试，恢复正常游玩进度。');
    } else {
      saveGame();
      debugSession = { normalGame: game, normalRemainder: timeRemainder, paused: false, speed: 1 };
      game = structuredClone(game);
      timeRemainder = 0;
      debugControls.speed.value = '1';
      debugControls.forceGlow.checked = false;
      setText(feedback, '已进入调试模式。');
    }
    lastFrame = null;
    debugControls.panel.hidden = !debugSession;
    debugControls.toggle.setAttribute('aria-expanded', String(Boolean(debugSession)));
    setText(debugControls.toggle, debugSession ? '退出调试' : '调试模式');
    renderPanel();
  }

  function performCare(action, x = WIDTH / 2, y = HEIGHT / 2) {
    if (document.hidden || pageSuspended) return;
    const restriction = careRestriction(action);
    if (restriction) {
      setText(feedback, `${action === 'feed' ? '暂时无法投喂' : '请稍后再操作'}，${restriction}。`);
      return;
    }

    if (action === 'feed') {
      motion.dropFood(game, x, y);
      setText(feedback, '已投下 3 粒鱼食。');
    } else if (action === 'water') {
      game.water = 100;
      setText(feedback, '换水完成，水质已恢复至 100%。');
    } else {
      game.clean = 100;
      setText(feedback, '清洁完成，清洁度已恢复至 100%。');
    }
    game.readyAt[action] = game.tick + COOLDOWN[action];
    renderPanel();
    saveGame();
  }

  function buyFish(species) {
    if (document.hidden || pageSuspended) return;
    const restriction = shopRestriction(species);
    if (restriction) {
      setText(feedback, `暂时无法购买${species.name}，${restriction}。`);
      return;
    }
    const fish = createFish(game.nextId++, species.id, game.tick);
    const colorCounts = fishColorTints.map(() => 0);
    for (const owned of [...game.fish, ...game.reserve]) {
      if (owned.species === species.id) colorCounts[owned.colorVariant ?? 0]++;
    }
    const minCount = Math.min(...colorCounts);
    const choices = colorCounts.flatMap((count, index) => count === minCount ? [index] : []);
    fish.colorVariant = choices[Math.floor(random(0, choices.length))];
    game.coins -= species.price;
    game.fish.push(fish);
    setText(feedback, `已花费 ${species.price} 金币购买一条${species.name}。`);
    renderPanel();
    saveGame();
  }

  let panelDirty = false;
  let saveDue = false;
  const grownOnline = [];
  const bornOnline = [];
  let firstRewards = 0;

  function prepareSwimmers(births, start = 0) {
    for (let i = start; i < births.length; i++) {
      const { tank, fish } = births[i];
      if (tank === 0) Object.assign(fish, motion.addMotion(fish, game.tick));
    }
  }

  const swimRunner = MotionRuntime.runner(motion, 'freshwater');
  function stepGame(parallel = false) {
    return swimRunner.advance(game, tankPointer?.surface === canvas ? tankPointer : null, parallel, finishGameStep);
  }

  function finishGameStep({ expired, ate }) {
    if (expired) economy.polluteWater(game, expired);
    if (expired || ate) panelDirty = true;
    if (game.tick % STEPS_PER_SECOND === 0) {
      const speciesBefore = game.catalog.length;
      const previousBirths = bornOnline.length;
      const forceGlow = Boolean(debugSession && debugControls.forceGlow.checked);
      economy.advance(game, 1, grownOnline, { born: bornOnline, speciesOrder, forceGlow });
      prepareSwimmers(bornOnline, previousBirths);
      firstRewards += 20 * (game.catalog.length - speciesBefore);
      panelDirty = true;
      if (grownOnline.length || bornOnline.length) saveDue = true;
    }
    if (game.tick % SAVE_INTERVAL === 0) saveDue = true;
    for (const readyAt of Object.values(game.readyAt)) {
      if (readyAt >= game.tick && (readyAt - game.tick) % STEPS_PER_SECOND === 0) panelDirty = true;
    }
  }

  function flushGameChanges() {
    if (panelDirty) renderPanel();
    const notices = [];
    if (grownOnline.length) {
      const bonus = firstRewards ? `，首次育成奖励 ${firstRewards} 金币` : '';
      notices.push(`${speciesSummary(grownOnline)}已长成${bonus}。`);
      grownOnline.length = 0;
      firstRewards = 0;
    }
    for (const { tank, fish } of bornOnline) {
      notices.push(`${tankName(tank)}诞生了 1 条${fish.glow ? '发光' : ''}${speciesById.get(fish.species).name}幼鱼。`);
    }
    if (notices.length) {
      setText(feedback, notices.join(''));
      setText(reserveFeedback, notices.join(''));
    }
    if (bornOnline.length) AquariumSound.effect(bornOnline.some(({ fish }) => fish.glow) ? 'glow' : 'birth');
    bornOnline.length = 0;
    if (saveDue) saveGame();
    panelDirty = false;
    saveDue = false;
  }

  const sandOutline = new Path2D();
  sandOutline.moveTo(0, 526);
  sandOutline.bezierCurveTo(170, 498, 282, 529, 394, 541);
  sandOutline.bezierCurveTo(503, 553, 590, 534, 693, 519);
  sandOutline.quadraticCurveTo(812, 501, WIDTH, 530);
  sandOutline.lineTo(WIDTH, HEIGHT);
  sandOutline.lineTo(0, HEIGHT);
  sandOutline.closePath();

  function sceneryRandom(seed) {
    return (min, max) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return min + (max - min) * seed / 2 ** 32;
    };
  }

  function drawSubstrate(art, scatter) {
    const soil = art.createLinearGradient(0, 507, 0, HEIGHT);
    soil.addColorStop(0, '#72816b');
    soil.addColorStop(0.46, '#4d6259');
    soil.addColorStop(1, '#2c4549');
    art.fillStyle = soil;
    art.fill(sandOutline);

    const sandPath = new Path2D('M501 523 C468 539 449 543 433 558 C415 574 460 588 411 608 ' +
      'L734 608 C644 585 572 581 527 565 C493 552 496 543 520 525 Z');
    const sand = art.createLinearGradient(0, 529, 0, HEIGHT);
    sand.addColorStop(0, '#c2bd95');
    sand.addColorStop(0.53, '#aaa27e');
    sand.addColorStop(1, '#807b61');

    art.save();
    art.clip(sandOutline);
    art.strokeStyle = '#87927a';
    art.lineWidth = 11;
    art.stroke(sandPath);
    art.fillStyle = sand;
    art.fill(sandPath);
    const sandColors = ['#ddd3a66b', '#f2deae58', '#635e4d85', '#554e41a0'];
    const soilColors = ['#8c9d819c', '#293d41a1', '#a9ab8390', '#334a51a8'];
    for (let index = 0; index < 2360; index++) {
      const x = scatter(0, WIDTH);
      const y = scatter(513, HEIGHT);
      const bright = art.isPointInPath(sandPath, x, y);
      const radius = scatter(0.34, bright ? 1.95 : 2.95);
      const palette = bright ? sandColors : soilColors;
      ellipse(art, x, y, radius, radius * scatter(0.42, 0.82), palette[index % palette.length], scatter(-0.5, 0.5));
    }
    for (const [x, y, length] of [[474, 552, 27], [497, 564, 41], [552, 581, 55], [471, 587, 35], [603, 588, 57]]) {
      art.strokeStyle = '#eee0b244';
      art.lineWidth = 1.2;
      art.beginPath();
      art.moveTo(x, y);
      art.quadraticCurveTo(x + length * 0.48, y - 4, x + length, y + 1.5);
      art.stroke();
    }
    art.restore();
  }

  function makeScenery() {
    const scene = document.createElement('canvas');
    scene.width = WIDTH;
    scene.height = HEIGHT;
    const art = scene.getContext('2d');
    const scatter = sceneryRandom(67431);
    const water = art.createLinearGradient(0, 0, 0, HEIGHT);
    water.addColorStop(0, '#57a5a0');
    water.addColorStop(0.2, '#237681');
    water.addColorStop(0.67, '#164c60');
    water.addColorStop(1, '#153944');
    art.fillStyle = water;
    art.fillRect(0, 0, WIDTH, HEIGHT);

    const glow = art.createRadialGradient(365, 0, 12, 395, 40, 510);
    glow.addColorStop(0, '#daf9cf89');
    glow.addColorStop(0.48, '#9fe6ce32');
    glow.addColorStop(1, '#98e4be00');
    art.fillStyle = glow;
    art.fillRect(0, 0, WIDTH, HEIGHT);
    const shade = art.createRadialGradient(405, 120, 160, 450, 245, 620);
    shade.addColorStop(0, '#082d3800');
    shade.addColorStop(1, '#082d3880');
    art.fillStyle = shade;
    art.fillRect(0, 0, WIDTH, HEIGHT);
    art.save();
    art.globalAlpha = 0.36;
    for (const stem of distantRotala) drawRotala(art, stem, 0);
    art.restore();
    drawSubstrate(art, scatter);
    return scene;
  }

  function makeLightShaft() {
    const shaft = document.createElement('canvas');
    shaft.width = 96;
    shaft.height = 256;
    const art = shaft.getContext('2d');
    const across = art.createLinearGradient(0, 0, shaft.width, 0);
    across.addColorStop(0, '#d4ffd800');
    across.addColorStop(0.30, '#c4f6d420');
    across.addColorStop(0.52, '#efffdd95');
    across.addColorStop(0.72, '#c4f6d434');
    across.addColorStop(1, '#d4ffd800');
    art.fillStyle = across;
    art.fillRect(0, 0, shaft.width, shaft.height);
    art.globalCompositeOperation = 'destination-in';
    const down = art.createLinearGradient(0, 0, 0, shaft.height);
    down.addColorStop(0, '#fff');
    down.addColorStop(0.32, '#ffffff7f');
    down.addColorStop(0.72, '#ffffff20');
    down.addColorStop(1, '#ffffff00');
    art.fillStyle = down;
    art.fillRect(0, 0, shaft.width, shaft.height);
    return shaft;
  }

  const lightShafts = [[60, 108, 430, -0.33], [171, 72, 502, -0.29], [250, 146, 563, -0.23],
    [349, 175, 612, -0.14], [434, 64, 535, -0.06], [517, 126, 539, 0.07],
    [619, 104, 575, 0.14], [749, 118, 484, 0.24], [880, 94, 404, 0.30]];

  function waterRays(time) {
    return lightShafts.map(([x, width, reach, angle]) => {
      const ripple = Math.sin(time * 1.32 + x * 0.023);
      const swell = Math.sin(time * 0.77 - x * 0.010);
      const direction = angle + 0.048 * ripple;
      return { x: x + 9 * swell, width, reach, direction, power: 0.51 + 0.16 * ripple + 0.12 * swell,
        sine: Math.sin(direction), cosine: Math.cos(direction) };
    });
  }

  function drawLightRays(art, rays, transmission) {
    for (const { x, width, reach, direction, power } of rays) {
      art.save();
      art.translate(x, -16);
      art.rotate(direction);
      art.globalAlpha = Math.min(1, transmission * power);
      art.drawImage(lightShaft, -width / 2, 0, width, reach);
      art.restore();
    }
  }

  function waterLightAt(x, y, rays) {
    let light = 0;
    for (const ray of rays) {
      const dx = x - ray.x;
      const dy = y + 16;
      const across = dx * ray.cosine + dy * ray.sine;
      const aroundCenter = Math.max(0, 1 - 2 * Math.abs(across) / ray.width);
      const along = dy * ray.cosine - dx * ray.sine;
      light += ray.power * aroundCenter ** 2 * Math.max(0, 1 - along / ray.reach);
    }
    return clamp(light, 0, 1);
  }

  function waterSurfaceY(x, time) {
    return 15 + Math.sin(x * 0.018 + time) * 4;
  }

  function drawWaterLighting(time, transmission, rays) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawLightRays(ctx, rays, transmission);

    ctx.strokeStyle = '#e2ffdd';
    ctx.lineCap = 'round';
    for (let index = 0; index < 40; index++) {
      const row = Math.floor(index / 10);
      const x = (index * 109 + row * 37) % (WIDTH + 110) - 55;
      const phase = time * (1.25 + row * 0.17) + index * 1.67;
      const length = 35 + index * 29 % 82;
      const rise = Math.sin(phase) * (3 + row);
      const y = waterSurfaceY(x, time) + (row - 1) * 11;
      ctx.globalAlpha = (1 - row * 0.16) * (0.09 + 0.14 * transmission) * (0.63 + 0.37 * Math.cos(phase));
      ctx.lineWidth = row === 0 ? 1.65 : 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + length * 0.28, y + rise - 3, x + length * 0.64, y - rise + 3, x + length, y + rise * 0.44);
      ctx.stroke();
    }
    ctx.restore();
  }

  const sandLightEdges = [];
  const sandLightPoints = new Map();

  function sandLightPoint(x, y) {
    const key = `${x},${y}`;
    if (!sandLightPoints.has(key)) sandLightPoints.set(key, { x, y, refractedX: x, refractedY: y });
    return sandLightPoints.get(key);
  }

  // Draw each cell's top and right edges once, with vertices shared between cells.
  for (let column = -1; column <= 16; column++) {
    for (let row = 0; row < 4; row++) {
      const x = column * 66;
      const y = 532 + row * 28 + (Math.abs(column) % 2) * 14;
      const corners = [[x - 22, y - 14], [x + 22, y - 14], [x + 44, y], [x + 22, y + 14]];
      for (let edge = 0; edge < corners.length - 1; edge++) {
        const [x1, y1] = corners[edge];
        const [x2, y2] = corners[edge + 1];
        sandLightEdges.push([sandLightPoint(x1, y1), sandLightPoint((x1 + x2) / 2, (y1 + y2) / 2), sandLightPoint(x2, y2)]);
      }
    }
  }

  function drawSandLighting(time, transmission) {
    // Two moving waves warp the projected pattern while its curved seams stay connected.
    for (const point of sandLightPoints.values()) {
      const { x, y } = point;
      const wave = Math.sin(x * 0.051 + y * 0.126 + time * 1.19);
      const cross = Math.sin(x * 0.029 - y * 0.16 - time * 0.92);
      point.refractedX = x + 17 * wave + 11 * cross;
      point.refractedY = y + 4.5 * cross + 5.3 * Math.cos(x * 0.034 + y * 0.21 - time * 1.34);
    }

    ctx.save();
    ctx.clip(sandOutline);
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [start, bend, end] of sandLightEdges) {
      ctx.moveTo(start.refractedX, start.refractedY);
      ctx.quadraticCurveTo(bend.refractedX, bend.refractedY, end.refractedX, end.refractedY);
    }
    ctx.strokeStyle = '#c6e8ad';
    ctx.globalAlpha = 0.074 * transmission;
    ctx.lineWidth = 6.5;
    ctx.stroke();
    ctx.strokeStyle = '#edffd2';
    ctx.globalAlpha = 0.14 * transmission;
    ctx.lineWidth = 1.45;
    ctx.stroke();
    ctx.restore();
  }

  const leafTileWidth = 256;
  const leafTileHeight = 160;
  const leafBaseX = 16;
  const leafBaseY = 80;
  const leafSpan = 224;
  const plantTiles = {
    buce: { column: 0, row: 0, color: '#527f72' },
    fern: { column: 1, row: 0, color: '#729458' },
    rotalaGreen: { column: 2, row: 0, top: 54, height: 52, color: '#8caa68' },
    rotalaHra: { column: 3, row: 0, top: 54, height: 52, color: '#bb8369' },
    buceYoung: { column: 0, row: 1, color: '#709d83' },
    fernYoung: { column: 1, row: 1, color: '#8eac70' },
    hydrocotyle: { column: 2, row: 1, color: '#95b779' },
    moss: { column: 3, row: 1, color: '#779952' },
  };
  const rotalaStyles = {
    green: { tile: plantTiles.rotalaGreen, stem: '#678e6a', flexibility: 0.115, lean: -6 },
    hra: { tile: plantTiles.rotalaHra, stem: '#98705c', flexibility: 0.147, lean: 20 },
  };
  let plantTexture = null;
  let plantReflectionTexture = null;
  let plantShadowTexture = null;
  const plantImage = new Image();
  plantImage.addEventListener('load', () => {
    const atlas = document.createElement('canvas');
    atlas.width = plantImage.naturalWidth;
    atlas.height = plantImage.naturalHeight;
    atlas.getContext('2d').drawImage(plantImage, 0, 0);
    plantTexture = atlas;
    plantReflectionTexture = tintSilhouette(atlas, '#d3f5b6');
    plantShadowTexture = tintSilhouette(atlas, '#142d42');
    scenery = makeScenery();
    hardscape = makeHardscape();
    foreground = makeForeground();
  }, { once: true });
  plantImage.src = 'water-plants.svg';

  function drawPlantSprite(art, tile, x, y, dx, dy, width, reflection = 0, shadow = false) {
    // The first axis runs from the attachment point to the tip.
    const axisX = dx / leafSpan;
    const axisY = dy / leafSpan;
    art.save();
    art.transform(axisX, axisY, -axisY * width, axisX * width, x, y);
    const texture = shadow ? plantShadowTexture : plantTexture;
    if (texture) {
      const top = tile.top ?? 0;
      const height = tile.height ?? leafTileHeight;
      const sourceX = tile.column * leafTileWidth;
      const sourceY = tile.row * leafTileHeight + top;
      art.drawImage(texture, sourceX, sourceY, leafTileWidth, height, -leafBaseX, top - leafBaseY, leafTileWidth, height);
      if (reflection > 0.045) {
        art.globalAlpha *= reflection;
        art.drawImage(plantReflectionTexture, sourceX, sourceY, leafTileWidth, height,
          -leafBaseX, top - leafBaseY, leafTileWidth, height);
      }
    } else {
      shape(art, shadow ? '#142d42' : tile.color, (p) => {
        p.moveTo(0, 0);
        p.quadraticCurveTo(109, -58, leafSpan, 0);
        p.quadraticCurveTo(108, 40, 0, 0);
      });
    }
    art.restore();
  }

  function makeRotalaBeds(seed, beds) {
    const scatter = sceneryRandom(seed);
    return beds.flatMap(([center, bottom, spread, height, count, color]) => {
      const style = rotalaStyles[color];
      return Array.from({ length: count }, () => ({
        x: center + scatter(-spread, spread),
        y: bottom + scatter(-5, 4),
        height: height * scatter(0.58, 1),
        lean: style.lean + scatter(-27, 27),
        phase: scatter(0, Math.PI * 2),
        frequency: scatter(0.69, 1.16),
        style,
      }));
    });
  }

  const distantRotala = makeRotalaBeds(26201, [
    [43, 544, 71, 230, 15, 'green'], [162, 550, 68, 172, 10, 'green'], [282, 545, 70, 150, 10, 'green'],
    [365, 546, 28, 88, 4, 'green'], [632, 544, 38, 117, 7, 'green'], [752, 539, 57, 172, 11, 'green'],
    [861, 541, 66, 216, 16, 'hra'], [934, 548, 54, 191, 8, 'green'],
  ]);
  const movingRotala = makeRotalaBeds(19380, [
    [43, 542, 48, 220, 4, 'green'], [101, 548, 38, 157, 3, 'green'], [281, 548, 55, 148, 4, 'green'],
    [661, 546, 41, 115, 3, 'green'], [754, 545, 48, 175, 4, 'green'], [876, 542, 74, 219, 7, 'hra'],
  ]);

  function rotalaSway(x, strength, flow, time) {
    const shared = time * 0.8 - x * 0.009;
    return strength * (0.73 * Math.sin(flow - 0.98) + 0.27 * Math.sin(shared - 0.48));
  }

  function drawRotala(art, { x, y, height, lean, phase, frequency, style }, time) {
    const flow = time * frequency + phase;
    const strength = height * style.flexibility;
    const baseX = x + lean * 0.11 + strength * 0.19 * Math.sin(flow);
    const baseY = y - height * 0.34;
    const middleX = x + lean * 0.48 + strength * 0.53 * Math.sin(flow - 0.51);
    const middleY = y - height * 0.74;
    const sway = rotalaSway(x, strength, flow, time);
    const tipX = x + lean + sway;
    const tipY = y - height + sway ** 2 / height;
    art.strokeStyle = style.stem;
    art.lineWidth = 0.74 + height * 0.0039;
    art.beginPath();
    art.moveTo(x, y);
    art.bezierCurveTo(baseX, baseY, middleX, middleY, tipX, tipY);
    art.stroke();

    const nodeCount = Math.max(4, Math.round(height / 21));
    for (let node = 0; node < nodeCount; node++) {
      const offset = 0.15 + node * 0.82 / nodeCount;
      const root = 1 - offset;
      const leafX = root ** 3 * x + 3 * root ** 2 * offset * baseX + 3 * root * offset ** 2 * middleX + offset ** 3 * tipX;
      const leafY = root ** 3 * y + 3 * root ** 2 * offset * baseY + 3 * root * offset ** 2 * middleY + offset ** 3 * tipY;
      const length = (6 + height * 0.087) * (1 - offset * 0.52);
      for (const direction of [-1, 1]) {
        const flutter = Math.sin(flow * 1.36 - offset * 2.1 + direction * 0.81);
        const spread = direction * length * (0.76 + 0.22 * flutter) + sway * offset * 0.10;
        const lift = length * (0.39 + offset * 0.26 - direction * flutter * 0.11);
        drawPlantSprite(art, style.tile, leafX, leafY, spread, -lift, direction * (0.87 + 0.16 * flutter));
      }
    }
    drawPlantSprite(art, style.tile, tipX, tipY + 2, (tipX - middleX) * 0.12, -height * 0.063, 0.9);
  }

  const fernRoots = [[44, 537, 105, -0.32], [122, 456, 75, -0.47], [182, 517, 129, -0.13],
    [249, 414, 84, 0.18], [307, 536, 103, 0.26], [375, 547, 52, 0.13], [666, 537, 82, -0.20],
    [748, 519, 103, -0.24], [797, 476, 77, 0.26], [931, 537, 121, 0.22]];
  const buceRoots = [[32, 546, 51, -0.43], [80, 520, 46, 0.13], [159, 494, 44, -0.43],
    [203, 532, 57, 0.22], [255, 424, 36, -0.12], [302, 425, 38, 0.47], [334, 554, 45, 0.17],
    [605, 548, 41, -0.34], [715, 522, 56, 0.14], [774, 464, 42, 0.25], [835, 501, 57, 0.43],
    [889, 544, 62, 0.23], [947, 539, 47, 0.38]];
  const driftwoodMoss = [[102, 441, 29, 10, 0.44], [164, 486, 22, 14, -0.85], [204, 439, 23, 13, -0.55],
    [249, 424, 26, 11, -0.18], [253, 369, 19, 11, -1.02], [288, 427, 24, 9, 0.08], [330, 421, 17, 7, -0.43],
    [736, 435, 16, 9, 0.55], [777, 460, 24, 9, 0.51], [813, 473, 22, 10, 0.3], [861, 424, 15, 8, -0.72]];
  const fernPlants = { roots: fernRoots, mature: plantTiles.fern, young: plantTiles.fernYoung, typicalCount: 5, swing: 0.15 };
  const bucePlants = { roots: buceRoots, mature: plantTiles.buce, young: plantTiles.buceYoung, typicalCount: 7, swing: 0.075 };

  function drawPlantFan(art, time, { roots, mature, young, typicalCount, swing }, transmission, rays, shadow = false) {
    const opacity = art.globalAlpha;
    for (let plant = 0; plant < roots.length; plant++) {
      const [x, y, size, lean] = roots[plant];
      const phase = plant * 2.37;
      const flow = time * (0.86 + plant % 4 * 0.091) + phase;
      const count = typicalCount + (plant * 5 % 3 - 1) * 2;
      const rootSpread = mature === plantTiles.buce ? size * 0.42 : 7;
      const exposure = shadow ? 0 : waterLightAt(x + lean * size * 0.23, y - size * 0.45, rays);
      if (!shadow) art.globalAlpha = opacity * Math.min(1, 0.75 + (1 - y / HEIGHT) * 0.43 + exposure * 0.24);
      const leafStep = shadow ? 2 : 1;
      for (let leaf = 0; leaf < count; leaf += leafStep) {
        const position = leaf / (count - 1) - 0.5;
        const fan = position * 2.35;
        const sway = swing * (Math.sin(flow - leaf * 0.46) + 0.24 * Math.sin(time * 0.77 - x * 0.008));
        const angle = lean + fan + sway + 0.18 * Math.sin(phase + leaf * 2.2);
        const length = size * (0.68 + 0.33 * Math.cos(fan * 1.13) + 0.14 * Math.sin(phase + leaf * 1.73));
        const width = (position < 0 ? -1 : 1) * (0.91 + 0.15 * Math.sin(flow * 1.38 - leaf * 0.82));
        const dx = Math.sin(angle) * length;
        const wave = time * 1.19 + (x + dx * 0.45) * 0.051 + (y - length * 0.45) * 0.126;
        const glint = shadow ? 0 : transmission * (0.18 + 0.29 * exposure) * Math.max(0, Math.sin(wave)) ** 2;
        drawPlantSprite(art, Math.abs(position) < 0.13 ? young : mature, x + position * rootSpread, y + Math.abs(position) * 2.5,
          dx, -Math.cos(angle) * length, width, glint, shadow);
      }
    }
    art.globalAlpha = opacity;
  }

  function drawAttachedPlants(art, time, transmission, rays) {
    for (const [x, y, width, height, tilt] of driftwoodMoss) {
      const shift = Math.sin(time * 1.06 + x * 0.078);
      const direction = tilt < 0 ? -1 : 1;
      const glint = transmission * Math.max(0, shift) * (0.1 + 0.21 * waterLightAt(x, y, rays));
      drawPlantSprite(art, plantTiles.moss, x + direction * width * 0.22, y - 1,
        direction * height * (0.43 + shift * 0.14), height * (1.05 + shift * 0.12), direction * 1.15, glint);
    }
    drawPlantFan(art, time, fernPlants, transmission, rays);
    art.strokeStyle = '#577760';
    art.lineWidth = 2.1;
    for (const [x, y, size] of buceRoots) {
      art.beginPath();
      art.moveTo(x - size * 0.22, y + 3);
      art.quadraticCurveTo(x, y - 3, x + size * 0.24, y + 2);
      art.stroke();
    }
    drawPlantFan(art, time, bucePlants, transmission, rays);
  }

  function drawRock(art, scatter, x, y, halfWidth, height) {
    const outline = [[-1, -0.05], [-0.88, -0.49], [-0.59, -0.74], [-0.32, -1], [0.09, -0.9],
      [0.51, -0.79], [0.79, -0.42], [1, -0.03], [0.69, 0.08], [-0.63, 0.1]]
      .map(([px, py]) => [x + (px + scatter(-0.07, 0.07)) * halfWidth, y + (py + scatter(-0.09, 0.09)) * height]);
    const rock = new Path2D();
    rock.moveTo(...outline[0]);
    for (const point of outline.slice(1)) rock.lineTo(...point);
    rock.closePath();
    ellipse(art, x + halfWidth * 0.07, y + 2, halfWidth * 1.11, height * 0.25, '#18303980', 0.025);

    const stone = art.createLinearGradient(x - halfWidth * 0.4, y - height, x + halfWidth * 0.35, y);
    stone.addColorStop(0, '#959b8c');
    stone.addColorStop(0.42, '#697e7d');
    stone.addColorStop(0.76, '#4c6570');
    stone.addColorStop(1, '#344c56');
    art.fillStyle = stone;
    art.fill(rock);

    art.save();
    art.clip(rock);
    const ridge = [x + scatter(-0.31, 0.06) * halfWidth, y - 0.42 * height];
    const facets = ['#bfbe9e33', '#9daea236', '#78908241', '#a8b0a029', '#243f584a', '#203c5359'];
    for (let index = 0; index < facets.length; index++) {
      shape(art, facets[index], (p) => {
        p.moveTo(...ridge);
        p.lineTo(...outline[index + 1]);
        p.lineTo(...outline[index + 2]);
      });
    }
    const striationCount = Math.min(7, Math.ceil(height / 6));
    for (let index = 0; index < striationCount; index++) {
      const level = y - height * (0.18 + index * 0.097);
      art.strokeStyle = index % 2 ? '#d6cead5c' : '#223a4f63';
      art.lineWidth = scatter(0.38, 1.12);
      art.beginPath();
      art.moveTo(x - halfWidth * 1.1, level + height * 0.1);
      art.lineTo(x - halfWidth * 0.3, level - height * 0.12);
      art.lineTo(x + halfWidth * 0.23, level - height * 0.045);
      art.lineTo(x + halfWidth * 1.06, level - height * 0.31);
      art.stroke();
    }
    for (let index = 0; index < Math.min(160, halfWidth * height * 0.08); index++) {
      const radius = scatter(0.32, 1.48);
      ellipse(art, x + scatter(-halfWidth, halfWidth), y - scatter(0, height), radius, radius * 0.66,
        index % 3 ? '#d9d2ad37' : '#293f4f77', -0.23);
    }
    art.restore();
  }

  function drawWood(art, scatter, outline, axis, width) {
    const wood = new Path2D(outline);
    const [x, y, ax, ay, bx, by, tipX, tipY] = axis;
    const length = Math.hypot(tipX - x, tipY - y);
    const sideX = (y - tipY) / length;
    const sideY = (tipX - x) / length;
    const bark = art.createLinearGradient(x - sideX * width, y - sideY * width,
      x + sideX * width, y + sideY * width);
    bark.addColorStop(0, '#7b6c52');
    bark.addColorStop(0.41, '#90765c');
    bark.addColorStop(0.68, '#594f44');
    bark.addColorStop(1, '#344049');
    art.fillStyle = bark;
    art.fill(wood);
    art.save();
    art.clip(wood);
    const grain = ['#262f3b9f', '#bca17e82', '#c5a98150', '#333944a2', '#5d514aa0'];
    for (let index = 0; index < Math.round(width * 1.6); index++) {
      const offset = scatter(-width, width);
      const kink = scatter(-width * 0.37, width * 0.37);
      art.strokeStyle = grain[index % grain.length];
      art.lineWidth = scatter(0.44, 2.1);
      art.beginPath();
      art.moveTo(x + offset * sideX, y + offset * sideY);
      art.bezierCurveTo(ax + (offset + kink) * sideX, ay + (offset + kink) * sideY,
        bx + offset * sideX * 0.63, by + offset * sideY * 0.63,
        tipX + offset * sideX * 0.08, tipY + offset * sideY * 0.08);
      art.stroke();
    }
    art.restore();
    art.strokeStyle = '#403f3a9c';
    art.lineWidth = 1.1;
    art.stroke(wood);
  }

  function drawMoss(art, scatter, x, y, halfWidth, height, angle) {
    art.save();
    art.translate(x, y);
    art.rotate(angle);
    ellipse(art, 0, 1, halfWidth, height * 0.32, '#315447a5');
    for (let index = 0; index < 12; index++) {
      const offset = scatter(-0.88, 0.88);
      const direction = index % 2 ? 1 : -1;
      const span = halfWidth * scatter(0.32, 0.87);
      const lift = -height * (1 - offset ** 2) * scatter(0.29, 0.8);
      drawPlantSprite(art, plantTiles.moss, halfWidth * offset, scatter(-2, 3), span * direction, lift, direction * 1.28);
    }
    art.restore();
  }

  const woodLayerTop = 256;
  function makeHardscape() {
    const layer = document.createElement('canvas');
    layer.width = WIDTH;
    layer.height = HEIGHT - woodLayerTop;
    const art = layer.getContext('2d');
    art.translate(0, -woodLayerTop);
    const scatter = sceneryRandom(93829);
    for (const rock of [[62, 541, 61, 62], [227, 551, 73, 62], [316, 546, 38, 34], [380, 554, 32, 16],
      [611, 547, 34, 21], [708, 544, 58, 50], [796, 541, 59, 69], [924, 540, 72, 50]]) {
      drawRock(art, scatter, ...rock);
    }

    ellipse(art, 174, 556, 131, 15, '#20323876');
    ellipse(art, 829, 550, 94, 13, '#20323866');
    const branches = [
      ['M160 501 C130 478 108 462 74 448 Q43 438 23 406 L8 389 L30 399 Q57 416 80 423 ' +
        'C113 434 144 451 173 478 Z', [164, 494, 117, 451, 48, 436, 12, 393], 17],
      ['M147 524 Q108 510 73 520 Q45 526 25 552 Q70 533 107 538 Q138 539 160 550 Z',
        [156, 537, 109, 512, 65, 527, 25, 552], 13],
      ['M176 465 C203 442 223 432 251 424 C285 413 316 433 353 410 L375 395 L361 421 ' +
        'C331 452 287 438 259 444 Q217 457 182 494 Z', [182, 479, 227, 422, 314, 451, 373, 396], 22],
      ['M100 566 Q131 548 144 521 C155 486 161 465 192 437 Q221 408 225 391 C232 367 245 344 264 325 ' +
        'Q286 305 319 273 L310 310 Q298 324 281 340 C266 361 264 390 253 421 Q246 442 215 471 ' +
        'C197 491 197 521 231 530 Q265 537 284 550 Q243 547 215 550 Q191 557 173 570 Z',
        [142, 575, 165, 515, 265, 412, 316, 277], 43],
      ['M215 444 C249 414 274 391 280 365 L277 335 L291 359 Q292 388 270 420 Q251 446 228 460 Z',
        [221, 454, 253, 421, 294, 375, 277, 339], 13],
      ['M845 544 Q846 514 823 502 C792 489 773 470 754 449 Q731 430 709 424 L690 413 Q733 415 760 439 ' +
        'C792 462 811 468 840 476 Q879 493 891 547 Z', [864, 555, 865, 468, 756, 478, 697, 415], 33],
      ['M830 502 Q804 473 824 449 Q849 417 877 401 L891 380 L888 405 Q851 443 845 464 Q839 482 854 494 Z',
        [842, 496, 815, 453, 873, 424, 890, 385], 17],
      ['M844 518 Q801 505 774 514 Q749 518 719 542 Q798 521 840 541 Z',
        [839, 531, 795, 507, 759, 523, 720, 541], 12],
    ];
    for (const [outline, axis, width] of branches) drawWood(art, scatter, outline, axis, width);
    for (const [x, y, rx, ry, angle] of [[175, 500, 5.8, 10, 0.64], [232, 444, 5, 9, 0.84], [277, 433, 6, 3.3, -0.22],
      [259, 354, 3.5, 8, 0.45], [811, 485, 8.5, 4.3, 0.45], [844, 446, 3.8, 7.5, 0.55]]) {
      ellipse(art, x, y, rx, ry, '#3c3b37b4', angle);
      ellipse(art, x - 1, y - 0.6, rx * 0.5, ry * 0.64, '#bd98677d', angle);
      ellipse(art, x - 0.8, y - 0.6, rx * 0.23, ry * 0.33, '#3c3b37b4', angle);
    }
    for (const patch of [...driftwoodMoss, [213, 515, 30, 13, 0.12], [710, 514, 29, 13, -0.28]]) {
      drawMoss(art, scatter, ...patch);
    }
    return layer;
  }

  const foregroundTop = 518;
  function makeForeground() {
    const layer = document.createElement('canvas');
    layer.width = WIDTH;
    layer.height = HEIGHT - foregroundTop;
    const art = layer.getContext('2d');
    art.translate(0, -foregroundTop);
    const scatter = sceneryRandom(19863);
    for (const rock of [[28, 581, 40, 26], [88, 573, 41, 24], [144, 584, 53, 31], [205, 573, 32, 19],
      [271, 582, 44, 25], [354, 579, 28, 14], [413, 580, 12, 8], [679, 582, 18, 11], [739, 581, 36, 29],
      [806, 581, 42, 24], [862, 574, 34, 22], [917, 587, 53, 36], [953, 574, 27, 24]]) {
      drawRock(art, scatter, ...rock);
    }
    const carpet = [[31, 582, 32, 9], [120, 583, 50, 8], [222, 574, 41, 7], [291, 586, 43, 8],
      [386, 580, 32, 6], [682, 573, 34, 6], [744, 580, 35, 8], [818, 586, 43, 9], [906, 578, 52, 9], [957, 591, 24, 6]];
    for (const [center, depth, spread, density] of carpet) {
      for (let runner = 0; runner < density; runner++) {
        const x = center + scatter(-spread, spread);
        const y = depth + scatter(-7, 10);
        const direction = runner % 2 ? 1 : -1;
        const growth = scatter(22, 44) * (0.74 + (y - 546) / 98);
        ellipse(art, x + direction * growth * 0.33, y + 1, growth * 0.44, 2.7, '#27464177');
        drawPlantSprite(art, plantTiles.hydrocotyle, x, y, growth * direction, scatter(-7, -1), direction * scatter(0.89, 1.31));
      }
    }
    for (const patch of [[82, 557, 27, 10, -0.08], [139, 563, 22, 7, 0.08], [265, 564, 18, 9, -0.12],
      [348, 571, 16, 8, 0.17], [730, 561, 21, 10, -0.12], [805, 564, 22, 8, -0.04], [920, 564, 26, 10, 0.2]]) {
      drawMoss(art, scatter, ...patch);
    }
    return layer;
  }

  let scenery = makeScenery();
  const lightShaft = makeLightShaft();
  let hardscape = makeHardscape();
  let foreground = makeForeground();

  function makeLightingLayer(width, height) {
    const surface = document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    return surface.getContext('2d');
  }

  function tintSilhouette(texture, color) {
    // Preserve the SVG alpha once, so each frame can reuse the colored silhouette directly.
    const art = makeLightingLayer(texture.width, texture.height);
    art.drawImage(texture, 0, 0);
    art.globalCompositeOperation = 'source-in';
    art.fillStyle = color;
    art.fillRect(0, 0, texture.width, texture.height);
    return art.canvas;
  }

  const groundShadowTop = 526;
  const groundShadowArt = makeLightingLayer(WIDTH / 2, (HEIGHT - groundShadowTop) / 2);
  let groundShadowTick = -1;
  let groundShadowTexture = null;
  const fishShadow = makeLightingLayer(64, 64);
  const shadowFalloff = fishShadow.createRadialGradient(32, 32, 1, 32, 32, 32);
  shadowFalloff.addColorStop(0, '#112b3ecf');
  shadowFalloff.addColorStop(0.48, '#112b3e66');
  shadowFalloff.addColorStop(1, '#112b3e00');
  fishShadow.fillStyle = shadowFalloff;
  fishShadow.fillRect(0, 0, 64, 64);

  function shadeFishAtlas(art, tile = fishTileSize) {
    const strip = makeLightingLayer(1, tile);
    const gradient = strip.createLinearGradient(0, 0, 0, tile);
    gradient.addColorStop(0, '#e2ffc34b');
    gradient.addColorStop(0.4, '#e7ffd737');
    gradient.addColorStop(0.49, '#e6ffe208');
    gradient.addColorStop(0.57, '#23607c31');
    gradient.addColorStop(0.76, '#153b695f');
    gradient.addColorStop(1, '#263d6974');
    strip.fillStyle = gradient;
    strip.fillRect(0, 0, 1, tile);
    art.save();
    art.globalCompositeOperation = 'source-atop';
    for (let row = 0; row < art.canvas.height; row += tile) {
      art.drawImage(strip.canvas, 0, row, art.canvas.width, tile);
    }
    art.restore();
  }

  function makeBubbleSprite() {
    const art = makeLightingLayer(60, 60);
    const glass = art.createRadialGradient(20, 17, 1, 30, 30, 26);
    glass.addColorStop(0, '#dbfff425');
    glass.addColorStop(0.58, '#a3ebe808');
    glass.addColorStop(0.85, '#559bb528');
    glass.addColorStop(1, '#9de2df68');
    ellipse(art, 30, 30, 26, 26, glass);

    const rim = art.createLinearGradient(10, 7, 49, 53);
    rim.addColorStop(0, '#d2fff0e8');
    rim.addColorStop(0.43, '#a9e7e296');
    rim.addColorStop(0.75, '#4279916e');
    rim.addColorStop(1, '#b7f3e3a1');
    art.strokeStyle = rim;
    art.lineWidth = 2.8;
    art.stroke();

    art.lineCap = 'round';
    art.strokeStyle = '#effff1d2';
    art.lineWidth = 3.1;
    art.beginPath();
    art.moveTo(11.7, 26);
    art.bezierCurveTo(13, 22, 18, 14, 25, 12);
    art.stroke();
    ellipse(art, 18, 17, 2.9, 1.55, '#f6fff4de', -0.72);
    art.strokeStyle = '#affff296';
    art.lineWidth = 1.65;
    art.beginPath();
    art.moveTo(35, 49);
    art.quadraticCurveTo(44, 47, 47, 39);
    art.stroke();
    return art.canvas;
  }

  const bubbleSprite = makeBubbleSprite();
  const bubbleAcceleration = 0.062;
  const bubbleRiseScale = 1 + bubbleAcceleration * Math.expm1(-1 / bubbleAcceleration);

  function makeBubbles() {
    const scatter = sceneryRandom(194117);
    const outlets = [
      { x: 206, y: 556, count: 12, spread: 9, drift: 38 },
      { x: 847, y: 555, count: 9, spread: 10, drift: -32 },
      { x: 684, y: 554, count: 4, spread: 6, drift: 23 },
      ...[4, 8, 10, 13, 16, 20].map((index, source) => {
        const stem = movingRotala[index];
        return { x: stem.x + stem.lean, y: stem.y - stem.height * 1.05, count: source % 3 === 1 ? 2 : 1,
          spread: 1.2, drift: source < 3 ? 21 : -19, stem };
      }),
    ];
    return outlets.flatMap(({ x, y, count, spread, drift, stem }, source) =>
      Array.from({ length: count }, (_, index) => {
        const radius = stem ? scatter(1.6, 2.9) : 1.7 + 4.6 * scatter(0, 1) ** 1.5;
        const speed = stem ? 33 + radius * 8 + scatter(-3, 5) : 45 + radius * 13 + scatter(-6, 9);
        const hold = stem ? scatter(0.48, 1.12) : scatter(0.04, 0.16);
        const rise = (y - waterSurfaceY(x, 0)) / speed;
        const pop = 0.36 + radius * 0.051;
        const cycle = hold + rise + pop + (stem ? scatter(1.9, 5) : scatter(0.34, 1.47));
        const offset = (((index + scatter(0.12, 0.84)) / count + source * 0.19) % 1) * cycle;
        const phase = scatter(0, Math.PI * 2);
        return { x: x + scatter(-spread, spread), y: y + (stem ? 0 : scatter(-3, 3)), radius, hold, rise, pop, cycle, offset, phase,
          drift: drift + scatter(-13, 13), wobble: scatter(2.2, 4.8), stem, front: index % 4 === 1 };
      }));
  }

  const bubbles = makeBubbles();
  const particles = Array.from({ length: 67 }, () => ({
    x: random(0, WIDTH),
    y: random(31, 541),
    radius: random(0.48, 1.67),
    speed: random(1.4, 5.7),
    phase: random(0, Math.PI * 2),
  }));
  const stains = Array.from({ length: 33 }, (_, index) => ({
    x: index % 2 === 0 ? random(0, 122) : random(WIDTH - 122, WIDTH),
    y: random(17, HEIGHT - 15),
    radius: random(7, 41),
  }));
  let canvasSize = canvas.getBoundingClientRect();
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(([entry]) => { canvasSize = entry.contentRect; }).observe(canvas);
  } else {
    window.addEventListener('resize', () => { canvasSize = canvas.getBoundingClientRect(); });
  }

  function drawWaterParticles(time, transmission) {
    ctx.save();
    for (const { x, y, radius, speed, phase } of particles) {
      const driftX = (x + time * speed + Math.sin(time * 0.33 + phase) * 11 + WIDTH) % WIDTH;
      const driftY = y + Math.cos(time * 0.42 + phase) * (4 + speed);
      ctx.globalAlpha = (0.13 + 0.17 * transmission) * (0.64 + 0.36 * Math.sin(phase + time * 0.68));
      ellipse(ctx, driftX, driftY, radius, radius * 0.72, '#b4f0d9', 0.22);
    }
    ctx.restore();
  }

  function drawBubbleRipple(x, y, size, progress, visibility) {
    const radius = size * (1.02 + 3.5 * progress) + 3 * progress;
    ctx.globalAlpha = visibility * (1 - progress) ** 1.52 * 0.86;
    ctx.lineWidth = 0.72 + size * 0.055;
    ctx.strokeStyle = '#d2fff0';
    ctx.beginPath();
    ctx.ellipse(x, y, radius, 0.28 + radius * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (progress > 0.21 && size > 2.4) {
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 0.66, 0.27 + radius * 0.14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBubbles(time, transmission, rays, front, art = ctx) {
    art.save();
    for (const bubble of bubbles) {
      if (bubble.front !== front) continue;
      const age = (time + bubble.offset) % bubble.cycle;
      const popAge = age - bubble.hold - bubble.rise;
      if (popAge >= bubble.pop) continue;

      const travel = clamp(age - bubble.hold, 0, bubble.rise);
      const progress = travel / bubble.rise;
      const rise = (progress + bubbleAcceleration * Math.expm1(-progress / bubbleAcceleration)) / bubbleRiseScale;
      // Keep the takeoff point fixed once the bubble detaches from the leaf.
      const surfaceTime = time - Math.max(0, popAge);
      let sourceX = bubble.x;
      let sourceY = bubble.y;
      if (bubble.stem) {
        const { x, height, frequency, phase, style } = bubble.stem;
        const releaseTime = surfaceTime - travel;
        const sourceSway = rotalaSway(x, height * style.flexibility, releaseTime * frequency + phase, releaseTime);
        sourceX += sourceSway;
        sourceY += sourceSway ** 2 / height;
      }
      const sway = Math.sin(bubble.phase + travel * bubble.wobble) - Math.sin(bubble.phase);
      const x = sourceX + bubble.drift * rise + sway * (1.2 + 12 * rise);
      const surface = waterSurfaceY(x, surfaceTime);
      const y = sourceY + (surface - sourceY) * rise;
      const light = waterLightAt(x, y, rays);
      const visibility = (front ? 0.91 : 0.78) * Math.min(1, 0.47 + 0.48 * transmission + 0.27 * light);
      if (popAge >= 0) {
        if (art === ctx) drawBubbleRipple(x, surface, bubble.radius, popAge / bubble.pop, visibility);
        else drawGpuRipple(art, x, surface, bubble.radius, popAge / bubble.pop, visibility);
        continue;
      }

      const forming = Math.min(1, age / bubble.hold);
      const diameter = bubble.radius * (0.48 + 0.52 * forming + 0.15 * rise) * (60 / 26);
      const squeeze = Math.max(0, (rise - 0.95) / 0.05);
      const wobble = 0.10 * Math.sin(bubble.phase + travel * bubble.wobble * 1.54) * forming;
      const width = diameter * (1 + wobble + 0.22 * squeeze);
      const height = diameter * (1 - wobble - 0.29 * squeeze);
      art.globalAlpha = visibility * (0.38 + 0.62 * forming);
      art.drawImage(bubbleSprite, x - width / 2, y - height / 2, width, height);
    }
    art.restore();
  }

  function drawGroundShadows(transmission, rays) {
    // The flattened shadows move slowly enough to reuse between samples of the simulation.
    const sampledTick = game.tick - game.tick % 3;
    if (sampledTick !== groundShadowTick || groundShadowTexture !== plantShadowTexture) {
      const art = groundShadowArt;
      art.clearRect(0, 0, art.canvas.width, art.canvas.height);
      art.save();
      art.scale(0.5, 0.5);
      art.translate(0, -groundShadowTop);
      art.transform(1, 0, -0.28, 0.13, 0.28 * BED, 577 - 0.13 * BED);
      const time = sampledTick / STEPS_PER_SECOND;
      drawPlantFan(art, time, fernPlants, 0, rays, true);
      drawPlantFan(art, time, bucePlants, 0, rays, true);
      art.restore();
      groundShadowTick = sampledTick;
      groundShadowTexture = plantShadowTexture;
    }

    ctx.save();
    ctx.clip(sandOutline);
    ctx.globalAlpha = 0.27 * transmission;
    ctx.drawImage(groundShadowArt.canvas, 0, groundShadowTop, WIDTH, HEIGHT - groundShadowTop);
    for (const fish of game.fish) {
      const altitude = BED - fish.y;
      const proximity = clamp(1 - altitude / 183, 0, 1);
      if (proximity === 0) continue;
      const size = fishScale(fish) * speciesById.get(fish.species).size;
      const width = (50 + altitude * 0.23) * size;
      const depth = 11 + altitude * 0.12;
      const x = fish.x + altitude * 0.24;
      ctx.globalAlpha = transmission * proximity ** 1.55 * 0.52;
      ctx.drawImage(fishShadow.canvas, x - width / 2, 574 - depth / 2, width, depth);
    }
    ctx.restore();
  }

  const glowTrails = new WeakMap();

  function drawGlowWake(context, fish, species, size, time, palette) {
    const interval = .43 + (fish.id % 7) * .024;
    const step = Math.floor(time / interval + fish.id * .618);
    let trail = glowTrails.get(fish);
    if (!trail) {
      trail = { step: -1, motes: Array(5) };
      glowTrails.set(fish, trail);
    }
    if (step !== trail.step) {
      trail.step = step;
      const phase = step * 2.39996 + fish.id;
      const distance = (species.tailRoot - 8) * size;
      // Release into tank coordinates. The wake keeps drifting when the swimmer turns.
      trail.motes[step % 5] = {
        x: fish.x + distance * fish.facing * Math.cos(fish.pitch),
        y: fish.y + distance * Math.abs(fish.facing) * Math.sin(fish.pitch) + Math.sin(phase) * 3 * size,
        dx: -fish.facing * (4 + 3 * Math.cos(phase)), rise: 4 + 3 * Math.sin(phase),
        phase, start: time, life: 1.35 + .38 * Math.cos(phase * 1.27),
        radius: size * (1.15 + .35 * Math.sin(phase)), kind: step % 7,
      };
    }
    context.save();
    context.lineWidth = .7 * size;
    for (const mote of trail.motes) {
      if (!mote) continue;
      const age = time - mote.start;
      if (age < 0 || age >= mote.life) continue;
      const t = age / mote.life;
      const x = mote.x + mote.dx * age + Math.sin(mote.phase + age * 2) * age * 1.7;
      const y = mote.y - mote.rise * age;
      const r = mote.radius;
      context.globalAlpha = Math.sin(t * Math.PI) ** 1.2 * .85;
      context.drawImage(palette.bloom, x - r * 3.4, y - r * 3.4, r * 6.8, r * 6.8);
      if (context === tankGpu) continue;
      if (mote.kind === 0) {
        const ray = r * (1.4 + 2.5 * Math.sin(t * Math.PI) ** 4);
        shape(context, palette.core, p => {
          p.moveTo(x, y - ray);
          p.quadraticCurveTo(x, y, x + ray * .82, y);
          p.quadraticCurveTo(x, y, x, y + ray);
          p.quadraticCurveTo(x, y, x - ray * .82, y);
          p.quadraticCurveTo(x, y, x, y - ray);
        });
      } else if (mote.kind === 3 || mote.kind === 5) {
        context.strokeStyle = palette.light;
        context.beginPath();
        context.arc(x, y, r * (1 + .5 * t), -.9 * Math.PI, .68 * Math.PI);
        context.stroke();
      } else {
        ellipse(context, x, y, r * .73, r * .6, palette.core);
      }
    }
    context.restore();
  }

  function drawSwimmingFish(context, fish, species, reflection, canvasScale, time = 0) {
    const facing = fish.facing < 0 ? -1 : 1;
    const size = fishScale(fish) * species.size;
    const palette = glowPalettes[fish.glowColor];
    let emission = .8;
    if (palette && !reducedMotion.matches) {
      drawGlowWake(context, fish, species, size, time, palette);
      emission += .10 * Math.sin(time * 1.1 + fish.id) + .04 * Math.sin(time * .67 + fish.id * 1.8);
    }
    context.save();
    context.translate(fish.x, fish.y);
    context.rotate(fish.pitch * facing);
    context.scale(Math.max(0.13, Math.abs(fish.facing)) * size * facing, size);
    paintFish(context, species, fish.id, fish.colorVariant, fish.tail, fish.swimEffort, reflection, palette, emission, canvasScale * size, species.large && fish.adult);
    context.restore();
  }

  function drawPellets(context, food) {
    if (!pelletImage.complete || !pelletImage.naturalWidth) return;
    for (const pellet of food) {
      context.drawImage(pelletImage, pellet.x - 5, pellet.y - 4, 10, 8);
    }
  }

  function drawLitFish(time, transmission, rays, canvasScale) {
    for (const fish of game.fish) {
      const species = speciesById.get(fish.species);
      const facing = fish.facing < 0 ? -1 : 1;
      const light = waterLightAt(fish.x, fish.y, rays);
      const phase = time * 1.19 + fish.x * 0.051 + fish.y * 0.126;
      const drift = 29 * Math.sin(phase) + 9 * Math.sin(time * 0.92 - fish.x * 0.034);
      const reflection = { center: drift * facing, strength: transmission * (0.22 + 0.63 * light + (1 - fish.y / HEIGHT) * 0.11) };
      ctx.save();
      if (fish.surfaceRipple) {
        const { x, tick } = fish.surfaceRipple;
        const age = game.tick - tick;
        if (age < 48) {
          drawBubbleRipple(x, waterSurfaceY(x, tick / STEPS_PER_SECOND), 3.2, age / 48, 0.76 * transmission);
        }
      }
      if (fish.sandPuff) {
        const { x, y, tick } = fish.sandPuff;
        const age = game.tick - tick;
        if (age < 48) {
          const fade = age / 48;
          ctx.globalAlpha = (1 - fade) * transmission * 0.4;
          for (let mote = 0; mote < 5; mote++) {
            const phase = mote * 2.4 + fish.id;
            ellipse(ctx, x + Math.cos(phase) * (3 + 11 * fade), y - (3 + mote) * fade * 2,
              0.9 + 0.5 * Math.sin(phase), 0.7, '#d7c695');
          }
        }
      }
      ctx.globalAlpha = 1;
      drawSwimmingFish(ctx, fish, species, reflection, canvasScale, time);
      ctx.restore();
    }
  }

  function updateTankFishHover() {
    if (!tankPointer) return;
    const inMarine = tankPointer.surface === marine.canvas;
    const swimmers = inMarine ? marine.fish : game.fish;
    const profiles = inMarine ? marine.speciesById : speciesById;
    for (let index = swimmers.length - 1; index >= 0; index--) {
      const fish = swimmers[index];
      const species = profiles.get(fish.species);
      const size = fishScale(fish) * species.size;
      const angle = fish.pitch * (fish.facing < 0 ? -1 : 1);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const dx = tankPointer.x - fish.x;
      const dy = tankPointer.y - fish.y;
      const localX = dx * cos + dy * sin;
      const localY = -dx * sin + dy * cos;
      const radiusX = fishTileCenter * size * Math.max(0.13, Math.abs(fish.facing)) + 3;
      const radiusY = 21 * size + 3;
      if ((localX / radiusX) ** 2 + (localY / radiusY) ** 2 <= 1) {
        showFishTooltip(species, tankPointer);
        return;
      }
    }
    showFishTooltip(null, tankPointer);
  }

  const tankGpu = typeof FreshwaterGL === 'undefined' ? null : FreshwaterGL.create(canvas);
  let cachedScenery, backdrop, plantLayer, plantedForeground;
  const effectTiles = new Map();

  function effectTile(name, paint) {
    if (!effectTiles.has(name)) {
      const art = makeLightingLayer(64, 64);
      paint(art);
      effectTiles.set(name, art.canvas);
    }
    return effectTiles.get(name);
  }

  function drawGpuRipple(gpu, x, y, size, progress, opacity) {
    const tile = effectTile('ripple', art => {
      art.strokeStyle = '#d2fff0';
      art.lineWidth = 2;
      art.beginPath();
      art.arc(32, 32, 29, 0, Math.PI * 2);
      art.stroke();
    });
    const radius = size * (1.02 + 3.5 * progress) + 3 * progress;
    gpu.globalAlpha = opacity * (1 - progress) ** 1.52;
    gpu.drawImage(tile, x-radius, y-radius*.23, radius*2, radius*.46);
    gpu.globalAlpha = 1;
  }

  function drawGpuTank(w, h) {
    const gpu = tankGpu;
    const time = game.tick / STEPS_PER_SECOND;
    const transmission = .14 + .86 * (game.water / 100) ** 1.65;
    if (!gpu.begin(w, h, time, transmission)) return false;
    const rays = waterRays(time);
    if (cachedScenery !== scenery) {
      const art = makeLightingLayer(WIDTH, HEIGHT);
      art.drawImage(scenery, 0, 0);
      for (const stem of movingRotala) drawRotala(art, stem, 0);
      art.drawImage(hardscape, 0, woodLayerTop);
      const plants = makeLightingLayer(WIDTH, HEIGHT);
      drawAttachedPlants(plants, 0, 1, rays);
      plantLayer = plants.canvas;
      const sand = makeLightingLayer(foreground.width, foreground.height);
      sand.drawImage(foreground, 0, 0);
      sand.translate(0, -foregroundTop);
      sand.clip(sandOutline);
      sand.globalAlpha = .27;
      sand.transform(1, 0, -.28, .13, .28 * BED, 577 - .13 * BED);
      drawPlantFan(sand, 0, fernPlants, 0, rays, true);
      drawPlantFan(sand, 0, bucePlants, 0, rays, true);
      plantedForeground = sand.canvas;
      backdrop = art.canvas;
      cachedScenery = scenery;
    }
    gpu.landscape(backdrop, 1);
    gpu.landscape(plantLayer, 2);
    gpu.landscape(plantedForeground, 3, foregroundTop);
    const mote = effectTile('particle', art => ellipse(art, 32, 32, 28, 21, '#b4f0d9'));
    for (const p of particles) {
      const x = (p.x + time*p.speed + Math.sin(time*.33+p.phase)*11 + WIDTH) % WIDTH;
      const y = p.y + Math.cos(time*.42+p.phase)*(4+p.speed);
      gpu.globalAlpha = (.13+.17*transmission)*(.64+.36*Math.sin(p.phase+time*.68));
      gpu.drawImage(mote, x-p.radius, y-p.radius, 2*p.radius, 2*p.radius);
    }
    for (const fish of game.fish) {
      const altitude = BED - fish.y, proximity = clamp(1-altitude/183, 0, 1);
      if (!proximity) continue;
      const width = (50+altitude*.23)*fishScale(fish)*speciesById.get(fish.species).size;
      const depth = 11+altitude*.12;
      gpu.globalAlpha = transmission * proximity**1.55 * .52;
      gpu.drawImage(fishShadow.canvas, fish.x+altitude*.24-width/2, 574-depth/2, width, depth);
    }
    gpu.globalAlpha = 1;
    drawBubbles(time, transmission, rays, false, gpu);
    for (const fish of game.fish) {
      const species = speciesById.get(fish.species);
      if (species.large && fish.adult) requestAdultAtlas();
      if (!fishTexture) continue;
      const size = fishScale(fish)*species.size;
      const palette = glowPalettes[fish.glowColor];
      const sprite = species.id === 'guppy' && fish.id % 2 ? 1 : species.sprite;
      const artwork = fishArtwork(sprite, fish.colorVariant, palette, Boolean(species.large && fish.adult && adultAtlas));
      if (fish.surfaceRipple) {
        const age = game.tick-fish.surfaceRipple.tick;
        if (age < 48) drawGpuRipple(gpu, fish.surfaceRipple.x, waterSurfaceY(fish.surfaceRipple.x, time), 3.2, age/48, transmission);
      }
      if (fish.sandPuff) {
        const age = (game.tick-fish.sandPuff.tick)/48;
        if (age < 1) {
          gpu.globalAlpha = (1-age)*transmission*.4;
          for (let i=0;i<5;i++) gpu.drawImage(mote, fish.sandPuff.x+Math.cos(i*2.4+fish.id)*(3+11*age), fish.sandPuff.y-(3+i)*age*2, 2, 1.4);
          gpu.globalAlpha = 1;
        }
      }
      if (palette && !reducedMotion.matches) drawGlowWake(gpu, fish, species, size, time, palette);
      gpu.save();
      const facing = fish.facing < 0 ? -1 : 1;
      gpu.translate(fish.x, fish.y);
      gpu.rotate(fish.pitch*facing);
      gpu.scale(Math.max(.13, Math.abs(fish.facing))*size*facing, size);
      if (palette) gpu.drawImage(palette.bloom, -37, -17, 70, 34);
      gpu.highlight = transmission*(.2+.6*waterLightAt(fish.x, fish.y, rays))*(.55+.45*Math.sin(time+fish.x*.05));
      drawFishPose(gpu, artwork, species, { phase:fish.tail, strength:species.flex*fish.swimEffort, tailRoot:species.tailRoot }, Math.sin(fish.tail-2.45));
      gpu.restore();
    }
    drawBubbles(time, transmission, rays, true, gpu);
    drawPellets(gpu, game.food);
    const murk = (100-game.water)/100;
    if (murk) {
      const tint = effectTile('water', art => { art.fillStyle='#646c42'; art.fillRect(0, 0, 64, 64); });
      gpu.globalAlpha = murk*.76;
      gpu.drawImage(tint, 0, 0, WIDTH, HEIGHT);
    }
    const dirt = (100-game.clean)/100;
    if (dirt) {
      const stain = effectTile('stain', art => {
        const gradient = art.createRadialGradient(32, 32, 3, 32, 32, 32);
        gradient.addColorStop(0, '#3f4523ed'); gradient.addColorStop(.44, '#73723f76'); gradient.addColorStop(1, '#73723f00');
        art.fillStyle=gradient; art.fillRect(0, 0, 64, 64);
      });
      gpu.globalAlpha = dirt*.92;
      for (const {x, y, radius} of stains.slice(0, Math.ceil(stains.length*dirt)))
        gpu.drawImage(stain, x-radius, y-radius*.61, radius*2, radius*1.22);
    }
    gpu.globalAlpha = 1;
    gpu.flush();
    return true;
  }

  function drawTank() {
    const { width, height } = canvasSize;
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    if (tankGpu) {
      try { if (drawGpuTank(pixelWidth,pixelHeight)) return; }
      catch (error) { tankGpu.fail(error); }
    }
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.drawImage(scenery, 0, 0);
    const time = game.tick / STEPS_PER_SECOND;
    const transmission = 0.14 + 0.86 * (game.water / 100) ** 1.65;
    const rays = waterRays(time);
    drawWaterLighting(time, transmission, rays);
    ctx.save();
    ctx.lineCap = 'round';
    for (const stem of movingRotala) {
      const light = waterLightAt(stem.x + stem.lean, stem.y - stem.height * 0.67, rays);
      ctx.globalAlpha = 0.69 + 0.09 * transmission + 0.21 * light * transmission;
      drawRotala(ctx, stem, time);
    }
    ctx.restore();
    ctx.drawImage(hardscape, 0, woodLayerTop);
    drawAttachedPlants(ctx, time, transmission, rays);
    ctx.drawImage(foreground, 0, foregroundTop);
    drawSandLighting(time, transmission);
    drawGroundShadows(transmission, rays);
    drawWaterParticles(time, transmission);
    drawBubbles(time, transmission, rays, false);
    drawLitFish(time, transmission, rays, Math.max(pixelWidth / WIDTH, pixelHeight / HEIGHT));
    drawBubbles(time, transmission, rays, true);
    drawPellets(ctx, game.food);

    const murk = (100 - game.water) / 100;
    ctx.globalAlpha = murk * 0.76;
    ctx.fillStyle = '#646c42';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const dirt = (100 - game.clean) / 100;
    const visibleStains = Math.ceil(stains.length * dirt);
    ctx.globalAlpha = dirt * 0.92;
    for (let index = 0; index < visibleStains; index++) {
      const { x, y, radius } = stains[index];
      const stain = ctx.createRadialGradient(x, y, radius * 0.09, x, y, radius);
      stain.addColorStop(0, '#3f4523ed');
      stain.addColorStop(0.44, '#73723f76');
      stain.addColorStop(1, '#73723f00');
      ellipse(ctx, x, y, radius, radius * 0.61, stain, 0.38);
    }
    ctx.globalAlpha = 1;
  }

  let tap = null;

  function cancelTap() {
    tap = null;
  }

  window.addEventListener('pointerdown', () => {
    clearFishHover();
    if (tap) cancelTap();
  }, true);
  function movedTooFar(event) {
    return Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8;
  }

  for (const [surface, feed] of [
    [canvas, (x, y) => performCare('feed', x * WIDTH, y * HEIGHT)],
    [marine.canvas, marine.feed],
  ]) {
    surface.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
      surface.setPointerCapture(event.pointerId);
    });
    surface.addEventListener('pointermove', event => {
      if (tap?.id === event.pointerId && movedTooFar(event)) cancelTap();
      if (event.pointerType === 'mouse' && !event.buttons) {
        const rect = surface.getBoundingClientRect();
        tankPointer = {
          surface, clientX: event.clientX, clientY: event.clientY,
          x: (event.clientX - rect.left) * WIDTH / rect.width,
          y: (event.clientY - rect.top) * HEIGHT / rect.height,
        };
        updateTankFishHover();
      }
    });
    surface.addEventListener('pointerup', event => {
      if (tap?.id !== event.pointerId) return;
      const moved = movedTooFar(event);
      cancelTap();
      const rect = surface.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (!moved && x >= 0 && x <= 1 && y >= 0 && y <= 1 && !pageSuspended) feed(x, y);
    });
    for (const event of ['pointercancel', 'lostpointercapture']) {
      surface.addEventListener(event, pointer => {
        if (tap?.id === pointer.pointerId) cancelTap();
      });
    }
    surface.addEventListener('contextmenu', cancelTap);
    surface.addEventListener('wheel', cancelTap, { passive: true });
    surface.addEventListener('pointerleave', clearFishHover);
    surface.addEventListener('pointercancel', clearFishHover);
  }
  window.addEventListener('scroll', cancelTap, { capture: true, passive: true });
  window.addEventListener('scroll', event => {
    // Updating the shop can scroll its own list while the pointer stays over the tank.
    if (!tankPointer || event.target === window || event.target.contains?.(tankPointer.surface)) clearFishHover();
  }, { capture: true, passive: true });
  window.addEventListener('resize', clearFishHover);
  window.addEventListener('blur', clearFishHover);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') clearFishHover();
  });
  window.addEventListener('blur', cancelTap);

  let frameId = null;
  let lastFrame = null;
  let timeRemainder = 0;
  let pageSuspended = false;
  let away = true;

  function settleAbsence(now) {
    const summary = economy.catchUp(game, now, { speciesOrder, breed: !upgradingBreeding });
    upgradingBreeding = false;
    prepareSwimmers(summary.born);
    showReturn(summary);
    renderPanel();
    saveGame();
  }

  function refreshSleepingTab() {
    try {
      const latest = window.localStorage.getItem(SAVE_KEY);
      if (latest !== null && latest !== lastSnapshot) game = loadGame();
    } catch {
      storageAvailable = false;
    }
  }

  function frame(timestamp) {
    frameId = null;
    if (document.hidden || pageSuspended) return;
    MotionRuntime.frame(timestamp);
    const now = Date.now();
    if (!debugSession && lastFrame !== null && now - game.savedAt > 2000) {
      // A suspended computer may wake without a browser visibility event.
      settleAbsence(now);
      timeRemainder = 0;
    } else if (lastFrame !== null && !debugSession?.paused) {
      timeRemainder += Math.min(timestamp - lastFrame, 1000) * (debugSession?.speed ?? 1);
    }
    if (!debugSession) game.savedAt = Math.max(game.savedAt, now);
    lastFrame = timestamp;
    while (timeRemainder >= STEP_MS) {
      if (!stepGame(!aquariumView.hidden && timeRemainder < 2 * STEP_MS)) break;
      timeRemainder -= STEP_MS;
    }
    flushGameChanges();
    if (!aquariumView.hidden) {
      MotionRuntime.draw(drawTank);
    } else if (!marineView.hidden) {
      marine.render(timestamp, tankPointer?.surface === marine.canvas ? tankPointer : null);
    }
    updateTankFishHover();
    frameId = requestAnimationFrame(frame);
  }

  function resume() {
    if (ctx && frameId === null && !document.hidden && !pageSuspended) {
      if (away && !debugSession) {
        refreshSleepingTab();
        settleAbsence(Date.now());
      }
      away = false;
      frameId = requestAnimationFrame(frame);
    }
  }

  function pause() {
    if (away) return;
    away = true;
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    lastFrame = null;
    cancelTap();
    clearFishHover();
    swimRunner.cancel();
    marine.pause();
    saveGame();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else resume();
  });
  window.addEventListener('pagehide', () => {
    pageSuspended = true;
    pause();
  });
  window.addEventListener('pageshow', () => {
    pageSuspended = false;
    resume();
  });

  function setupSidebarTabs() {
    const tabs = [...document.querySelectorAll('.sidebar-tabs [role="tab"]')];
    function selectTab(selected) {
      clearFishHover();
      if (selected.id === 'shop-tab' && !saleOrder.hidden) {
        setSaleMode(false);
        renderPanel();
      }
      for (const tab of tabs) {
        const active = tab === selected;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
      }
      selected.focus();
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', event => {
        let next;
        switch (event.key) {
          case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
          case 'ArrowRight': next = (index + 1) % tabs.length; break;
          case 'Home': next = 0; break;
          case 'End': next = tabs.length - 1; break;
          default: return;
        }
        event.preventDefault();
        selectTab(tabs[next]);
      });
    });
  }

  buyTank.addEventListener('click', () => {
    if (!document.hidden && !pageSuspended && economy.buyTank(game)) commitAction('已在候展区新增一个小鱼缸。');
  });
  upgradeCapacity.addEventListener('click', () => {
    if (!document.hidden && !pageSuspended && economy.invest(game, 'capacity')) {
      commitAction(`已扩容，主鱼缸可容纳 ${game.capacity} 条鱼。`);
    }
  });
  document.getElementById('reserve-shop').addEventListener('click', () => document.getElementById('shop-tab').click());
  setupSidebarTabs();
  const galleryNav = document.getElementById('gallery-nav');
  const galleryLinks = [...galleryNav.querySelectorAll('.gallery-links a')];
  const galleryDrawer = document.getElementById('gallery-drawer');
  const galleryMenuToggle = document.getElementById('gallery-menu-toggle');
  const galleryMobileTitle = document.getElementById('gallery-mobile-title');
  const mobileNavigation = window.matchMedia('(max-width: 60rem)');

  function layoutGalleryNavigation() {
    if (mobileNavigation.matches) {
      galleryDrawer.append(galleryNav);
    } else {
      galleryDrawer.close();
      galleryDrawer.after(galleryNav);
    }
  }

  mobileNavigation.addEventListener('change', layoutGalleryNavigation);
  layoutGalleryNavigation();
  galleryMenuToggle.addEventListener('click', () => {
    clearFishHover();
    galleryDrawer.showModal();
    galleryMenuToggle.setAttribute('aria-expanded', 'true');
  });
  document.getElementById('gallery-menu-close').addEventListener('click', () => galleryDrawer.close());
  galleryDrawer.addEventListener('close', () => {
    if (galleryDrawer.open) return;
    galleryMenuToggle.setAttribute('aria-expanded', 'false');
    if (mobileNavigation.matches) galleryMenuToggle.focus({ preventScroll: true });
  });
  galleryDrawer.addEventListener('click', event => {
    if (event.target === galleryDrawer || event.target.closest('a[href]')) galleryDrawer.close();
  });

  function showGalleryView() {
    clearFishHover();
    cancelTap();
    swimRunner.cancel();
    marine.pause();
    const selected = galleryLinks.find(link => link.hash === location.hash) || galleryLinks[0];
    AquariumSound.visit(selected.hash);
    for (const link of galleryLinks) {
      const active = link === selected;
      document.getElementById(link.hash.slice(1)).hidden = !active;
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (selected.hash === '#aquarium' || selected.hash === '#reserve') {
      salePool = selected.hash === '#reserve' ? 'reserve' : 'fish';
      const list = salePool === 'reserve' ? reserveList : fishList;
      if (saleControls.parentElement !== list.parentElement) list.before(saleControls);
      renderSaleControls();
    }
    setText(galleryMobileTitle, selected.lastChild.textContent);
    galleryDrawer.close();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', showGalleryView);
  showGalleryView();
  setupExhibits();
  for (const species of SPECIES) appendShopItem(species);
  setText(stats.variety, `${SPECIES.length} 种`);
  for (const [action, control] of Object.entries(controls)) {
    control.button.addEventListener('click', () => performCare(action));
  }
  debugControls.toggle?.addEventListener('click', toggleDebug);
  debugControls.pause?.addEventListener('click', () => {
    if (!debugSession) return;
    swimRunner.cancel();
    debugSession.paused = !debugSession.paused;
    lastFrame = null;
    renderDebugPanel();
  });
  debugControls.step?.addEventListener('click', () => {
    if (!debugSession?.paused) return;
    for (let step = 0; step < STEPS_PER_SECOND; step++) stepGame();
    flushGameChanges();
  });
  debugControls.speed?.addEventListener('change', () => {
    if (!debugSession) return;
    debugSession.speed = Number(debugControls.speed.value);
    lastFrame = null;
  });
  debugControls.coins?.addEventListener('click', () => {
    if (!debugSession) return;
    game.coins += 100;
    setText(feedback, '调试进度已增加 100 金币。');
    renderPanel();
  });
  debugControls.growth?.addEventListener('click', () => {
    if (!debugSession) return;
    for (const fish of game.fish) {
      if (fish.adult) continue;
      fish.growth = 99.5;
      fish.health = 100;
      fish.hunger = 20;
    }
    setText(feedback, '幼鱼已接近长成，良好照料下再过一秒即可育成。');
    renderPanel();
  });
  debugControls.dirty?.addEventListener('click', () => {
    if (!debugSession) return;
    game.water = 25;
    game.clean = 25;
    setText(feedback, '调试水质和清洁度已降至 25%。');
    renderPanel();
  });
  renderPanel();
  resume();
})();
