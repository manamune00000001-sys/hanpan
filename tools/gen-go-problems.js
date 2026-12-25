/* 따내기 문제 만들기: 그림 → 완전 탐색 확인 → js/go-problems.js
 * 실행: ~/.local/bin/deno run -A tools/gen-go-problems.js
 * X 흑 · O 백 · T 목표 백돌(무리마다 하나 이상) · 흑이 먼저 둔다 */
var ROOT = new URL('..', import.meta.url).pathname;
['go', 'go-ai'].forEach(function (f) { (0, eval)(Deno.readTextFileSync(ROOT + 'js/' + f + '.js')); });
var Go = HP.Go, AI = HP.GoAI;

var SRC = [
  [1, '단수된 돌 따내기', '백돌의 남은 활로 하나를 막으면 따냅니다.', '.........|.........|....X....|...XT....|....X....|.........'],
  [1, '변에 몰린 두 점', '변에서는 활로가 적어요. 남은 한 곳을 찾아보세요.', '...XTT...|....XX...|.........'],
  [1, '구석의 세 점', '이어진 돌은 활로를 함께 씁니다.', '.........|.........|.........|.........|.........|.......X.|......XT.|......XTT|.......XX'],
  [1, '들어가서 따내기', '내 돌 활로가 없어 보여도, 따내면 둘 수 있어요.', '.TX......|TTX......|XX.......'],
  [2, '양단수', '한 수로 두 곳을 동시에 단수 쳐 보세요.', '.........|.........|....X....|...XT....|..XT.....'],
  [2, '변으로 몰기', '넓은 쪽이 아니라 변 쪽으로 몰아야 합니다.', '...X.....|...XT....|....X....'],
  [2, '단수 치는 방향', '백이 달아날 넓은 쪽에서 단수 치세요.', '.........|.........|.........|.........|.........|.........|.........|.....XTX.|......TX.'],
  [2, '환격', '한 점을 일부러 내주고 더 크게 되따냅니다.', '.OO..X...|.OXTTX...|.OXXX....|..O......'],
  [2, '환격 — 세 점', '백이 따내는 순간 활로가 다시 하나가 됩니다.', '..X......|.XTX.....|XTTX.....|X..O.....|.XO......'],
  [3, '장문 씌우기', '바로 단수 치지 말고 한 칸 떨어져 가두세요.', '.........|.........|.........|....XX...|...XT....|...X.....|.........|.......O.'],
  [3, '먹여치기', '잇는 자리에 먼저 들어가 활로를 줄이세요.', '.....O.X.|.....XOO.|......XXT|.......XT|.......X.'],
  [4, '축으로 몰기', '단수, 또 단수. 변까지 지그재그로 몰아갑니다.', null, [[5, 5, 1], [6, 4, 1], [7, 4, 1], [6, 5, 3]]],
  [4, '구석 먹여치기', '구석에서는 한 점 희생이 활로를 줄여 줍니다.', '......XTT|......X.T|......X..|......X.O'],
  [5, '긴 축', '어느 쪽에서 단수 쳐야 끝까지 몰 수 있을까요?', '.........|...X.....|..XTX....|..TT.....|..XX.....']
];

var list = SRC.map(function (d, k) {
  var st = [], tg = [], id = 'g' + (k < 9 ? '0' : '') + (k + 1), N = d[0];
  function add(x, y, ch) {
    if (ch === 1 || ch === 2) st.push([x, y, ch]);
    if (ch === 3) { st.push([x, y, 2]); tg.push([x, y]); }
  }
  if (d[3]) d[3].split('|').forEach(function (l, y) { l.split('').forEach(function (c, x) { add(x, y, '.XOT'.indexOf(c)); }); });
  else d[4].forEach(function (s) { add(s[0], s[1], s[2]); });
  var g = Go.create({ size: 9, stones: st, turn: 1 }), sol = AI.solveCapture(g, tg, N);
  for (var j = 1; j < N; j++) if (AI.stillSolvable(g, tg, j)) throw new Error(id + ' ' + d[1] + ': 더 빨리 풀림 ' + j);
  if (sol.length !== 1) throw new Error(id + ' ' + d[1] + ': 첫 수 ' + JSON.stringify(sol));
  st.forEach(function (s) { if (!g.groupAt(s[0], s[1]).liberties) throw new Error(id + ' 활로 0'); });
  return { id: id, size: 9, stones: st, turn: 1, goal: 'capture', target: tg, movesAllowed: N, first: sol[0], title: d[1], tip: d[2] };
});
Deno.writeTextFileSync(ROOT + 'js/go-problems.js',
  '/* tools/gen-go-problems.js 가 만든 파일 — 완전 탐색으로 확인한 따내기 문제 (손으로 고치지 말 것) */\n' +
  '(function (root) {\n  var HP = root.HP = root.HP || {};\n  HP.GO_PROBLEMS = [\n' +
  list.map(function (p) { return '    ' + JSON.stringify(p); }).join(',\n') +
  '\n  ];\n})(typeof globalThis !== \'undefined\' ? globalThis : this);\n');
list.forEach(function (p) { console.log(p.id, 'N=' + p.movesAllowed, p.title, 'first', p.first.join(',')); });
