import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Muse のウィジェット内では、localStorage に関するコードが含まれているだけで内部エラーになる。
// 保存は Muse の hatchWidget か、単体ページの shell.html が用意する manaChessStateBridge に任せる。
test('mana-chess.html に localStorage / sessionStorage を使うコードが含まれていない', () => {
  const html = readFileSync(new URL('../mana-chess.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /localStorage|sessionStorage/);
});
