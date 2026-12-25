import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const uiDir = fileURLToPath(new URL('../../src/ui', import.meta.url));
const textAttributes = new Set(['aria-label', 'title', 'placeholder', 'alt']);
const hasLetters = (text: string) => /\p{L}/u.test(text.replace(/&#?\w+;/g, ''));

/** Literal text a value can evaluate to; names and function calls are not followed. */
const literals = (node: ts.Node): string[] => {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.flatMap((s) => [s.literal.text, ...literals(s.expression)])];
  }
  if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)) {
    return node.expression ? literals(node.expression) : [];
  }
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isBinaryExpression(node)) return [...literals(node.left), ...literals(node.right)];
  return [];
};

const hardCoded = (source: string): string[] => {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && hasLetters(node.text)) found.push(node.text.trim());
    if (ts.isJsxAttribute(node) && textAttributes.has(node.name.getText()) && node.initializer) {
      found.push(...literals(node.initializer).filter(hasLetters));
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile('file.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return found;
};

describe('N12 strings', () => {
  it('N12 no .tsx file under src/ui contains hard-coded text', () => {
    const files = readdirSync(uiDir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
    expect(files.length, 'no .tsx files found in src/ui').toBeGreaterThan(0);
    const found = files.flatMap((f) =>
      hardCoded(readFileSync(join(uiDir, f), 'utf8')).map((text) => `${f}: ${text}`),
    );
    expect(found).toEqual([]);
  });

  it('N12 the scan accepts catalogue text, punctuation and non-text attributes', () => {
    const ok = 'const A = () => <p class="big" aria-label={t.a} title={`${x} · ${y}`}>{t.b} · 1&nbsp;/ 2</p>;';
    expect(hardCoded(ok)).toEqual([]);
  });

  it('N12 the scan reports hard-coded text', () => {
    const bad = 'const A = () => <p aria-label="One" title={x ? "Two" : t.y} alt={`Three ${x}`}>Four<input placeholder={"Five"} /></p>;';
    expect(hardCoded(bad)).toEqual(['One', 'Two', 'Three ', 'Four', 'Five']);
  });
});
