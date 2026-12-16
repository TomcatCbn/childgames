import { hashString, mulberry32, shuffle } from '@sdk/random';

/**
 * 「补缺小工匠」关卡与题目。
 *
 * 两类题：
 * - half（对称配对）：给出一个图案的左半边，从 3–4 个「右半边」里选出和左边一模一样的那一半
 *   （蝴蝶 → 房子 → 小树 → 小花，差异从「几颗点/几扇窗」到「颜色 + 花纹」组合）；
 * - brick（补墙缺块）：一面按「列看颜色、行看花纹」排好的砖墙缺了一块，
 *   从选项里选出颜色和花纹都对的那块砖（先单看颜色，再颜色+花纹两个维度）。
 *
 * 所有颜色写死具体色值（SVG 呈现属性里不引用 CSS 变量）。
 */

export type Tone = 'pink' | 'purple' | 'blue' | 'green' | 'yellow' | 'red';

export const TONE: Record<Tone, { fill: string; stroke: string; label: string }> = {
  pink: { fill: '#f472b6', stroke: '#be185d', label: '粉色' },
  purple: { fill: '#a78bfa', stroke: '#6d28d9', label: '紫色' },
  blue: { fill: '#60a5fa', stroke: '#1d4ed8', label: '蓝色' },
  green: { fill: '#4ade80', stroke: '#15803d', label: '绿色' },
  yellow: { fill: '#fbbf24', stroke: '#b45309', label: '黄色' },
  red: { fill: '#f87171', stroke: '#b91c1c', label: '红色' },
};

export type Motif = 'solid' | 'dots' | 'stripes';

export const MOTIF_LABEL: Record<Motif, string> = {
  solid: '实心',
  dots: '点点',
  stripes: '条纹',
};

export type FigKind = 'butterfly' | 'house' | 'tree' | 'flower';

export interface FigureSpec {
  kind: FigKind;
  /** 主体颜色（翅膀 / 墙 / 树叶 / 花瓣） */
  color: Tone;
  /** 点缀颜色（圆点 / 屋顶 / 果子 / 花心） */
  accent: Tone;
  /** 每边的小装饰数量：圆点 / 窗 / 果子（小花不用） */
  spots: number;
  label: string;
}

export interface BrickCell {
  color: Tone;
  motif: Motif;
}

export interface HalfRound {
  kind: 'half';
  answer: FigureSpec;
  options: FigureSpec[];
}

export interface BrickRound {
  kind: 'brick';
  cols: number;
  rows: number;
  /** 行优先：cells[r * cols + c] */
  cells: BrickCell[];
  missing: number;
  options: BrickCell[];
}

export type PatchRound = HalfRound | BrickRound;

export interface PatchLevel {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  /** 页头副标题 */
  subtitle: string;
  rounds: PatchRound[];
  parTimeSec: number;
}

export function brickDesc(cell: BrickCell): string {
  return `${TONE[cell.color].label}${MOTIF_LABEL[cell.motif]}砖`;
}

const f = (kind: FigKind, color: Tone, accent: Tone, spots: number, label: string): FigureSpec => ({
  kind,
  color,
  accent,
  spots,
  label,
});

const COLORS3: Tone[] = ['red', 'yellow', 'blue'];

interface BrickSeed {
  cols: number;
  rows: number;
  colors: Tone[];
  motifs: Motif[];
  missing: number;
  options: number;
}

function buildBrickRound(seed: BrickSeed, rng: () => number): BrickRound {
  const { cols, rows, colors, motifs, missing, options: optionCount } = seed;
  const cells: BrickCell[] = Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    return { color: colors[c % colors.length], motif: motifs[r % motifs.length] };
  });
  const correct = cells[missing];
  const cands: BrickCell[] = [];
  const push = (c: BrickCell) => {
    if (cands.length >= optionCount - 1) return;
    if (c.color === correct.color && c.motif === correct.motif) return;
    if (cands.some((x) => x.color === c.color && x.motif === c.motif)) return;
    cands.push(c);
  };
  // 干扰项先放「颜色对、花纹错」和「花纹对、颜色错」，不够再补两个都错的
  for (const m of motifs) if (m !== correct.motif) push({ color: correct.color, motif: m });
  for (const c of colors) if (c !== correct.color) push({ color: c, motif: correct.motif });
  for (const c of colors) for (const m of motifs) push({ color: c, motif: m });
  return {
    kind: 'brick',
    cols,
    rows,
    cells,
    missing,
    options: shuffle([correct, ...cands.slice(0, optionCount - 1)], rng),
  };
}

