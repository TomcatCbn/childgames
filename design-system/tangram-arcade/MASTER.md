# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Tangram Arcade
**Generated:** 2026-12-13 16:39:20
**Category:** Casual Puzzle Game

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#EC4899` | `--color-primary` |
| On Primary | `#000000` | `--color-on-primary` |
| Secondary | `#8B5CF6` | `--color-secondary` |
| On Secondary | `#000000` | `--color-on-secondary` |
| Accent/CTA | `#F59E0B` | `--color-accent` |
| On Accent/CTA | `#0F172A` | `--color-on-accent` |
| Background | `#FDF2F8` | `--color-background` |
| Foreground | `#0F172A` | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Card Foreground | `#0F172A` | `--color-card-foreground` |
| Muted | `#FDF4F8` | `--color-muted` |
| Muted Foreground | `#475569` | `--color-muted-foreground` |
| Border | `#FCE9F2` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| On Destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring | `#EC4899` | `--color-ring` |

**Color Notes:** Cheerful pink + reward gold

### Typography

- **Heading Font:** Baloo 2
- **Body Font:** Comic Neue
- **Mood:** kids, education, playful, friendly, colorful, learning
- **Google Fonts:** [Baloo 2 + Comic Neue](https://fonts.googleapis.com/css2?family=Baloo+2:wght@400;500;600;700&family=Comic+Neue:wght@300;400;700&display=swap)

**CSS Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=Baloo+2:wght@400;500;600;700&family=Comic+Neue:wght@300;400;700&display=swap');
```

### Spacing Variables

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: #F59E0B;
  color: #0F172A;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

/* Secondary Button */
.btn-secondary {
  background: transparent;
  color: #0F172A;
  border: 2px solid #EC4899;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  background: #FDF2F8;
  border-radius: 12px;
  padding: 24px;
  box-shadow: var(--shadow-md);
  transition: all 200ms ease;
  cursor: pointer;
}

.card:hover {
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
```

### Inputs

```css
.input {
  padding: 12px 16px;
  border: 1px solid #E2E8F0;
  border-radius: 8px;
  font-size: 16px;
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: #EC4899;
  outline: none;
  box-shadow: 0 0 0 3px #EC489920;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: white;
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Claymorphism

**Keywords:** Soft 3D, chunky, playful, toy-like, bubbly, thick borders (3-4px), double shadows, rounded (16-24px)

**Best For:** Educational apps, children's apps, SaaS platforms, creative tools, fun-focused, onboarding, casual games

**Key Effects:** Inner+outer shadows (subtle, no hard lines), soft press (200ms ease-out), fluffy elements, smooth transitions

### Page Pattern

**Pattern Name:** Hero + Testimonials + CTA

- **Conversion Strategy:** Social proof before CTA. Use a concise set of verified testimonials with photo, name, and role. CTA after social proof. Provide previous/next and pause controls; stop rotation on focus, hover, and reduced motion; announce slide position. Previous/next buttons and keyboard controls must expose every slide without dragging.
- **CTA Placement:** Hero (sticky) + Post-testimonials
- **Section Order:** Hero > Problem statement > Solution overview > Testimonials carousel > CTA

---

## Anti-Patterns (Do NOT Use)

- ❌ Muted colors
- ❌ Low energy

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile

---

## 实现约定（本仓库实际落地值）

设计系统给出的是方向，以下是代码里真正生效的值，改样式请改 `src/styles.css` 的 `@theme` 块。

### Token 映射

| 设计系统项 | 代码变量 | 值 |
|---|---|---|
| Primary | `--color-primary` | `#EC4899` |
| Secondary | `--color-secondary` | `#8B5CF6` |
| Accent | `--color-accent` | `#F59E0B` |
| Background | `--color-canvas` | `#FDF2F8` |
| Card | `--color-card` | `#FFFFFF` |
| Foreground | `--color-fg` | `#0F172A` |
| Muted text | `--color-muted-fg` | `#475569` |
| Border | `--color-line` | `#FCE9F2` |

深色模式在 `.dark` 下覆盖同名变量（canvas `#170F1C` / card `#241829`）。

### 黏土规范

- 圆角：卡片 20px（`--radius-clay`）、小控件 14px（`--radius-chip`）
- 描边：卡片 3px、小控件 2px，颜色用 `--color-line`
- 双层阴影：`--shadow-clay` = 内阴影 `inset -2px -2px 8px`（主色 8%）+ 外阴影 `4px 6px 16px`（墨色 10%）
- 按压：`translateY(2px)` + 内阴影，200ms `cubic-bezier(.34,1.56,.64,1)`
- 类名：`.clay` / `.clay-sm` / `.pressable`

### 字体

- 标题与数字：Baloo 2（仅 latin 子集，`@fontsource/baloo-2/latin-*.css`，本地打包零 CDN）
- 中文正文：系统栈（`PingFang SC` / `Microsoft YaHei` / `Noto Sans SC`），不自托管全量中文包
- 正文 16px / 行高 1.6；数字一律 `font-variant-numeric: tabular-nums`（`.num`）

### 七巧板 7 块配色

`#EC4899` `#8B5CF6` `#F59E0B` `#38BDF8` `#34D399` `#6366F1` `#FB7185`

每块带白色内描边，保证相邻不同色块在色觉异常下仍可区分边界，不依赖颜色单独传达信息。

### 否决项（已规避）

- 不用 emoji 当图标 → 全部手写 SVG 线条图标（`packages/ui/icons.tsx`）
- 不做 hover-only 交互 → 所有块可点击放入、键盘可完成全流程
- 不用 Google Fonts CDN → 局域网无外网也能正常显示
- 不用 0ms 状态切换 → 过渡 150–320ms，`prefers-reduced-motion` 下归零

### 拖拽与尺寸反馈规范（v2 补充）

- **积木盘 = 整副缩略版**：一个大正方形格子（viewBox `0 0 4 4`），7 块按经典正方形拼法（THUMB_LAYOUT 固定坐标）严丝合缝拼满，每块按真实几何大小占用——大三角(4 格)与小三角(1 格)面积差一眼可见。该布局已用布尔并集验证：无重叠、无缝隙、并集面积恰为 16。叠 4×4 淡网格（与画布同一尺寸语言，每格=1 面积单位）。已放置块保留 0.3 透明度的彩色填充 + 虚线边，仍能看清形状与大小。下方色块图例标注面积份数，键盘 `role=button` + Enter/Space 可放入，`.click()`(detail=0) 兼容程序化取块。不再用「每块各自一个小格」的旧布局。
- **尺寸参照**：画布铺 1 世界单位淡网格（strokeOpacity .16），4 单位加深（.26），每格=1 面积单位，玩家可数格估算。
- **抓取点偏移（grab offset）**：按下时记录 `grab = 手指世界坐标 - 块质心`，拖动与落位都用 `pose.x = 手指世界x - grab[0]` 补偿。块必须保持抓取点跟手，不能跳到手指正下方。
- **ghost 视野**：取外接圆直径 `2*radius` 而非旋转前 bbox，保证旋转任意角度不裁切。scale 必须从 `getScreenCTM()` 取。
- **落位预览**：预览与真实落位必须共用同一吸附函数（引擎 preview API），虚线块 + 吸附点圆圈，松手前可见。
- **视觉层次**：手指在画布内时跟随块完全淡出(opacity 0)，只留画布上的虚线落位预览与吸附点——避免出现第二个重影；在画布外恢复实心。
- **ghost 禁用一切 filter / drop-shadow**：跟随块只用纯色 + 白色描边表达「浮起」，`filter: none`（CSS 与内联 style 都显式设）。原因：ghost 容器取外接圆视野约 389px 大 + `translate3d` 合成层，部分手机 WebView（微信 X5、旧 Chrome、某些 Android 内核）在此条件下渲染 `drop-shadow` 会把整层画成**黑色圆晕**——用户表现为「拖拽时一个大黑圈、完全看不清其他」。连主题色浅柔阴影也不能用，桌面正常不代表手机正常。同时给 `[data-thumb]`/`.board-piece`/`.ghost-piece` 加 `-webkit-touch-callout:none` + `user-select:none` 防长按放大镜抢走拖拽。跟随块不要挂 `pop-in`（transform 会覆盖跟手定位）。
- **入口页缓存必须 no-store**：手机浏览器会缓存旧 `index.html`，改版后仍加载含黑圈的旧 JS/CSS（旧 CSS 文件名甚至已从 dist 删除，浏览器内存里还在用）。服务端对所有 `text/html` 响应经 `onSend` hook 强制 `cache-control: no-store`。另加版本守卫：`/api/version` 返回 dist/index.html 中的构建 hash，前端 `versionGuard.ts` 比对自己 `<script src>` 的 hash，不一致即 `location.reload()` 一次（sessionStorage 防死循环），确保缓存旧页面的用户能自动升级到新版。
- **震动**：仅"未吸附→吸附"边沿震一次(12ms)，落位 18ms；不持续震。
- **性能**：pointermove 直接写 ghost DOM transform，rAF 节流预览计算，避免每次事件 setState 触发全树重渲染。
- 无障碍底线：保留点选放入 + 键盘全流程（WCAG 2.2 Dragging Movements），拖动不是唯一路径。
