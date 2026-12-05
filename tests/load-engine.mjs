// mana-chess.html の <script> をそのまま Node の vm で実行し、
// スクリプトが公開する globalThis.ManaChess を取り出す。
// document が無い環境ではスクリプトが描画処理の手前で return するので、エンジンだけが読み込まれる。
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function loadEngine(path = new URL('../mana-chess.html', import.meta.url)) {
  const html = readFileSync(path, 'utf8');
  const match = html.match(/<script>([\s\S]*)<\/script>/);
  if (!match) throw new Error('mana-chess.html に <script> が見つかりません');
  const context = {};
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(match[1], context, { filename: 'mana-chess.html' });
  if (!context.ManaChess) throw new Error('ManaChess が公開されていません');
  return context.ManaChess;
}
