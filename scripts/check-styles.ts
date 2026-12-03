/**
 * 樣式數值檢查：顏色、字級、圓角只准用 var(--…)，不准寫死。
 * 唯一例外係 src/ui/tokens/（數值層）。
 *
 * 掃兩類：
 * - .css 宣告入面嘅 hex / rgb / hsl，以及 font-size、border-radius
 * - .tsx 嘅 inline style={{ … }} 入面嘅色號、fontSize、borderRadius
 *
 * 現有寫死嘅數量記錄在 style-baseline.json，而且只可以係舊畫面／示範檔。
 * src/ui/primitives、screens、layout-g、shell、overlays、kit 零容忍，
 * 就算寫入 baseline 都唔會放行。新檔案有任何一處都會失敗。
 *
 *   tsx scripts/check-styles.ts           檢查
 *   tsx scripts/check-styles.ts --update  重寫 baseline（只會在數量減少時允許）
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';

const ROOT = 'src';
const BASELINE = 'style-baseline.json';
const TOKEN_PREFIX = 'src/ui/tokens/';

/** 新 Layout G 程式碼唔可以靠 baseline 豁免。 */
export const ZERO_TOLERANCE_PREFIXES = [
  'src/ui/primitives/',
  'src/ui/screens/',
  'src/ui/layout-g/',
  'src/ui/shell/',
  'src/ui/overlays/',
  'src/ui/kit/',
] as const;

const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/u;
const SIZE_PROPS = new Set(['font-size', 'border-radius']);
const STYLE_SIZE = new Set(['fontSize', 'font-size', 'borderRadius', 'border-radius']);

export function toPosix(file: string): string {
  const rel = file.startsWith('src/') ? file : relative(process.cwd(), file);
  return rel.split(sep).join('/');
}

export function isZeroTolerance(file: string): boolean {
  return ZERO_TOLERANCE_PREFIXES.some((prefix) => file.startsWith(prefix));
}

function bump(found: Map<string, number>, key: string): void {
  found.set(key, (found.get(key) ?? 0) + 1);
}

function normalizeValue(raw: string): string {
  return raw
    .replace(/;+\s*$/u, '')
    .replace(/\s*!important\s*$/iu, '')
    .trim()
    .replace(/\s+/gu, ' ');
}

function isTokenSize(value: string): boolean {
  const v = value.trim().toLowerCase();
  return (
    v === '0' || v === '0px' || v === 'inherit' || /^var\(--[a-z0-9-]+\)$/iu.test(value.trim())
  );
}

function recordCss(found: Map<string, number>, file: string, prop: string, raw: string): void {
  const value = normalizeValue(raw);
  if (!value) return;
  if (SIZE_PROPS.has(prop)) {
    if (!isTokenSize(value)) bump(found, `${file}|${prop}|${value}`);
    return;
  }
  if (COLOR_LITERAL.test(value)) bump(found, `${file}|${prop}|${value}`);
}

