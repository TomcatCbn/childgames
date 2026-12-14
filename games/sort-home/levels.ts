import type { ColorId, ShapeId } from './symbols';

/**
 * 「图形宝宝找家」关卡表。
 * - 中班（4–5 岁）：按一个特征分（形状 或 颜色）
 * - 大班（5–6 岁）：颜色 × 形状 两个特征都要对
 * 所有卡片由规则生成，数量与家园数严格对应，不需要手摆。
 */
export type Rule = 'shape' | 'color' | 'both';

export interface CardSpec {
  shape: ShapeId;
  color: ColorId;
}

export interface SortLevel {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  rule: Rule;
  shapes: ShapeId[];
  colors: ColorId[];
  cards: CardSpec[];
  parTimeSec: number;
}

export const RULE_LABEL: Record<Rule, string> = {
  shape: '按形状',
  color: '按颜色',
  both: '颜色×形状',
};

/** 按形状分：每个形状 each 张，颜色轮流换（颜色不一样没关系，形状一样就住一起） */
function dealShape(shapes: ShapeId[], colors: ColorId[], each: number): CardSpec[] {
  const out: CardSpec[] = [];
  for (let i = 0; i < each; i++) {
    shapes.forEach((shape, si) => out.push({ shape, color: colors[(i + si) % colors.length] }));
  }
  return out;
}

/** 按颜色分：每种颜色 each 张，形状轮流换 */
function dealColor(shapes: ShapeId[], colors: ColorId[], each: number): CardSpec[] {
  const out: CardSpec[] = [];
  for (let i = 0; i < each; i++) {
    colors.forEach((color, ci) => out.push({ shape: shapes[(i + ci) % shapes.length], color }));
  }
  return out;
}

/** 双特征：家园数 = 颜色数 × 形状数，每个家 each 张 */
function dealBoth(shapes: ShapeId[], colors: ColorId[], each: number): CardSpec[] {
  const out: CardSpec[] = [];
  for (const color of colors) {
    for (const shape of shapes) {
      for (let i = 0; i < each; i++) out.push({ shape, color });
    }
  }
  return out;
}

interface LevelSeed {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  rule: Rule;
  shapes: ShapeId[];
  colors: ColorId[];
  each: number;
  parTimeSec: number;
}

const SEEDS: LevelSeed[] = [
  {
    id: 'sort-01',
    name: '形状回家',
    difficulty: 0,
    rule: 'shape',
    shapes: ['circle', 'square', 'triangle'],
    colors: ['red', 'yellow', 'blue'],
    each: 1,
    tip: '点一个图形宝宝，再点它形状一样的家',
    parTimeSec: 25,
  },
  {
    id: 'sort-02',
    name: '形状回家·六个宝宝',
    difficulty: 1,
    rule: 'shape',
    shapes: ['circle', 'square', 'triangle'],
    colors: ['red', 'yellow', 'blue'],
    each: 2,
    tip: '颜色不一样没关系，形状一样就住一起',
    parTimeSec: 40,
  },
  {
    id: 'sort-03',
    name: '形状回家·九个宝宝',
    difficulty: 2,
    rule: 'shape',
    shapes: ['circle', 'square', 'triangle'],
    colors: ['red', 'yellow', 'blue'],
    each: 3,
    tip: '看清楚形状：圆形、方形、三角形',
    parTimeSec: 55,
  },
  {
    id: 'sort-04',
    name: '颜色回家',
    difficulty: 2,
    rule: 'color',
    shapes: ['circle', 'square', 'triangle'],
    colors: ['red', 'yellow', 'blue'],
    each: 2,
    tip: '这次不看形状，只看颜色：红、黄、蓝',
    parTimeSec: 40,
  },
  {
    id: 'sort-05',
    name: '颜色回家·九个宝宝',
    difficulty: 3,
    rule: 'color',
    shapes: ['circle', 'square', 'triangle', 'star'],
    colors: ['red', 'yellow', 'blue'],
    each: 3,
    tip: '形状各不相同，只看它们的颜色',
    parTimeSec: 55,
  },
  {
    id: 'sort-06',
    name: '颜色和形状都要对',
    difficulty: 3,
    rule: 'both',
    shapes: ['circle', 'triangle'],
    colors: ['red', 'blue'],
    each: 2,
    tip: '又红又圆，才住「红色圆形」的家',
    parTimeSec: 50,
  },
  {
    id: 'sort-07',
    name: '六个家·十二个宝宝',
    difficulty: 4,
    rule: 'both',
    shapes: ['circle', 'square', 'triangle'],
    colors: ['red', 'blue'],
    each: 2,
    tip: '先看颜色，再看形状，两个都对才行',
    parTimeSec: 75,
  },
  {
    id: 'sort-08',
    name: '九个家·大挑战',
    difficulty: 5,
    rule: 'both',
    shapes: ['circle', 'square', 'star'],
    colors: ['red', 'yellow', 'blue'],
    each: 1,
    tip: '九个家：三种颜色、三种形状，慢慢找',
    parTimeSec: 60,
  },
];

export const SORT_LEVELS: SortLevel[] = SEEDS.map((s) => ({
  ...s,
  cards:
    s.rule === 'shape'
      ? dealShape(s.shapes, s.colors, s.each)
      : s.rule === 'color'
        ? dealColor(s.shapes, s.colors, s.each)
        : dealBoth(s.shapes, s.colors, s.each),
}));
