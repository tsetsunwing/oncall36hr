/**
 * tokens.json → tokens.css。
 * 新畫面只用 --ui-*；--g-* 同舊 src/app/tokens.css 名稱係別名，數值唔改。
 */
import tokens from './tokens.json';

export interface TokenDecl {
  name: string;
  value: string;
  group: string;
}

function px(n: number): string {
  return `${String(n)}px`;
}

function num(n: number): string {
  return String(n);
}

function decl(group: string, name: string, value: string): TokenDecl {
  return { group, name, value };
}

/** 全部自訂屬性（順序穩定）。別名用 var()，色號只出現一次。 */
export function tokenDeclarations(): TokenDecl[] {
  const c = tokens.color;
  const r = tokens.radius;
  const s = tokens.space;
  const t = tokens.type;
  const sh = tokens.shadow;
  const layout = tokens.layout;
  const z = tokens.zIndex;
  const m = tokens.monitor;
  const out: TokenDecl[] = [];

  const push = (group: string, name: string, value: string) => {
    out.push(decl(group, name, value));
  };

  push('font', '--ui-font-sans', tokens.font.sans);
  push('font', '--ui-fw-regular', num(tokens.font.weightRegular));
  push('font', '--ui-fw-medium', num(tokens.font.weightMedium));
  push('font', '--ui-fw-semibold', num(tokens.font.weightSemibold));
  push('font', '--ui-fw-bold', num(tokens.font.weightBold));
  push('font', '--ui-lh-tight', num(tokens.font.lineHeightTight));
  push('font', '--ui-lh-body', num(tokens.font.lineHeightBody));

  push('type', '--ui-fs-chip', px(t.chip));
  push('type', '--ui-fs-badge', px(t.badge));
  push('type', '--ui-fs-ref', px(t.ref));
  push('type', '--ui-fs-caption', px(t.caption));
  push('type', '--ui-fs-label', px(t.label));
  push('type', '--ui-fs-body', px(t.body));
  push('type', '--ui-fs-title', px(t.title));
  push('type', '--ui-fs-hud-clock', px(t.hudClock));
  push('type', '--ui-fs-hud-muted', px(t.hudMuted));
  push('type', '--ui-fs-need', px(t.need));
  push('type', '--ui-fs-dock', px(t.dock));
  push('type', '--ui-fs-confirm', px(t.confirmOrder));
  push('type', '--ui-fs-cta', px(t.cta));
  push('type', '--ui-fs-display', px(t.display));
  push('type', '--ui-fs-start-title', px(t.startTitle));
  push('type', '--ui-fs-setup-title', px(t.setupTitle));
  push('type', '--ui-fs-monitor-value', px(t.monitorValue));
  push('type', '--ui-fs-monitor-label', px(t.monitorLabel));

  push('color', '--ui-bg', c.bg);
  push('color', '--ui-bg-setup', c.bgSetup);
  push('color', '--ui-bg-start', c.bgStart);
  push('color', '--ui-surface', c.surface);
  push('color', '--ui-surface-solid', c.surfaceSolid);
  push('color', '--ui-surface-card', c.surfaceCard);
  push('color', '--ui-surface-hud', c.surfaceHud);
  push('color', '--ui-surface-glass', c.surfaceGlass);
  push('color', '--ui-surface-need', c.surfaceNeed);
  push('color', '--ui-surface-float', c.surfaceFloat);
  push('color', '--ui-surface-start', c.surfaceStartPanel);
  push('color', '--ui-text', c.text);
  push('color', '--ui-text-hud', c.textHud);
  push('color', '--ui-text-need', c.textNeed);
  push('color', '--ui-text-strong', c.textStrong);
  push('color', '--ui-text-on-accent', c.onAccent);
  push('color', '--ui-muted', c.muted);
  push('color', '--ui-muted-hud', c.mutedHud);
  push('color', '--ui-faint', c.faint);
  push('color', '--ui-faint-setup', c.faintSetup);
  push('color', '--ui-line', c.line);
  push('color', '--ui-line-strong', c.lineStrong);
  push('color', '--ui-line-filter', c.lineFilter);
  push('color', '--ui-teal', c.teal);
  push('color', '--ui-teal-soft', c.tealSoft);
  push('color', '--ui-teal-soft-selected', c.tealSoftSelected);
  push('color', '--ui-teal-soft-menu', c.tealSoftMenu);
  push('color', '--ui-teal-soft-preview', c.tealSoftPreview);
  push('color', '--ui-teal-border', c.teal);
  push('color', '--ui-teal-border-start', c.tealBorderStart);
  push('color', '--ui-zone-selected', c.zoneSelected);
  push('color', '--ui-speed-selected', c.speedSelected);
  push('color', '--ui-dose-blue', c.doseBlue);
  push('color', '--ui-chip-bg', c.chipBg);
  push('color', '--ui-chip-idle', c.chipIdle);
  push('color', '--ui-chip-border', c.chipBorder);
  push('color', '--ui-chip-text', c.chipText);
  push('color', '--ui-white', c.white);
  push('color', '--ui-white-08', c.white08);
  push('color', '--ui-white-45', c.white45);
  push('color', '--ui-white-85', c.white85);
  push('color', '--ui-bed-label-bg', c.bedLabelBg);
  push('color', '--ui-need-track', c.needTrack);

  push('tone', '--ui-tone-neutral-fg', c.chipText);
  push('tone', '--ui-tone-neutral-bg', c.chipBg);
  push('tone', '--ui-tone-info-fg', c.teal);
  push('tone', '--ui-tone-info-bg', c.tealSoft);
  push('tone', '--ui-tone-warn-fg', c.warn);
  push('tone', '--ui-tone-warn-bg', c.warnSoft);
  push('tone', '--ui-marker-tube', c.markerTube);
  push('tone', '--ui-marker-oxygen', c.markerOxygen);
  push('tone', '--ui-marker-line', c.markerLine);
  push('tone', '--ui-marker-iv', c.markerIv);
  push('tone', '--ui-marker-art', c.markerArt);
  push('tone', '--ui-tone-danger-fg', c.gradeH);
  push('tone', '--ui-tone-danger-bg', c.gradeHSoft);
  push('tone', '--ui-tone-success-fg', c.ok);
  push('tone', '--ui-tone-success-bg', c.okSoft);
  push('tone', '--ui-tone-critical-fg', c.dock.resus);
  push('tone', '--ui-tone-critical-bg', c.dock.resusSoft);

  push('mews', '--ui-mews-low', c.mewsOk);
  push('mews', '--ui-mews-low-bg', c.mewsOkSoft);
  push('mews', '--ui-mews-low-chip', c.mewsOkChip);
  push('mews', '--ui-mews-mid', c.warn);
  push('mews', '--ui-mews-mid-bg', c.warnSoft);
  push('mews', '--ui-mews-mid-chip', c.mewsWarnChip);
  push('mews', '--ui-mews-high', c.gradeH);
  push('mews', '--ui-mews-high-bg', c.gradeHSoft);
  push('mews', '--ui-mews-high-chip', c.mewsHighChip);

  push('flag', '--ui-flag-h', 'var(--ui-tone-danger-fg)');
  push('flag', '--ui-flag-h-bg', 'var(--ui-tone-danger-bg)');
  push('flag', '--ui-flag-l', c.gradeL);
  push('flag', '--ui-flag-l-bg', c.gradeLSoft);
  push('flag', '--ui-flag-n', c.muted);
  push('flag', '--ui-flag-n-bg', c.chipBg);
  push('flag', '--ui-flag-latest-border', c.text);
  push('flag', '--ui-flag-latest-width', tokens.lineWidth.latestFlag);

  const routes = [
    ['po', c.route.PO],
    ['iv', c.route.IV],
    ['ivf', c.route.IVF],
    ['im', c.route.IM],
    ['sc', c.route.SC],
    ['neb', c.route.NEB],
    ['sl', c.route.SL],
  ] as const;
  for (const [id, pair] of routes) {
    push('route', `--ui-route-${id}`, pair.fg);
    push('route', `--ui-route-${id}-bg`, pair.bg);
  }

  const badges = [
    ['haem', c.badge.haem],
    ['biochem', c.badge.biochem],
    ['xray', c.badge.xray],
    ['poct', c.badge.poct],
  ] as const;
  for (const [id, pair] of badges) {
    push('badge', `--ui-badge-${id}`, pair.fg);
    push('badge', `--ui-badge-${id}-bg`, pair.bg);
  }

  push('dock', '--ui-dock-observe', c.dock.observe);
  push('dock', '--ui-dock-tests', c.dock.tests);
  push('dock', '--ui-dock-treat', c.dock.treat);
  push('dock', '--ui-dock-resus', c.dock.resus);
  push('dock', '--ui-dock-chat', c.dock.chat);

  push('monitor-lg', '--ui-mon-bg', c.monitor);
  push('monitor-lg', '--ui-mon-wave', c.monitorWave);
  push('monitor-lg', '--ui-mon-param', c.monitorParam);
  push('monitor-lg', '--ui-wave-ecg', c.monitorWaveform.ecg);
  push('monitor-lg', '--ui-wave-pleth', c.monitorWaveform.pleth);
  push('monitor-lg', '--ui-wave-abp', c.monitorWaveform.abp);
  push('monitor-lg', '--ui-wave-rr', c.monitorWaveform.rr);
  push('monitor-lg', '--ui-wave-temp', c.monitorWaveform.temp);
  push('monitor-lg', '--ui-wave-nibp', c.monitorWaveform.nibp);

  push('monitor', '--mon-bg', m.bg);
  push('monitor', '--mon-panel', m.panel);
  push('monitor', '--mon-line', m.line);
  push('monitor', '--mon-ink', m.ink);
  push('monitor', '--mon-dim', m.dim);
  push('monitor', '--mon-green', m.green);
  push('monitor', '--mon-green-ink', m.greenInk);
  push('monitor', '--mon-yellow', m.yellow);
  push('monitor', '--mon-yellow-ink', m.yellowInk);
  push('monitor', '--mon-red', m.red);
  push('monitor', '--mon-cyan', m.cyan);
  push('monitor', '--mon-blue', m.blue);
  push('monitor', '--mon-warn', m.warn);

  push('radius', '--ui-radius-card', px(r.card));
  push('radius', '--ui-radius-chip', px(r.chip));
  push('radius', '--ui-radius-badge', px(r.badge));
  push('radius', '--ui-radius-filter', px(r.filterBtn));
  push('radius', '--ui-radius-hud', px(r.hudClock));
  push('radius', '--ui-radius-hud-btn', px(r.hudBtn));
  push('radius', '--ui-radius-need', px(r.need));
  push('radius', '--ui-radius-phone', px(r.phone));
  push('radius', '--ui-radius-dock-chat', px(r.dockChat));
  push('radius', '--ui-radius-dock-chip', px(r.dockChip));
  push('radius', '--ui-radius-menu', px(r.menuPanel));
  push('radius', '--ui-radius-menu-row', px(r.menuRow));
  push('radius', '--ui-radius-menu-selected', px(r.menuRowSelected));
  push('radius', '--ui-radius-float', px(r.floatMenu));
  push('radius', '--ui-radius-confirm', px(r.confirmOrder));
  push('radius', '--ui-radius-cta', px(r.cta));
  push('radius', '--ui-radius-setup', px(r.setupPanel));
  push('radius', '--ui-radius-input', px(r.input));
  push('radius', '--ui-radius-wave', px(r.wave));
  push('radius', '--ui-radius-param', px(r.param));

  push('space', '--ui-pad-card', px(s.cardPad));
  push('space', '--ui-gap-hud', px(s.hudGap));
  push('space', '--ui-gap-dock', px(s.dockGap));
  push('space', '--ui-gap-row', px(s.gapRow));
  push('space', '--ui-chip-pad-x', px(s.chipPadX));
  push('space', '--ui-chip-pad-y', px(s.chipPadY));
  push('space', '--ui-edge-right', px(s.edgeRight));
  push('space', '--ui-row-pr', px(s.rowPr));
  push('space', '--ui-filter-size', px(s.filterSize));
  push('space', '--ui-hud-btn-h', px(s.hudBtnH));
  push('space', '--ui-dock-h', px(s.dockH));
  push('space', '--ui-need-w', px(s.needW));
  push('space', '--ui-need-bar-h', px(s.needBarH));
  push('space', '--ui-confirm-py', px(s.confirmPy));
  push('space', '--ui-confirm-px', px(s.confirmPx));

  push('shadow', '--ui-shadow-hud', sh.hud);
  push('shadow', '--ui-shadow-card', sh.card);
  push('shadow', '--ui-shadow-float', sh.float);
  push('shadow', '--ui-shadow-monitor', sh.monitor);
  push('shadow', '--ui-shadow-cta', sh.cta);
  push('shadow', '--ui-shadow-cta-setup', sh.ctaSetup);
  push('shadow', '--ui-shadow-setup', sh.setupPanel);
  push('shadow', '--ui-shadow-menu', sh.menu);
  push('shadow', '--ui-shadow-start', sh.startPanel);

  push('z', '--ui-z-base', num(z.base));
  push('z', '--ui-z-raised', num(z.raised));
  push('z', '--ui-z-sticky', num(z.sticky));
  push('z', '--ui-z-hud', num(z.hud));
  push('z', '--ui-z-dropdown', num(z.dropdown));
  push('z', '--ui-z-overlay', num(z.overlay));
  push('z', '--ui-z-modal', num(z.modal));
  push('z', '--ui-z-toast', num(z.toast));
  push('z', '--ui-z-critical', num(z.critical));

  push('layout', '--ui-frame-w', px(layout.figmaFrame.w));
  push('layout', '--ui-frame-h', px(layout.figmaFrame.h));
  push('layout', '--ui-viewport-w', px(layout.playViewport.w));
  push('layout', '--ui-viewport-h', px(layout.playViewport.h));
  push('layout', '--ui-card-w', px(layout.cardW));
  push('layout', '--ui-monitor-wave-w', px(layout.monitorWaveW));
  push('layout', '--ui-monitor-param-w', px(layout.monitorParamW));
  push('layout', '--ui-monitor-h', px(layout.monitorH));

  const gAlias: [string, string][] = [
    ['--g-bg', '--ui-bg'],
    ['--g-bg-setup', '--ui-bg-setup'],
    ['--g-bg-start', '--ui-bg-start'],
    ['--g-surface', '--ui-surface'],
    ['--g-surface-solid', '--ui-surface-solid'],
    ['--g-surface-card', '--ui-surface-card'],
    ['--g-surface-hud', '--ui-surface-hud'],
    ['--g-surface-need', '--ui-surface-need'],
    ['--g-surface-float', '--ui-surface-float'],
    ['--g-surface-start-panel', '--ui-surface-start'],
    ['--g-monitor', '--ui-mon-bg'],
    ['--g-monitor-panel', '--ui-mon-param'],
    ['--g-monitor-wave', '--ui-mon-wave'],
    ['--g-text', '--ui-text'],
    ['--g-text-hud', '--ui-text-hud'],
    ['--g-text-need', '--ui-text-need'],
    ['--g-text-strong', '--ui-text-strong'],
    ['--g-muted', '--ui-muted'],
    ['--g-muted-hud', '--ui-muted-hud'],
    ['--g-faint', '--ui-faint'],
    ['--g-faint-setup', '--ui-faint-setup'],
    ['--g-line', '--ui-line'],
    ['--g-line-strong', '--ui-line-strong'],
    ['--g-line-filter', '--ui-line-filter'],
    ['--g-host-bg', '--ui-line-strong'],
    ['--g-teal', '--ui-teal'],
    ['--g-teal-soft', '--ui-teal-soft'],
    ['--g-teal-soft-selected', '--ui-teal-soft-selected'],
    ['--g-teal-soft-menu', '--ui-teal-soft-menu'],
    ['--g-teal-soft-preview', '--ui-teal-soft-preview'],
    ['--g-teal-tint', '--ui-teal-soft-menu'],
    ['--g-teal-border', '--ui-teal-border'],
    ['--g-teal-border-start', '--ui-teal-border-start'],
    ['--g-zone-selected', '--ui-zone-selected'],
    ['--g-speed-selected', '--ui-speed-selected'],
    ['--g-dose-blue', '--ui-dose-blue'],
    ['--g-ok', '--ui-tone-success-fg'],
    ['--g-ok-soft', '--ui-tone-success-bg'],
    ['--g-warn', '--ui-tone-warn-fg'],
    ['--g-warn-soft', '--ui-tone-warn-bg'],
    ['--g-danger', '--ui-tone-danger-fg'],
    ['--g-danger-soft', '--ui-tone-danger-bg'],
    ['--g-grade-h', '--ui-flag-h'],
    ['--g-grade-h-soft', '--ui-flag-h-bg'],
    ['--g-grade-l', '--ui-flag-l'],
    ['--g-grade-l-soft', '--ui-flag-l-bg'],
    ['--g-grade-n', '--ui-flag-n'],
    ['--g-mews-green', '--ui-mews-low'],
    ['--g-mews-amber', '--ui-mews-mid'],
    ['--g-mews-red', '--ui-mews-high'],
    ['--g-route-po', '--ui-route-po'],
    ['--g-route-po-bg', '--ui-route-po-bg'],
    ['--g-route-iv', '--ui-route-iv'],
    ['--g-route-iv-bg', '--ui-route-iv-bg'],
    ['--g-route-ivf', '--ui-route-ivf'],
    ['--g-route-ivf-bg', '--ui-route-ivf-bg'],
    ['--g-route-im', '--ui-route-im'],
    ['--g-route-im-bg', '--ui-route-im-bg'],
    ['--g-route-sc', '--ui-route-sc'],
    ['--g-route-sc-bg', '--ui-route-sc-bg'],
    ['--g-route-neb', '--ui-route-neb'],
    ['--g-route-neb-bg', '--ui-route-neb-bg'],
    ['--g-route-sl', '--ui-route-sl'],
    ['--g-route-sl-bg', '--ui-route-sl-bg'],
    ['--g-badge-haem', '--ui-badge-haem'],
    ['--g-badge-haem-bg', '--ui-badge-haem-bg'],
    ['--g-badge-biochem', '--ui-badge-biochem'],
    ['--g-badge-biochem-bg', '--ui-badge-biochem-bg'],
    ['--g-badge-xray', '--ui-badge-xray'],
    ['--g-badge-xray-bg', '--ui-badge-xray-bg'],
    ['--g-badge-poct', '--ui-badge-poct'],
    ['--g-badge-poct-bg', '--ui-badge-poct-bg'],
    ['--g-dock-observe', '--ui-dock-observe'],
    ['--g-dock-tests', '--ui-dock-tests'],
    ['--g-dock-treat', '--ui-dock-treat'],
    ['--g-dock-resus', '--ui-dock-resus'],
    ['--g-dock-chat', '--ui-dock-chat'],
    ['--g-chip-bg', '--ui-chip-bg'],
    ['--g-chip-idle', '--ui-chip-idle'],
    ['--g-chip-border', '--ui-chip-border'],
    ['--g-chip-text', '--ui-chip-text'],
    ['--g-chip-selected-bg', '--ui-teal-soft-selected'],
    ['--g-chip-selected-border', '--ui-teal'],
    ['--g-chip-selected-text', '--ui-teal'],
    ['--g-chip-history-bg', '--ui-chip-bg'],
    ['--g-chip-current-border-width', '--ui-flag-latest-width'],
    ['--g-chip-filter-selected-border', '--ui-text'],
    ['--g-radius-card', '--ui-radius-card'],
    ['--g-radius-chip', '--ui-radius-chip'],
    ['--g-radius-badge', '--ui-radius-badge'],
    ['--g-radius-filter', '--ui-radius-filter'],
    ['--g-radius-hud', '--ui-radius-hud'],
    ['--g-radius-hud-lg', '--ui-radius-hud-btn'],
    ['--g-radius-need', '--ui-radius-need'],
    ['--g-radius-phone', '--ui-radius-phone'],
    ['--g-radius-dock-chat', '--ui-radius-dock-chat'],
    ['--g-radius-dock-chip', '--ui-radius-dock-chip'],
    ['--g-radius-btn', '--ui-radius-hud-btn'],
    ['--g-radius-menu-row', '--ui-radius-menu-row'],
    ['--g-radius-menu-selected', '--ui-radius-menu-selected'],
    ['--g-radius-float', '--ui-radius-float'],
    ['--g-radius-confirm', '--ui-radius-confirm'],
    ['--g-radius-cta', '--ui-radius-cta'],
    ['--g-radius-setup', '--ui-radius-setup'],
    ['--g-radius-input', '--ui-radius-input'],
    ['--g-radius-wave', '--ui-radius-wave'],
    ['--g-radius-param', '--ui-radius-param'],
    ['--g-pad-card', '--ui-pad-card'],
    ['--g-gap-row', '--ui-gap-row'],
    ['--g-gap-hud', '--ui-gap-hud'],
    ['--g-gap-dock', '--ui-gap-dock'],
    ['--g-edge-right', '--ui-edge-right'],
    ['--g-hud-btn-h', '--ui-hud-btn-h'],
    ['--g-dock-h', '--ui-dock-h'],
    ['--g-filter-size', '--ui-filter-size'],
    ['--g-viewport-w', '--ui-viewport-w'],
    ['--g-viewport-h', '--ui-viewport-h'],
    ['--g-fs-chip', '--ui-fs-chip'],
    ['--g-fs-badge', '--ui-fs-badge'],
    ['--g-fs-caption', '--ui-fs-caption'],
    ['--g-fs-label', '--ui-fs-label'],
    ['--g-fs-body', '--ui-fs-body'],
    ['--g-fs-title', '--ui-fs-title'],
    ['--g-fs-hud-clock', '--ui-fs-hud-clock'],
    ['--g-fs-hud-muted', '--ui-fs-hud-muted'],
    ['--g-fs-dock', '--ui-fs-dock'],
    ['--g-fs-confirm', '--ui-fs-confirm'],
    ['--g-fs-display', '--ui-fs-display'],
    ['--g-fs-cta', '--ui-fs-cta'],
    ['--g-fs-monitor', '--ui-fs-monitor-value'],
    ['--g-fw-regular', '--ui-fw-regular'],
    ['--g-fw-medium', '--ui-fw-medium'],
    ['--g-fw-semibold', '--ui-fw-semibold'],
    ['--g-fw-bold', '--ui-fw-bold'],
    ['--g-shadow-hud', '--ui-shadow-hud'],
    ['--g-shadow-card', '--ui-shadow-card'],
    ['--g-shadow-float', '--ui-shadow-float'],
    ['--g-shadow-monitor', '--ui-shadow-monitor'],
    ['--g-shadow-cta', '--ui-shadow-cta'],
    ['--g-shadow-cta-setup', '--ui-shadow-cta-setup'],
    ['--g-shadow-setup', '--ui-shadow-setup'],
    ['--g-shadow-menu', '--ui-shadow-menu'],
    ['--g-shadow-start-panel', '--ui-shadow-start'],
    ['--g-ecg', '--ui-wave-ecg'],
    ['--g-pleth', '--ui-wave-pleth'],
    ['--g-abp', '--ui-wave-abp'],
    ['--g-rr', '--ui-wave-rr'],
    ['--g-temp', '--ui-wave-temp'],
    ['--g-nibp', '--ui-wave-nibp'],
    ['--g-need-track', '--ui-need-track'],
    ['--g-white', '--ui-white'],
    ['--g-white-08', '--ui-white-08'],
    ['--g-white-45', '--ui-white-45'],
    ['--g-white-85', '--ui-white-85'],
    ['--g-bed-label-bg', '--ui-bed-label-bg'],
  ];
  for (const [name, target] of gAlias) push('alias-g', name, `var(${target})`);

  for (const [name, value] of Object.entries(tokens.legacy)) {
    push('legacy', name, value);
  }

  return out;
}