/** 掃 CSS 文字。file 要用 posix 相對路徑。 */
export function scanCssText(file: string, text: string): Map<string, number> {
  const found = new Map<string, number>();
  const cleaned = text.replace(/\/\*[\s\S]*?\*\//gu, '');
  let pending: { prop: string; value: string } | null = null;

  for (const rawLine of cleaned.split('\n')) {
    const trimmed = rawLine.trim();
    if (pending) {
      pending.value = `${pending.value} ${trimmed}`;
      if (trimmed.includes(';')) {
        recordCss(found, file, pending.prop, pending.value);
        pending = null;
      }
      continue;
    }
    if (!trimmed.includes(':') || trimmed.endsWith('{') || trimmed.endsWith(',')) continue;
    const colon = trimmed.indexOf(':');
    const prop = trimmed.slice(0, colon).trim();
    if (
      !prop ||
      prop.includes('{') ||
      prop.includes('}') ||
      prop.startsWith('.') ||
      prop.startsWith('#') ||
      prop.startsWith('@') ||
      prop.startsWith('&') ||
      prop.startsWith(':') ||
      /\s/u.test(prop) ||
      /^\d/u.test(prop)
    ) {
      continue;
    }
    const rest = trimmed.slice(colon + 1);
    if (!rest.includes(';')) {
      pending = { prop, value: rest };
      continue;
    }
    recordCss(found, file, prop, rest);
  }
  return found;
}

function styleSizeKey(prop: string): 'fontSize' | 'borderRadius' | null {
  if (prop === 'fontSize' || prop === 'font-size') return 'fontSize';
  if (prop === 'borderRadius' || prop === 'border-radius') return 'borderRadius';
  return null;
}

function recordStyle(found: Map<string, number>, file: string, prop: string, raw: string): void {
  const value = normalizeValue(raw);
  if (!value) return;
  const sizeKey = styleSizeKey(prop);
  if (sizeKey) {
    if (!isTokenSize(value)) bump(found, `${file}|style.${sizeKey}|${value}`);
    return;
  }
  if (COLOR_LITERAL.test(value)) bump(found, `${file}|style.${prop}|${value}`);
}

function propertyName(name: ts.PropertyName): string | null {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name))
    return name.text;
  return null;
}

function walkStyleExpr(
  found: Map<string, number>,
  file: string,
  prop: string,
  expr: ts.Expression,
): void {
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    recordStyle(found, file, prop, expr.text);
    return;
  }
  if (ts.isNumericLiteral(expr)) {
    if (STYLE_SIZE.has(prop)) recordStyle(found, file, prop, expr.text);
    return;
  }
  if (
    ts.isParenthesizedExpression(expr) ||
    ts.isAsExpression(expr) ||
    ts.isSatisfiesExpression(expr) ||
    ts.isTypeAssertionExpression(expr)
  ) {
    walkStyleExpr(found, file, prop, expr.expression);
    return;
  }
  if (ts.isConditionalExpression(expr)) {
    walkStyleExpr(found, file, prop, expr.whenTrue);
    walkStyleExpr(found, file, prop, expr.whenFalse);
    return;
  }
  if (ts.isTemplateExpression(expr)) {
    if (expr.head.text) recordStyle(found, file, prop, expr.head.text);
    for (const span of expr.templateSpans) {
      walkStyleExpr(found, file, prop, span.expression);
      if (span.literal.text) recordStyle(found, file, prop, span.literal.text);
    }
    return;
  }
  if (ts.isBinaryExpression(expr)) {
    walkStyleExpr(found, file, prop, expr.left);
    walkStyleExpr(found, file, prop, expr.right);
    return;
  }
  if (ts.isObjectLiteralExpression(expr)) {
    scanStyleObject(found, file, expr);
    return;
  }
  ts.forEachChild(expr, (child) => {
    if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child)) {
      recordStyle(found, file, prop, child.text);
    } else if (ts.isNumericLiteral(child) && STYLE_SIZE.has(prop)) {
      recordStyle(found, file, prop, child.text);
    }
  });
}

function scanStyleObject(
  found: Map<string, number>,
  file: string,
  obj: ts.ObjectLiteralExpression,
): void {
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const name = propertyName(prop.name);
    if (!name) continue;
    walkStyleExpr(found, file, name, prop.initializer);
  }
}

function scanStyleExpression(found: Map<string, number>, file: string, expr: ts.Expression): void {
  if (ts.isObjectLiteralExpression(expr)) {
    scanStyleObject(found, file, expr);
    return;
  }
  ts.forEachChild(expr, (child) => {
    if (ts.isExpression(child)) scanStyleExpression(found, file, child);
  });
}

