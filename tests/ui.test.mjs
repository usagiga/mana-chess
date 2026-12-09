// ビルド済みの _site/index.html を Chromium で開き、画面操作を確かめる。
// 先に ./scripts/build-site.sh を実行しておくこと（npm run test:ui なら自動で実行される）。
import { test, describe, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const sitePath = fileURLToPath(new URL('../_site/index.html', import.meta.url));
const url = pathToFileURL(sitePath).href;

let browser, context, page, errors;

before(async () => {
  if (!existsSync(sitePath)) throw new Error('_site/index.html がありません。先に ./scripts/build-site.sh を実行してください');
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); });

beforeEach(async () => {
  context = await browser.newContext();
  // AI の応手は Math.random で揺らぐので、毎回同じ手になるよう固定する
  await context.addInitScript(() => { Math.random = () => 0; });
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
});
afterEach(async () => {
  await context.close();
  assert.deepEqual(errors, [], 'コンソールにエラーが出ていない');
});

const sq = (name) => page.locator(`#board [aria-label="${name}"]`);
const text = (id) => page.locator(`#${id}`).innerText();
// 駒は Unicode のチェス記号＋U+FE0E（絵文字ではなく文字として表示させる指定）
const W = { k: '\u2654\uFE0E', q: '\u2655\uFE0E', r: '\u2656\uFE0E', b: '\u2657\uFE0E', n: '\u2658\uFE0E', p: '\u2659\uFE0E' };
const B = { k: '\u265A\uFE0E', q: '\u265B\uFE0E', r: '\u265C\uFE0E', b: '\u265D\uFE0E', n: '\u265E\uFE0E', p: '\u265F\uFE0E' };
const pieceAt = (name) => sq(name).locator('.piece').textContent({ timeout: 1000 }).catch(() => null);
const play = async (from, to) => { await sq(from).click(); await sq(to).click(); };

// 任意の局面から始めたいときは、保存済みの状態を書き換えて読み込み直す
async function startFrom(fen, moves = []) {
  await page.evaluate(([baseFEN, moves]) => {
    const [, turn, , , , full] = baseFEN.split(' ');
    localStorage.setItem('mana-chess-state', JSON.stringify({
      revision: 0, baseFEN, baseTurn: turn, baseFull: Number(full), historyLabel: '', moves,
      selected: null, lastMove: null, hintMove: null, status: 'テスト局面', gameOver: false,
      hints: 0, pendingPromotion: null, difficulty: 'gentle', confirmResign: false,
    }));
  }, [fen, moves]);
  await page.reload();
}

