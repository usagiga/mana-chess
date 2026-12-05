import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadEngine } from './load-engine.mjs';

const M = loadEngine();
const fen = (f) => M.parseFEN(f);
const sans = (f) => M.genLegal(fen(f)).map((m) => M.moveToSAN(fen(f), m));
const plain = (core) => JSON.parse(JSON.stringify(core));

describe('合法手の生成（perft）', () => {
  // 期待値は https://www.chessprogramming.org/Perft_Results の既知の値
  const cases = [
    ['初期局面', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
    ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['Position 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['Position 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['Position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ];
  for (const [name, f, expected] of cases) {
    expected.forEach((nodes, i) => {
      test(`${name} 深さ ${i + 1} = ${nodes}`, () => {
        assert.equal(M.perft(fen(f), i + 1), nodes);
      });
    });
  }
});

describe('終局判定（gameStatus）', () => {
  test('フールズメイトはチェックメイト', () => {
    const { core } = M.replaySANHistory(['f3', 'e5', 'g4', 'Qh4#']);
    assert.equal(M.gameStatus(core), 'checkmate');
  });
  test('ステイルメイト', () => {
    assert.equal(M.gameStatus(fen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), 'stalemate');
  });
  test('50 手ルール', () => {
    assert.equal(M.gameStatus(fen('4k3/8/8/8/8/8/8/R3K3 w - - 100 80')), 'fifty');
  });
  test('キング同士だけは駒不足', () => {
    assert.equal(M.gameStatus(fen('4k3/8/8/8/8/8/8/4K3 w - - 0 1')), 'material');
  });
  test('キング＋ビショップ 1 枚は駒不足', () => {
    assert.equal(M.gameStatus(fen('4k3/8/8/8/8/8/8/2B1K3 w - - 0 1')), 'material');
  });
  test('キング＋ナイト 1 枚は駒不足', () => {
    assert.equal(M.gameStatus(fen('4k3/8/8/8/8/8/8/1N2K3 w - - 0 1')), 'material');
  });
  test('ルークが残っていれば対局は続く', () => {
    assert.equal(M.gameStatus(fen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')), 'playing');
  });
  test('チェック', () => {
    assert.equal(M.gameStatus(fen('4k3/8/8/8/8/8/8/4R1K1 b - - 0 1')), 'check');
  });
});

describe('棋譜表記（moveToSAN）', () => {
  test('ナイトはファイルで区別する', () => {
    const list = sans('4k3/8/8/8/8/8/8/1N3NK1 w - - 0 1');
    assert.ok(list.includes('Nbd2'));
    assert.ok(list.includes('Nfd2'));
  });
  test('同じファイルのルークはランクで区別する', () => {
    const list = sans('4k3/8/8/8/8/R7/8/R5K1 w - - 0 1');
    assert.ok(list.includes('R1a2'));
    assert.ok(list.includes('R3a2'));
  });
  test('ファイルもランクも重なるときはマス目で区別する', () => {
    assert.ok(sans('4k3/8/8/8/8/Q7/8/Q1Q3K1 w - - 0 1').includes('Qa1b2'));
  });
  test('キャスリング', () => {
    const list = sans('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    assert.ok(list.includes('O-O'));
    assert.ok(list.includes('O-O-O'));
  });
  test('昇格は 4 種類すべて', () => {
    const list = sans('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    for (const s of ['a8=Q', 'a8=R', 'a8=B', 'a8=N']) assert.ok(list.includes(s), s);
  });
  test('アンパッサン', () => {
    assert.ok(sans('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2').includes('exd6'));
  });
  test('チェックには + が付く', () => {
    assert.ok(sans('4k3/8/8/8/8/8/8/R3K3 w - - 0 1').includes('Ra8+'));
  });
  test('チェックメイトには # が付く', () => {
    assert.ok(sans('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1').includes('Ra8#'));
  });
});

describe('特殊な手の適用（applyMove）', () => {
  test('キャスリングでルークも動き、権利が消える', () => {
    const core = fen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const move = M.genLegal(core).find((m) => m.castle === 'K');
    const next = M.applyMove(core, move);
    assert.equal(next.board[M.sqIndex('g1')], 'wk');
    assert.equal(next.board[M.sqIndex('f1')], 'wr');
    assert.equal(next.board[M.sqIndex('h1')], null);
    assert.equal(next.castling, 'kq');
  });
  test('アンパッサンで取られたポーンが消える', () => {
    const core = fen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
    const move = M.genLegal(core).find((m) => m.epCapture);
    const next = M.applyMove(core, move);
    assert.equal(next.board[M.sqIndex('d6')], 'wp');
    assert.equal(next.board[M.sqIndex('d5')], null);
  });
  test('2 マス進んだポーンの後ろがアンパッサンのマスになる', () => {
    const core = M.initialCore();
    const move = M.genLegal(core).find((m) => M.sqName(m.from) === 'e2' && M.sqName(m.to) === 'e4');
    assert.equal(M.sqName(M.applyMove(core, move).ep), 'e3');
  });
});

describe('棋譜の再現（replaySANHistory）', () => {
  const game = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O'];
  test('1 手ずつ指した局面と一致する', () => {
    let core = M.initialCore();
    for (const san of game) {
      const move = M.genLegal(core).find((m) => M.moveToSAN(core, m) === san);
      assert.ok(move, san);
      core = M.applyMove(core, move);
    }
    assert.deepEqual(plain(M.replaySANHistory(game).core), plain(core));
  });
  test('白番ごとのスナップショットと最終手を残す', () => {
    const result = M.replaySANHistory(game);
    assert.equal(result.history.length, game.length);
    assert.equal(result.snapshots.length, 5);
    assert.deepEqual(plain(result.lastMove), { from: M.sqIndex('e1'), to: M.sqIndex('g1') });
  });
  test('指せない手があれば例外を投げる', () => {
    assert.throws(() => M.replaySANHistory(['e4', 'e4']), /Cannot replay/);
  });
});

describe('AI（chooseMove / bestMove）', () => {
  test('1 手詰めはどちらの強さでも必ず詰ませる', () => {
    const core = fen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    for (const difficulty of ['gentle', 'normal']) {
      for (let i = 0; i < 10; i++) {
        assert.equal(M.moveToSAN(core, M.chooseMove(core, difficulty)), 'Ra8#', difficulty);
      }
    }
  });
  test('ただで取れるクイーンは取る', () => {
    const core = fen('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
    assert.equal(M.moveToSAN(core, M.bestMove(core)), 'Rxd5');
    for (let i = 0; i < 10; i++) assert.equal(M.moveToSAN(core, M.chooseMove(core, 'gentle')), 'Rxd5');
  });
  test('自己対局で常に合法手を返す', () => {
    let core = M.initialCore();
    for (let ply = 0; ply < 16 && M.genLegal(core).length; ply++) {
      const move = M.chooseMove(core, 'gentle');
      const legal = M.genLegal(core).map((m) => M.moveToSAN(core, m));
      assert.ok(legal.includes(M.moveToSAN(core, move)));
      core = M.applyMove(core, move);
    }
  });
  test('合法手がなければ null を返す', () => {
    assert.equal(M.chooseMove(fen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'gentle'), null);
  });
});

describe('パズル（PUZZLES / validatePuzzle）', () => {
  test('問題の id が重複していない', () => {
    const ids = M.PUZZLES.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length);
  });
  for (const puzzle of M.PUZZLES) {
    test(`${puzzle.id}：白番の合法な局面で、正解の初手が 1 つだけ`, () => {
      const core = M.parseFEN(puzzle.fen);
      assert.equal(core.turn, 'w');
      assert.equal(M.gameStatus(core), 'playing');
      for (const key of ['title', 'theme', 'hint', 'explanation']) assert.ok(puzzle[key], key);
      const result = M.validatePuzzle(puzzle);
      assert.equal(result.valid, true, JSON.stringify(result.solutions.map((s) => s.keySAN)));
    });
  }
  test('詰みのない局面はメイト問題として無効', () => {
    const result = M.validatePuzzle({ type: 'mate', mateIn: 2, fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1' });
    assert.equal(result.valid, false);
  });
  test('1 手詰めの局面は 2 手詰めの問題として無効', () => {
    const result = M.validatePuzzle({ type: 'mate', mateIn: 2, fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' });
    assert.equal(result.valid, false);
  });
});