/** 掃 TSX 文字入面嘅 style={{ }}。 */
export function scanTsxText(file: string, text: string): Map<string, number> {
  const found = new Map<string, number>();
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const visit = (node: ts.Node): void => {
    if (
      ts.isJsxAttribute(node) &&
      node.name.getText(source) === 'style' &&
      node.initializer &&
      ts.isJsxExpression(node.initializer) &&
      node.initializer.expression
    ) {
      scanStyleExpression(found, file, node.initializer.expression);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function walk(dir: string, ext: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, ext, out);
    else if (name.endsWith(ext)) out.push(toPosix(path));
  }
}

export function collectViolations(): Map<string, number> {
  const all = new Map<string, number>();
  const css: string[] = [];
  const tsx: string[] = [];
  walk(ROOT, '.css', css);
  walk(ROOT, '.tsx', tsx);
  for (const file of [...css, ...tsx]) {
    if (file.startsWith(TOKEN_PREFIX)) continue;
    const text = readFileSync(file, 'utf8');
    const found = file.endsWith('.css') ? scanCssText(file, text) : scanTsxText(file, text);
    for (const [key, count] of found) all.set(key, (all.get(key) ?? 0) + count);
  }
  return all;
}

function readBaseline(): Map<string, number> {
  try {
    const raw = JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, number>;
    return new Map(Object.entries(raw));
  } catch {
    return new Map();
  }
}

function writeBaseline(found: Map<string, number>): void {
  const sorted = [...found.entries()].sort(([a], [b]) => a.localeCompare(b));
  writeFileSync(BASELINE, `${JSON.stringify(Object.fromEntries(sorted), null, 2)}\n`, 'utf8');
}

export function listProblems(
  current: Map<string, number>,
  baseline: Map<string, number>,
): string[] {
  const problems: string[] = [];
  for (const [key, count] of current) {
    const file = key.split('|')[0] ?? '';
    if (isZeroTolerance(file)) {
      problems.push(`${key}（零容忍路徑，不接受 baseline）`);
      continue;
    }
    const before = baseline.get(key) ?? 0;
    if (count > before) problems.push(`${key}（現有 ${String(count)}，允許 ${String(before)}）`);
  }
  return problems;
}

function main(): void {
  const current = collectViolations();
  const update = process.argv.includes('--update');
  const illegal = [...current.keys()].filter((key) => isZeroTolerance(key.split('|')[0] ?? ''));

  if (update) {
    if (illegal.length > 0) {
      console.error('❌ 零容忍路徑唔可以寫入 baseline：');
      for (const line of illegal) console.error(`  - ${line}`);
      process.exit(1);
    }
    let baselineExists = true;
    try {
      statSync(BASELINE);
    } catch {
      baselineExists = false;
    }
    const baseline = readBaseline();
    const grown: string[] = [];
    for (const [key, count] of current) {
      const before = baseline.get(key) ?? 0;
      if (count > before) grown.push(`${key}：${String(before)} → ${String(count)}`);
    }
    if (baselineExists && grown.length > 0) {
      console.error('❌ baseline 只可以縮細，唔可以變大。以下項目新增了寫死數值：');
      for (const line of grown) console.error(`  - ${line}`);
      process.exit(1);
    }
    writeBaseline(current);
    console.log(`✅ 已更新 ${BASELINE}：${String(current.size)} 個項目`);
    process.exit(0);
  }

  const problems = listProblems(current, readBaseline());
  const total = [...current.values()].reduce((sum, n) => sum + n, 0);
  if (problems.length > 0) {
    console.error(
      '❌ 新增了寫死的顏色、字級或圓角。請改用 src/ui/tokens/tokens.css 嘅 var(--ui-…)：',
    );
    for (const line of problems) console.error(`  - ${line}`);
    process.exit(1);
  }
  console.log(`✅ 樣式數值：沒有新增寫死數值（現存 ${String(total)} 處，全部在 ${BASELINE} 之內）`);
}

const entry = process.argv[1] ?? '';
if (entry.endsWith('check-styles.ts')) main();
