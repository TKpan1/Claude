/* 計算欄。f: 入力欄 [名前, 見出し, 種類, 最初の値, 単位, 補足]、run: 答えの表示、pre: 前提、s: 出典 */
const yen = v => (Math.round(v) || 0).toLocaleString('ja-JP').replace('-', '−');
const minus = v => (Math.round(v) ? '−' : '') + yen(v);
const E = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const big = (cap, v, unit = '円') => `<p class="cap">${E(cap)}</p><p class="big">${E(v)}<small>${E(unit)}</small></p>`;
const tbl = (rows, sum = true) => `<table>${rows.map((r, i) => `<tr${sum && i === rows.length - 1 ? ' class="sum"' : ''}>${r.map(c => `<td>${E(c)}</td>`).join('')}</tr>`).join('')}</table>`;
const note = t => `<p class="n">${E(t)}</p>`, msg = t => `<p class="msg">${E(t)}</p>`;
const jday = s => { const [y, m, d] = s.split('-').map(Number); return `${y}年${m}月${d}日（${'日月火水木金土'[new Date(y, m - 1, d).getDay()]}）`; };
const today = () => { const t = new Date(); return CALC.addDays(`${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}`, 0); };

const FORMS = [
  { id: 'net', t: '手取り', d: '月給から保険料と税金を引いた額', k: '給料 社会保険料 所得税 住民税 額面',
    f: [['base', '月給（通勤手当を入れない）', 'yen', 220000, '円', '残業代や手当がある月は足す'], ['commute', '通勤手当（1か月分）', 'yen', 10000, '円'], ['bonus', 'ボーナス1回の額', 'yen', 0, '円'], ['times', 'ボーナスの回数（1年）', 'num', 2, '回'],
      ['pref', '会社がある都道府県', 'pref', '東京', '', '協会けんぽの保険料率が都道府県で違う'], ['first', '去年は収入がなかった（入社1年目など）', 'check', true, '', '住民税を0円にする'], ['care', '40歳から64歳', 'check', false, '', '介護保険料を足す'],
      ['deps', '養っている16歳以上の家族（配偶者を除く）', 'num', 0, '人'], ['spouse', '配偶者控除を受けられる配偶者がいる', 'check', false, '', '給料だけなら、配偶者の年収が136万円以下'], ['special', '農林水産・清酒の製造・建設の仕事', 'check', false, '', '雇用保険料率が1,000分の6になる']],
    run(v) {
      const r = CALC.takeHome({ ...v, times: Math.min(12, Math.round(v.times)), deps: Math.min(10, Math.round(v.deps)) });
      const m = v.base + v.commute - r.monthSocial - r.monthTax - r.monthResident;
      return big('1か月の手取り（めやす）', yen(m))
        + tbl([['月給と通勤手当', yen(v.base + v.commute) + '円'], ['健康保険料' + (v.care ? '（介護保険をふくむ）' : ''), minus(r.month.health) + '円'], ['子ども・子育て支援金', minus(r.month.support) + '円'], ['厚生年金保険料', minus(r.month.pension) + '円'], ['雇用保険料', minus(r.month.employment) + '円'], ['所得税（1か月の平均）', minus(r.monthTax) + '円'], ['住民税', minus(r.monthResident) + '円'], ['手取り', yen(m) + '円']])
        + `<p class="n">1年の手取り 約${yen(r.netYear)}円${v.bonus > 0 ? '（ボーナスをふくむ）' : ''}。1年の所得税 約${yen(r.tax)}円。</p>`
        + (v.first ? note(`翌年6月からの住民税 月に約${yen(r.resident / 12)}円（この給料で1年間働いた場合）。`) : '');
    },
    pre: ['協会けんぽの令和8年度の率と、令和8年分の所得税で計算します。会社の健康保険組合に入っている人は、保険料が違います。', 'この給料で1月から12月まで働いたものとして計算します。年の途中に入社した人は、1年の所得税がこれより少なくなります。', '所得税は、年末調整のあとの1年分を月にならした額で、毎月の明細の額とは違います。', '住民税は、所得割10%、調整控除、年5,000円で計算します。去年も同じ収入だったものとし、市区町村ごとの違いと、所得が少ない人にかからない決まりは入れていません。', '生命保険料控除、住宅ローン控除、iDeCoなどは入れていません。家族の控除は、1人38万円（住民税33万円）です。'],
    s: ['kkr08', 'kktokyo', 'nkhoshu', 'nkryogaku', 'koyouryo', 'nta1410', 'nta1199', 'nta2260', 'nta1180', 'nta1191', 'nencho', 'juminzei', 'jumincalc', 'chihouzei'], a: '令和8年度・令和8年分', it: ['pay-slip', 'pay-shaho', 'pay-tax', 'pay-jumin'] },

  { id: 'overtime', t: '残業代', d: '月給と残業した時間から出す', k: '割増賃金 深夜 休日出勤',
    f: [['base', '月給（家族・通勤・住宅手当などを除く）', 'yen', 220000, '円'], ['days', '1年に働く日数', 'num', 250, '日', '会社のカレンダーや就業規則にある'], ['h', '1日の働く時間', 'num', 8, '時間'], ['over', '1か月の残業（1日8時間・週40時間を超えた分）', 'num', 20, '時間'], ['night', 'そのうち夜10時から朝5時', 'num', 0, '時間'], ['holiday', '法律で決まった休日に働いた時間', 'num', 0, '時間', '週に1日（または4週に4日）の休日']],
    run(v) {
      const hours = CALC.monthHours(v.days, v.h); if (!(hours > 0)) return msg('1年に働く日数と、1日の働く時間を入れてください。');
      const r = CALC.overtime({ base: v.base, hours, over: v.over, night: v.night, holiday: v.holiday });
      return big('1か月の残業代（めやす）', yen(r.total))
        + tbl([['1時間あたりの給料', yen(r.hourly) + '円'], [`残業 ${Math.min(v.over, 60)}時間 ×1.25`, yen(r.over) + '円'], ...(v.over > 60 ? [[`60時間を超えた ${v.over - 60}時間 ×1.5`, yen(r.over60) + '円']] : []), ...(v.night > 0 ? [[`深夜 ${v.night}時間 ×0.25を足す`, yen(r.night) + '円']] : []), ...(v.holiday > 0 ? [[`休日 ${v.holiday}時間 ×1.35`, yen(r.holiday) + '円']] : []), ['合計', yen(r.total) + '円']])
        + (v.over > 45 ? msg('残業が月45時間を超えています。原則の上限は月45時間、年360時間です。') : '');
    },
    pre: ['法律で決まった最低の割増率で計算します。会社の決まりがこれより高ければ、そちらになります。', '1時間あたりの給料は、月給×12か月÷（1年に働く日数×1日の時間）です。', '計算から外す手当は、家族手当、通勤手当、別居手当、子女教育手当、住宅手当、臨時の賃金、1か月を超える期間ごとの賃金です。', '固定残業代、変形労働時間制、管理職の扱いは入れていません。'],
    s: ['roukihou', 'roukisoku', 'faqwari', 'faqkiso', 'chingin', 'warimashi'], a: '令和8年7月17日施行の労働基準法', it: ['work-wari', 'work-hours'] },

  { id: 'med', t: '高額療養費', d: '1か月に払う治療費の上限', k: '医療費 入院 手術 限度額',
    f: [['band', '年収（税金などを引く前）', 'sel', 'u', '', '', () => RATES.kougaku.bands.map(b => [b.id, b.name])], ['kind', 'わかっている額', 'sel', 'total', '', '', () => [['total', '総医療費（10割の額）'], ['paid', '窓口で払う3割の額']]], ['cost', 'その額（1か月分）', 'yen', 1000000, '円'], ['many', '直近12か月で4回目より後', 'check', false, '', 'この1年に、上限に当たった月が3か月以上ある']],
    run(v) {
      const total = v.kind === 'total' ? v.cost : v.cost / .3, r = CALC.medicalCap(total, v.band, v.many);
      return big('1か月に払う額（めやす）', yen(r.pay)) + tbl([['総医療費（10割）', yen(total) + '円'], ['3割の額', yen(r.paid) + '円'], ['1か月の上限', yen(r.cap) + '円'], ['上限を超えて払わなくてよい額', yen(r.back) + '円']])
        + note(r.back ? 'マイナ保険証か限度額適用認定証を使わずに3割を払ったときは、あとから申請すると、この額が戻ります。' : '3割の額が上限より少ないので、戻る額はありません。');
    },
    pre: ['70歳未満の人の、令和8年8月から令和9年7月までの上限です。', '健康保険が使える治療費だけが対象です。入院中の食事代や、個室などの差額は別にかかります。', '区分は正しくは標準報酬月額で決まります。住民税がかからない世帯は、年収に関係なくその区分です。', '1か所の病院の1か月分として計算します。いくつかの病院や家族の分を合わせる計算と、1年間の上限は入れていません。'],
    s: ['kkkougaku', 'mhlwkougaku', 'kougakupdf'], a: '令和8年8月から令和9年7月', it: ['sick-cap', 'sick-window'] },

  { id: 'sickpay', t: '傷病手当金', d: '病気で会社を休んだときに出る額', k: '休職 病気 欠勤',
    f: [['avg', '直近12か月の標準報酬月額の平均', 'yen', 240000, '円', 'わからないときは、通勤手当を入れた月給で試す'], ['days', '続けて休む日数', 'num', 30, '日', '会社の休日も数える'], ['short', '健康保険に入って12か月たっていない', 'check', false, '', '平均が32万円より高いときは、32万円で計算する']],
    run(v) {
      const r = CALC.sickPay(v.short ? Math.min(v.avg, 320000) : v.avg, v.days);
      return big('もらえる額（めやす）', yen(r.total)) + tbl([['1日の額', yen(r.daily) + '円'], ['出ない日（はじめの3日）', Math.min(3, v.days) + '日'], ['出る日', r.days + '日'], ['合計', yen(r.total) + '円']]);
    },
    pre: ['協会けんぽの計算のしかたです。仕事と関係のない病気やけがで、休んだ日に給料が出ない場合の額です。', '1日の額は、平均を30で割って10円未満を四捨五入し、3分の2にして1円未満を四捨五入します。', 'もらえるのは、支給を始めた日から通算で1年6か月までです。'],
    s: ['kkshobyo', 'kenpohou'], a: '令和8年度', it: ['sick-pay'] },

  { id: 'movein', t: '入居の初期費用', d: '敷金、礼金、手数料、引っ越し代の合計', k: '敷金 礼金 仲介手数料 前家賃 引っ越し',
    f: [['rent', '家賃', 'yen', 60000, '円'], ['kanri', '管理費・共益費', 'yen', 3000, '円'], ['shiki', '敷金', 'num', 1, 'か月'], ['rei', '礼金', 'num', 1, 'か月'], ['chukai', '仲介手数料（税込み）', 'num', 0.55, 'か月', '0.55か月まで。承諾したときは1.1か月まで'], ['mae', '前払いする家賃', 'num', 1, 'か月'], ['hosho', '保証会社の費用', 'yen', 0, '円'], ['hoken', '火災保険', 'yen', 0, '円'], ['kagi', '鍵の交換など', 'yen', 0, '円'], ['hikkoshi', '引っ越し代', 'yen', 0, '円'], ['kagu', '家具・家電', 'yen', 0, '円']],
    run(v) {
      const r = CALC.moveIn(v);
      return big('用意するお金の合計', yen(r.total)) + tbl([...r.lines.filter(l => l[1] > 0).map(l => [l[0], yen(l[1]) + '円']), ['合計', yen(r.total) + '円']])
        + (r.feeOver ? msg('仲介手数料が、法律の上限（家賃の1.1か月分、税込み）を超えています。') : r.feeConsent ? note('仲介手数料が0.55か月分を超えるには、仲介を頼むときに借りる人の承諾が必要です。') : '');
    },
    pre: ['はじめに入っている数字は例で、相場を調べたものではありません。見積もりの額に変えて使います。', '仲介手数料は、管理費を入れない家賃で計算します。', '月の途中で入居するときの日割りの家賃は、前払いする家賃を「1.5か月」のようにして合わせます。'],
    s: ['chukai'], a: '2026年12月時点', it: ['home-cost', 'home-before'] },

  { id: 'restore', t: '退去のときの壁紙代', d: '住んだ年数の分を引いた負担額', k: '退去費用 原状回復 クロス 敷金',
    f: [['area', '張り替える広さ', 'num', 20, '㎡', '傷つけた面の1面分までが基本'], ['price', '1㎡の値段', 'yen', 1200, '円', '請求書か見積もりの単価'], ['years', '壁紙を張り替えてからの年数', 'num', 4, '年', '入居のとき新品なら、住んだ年数']],
    run(v) {
      const r = CALC.restore(v.area, v.price, v.years);
      return big('自分が払う額（めやす）', yen(r.share)) + tbl([['張り替えの代金', yen(r.cost) + '円'], ['負担する割合', (r.ratio * 100).toFixed(1) + '%'], ['自分の負担', yen(r.share) + '円']]) + (v.years >= 6 ? note('6年を過ぎた壁紙の価値は1円とみます。わざとした落書きなどは、張り替えの手間の費用を求められることがあります。') : '');
    },
    pre: ['借りた人が傷つけたりよごしたりして、張り替えが必要になったときの額です。ふつうに住んでついた傷みは対象外です。', '国のガイドラインの考え方で、壁紙の価値は6年で1円になるまで同じ割合で減るものとします。カーペット、クッションフロアも6年です。', 'ガイドラインに強制力はなく、契約書の特約で変わることがあります。'],
    s: ['genjo'], a: '原状回復ガイドライン（再改訂版）', it: ['home-exit', 'home-photo'] },

  { id: 'repay', t: 'リボ払い・分割の返済', d: '返し終わるまでの月数と手数料', k: 'カードローン 利息 借金',
    f: [['bal', '残っている額', 'yen', 300000, '円'], ['rate', '手数料・利息の率（年）', 'num', 15, '%', 'カードの明細や会員規約にある'], ['pay', '毎月払う額', 'yen', 10000, '円'], ['mode', '払い方', 'sel', 'total', '', '', () => [['total', '毎月の額に手数料がふくまれる'], ['principal', '毎月の額に手数料を足して払う']]]],
    run(v) {
      if (!(v.bal > 0)) return msg('残っている額を入れてください。');
      const r = CALC.repay(v.bal, v.rate / 100, v.pay, v.mode);
      if (r.never) return v.pay > 0 ? `<p class="cap">この額では返し終わりません</p>` + msg(`1か月の手数料が約${yen(r.first)}円で、毎月払う額以上になっています。`) : msg('毎月払う額を入れてください。');
      const y = Math.floor(r.months / 12), m = r.months % 12, step = Math.max(1, Math.ceil(r.rows.length / 40));
      return big('手数料の合計（めやす）', yen(r.fee)) + tbl([['返し終わるまで', `${y ? y + '年' : ''}${m ? m + 'か月' : ''}（${r.months}回）`], ['借りた額', yen(v.bal) + '円'], ['払う額の合計', yen(r.total) + '円']])
        + chart({ name: '残りの額', axis: 'か月後', x: n => n + 'か月後', series: [['残りの額', 's2']], rows: r.rows.filter((_, i) => i % step === 0 || i === r.rows.length - 1) });
    },
    pre: ['新しい買い物や借り入れをしないで、毎月同じ額を払いつづけた場合の計算です。', '手数料は、残っている額×年の率÷12で、1円未満は切り捨てます。日割りの計算や、残りの額で毎月の額が変わる方式とは差が出ます。', 'お金を借りるときの利息の上限は、10万円未満が年20%、10万円以上100万円未満が年18%、100万円以上が年15%です。'],
    s: ['ribo', 'seinen', 'risoku'], a: '2026年12月時点', it: ['loan-ribo', 'loan-rate', 'loan-help'] },

  { id: 'saving', t: '積立', d: '毎月の積立が何年後にいくらになるか', k: '複利 NISA 投資信託 貯金',
    f: [['m', '毎月積み立てる額', 'yen', 30000, '円'], ['rate', '1年に増える割合', 'num', 3, '%', '減る場合は −2 のように入れる。0なら積み立てた額のまま'], ['y', '続ける年数', 'num', 20, '年']],
    run(v) {
      const y = Math.max(1, Math.min(60, Math.round(v.y))), rate = Math.max(-50, Math.min(30, v.rate)), r = CALC.saving(v.m, rate / 100, y);
      return big(`${y}年後の額（計算の上での額）`, yen(r.value / 1e4), '万円') + tbl([['積み立てた額', yen(r.paid / 1e4) + '万円'], [r.gain < 0 ? '減った分' : '増えた分', yen(r.gain / 1e4) + '万円']], false)
        + chart(rate >= 0 ? { name: '1年ごとの額', axis: '年後', x: n => n + '年後', series: [['積み立てた額', 's1'], ['増えた分', 's2']], rows: r.rows.slice(1).map(a => [a[0], a[1], Math.max(0, a[2] - a[1])]) } : { name: '1年ごとの額', axis: '年後', x: n => n + '年後', series: [['残る額', 's2']], rows: r.rows.slice(1).map(a => [a[0], a[2]]) });
    },
    pre: ['毎年同じ割合で増えつづけると決めた計算です。実際の投資では割合が毎年変わり、積み立てた額より減ることもあります。', '金融庁の「つみたてシミュレーター」と同じ式で、はじめの数字も同じです。税金と手数料は入れていません。', '3%という割合は、特定の商品の見込みを表すものではありません。'],
    s: ['sim', 'invest'], a: '2026年12月時点', it: ['grow-first', 'grow-spread', 'grow-nisa'] },

  { id: 'leave', t: '有給休暇の日数', d: '入社日から、もらえる日と日数を出す', k: '有休 年休 パート',
    f: [['start', '入社した日', 'date', '2026-04-01', ''], ['week', '1週間に働く日', 'sel', '5', '', '4日以下は、週30時間より短く働く人の日数', () => [['5', '5日以上、または週30時間以上'], ['4', '4日'], ['3', '3日'], ['2', '2日'], ['1', '1日']]]],
    run(v) {
      if (!/^\d{4}-\d\d-\d\d$/.test(v.start)) return msg('入社した日を入れてください。');
      const g = CALC.leave(v.start, +v.week), t = today(), n = g.findIndex(x => x.date > t);
      return (n < 0 ? big('1年ごとにもらえる日数', g[6].days, '日') : big(`次は ${jday(g[n].date)}`, g[n].days, '日'))
        + `<table><tr><th>入社から</th><th>もらえる日</th><th>日数</th></tr>${g.map((x, i) => `<tr${i === n ? ' class="now"' : ''}><td>${x.label}</td><td>${jday(x.date)}</td><td>${x.days}日</td></tr>`).join('')}</table>`;
    },
    pre: ['法律で決まった最低の日数です。会社によっては、もっと早く、多くもらえます。', 'それぞれの期間に、働く日の8割以上出勤していることが条件です。', '6年6か月よりあとは、1年ごとに同じ日数です。使えるのは、もらってから2年です。'],
    s: ['yukyu', 'roukihou'], a: '令和8年7月17日施行の労働基準法', it: ['work-yukyu'] },

  { id: 'cooling', t: 'クーリング・オフの期限', d: '書面を受け取った日から最後の日を出す', k: '訪問販売 契約 解約 期限',
    f: [['got', '契約の書面を受け取った日', 'date', 'today', '', '申込書と契約書の、早いほうを受け取った日'], ['kind', '契約の種類', 'sel', '8', '', '', () => [['8', '8日間：訪問販売、電話での勧誘、エステ・語学教室など、訪問購入'], ['20', '20日間：マルチ商法、内職・モニターの商法']]]],
    run(v) {
      if (!/^\d{4}-\d\d-\d\d$/.test(v.got)) return msg('書面を受け取った日を入れてください。');
      const d = CALC.coolingOff(v.got, +v.kind);
      return big('この日までに知らせる', jday(d), '') + (d < today() ? msg('期限を過ぎています。書面に足りないところがあるときなどは、過ぎてもできる場合があるので、電話188で確かめられます。') : note('はがきなどの書面か、メール・専用フォームで知らせ、記録を残します。'));
    },
    pre: ['書面を受け取った日を1日目として数えます。', 'ネット通販にクーリング・オフはありません。条件によって、できない取引もあります。'],
    s: ['cooling'], a: '2022年6月1日更新のページ', it: ['buy-cooling', 'buy-188'] }
];
