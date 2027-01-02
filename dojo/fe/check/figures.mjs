// 解説の図と本文が、書き方の誤りなく画面の形に変わるかを全部の節で確かめる
import fs from 'node:fs';
import { rich } from '../site/text.js';

const read = name => JSON.parse(fs.readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8'));
let figures = 0;
let bad = 0;
for (const c of read('chapters.json')) {
  for (const s of c.secs) {
    try {
      figures += rich(s.b, [], true).split('<figure').length - 1;
    } catch (e) {
      bad++;
      console.log('NG', c.id, s.h, e.message);
    }
  }
}
console.log(`解説の図 ${figures}枚、書き方の誤り ${bad}件`);
process.exit(bad ? 1 : 0);