function halfLevel(
  id: string,
  name: string,
  difficulty: number,
  tip: string,
  parTimeSec: number,
  rawRounds: (Omit<HalfRound, 'kind' | 'options'> & { options: FigureSpec[] })[],
): PatchLevel {
  const rounds: PatchRound[] = rawRounds.map((r, i) => ({
    kind: 'half' as const,
    answer: r.answer,
    options: shuffle(r.options, mulberry32(hashString(`${id}:${i}`))),
  }));
  return {
    id,
    name,
    difficulty,
    tip,
    subtitle: '找一找对称的另一半',
    rounds,
    parTimeSec,
  };
}

function brickLevel(
  id: string,
  name: string,
  difficulty: number,
  tip: string,
  subtitle: string,
  parTimeSec: number,
  seeds: BrickSeed[],
): PatchLevel {
  return {
    id,
    name,
    difficulty,
    tip,
    subtitle,
    rounds: seeds.map((s, i) => buildBrickRound(s, mulberry32(hashString(`${id}:${i}`)))),
    parTimeSec,
  };
}

export const PATCH_LEVELS: PatchLevel[] = [
  halfLevel('patch-01', '蝴蝶的翅膀', 0, '看左边的翅膀：有几个点点？什么颜色？右边也要一模一样。', 45, [
    {
      answer: f('butterfly', 'pink', 'yellow', 2, '粉色蝴蝶（有 2 个圆点）'),
      options: [
        f('butterfly', 'pink', 'yellow', 2, '粉色蝴蝶（有 2 个圆点）'),
        f('butterfly', 'purple', 'yellow', 2, '紫色蝴蝶（有 2 个圆点）'),
        f('butterfly', 'pink', 'yellow', 1, '粉色蝴蝶（有 1 个圆点）'),
      ],
    },
    {
      answer: f('butterfly', 'purple', 'yellow', 3, '紫色蝴蝶（有 3 个圆点）'),
      options: [
        f('butterfly', 'purple', 'yellow', 3, '紫色蝴蝶（有 3 个圆点）'),
        f('butterfly', 'purple', 'yellow', 2, '紫色蝴蝶（有 2 个圆点）'),
        f('butterfly', 'pink', 'yellow', 3, '粉色蝴蝶（有 3 个圆点）'),
      ],
    },
    {
      answer: f('butterfly', 'yellow', 'red', 1, '黄色蝴蝶（有 1 个圆点）'),
      options: [
        f('butterfly', 'yellow', 'red', 1, '黄色蝴蝶（有 1 个圆点）'),
        f('butterfly', 'green', 'red', 1, '绿色蝴蝶（有 1 个圆点）'),
        f('butterfly', 'yellow', 'red', 3, '黄色蝴蝶（有 3 个圆点）'),
      ],
    },
  ]),
  halfLevel('patch-02', '小房子的窗户', 1, '墙的颜色、屋顶的颜色、每边几扇窗，都要和左边对得上。', 55, [
    {
      answer: f('house', 'blue', 'red', 2, '蓝色墙、红色屋顶的小房子（每边 2 扇窗）'),
      options: [
        f('house', 'blue', 'red', 2, '蓝色墙、红色屋顶的小房子（每边 2 扇窗）'),
        f('house', 'blue', 'yellow', 2, '蓝色墙、黄色屋顶的小房子（每边 2 扇窗）'),
        f('house', 'blue', 'red', 1, '蓝色墙、红色屋顶的小房子（每边 1 扇窗）'),
      ],
    },
    {
      answer: f('house', 'yellow', 'blue', 1, '黄色墙、蓝色屋顶的小房子（每边 1 扇窗）'),
      options: [
        f('house', 'yellow', 'blue', 1, '黄色墙、蓝色屋顶的小房子（每边 1 扇窗）'),
        f('house', 'yellow', 'green', 1, '黄色墙、绿色屋顶的小房子（每边 1 扇窗）'),
        f('house', 'yellow', 'blue', 2, '黄色墙、蓝色屋顶的小房子（每边 2 扇窗）'),
      ],
    },
    {
      answer: f('house', 'pink', 'purple', 2, '粉色墙、紫色屋顶的小房子（每边 2 扇窗）'),
      options: [
        f('house', 'pink', 'purple', 2, '粉色墙、紫色屋顶的小房子（每边 2 扇窗）'),
        f('house', 'pink', 'purple', 1, '粉色墙、紫色屋顶的小房子（每边 1 扇窗）'),
        f('house', 'yellow', 'purple', 2, '黄色墙、紫色屋顶的小房子（每边 2 扇窗）'),
      ],
    },
  ]),
  halfLevel('patch-03', '小树的果子', 1, '数一数左边每边有几颗果子，再看看是什么颜色。', 55, [
    {
      answer: f('tree', 'green', 'red', 2, '绿色小树（每边 2 颗红果子）'),
      options: [
        f('tree', 'green', 'red', 2, '绿色小树（每边 2 颗红果子）'),
        f('tree', 'green', 'red', 3, '绿色小树（每边 3 颗红果子）'),
        f('tree', 'green', 'yellow', 2, '绿色小树（每边 2 颗黄果子）'),
      ],
    },
    {
      answer: f('tree', 'green', 'yellow', 1, '绿色小树（每边 1 颗黄果子）'),
      options: [
        f('tree', 'green', 'yellow', 1, '绿色小树（每边 1 颗黄果子）'),
        f('tree', 'green', 'yellow', 2, '绿色小树（每边 2 颗黄果子）'),
        f('tree', 'green', 'red', 1, '绿色小树（每边 1 颗红果子）'),
      ],
    },
    {
      answer: f('tree', 'green', 'purple', 3, '绿色小树（每边 3 颗紫果子）'),
      options: [
        f('tree', 'green', 'purple', 3, '绿色小树（每边 3 颗紫果子）'),
        f('tree', 'green', 'purple', 2, '绿色小树（每边 2 颗紫果子）'),
        f('tree', 'green', 'red', 3, '绿色小树（每边 3 颗红果子）'),
      ],
    },
  ]),
  halfLevel('patch-04', '小花找另一半', 2, '花瓣的颜色和花心的颜色都要一样，四个选项里只有一个是对的。', 65, [
    {
      answer: f('flower', 'pink', 'yellow', 0, '粉色花瓣、黄色花心的小花'),
      options: [
        f('flower', 'pink', 'yellow', 0, '粉色花瓣、黄色花心的小花'),
        f('flower', 'purple', 'yellow', 0, '紫色花瓣、黄色花心的小花'),
        f('flower', 'pink', 'red', 0, '粉色花瓣、红色花心的小花'),
        f('flower', 'blue', 'yellow', 0, '蓝色花瓣、黄色花心的小花'),
      ],
    },
    {
      answer: f('flower', 'purple', 'yellow', 0, '紫色花瓣、黄色花心的小花'),
      options: [
        f('flower', 'purple', 'yellow', 0, '紫色花瓣、黄色花心的小花'),
        f('flower', 'purple', 'red', 0, '紫色花瓣、红色花心的小花'),
        f('flower', 'pink', 'yellow', 0, '粉色花瓣、黄色花心的小花'),
        f('flower', 'purple', 'blue', 0, '紫色花瓣、蓝色花心的小花'),
      ],
    },
    {
      answer: f('flower', 'blue', 'pink', 0, '蓝色花瓣、粉色花心的小花'),
      options: [
        f('flower', 'blue', 'pink', 0, '蓝色花瓣、粉色花心的小花'),
        f('flower', 'blue', 'yellow', 0, '蓝色花瓣、黄色花心的小花'),
        f('flower', 'green', 'pink', 0, '绿色花瓣、粉色花心的小花'),
        f('flower', 'blue', 'red', 0, '蓝色花瓣、红色花心的小花'),
      ],
    },
  ]),
  brickLevel(
    'patch-05',
    '砖墙缺一块',
    2,
    '看这一列都是什么颜色：缺的那块砖，要和这一列一样。',
    '看颜色，补上缺的砖',
    55,
    [
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid'], missing: 6, options: 3 },
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid'], missing: 4, options: 3 },
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid'], missing: 11, options: 3 },
    ],
  ),
  brickLevel(
    'patch-06',
    '花纹也要对',
    3,
    '每一列颜色轮流，每一行花纹轮流：颜色和花纹都要对上。',
    '看颜色和花纹补砖',
    70,
    [
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid', 'dots'], missing: 5, options: 3 },
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid', 'dots'], missing: 10, options: 3 },
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid', 'dots'], missing: 2, options: 3 },
    ],
  ),
  brickLevel(
    'patch-07',
    '颜色和花纹都对',
    4,
    '颜色有三种、花纹也有三种：先看列的颜色，再看行的花纹。',
    '颜色 × 花纹，缺哪块？',
    85,
    [
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid', 'dots', 'stripes'], missing: 6, options: 4 },
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid', 'dots', 'stripes'], missing: 1, options: 4 },
      { cols: 4, rows: 3, colors: COLORS3, motifs: ['solid', 'dots', 'stripes'], missing: 9, options: 4 },
    ],
  ),
  brickLevel(
    'patch-08',
    '补墙大挑战',
    5,
    '墙更大、行更多了：一列一列看颜色，一行一行看花纹。',
    '一大面墙，找出缺的那块砖',
    100,
    [
      { cols: 4, rows: 4, colors: COLORS3, motifs: ['solid', 'dots', 'stripes'], missing: 9, options: 4 },
      { cols: 4, rows: 4, colors: COLORS3, motifs: ['solid', 'dots', 'stripes'], missing: 3, options: 4 },
      { cols: 4, rows: 4, colors: COLORS3, motifs: ['solid', 'dots', 'stripes'], missing: 14, options: 4 },
    ],
  ),
];

export function correctBrick(round: BrickRound): BrickCell {
  return round.cells[round.missing];
}
