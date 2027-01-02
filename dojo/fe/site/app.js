// 始まり：画面を登録し、問題と記録を読み込む
import { $, main } from './dom.js';
import { CH, loadAll, store } from './learn.js';
import { PAGES, render, route } from './nav.js';
import { Trail } from './trail.js';
import { book, chapter } from './screens/book.js';
import { cards, hasCards } from './screens/cards.js';
import { drill } from './screens/drill.js';
import { exam, hasExam } from './screens/exam.js';
import { home } from './screens/home.js';
import { lab } from './screens/lab.js';
import { log } from './screens/log.js';
import { quiz } from './screens/quiz.js';
import { sums } from './screens/sums.js';

Object.assign(PAGES, { home, book, ch: chapter, drill, quiz, cards, exam, lab, log, sums });

// 「戻る」で開き直せるのは、中身が残っている画面だけ
const CAN = { '#quiz': () => !!store.get('run'), '#cards': hasCards, '#exam': hasExam };
Trail.can = h => CAN[h]?.() ?? true;

// 別の端末での記録が届いたとき、問題を解いている途中なら画面を描き直さない
const BUSY = ['quiz', 'cards', 'exam', 'lab'];
store.start(
  first => {
    if (CH.length && (first || !BUSY.includes(route().p))) render();
  },
  text => {
    $('#status').textContent = text;
  },
);

try {
  await loadAll();
  render();
} catch {
  main.innerHTML = '<p class="wait">問題を読み込めませんでした。通信を確認して、ページを開き直してください。</p>';
}
