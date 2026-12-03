// 사내 시스템 토큰 템플릿(templates/internal-ui/tokens.css)이 기본값 문서
// (references/internal-ui-defaults.md)의 약속을 지키는지 본다.
// 과제마다 값을 바꿔 쓰는 파일이라, 값을 바꾸다 대비가 깨지거나 팔레트 제거 줄이 빠지면 여기서 잡는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const css = fs.readFileSync(path.join(here, '../templates/internal-ui/tokens.css'), 'utf8');
const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');

const vars = {};
for (const m of noComments.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();

const resolve = (name, seen = new Set()) => {
  assert.ok(!seen.has(name), `순환 참조: ${name}`);
  seen.add(name);
  const v = vars[name];
  assert.ok(v, `정의 없음: ${name}`);
  const ref = v.match(/^var\((--[\w-]+)\)$/);
  return ref ? resolve(ref[1], seen) : v;
};

const luminance = (hex) => {
  assert.match(hex, /^#[0-9a-f]{6}$/i, `hex 6자리가 아님: ${hex}`);
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255]
    .map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    })
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(resolve(a)), luminance(resolve(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('Tailwind 기본 팔레트·모서리·그림자를 지운다 (bg-blue-500, rounded-xl, shadow-lg 가 생기지 않게)', () => {
  const theme = noComments.match(/@theme\s*\{([\s\S]*?)\n\}/);
  assert.ok(theme, '@theme 블록이 없다');
  for (const ns of ['--color-*', '--radius-*', '--shadow-*']) {
    assert.ok(theme[1].includes(`${ns}: initial`), `${ns}: initial 이 없다`);
  }
});

test('모서리는 2/4/6px 세 단과 full 만 둔다', () => {
  const radii = Object.keys(vars).filter((k) => k.startsWith('--radius-'));
  assert.deepEqual(radii.sort(), ['--radius-full', '--radius-lg', '--radius-md', '--radius-sm']);
  assert.deepEqual(['--radius-sm', '--radius-md', '--radius-lg'].map((k) => vars[k]), ['2px', '4px', '6px']);
});

test('그림자는 팝업용 하나만 둔다', () => {
  assert.deepEqual(Object.keys(vars).filter((k) => k.startsWith('--shadow-')), ['--shadow-pop']);
});

test('글자색 3단은 모든 바탕 4단 위에서 4.5:1 이상', () => {
  for (const ink of ['--color-ink', '--color-ink-soft', '--color-ink-faint']) {
    for (const bg of ['--color-surface', '--color-canvas', '--color-sunken', '--color-selected']) {
      const r = contrast(ink, bg);
      assert.ok(r >= 4.5, `${ink} / ${bg} = ${r.toFixed(2)}`);
    }
  }
});

test('의미색 글자는 흰 바탕과 자기 옅은 바탕 위에서 4.5:1 이상', () => {
  for (const [fg, bg] of [
    ['--color-blocked', '--color-surface'],
    ['--color-blocked', '--color-blocked-tint'],
    ['--color-hold', '--color-surface'],
    ['--color-hold', '--color-hold-tint'],
    ['--color-on-action', '--color-action'],
    ['--color-on-action', '--color-action-hover'],
    ['--color-on-action', '--color-blocked'],
  ]) {
    const r = contrast(fg, bg);
    assert.ok(r >= 4.5, `${fg} / ${bg} = ${r.toFixed(2)}`);
  }
});

test('입력 테두리와 포커스 링은 흰 바탕 위에서 3:1 이상 (WCAG 1.4.11)', () => {
  for (const c of ['--color-line-strong', '--color-focus']) {
    const r = contrast(c, '--color-surface');
    assert.ok(r >= 3, `${c} = ${r.toFixed(2)}`);
  }
});

test('기본 동작색은 무채색이다 (브랜드색·차단색과 다른 값)', () => {
  const action = resolve('--color-action');
  assert.notEqual(action, resolve('--color-blocked'));
  assert.ok(vars['--color-action'].startsWith('var(--p-n'), `--color-action 이 무채색 램프가 아님: ${vars['--color-action']}`);
});
