import { hashString, mulberry32, shuffle } from '@sdk/random';

/**
 * 「故事接龙」题库：每个故事是一组有先后逻辑的图卡。
 * 数字化改编去掉了实体骰子，把「掷出来的图卡编故事」变成「把打乱的图卡排成有顺序的故事」，
 * 这样对错可判断、可以自动结算；排对后把故事句子读给孩子听，再请他讲给大人听。
 * 图卡只用常见 emoji（Emoji 12 之前），老设备也能显示。
 */
export interface StoryLevel {
  id: string;
  name: string;
  difficulty: number;
  /** 正确顺序的图案 */
  panels: string[];
  /** 排对后出现的故事句子 */
  caption: string;
  tip: string;
  parTimeSec: number;
}

export const STORY_LEVELS: StoryLevel[] = [
  {
    id: 'story-01',
    name: '煎鸡蛋',
    difficulty: 1,
    panels: ['🥚', '🍳', '😋'],
    caption: '先打一个鸡蛋，放进锅里煎一煎，香喷喷的煎蛋做好啦，啊呜一口吃掉！',
    tip: '点一张图卡放进第一个格子，再点下一张',
    parTimeSec: 30,
  },
  {
    id: 'story-02',
    name: '小鸭长大了',
    difficulty: 1,
    panels: ['🥚', '🐣', '🦆'],
    caption: '鸭蛋裂开了，钻出一只毛茸茸的小鸭；小鸭一天天长大，变成了大鸭子。',
    tip: '想一想：谁最先出现，谁最后出现？',
    parTimeSec: 30,
  },
  {
    id: 'story-03',
    name: '小鸡出壳',
    difficulty: 2,
    panels: ['🥚', '🐣', '🐤', '🐔'],
    caption: '鸡蛋裂开，小鸡钻出来了；小鸡一天天长大，变成了一只大鸡。',
    tip: '四张图卡，按先后的顺序排一排',
    parTimeSec: 40,
  },
  {
    id: 'story-04',
    name: '苹果树',
    difficulty: 2,
    panels: ['🌱', '🌳', '🌸', '🍎'],
    caption: '春天，小苗长成了大树，大树上开满了花，秋天结出了红红的苹果。',
    tip: '小苗怎样一步步结出苹果？',
    parTimeSec: 45,
  },
  {
    id: 'story-05',
    name: '小兔的胡萝卜',
    difficulty: 3,
    panels: ['🌱', '🥕', '🐰', '😋'],
    caption: '小苗长出了胡萝卜，小兔用力拔呀拔，拔出一根大胡萝卜，吃得真香！',
    tip: '排好后，把故事讲给身边的大人听',
    parTimeSec: 45,
  },
  {
    id: 'story-06',
    name: '堆雪人',
    difficulty: 3,
    panels: ['❄️', '⛄', '☀️', '💧'],
    caption: '下雪了，堆一个大雪人；太阳出来了，雪人慢慢融化，变成了一摊水。',
    tip: '雪人最怕什么？想想它后来怎么了',
    parTimeSec: 45,
  },
  {
    id: 'story-07',
    name: '白天和黑夜',
    difficulty: 4,
    panels: ['🌅', '☀️', '🌇', '🌙'],
    caption: '清晨，太阳从东边升起；中午，太阳升得高高的；傍晚，太阳落山了；天黑了，月亮出来了。',
    tip: '太阳一天里是怎样走的？',
    parTimeSec: 50,
  },
  {
    id: 'story-08',
    name: '天空变脸',
    difficulty: 4,
    panels: ['☀️', '⛅', '☁️', '🌧️', '🌈'],
    caption: '太阳躲进了云里，云越聚越厚，下起了雨；雨停了，天上出现了一道彩虹。',
    tip: '五张图卡：天气是怎么一点点变的？',
    parTimeSec: 60,
  },
  {
    id: 'story-09',
    name: '小树的一年',
    difficulty: 5,
    panels: ['🌱', '🌸', '🍎', '🍂', '❄️'],
    caption: '春天，小树发芽开花；秋天，枝头结出果子；叶子一片片落下；冬天到了，下起了雪。',
    tip: '小树走过一年四季，哪张在最前面？',
    parTimeSec: 70,
  },
];

export interface StoryCard {
  uid: string;
  emoji: string;
  /** 这张卡在正确顺序里的位置（0 起） */
  pos: number;
}

/** 洗牌，并保证不会一上来就是正确顺序；同一关同一 salt 结果稳定 */
export function buildStoryDeck(level: StoryLevel, salt = 0): StoryCard[] {
  const rng = mulberry32(hashString(`${level.id}:${salt}`));
  const ids = level.panels.map((_, i) => i);
  let order = ids.slice();
  for (let tries = 0; tries < 10; tries++) {
    order = shuffle(ids, rng);
    if (order.some((v, i) => v !== i)) break;
  }
  return order.map((pos) => ({ uid: `p${pos}`, emoji: level.panels[pos], pos }));
}