describe('画面', () => {
  test('初期表示：64 マスと 32 個の駒、白番の案内', async () => {
    assert.equal(await page.locator('#board .sq').count(), 64);
    assert.equal(await page.locator('#board .piece').count(), 32);
    assert.equal(await page.locator('#board .piece.white').count(), 16);
    assert.equal(await pieceAt('e1'), W.k);
    assert.equal(await pieceAt('d8'), B.q);
    assert.equal(await pieceAt('e7'), B.p);
    // Math.random を 0 に固定しているので、色の抽選では白になる
    assert.match(await text('status'), /きみは白だよ/);
  });

  test('駒を選ぶと移動先が表示される', async () => {
    await sq('e2').click();
    assert.match(await sq('e2').getAttribute('class'), /selected/);
    assert.equal(await page.locator('#board .dot').count(), 2);
    assert.equal(await sq('e3').locator('.dot').count(), 1);
    assert.equal(await sq('e4').locator('.dot').count(), 1);
  });

  test('1 手指すと黒が応じ、棋譜と直前の手が更新される', async () => {
    await play('e2', 'e4');
    assert.equal(await pieceAt('e4'), W.p);
    assert.equal(await pieceAt('e2'), null);
    assert.match(await text('history'), /^1\. e4 \S+$/);
    assert.match(await text('status'), /きみは e4、わたしは \S+ だよ/);
    assert.equal(await page.locator('#board .sq.last').count(), 2);
  });

  test('動けないマスを選ぶと案内が出る', async () => {
    await play('e2', 'e5');
    assert.match(await text('status'), /そこへは動けない/);
    assert.equal(await pieceAt('e2'), W.p);
  });

  test('1手戻す：自分の手と黒の手をまとめて取り消す', async () => {
    await play('e2', 'e4');
    await page.click('#undo');
    assert.equal(await text('history'), '');
    assert.equal(await pieceAt('e2'), W.p);
    assert.equal(await page.locator('#board .piece').count(), 32);
  });

  test('再読み込みしても対局が続きから表示される', async () => {
    await play('e2', 'e4');
    const history = await text('history');
    await page.reload();
    assert.equal(await text('history'), history);
    assert.equal(await pieceAt('e4'), W.p);
  });

  test('最初から：盤面は戻り、強さの設定は残る', async () => {
    await page.click('#difficulty');
    assert.equal(await text('difficulty'), '強さ：ふつう');
    await play('e2', 'e4');
    await page.click('#reset');
    assert.equal(await text('history'), '');
    assert.equal(await pieceAt('e2'), W.p);
    assert.equal(await text('difficulty'), '強さ：ふつう');
  });

  test('ヒント：おすすめの手が緑枠で示される', async () => {
    await page.click('#hint');
    assert.match(await text('status'), /ヒントだよ。\S+ がよさそうだね/);
    assert.equal(await page.locator('#board .sq.hintmove').count(), 2);
  });

  test('投了：1 回目は確認、2 回目で終局し、以後は駒を動かせない', async () => {
    await page.click('#resign');
    assert.equal(await text('resign'), '本当に投了？');
    await page.click('#resign');
    assert.match(await text('status'), /投了だね/);
    await sq('e2').click();
    assert.equal(await page.locator('#board .selected').count(), 0);
  });

  test('昇格：駒を選ぶボタンが出て、選んだ駒になる', async () => {
    await startFrom('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    await play('a7', 'a8');
    assert.match(await text('status'), /どの駒に昇格する/);
    assert.deepEqual(
      await page.locator('#promotion button').evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label'), e.textContent])),
      [['クイーン', W.q], ['ナイト', W.n], ['ルーク', W.r], ['ビショップ', W.b]],
    );
    await page.click('#promotion button[aria-label="ナイト"]');
    assert.equal(await pieceAt('a8'), W.n);
    assert.match(await text('history'), /a8=N/);
  });

  test('チェックメイト：勝ちの案内が出て、詰んだキングが赤枠になる', async () => {
    await startFrom('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    await play('a1', 'a8');
    assert.match(await text('status'), /チェックメイト！きみの勝ち/);
    assert.match(await sq('g8').getAttribute('class'), /check/);
    assert.match(await text('history'), /Ra8#/);
  });
});

describe('パズル', () => {
  const nth = async (index) => {
    await page.click('#mode');
    for (let i = 0; i < index; i++) await page.click('#nextPuzzle');
  };

  test('パズルに切り替えると、対局用のボタンが隠れ、対局に戻ると局面も戻る', async () => {
    await play('e2', 'e4');
    const history = await text('history');
    await page.click('#mode');
    assert.equal(await text('mode'), '対局に戻る');
    assert.match(await text('history'), /^メイトイン2 1\/\d+：/);
    assert.match(await text('status'), /2手でチェックメイトしてみてね/);
    assert.equal(await page.locator('#difficulty').isVisible(), false);
    assert.equal(await page.locator('#resign').isVisible(), false);
    assert.equal(await text('undo'), 'やり直す');
    await page.click('#mode');
    assert.equal(await text('mode'), 'パズル');
    assert.equal(await text('history'), history);
  });

  test('バックランクメイト：正解を指すと黒が応じ、詰ませると解説が出る', async () => {
    await nth(2);
    assert.match(await text('history'), /メイトイン2 3\/\d+：守り駒をそらす/);
    await play('e2', 'e8');
    assert.match(await text('status'), /いい手だね。黒は Rxe8 だよ。あと1手でメイト/);
    await play('e1', 'e8');
    assert.match(await text('status'), /チェックメイト！よくできました。バックランクメイトだね/);
    assert.match(await text('history'), /Qe8\+ Rxe8\s+2\. Rxe8#/);
  });

  test('間違えると案内が出て、2 回目はヒントになる', async () => {
    await nth(2);
    await play('g1', 'f1');
    assert.match(await text('status'), /その手だと2手で詰まないみたい/);
    assert.equal(await pieceAt('g1'), W.k);
    await play('g1', 'f1');
    assert.match(await text('status'), /ヒントだよ。黒キングは自分のポーンに囲まれて/);
  });

  test('ヒントは 1 回目が文章、2 回目で正解の初手を示す', async () => {
    await nth(2);
    await page.click('#hint');
    assert.match(await text('status'), /ヒントだよ。黒キングは/);
    await page.click('#hint');
    assert.match(await text('status'), /ヒントだよ。Qe8\+ を見てみてね/);
    assert.equal(await page.locator('#board .sq.hintmove').count(), 2);
  });

  test('やり直すで問題の最初の局面に戻る', async () => {
    await nth(2);
    await play('e2', 'e8');
    await page.click('#undo');
    assert.equal(await pieceAt('e2'), W.q);
    assert.match(await text('status'), /2手でチェックメイトしてみてね/);
  });

  test('manaChessConfig でパズル固定にすると、切り替えと次の問題が隠れる', async () => {
    await context.addInitScript(() => { window.manaChessConfig = { mode: 'puzzle', puzzleIndex: 6 }; });
    await page.reload();
    assert.match(await text('history'), /^タクティクス 7\/\d+：/);
    assert.equal(await page.locator('#mode').isVisible(), false);
    assert.equal(await page.locator('#nextPuzzle').isVisible(), false);
    await play('e1', 'e7');
    assert.match(await text('status'), /よくできました。ルークのピンだね/);
  });
});

describe('決着後の1手戻す', () => {
  test('白の手で詰ませたあとは、白の 1 手だけ戻して白番で続けられる', async () => {
    // 白 Kf1、黒 Kh8 と指したあと、白が Ra8# で詰ませる（黒の応手はない）
    await startFrom('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['Kf1', 'Kh8']);
    await play('a1', 'a8');
    assert.match(await text('status'), /チェックメイト！きみの勝ち/);
    await page.click('#undo');
    assert.equal(await pieceAt('a1'), W.r);
    assert.equal(await pieceAt('h8'), B.k);
    assert.match(await text('history'), /^1\. Kf1 Kh8$/);
    // 白番に戻っているので、続けて駒を動かせる
    await sq('a1').click();
    assert.match(await sq('a1').getAttribute('class'), /selected/);
  });

  test('黒の手で終わったあとは、これまでどおり白と黒の 1 往復を戻す', async () => {
    await play('e2', 'e4');
    await play('d2', 'd4');
    await page.click('#undo');
    assert.match(await text('history'), /^1\. e4 \S+$/);
    assert.equal(await pieceAt('d2'), W.p);
  });
});

describe('読み込み時の初期化', () => {
  // 色の抽選（Math.random）が呼ばれたかで、新規対局の準備が走ったかを見る
  const countRandom = () => context.addInitScript(() => {
    window.__randomCalls = 0;
    const original = Math.random;
    Math.random = () => { window.__randomCalls++; return original(); };
  });

  test('保存データがなければ、新規対局の準備をする（色を抽選する）', async () => {
    await countRandom();
    await page.reload();
    assert.ok(await page.evaluate(() => window.__randomCalls) >= 1);
  });

  test('保存済みの対局があれば、新規対局の準備をせずにそのまま続きを表示する', async () => {
    await play('e2', 'e4');
    const history = await text('history');
    await countRandom();
    await page.reload();
    assert.equal(await page.evaluate(() => window.__randomCalls), 0);
    assert.equal(await text('history'), history);
  });
});