export function tokenVarNames(): readonly string[] {
  return tokenDeclarations().map((d) => d.name);
}

const GROUP_TITLE: Record<string, string> = {
  font: '字體',
  type: '字級（Layout G）',
  color: '顏色（Layout G #0d7380）',
  tone: '語義色：neutral / info / warn / danger / success / critical',
  mews: 'MEWS',
  flag: '結果旗標 H / L / N',
  route: '途徑 PO / IV / IVF / IM / SC / NEB / SL',
  badge: '化驗組徽章',
  dock: '底欄',
  'monitor-lg': 'Layout G 監察儀表面同波形（唔覆蓋下面嘅 --mon-*）',
  monitor: '正式監察儀 --mon-*（數值同舊 tokens.css 一樣）',
  radius: '圓角',
  space: '間距',
  shadow: '陰影',
  z: '層級',
  layout: '16:9 版面',
  'alias-g': '--g-* 別名（舊 Layout G 示範繼續用到）',
  legacy: '舊畫面別名（--accent 仍係 #107c67；#/creator 未遷移）',
};

export function buildTokensCss(): string {
  const decls = tokenDeclarations();
  const names = new Set<string>();
  for (const d of decls) {
    if (names.has(d.name)) throw new Error(`重複 token：${d.name}`);
    names.add(d.name);
  }

  const lines: string[] = [
    '/**',
    ' * 單一 token 來源。數值來自 src/ui/tokens/tokens.json，',
    ' * 由 src/ui/tokens/buildCss.ts 產生。唔好喺呢個檔手改色號或 px。',
    ' * 新 Layout G 畫面只用 --ui-*。--g-* 同舊名係別名。',
    ' */',
    ':root {',
  ];

  let group = '';
  for (const d of decls) {
    if (d.group !== group) {
      group = d.group;
      lines.push('');
      lines.push(`  /* ${GROUP_TITLE[group] ?? group} */`);
    }
    lines.push(`  ${d.name}: ${d.value};`);
  }
  lines.push('}');
  lines.push('');
  return lines.join('\n');
}

/** 測試用：由 CSS 文字抽出自訂屬性。 */
export function parseTokenVars(css: string): Map<string, string> {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found = new Map<string, string>();
  const re = /(--[A-Za-z0-9-]+)\s*:\s*([^;]+);/g;
  for (const match of stripped.matchAll(re)) {
    const name = match[1];
    const value = match[2];
    if (!name || value === undefined) continue;
    found.set(name, value.trim().replace(/\s+/g, ' '));
  }
  return found;
}
