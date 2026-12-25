/* 한판 — 혼자 여행(스토리) 6장 36단계 · 별 · 급수 */
(function (root) {
  var HP = root.HP = root.HP || {};

  /* 단계 꼴
     match  : { kind:'match', cfg:{ game, size, rule, ai, me, timer, target, handicap, komi }, star3:{…} }
     puzzle : { kind:'puzzle', pick:[winIn, winIn, winIn] }   — 오목 묘수풀이(수 깊이로 고른다)
     goprob : { kind:'goprob', pick:[n, n, n] }               — 바둑 따내기 문제(허용 수로 고른다)
     star3  : { moves:N } 내 돌 N개 안에 승 · { margin:N } N집 이상 승 · { clean:true } 내 돌을 하나도 안 잃음 · 퍼즐은 한 번도 안 틀림 */
  var CH = [
    {
      id: 'c1', theme: 'hanok', name: '사랑방', foe: '콩돌', mark: 'dot', unlock: 'jeju',
      blurb: '따뜻한 나무판 앞에 꼬마 돌 콩돌이 앉아 있어요. 다섯 알을 먼저 이으면 이기는 놀이부터.',
      stages: [
        { id: '1-1', title: '다섯 알 잇기', kind: 'match', cfg: { game: 'omok', size: 13, rule: 'free', ai: 1, me: 1 }, star3: { moves: 12 },
          intro: ['콩돌: 가로든 세로든 대각선이든, 다섯 알을 나란히 놓으면 이기는 거야!', '검은 돌이 먼저 둬요. 한가운데부터 시작해 볼까요?'] },
        { id: '1-2', title: '한 수로 끝내기', kind: 'puzzle', pick: [1, 1, 1],
          intro: ['콩돌: 다섯 알이 되는 자리가 딱 하나 있어. 찾아봐!'] },
        { id: '1-3', title: '넓은 판, 흰 돌', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'free', ai: 1, me: 2 }, star3: { moves: 16 },
          intro: ['이번에는 흰 돌이에요. 나중에 두는 쪽은 먼저 막고, 틈이 나면 이어요.', '빨간 고리는 막지 않으면 지는 자리예요.'] },
        { id: '1-4', title: '쌍삼은 안 돼요', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'double3', ai: 2, me: 1 }, star3: { moves: 20 },
          intro: ['콩돌: 동네 규칙! 한 수로 열린 삼을 두 개 만들면 반칙이야.', '둘 수 없는 자리에는 빨간 가위표가 떠요.'] },
        { id: '1-5', title: '한 수 앞 보기', kind: 'puzzle', pick: [1, 2, 2],
          intro: ['사를 만들면 상대는 막을 수밖에 없어요. 막은 다음을 그려 보세요.'] },
        { id: '1-6', title: '콩돌의 도전', kind: 'match', boss: true, cfg: { game: 'omok', size: 15, rule: 'double3', ai: 3, me: 1 }, star3: { moves: 24 },
          intro: ['콩돌: 이제 봐주지 않을 거야. 진짜로 한 판!'], outro: ['콩돌: 졌다…! 바닷가 몽돌 할망한테도 가 봐. 귤빛 돌을 쓰신대.'] }
      ]
    },
    {
      id: 'c2', theme: 'chalk', name: '칠판 낙서', foe: '분필 선생', mark: 'ring', unlock: 'arcade',
      blurb: '쉬는 시간 칠판 앞. 분필 선생이 바둑의 첫걸음, 돌 따내기를 알려 줍니다.',
      stages: [
        { id: '2-1', title: '숨길을 막아라', kind: 'goprob', pick: [1, 1, 1],
          intro: ['분필 선생: 돌 옆의 빈 점이 숨길이에요. 숨길이 다 막히면 돌은 판에서 나갑니다.', '점선 고리가 쳐진 돌을 따내 보세요.'] },
        { id: '2-2', title: '하나만 따내도 승', kind: 'match', cfg: { game: 'capture', size: 9, target: 1, ai: 1, me: 1 }, star3: { clean: true },
          intro: ['따내기 바둑이에요. 상대 돌을 먼저 하나 따내면 이깁니다.', '주황 느낌표는 숨길이 하나 남은 돌이에요.'] },
        { id: '2-3', title: '몰아서 잡기', kind: 'goprob', pick: [2, 2, 2],
          intro: ['분필 선생: 도망갈 길을 먼저 보고, 그 길을 막는 쪽으로 모세요.'] },
        { id: '2-4', title: '세 알 따내기', kind: 'match', cfg: { game: 'capture', size: 9, target: 3, ai: 2, me: 1 }, star3: { clean: true },
          intro: ['이번에는 세 알을 먼저 따내야 해요. 내 돌의 숨길도 같이 살피세요.'] },
        { id: '2-5', title: '수읽기 연습', kind: 'goprob', pick: [3, 3, 4],
          intro: ['분필 선생: 한 수 한 수 몰아가면 끝이 보여요. 차분하게.'] },
        { id: '2-6', title: '분필 선생의 시험', kind: 'match', boss: true, cfg: { game: 'capture', size: 9, target: 5, ai: 3, me: 1 }, star3: { clean: true },
          intro: ['분필 선생: 다섯 알 내기입니다. 배운 걸 다 써 보세요.'], outro: ['분필 선생: 합격! 따내기를 알았으니 진짜 바둑도 금방이에요.'] }
      ]
    },
    {
      id: 'c3', theme: 'jeju', name: '제주 바당', foe: '몽돌 할망', mark: 'wave', unlock: 'space',
      blurb: '현무암 돌판에 귤빛 돌. 바닷가의 몽돌 할망은 판을 넓게 봅니다.',
      stages: [
        { id: '3-1', title: '두 수 앞', kind: 'puzzle', pick: [2, 2, 2],
          intro: ['몽돌 할망: 사를 두고, 막게 하고, 또 사. 두 번이면 끝나는 자리가 이서.'] },
        { id: '3-2', title: '바닷바람 한 판', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'double3', ai: 3, me: 2 }, star3: { moves: 26 },
          intro: ['흰 돌로 둡니다. 상대의 열린 삼은 일찍 막아 두는 게 편해요.'] },
        { id: '3-3', title: '물때가 급해요', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'double3', ai: 3, me: 1, timer: 10 }, star3: { moves: 26 },
          intro: ['몽돌 할망: 물 들어온다! 한 수에 십 초.', '시간이 다 되면 돌이 아무 데나 놓여요.'] },
        { id: '3-4', title: '안개 낀 바당', kind: 'match', cfg: { game: 'fog', size: 15, rule: 'free', ai: 2, me: 1 }, star3: { moves: 26 },
          intro: ['안개 오목이에요. 돌은 여섯 수가 지나면 안개에 가려집니다.', '어디에 뭐가 있었는지 기억하면서 두세요.'] },
        { id: '3-5', title: '여섯 알 잇기', kind: 'match', cfg: { game: 'connect6', size: 19, ai: 2, me: 1 }, star3: { moves: 30 },
          intro: ['육목이에요. 첫 수만 한 알, 그다음부터는 한 번에 두 알씩 둡니다.', '여섯 알을 먼저 이으면 이겨요.'] },
        { id: '3-6', title: '몽돌 할망의 파도', kind: 'match', boss: true, cfg: { game: 'omok', size: 15, rule: 'double3', ai: 4, me: 1 }, star3: { moves: 30 },
          intro: ['몽돌 할망: 이번 파도는 좀 쎄다. 단단히 버텨라.'], outro: ['몽돌 할망: 잘도 뒀저. 붓 잡는 선비한테 가면 더 깊은 수를 배울 거여.'] }
      ]
    },
    {
      id: 'c4', theme: 'ink', name: '먹과 한지', foe: '먹돌 선비', mark: 'brush', unlock: null,
      blurb: '한지 위에 붓으로 그은 줄. 먹돌 선비는 검은 돌의 예법, 렌주 규칙을 가르칩니다.',
      stages: [
        { id: '4-1', title: '세 수 앞', kind: 'puzzle', pick: [3, 3, 3],
          intro: ['먹돌 선비: 사, 사, 그리고 오. 세 번의 붓질을 미리 그려 보시오.'] },
        { id: '4-2', title: '검은 돌의 예법', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'renju', ai: 3, me: 1 }, star3: { moves: 28 },
          intro: ['렌주 규칙이에요. 검은 돌은 삼삼, 사사, 여섯 알 이상이 모두 금지입니다.', '흰 돌은 제한이 없어서, 금지 자리로 몰리지 않게 조심해야 해요.'] },
        { id: '4-3', title: '흰 돌의 길', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'renju', ai: 4, me: 2 }, star3: { moves: 30 },
          intro: ['먹돌 선비: 흰 돌은 자유롭소. 검은 돌이 둘 수 없는 자리를 노려 보시오.'] },
        { id: '4-4', title: '붓끝 수읽기', kind: 'puzzle', pick: [3, 3, 4],
          intro: ['막는 자리까지 읽어야 끝이 보입니다.'] },
        { id: '4-5', title: '빠른 붓', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'renju', ai: 4, me: 1, timer: 15 }, star3: { moves: 30 },
          intro: ['먹돌 선비: 생각이 길면 먹이 마르오. 한 수에 십오 초.'] },
        { id: '4-6', title: '먹돌 선비', kind: 'match', boss: true, cfg: { game: 'omok', size: 15, rule: 'renju', ai: 5, me: 1 }, star3: { moves: 34 },
          intro: ['먹돌 선비: 예법대로, 한 판 청하오.'], outro: ['먹돌 선비: 훌륭하오. 밤하늘의 달돌이 그대를 기다리고 있소.'] }
      ]
    },
    {
      id: 'c5', theme: 'space', name: '별밤', foe: '달돌', mark: 'moon', unlock: null,
      blurb: '밤하늘 아래 아홉 줄 판. 달돌과는 집을 더 많이 짓는 진짜 바둑을 둡니다.',
      stages: [
        { id: '5-1', title: '아홉 줄 첫 대국', kind: 'match', cfg: { game: 'go', size: 9, komi: 0.5, handicap: 2, ai: 1, me: 1 }, star3: { margin: 10 },
          intro: ['달돌: 바둑은 돌로 울타리를 쳐서 집을 많이 가진 쪽이 이겨.', '둘 데가 없으면 「한 수 쉬기」. 둘 다 쉬면 집을 셉니다. 두 점을 먼저 놓고 시작해요.'] },
        { id: '5-2', title: '별자리 따내기', kind: 'goprob', pick: [3, 4, 5],
          intro: ['달돌: 따내기는 집 짓기의 기본이야. 조금 긴 수읽기!'] },
        { id: '5-3', title: '달돌과 한 판', kind: 'match', cfg: { game: 'go', size: 9, komi: 6.5, ai: 2, me: 1 }, star3: { margin: 10 },
          intro: ['이번에는 맞바둑이에요. 흰 돌은 나중에 두는 대신 6집 반을 덤으로 받습니다.'] },
        { id: '5-4', title: '다섯 알 따내기', kind: 'match', cfg: { game: 'capture', size: 9, target: 5, ai: 5, me: 1 }, star3: { clean: true },
          intro: ['달돌: 따내기 실력 좀 볼까? 나도 이번엔 수를 읽을 거야.'] },
        { id: '5-5', title: '열세 줄 밤하늘', kind: 'match', cfg: { game: 'go', size: 13, komi: 0.5, handicap: 3, ai: 2, me: 1 }, star3: { margin: 15 },
          intro: ['판이 넓어졌어요. 귀와 변부터 차지하고, 세 점을 먼저 놓고 시작합니다.'] },
        { id: '5-6', title: '달돌의 진심', kind: 'match', boss: true, cfg: { game: 'go', size: 9, komi: 6.5, ai: 4, me: 1 }, star3: { margin: 5 },
          intro: ['달돌: 진심으로 둘게. 한 집이라도 이기면 네 승리야.'], outro: ['달돌: 멋진 한 판이었어. 마지막으로, 궁궐의 옥돌 임금님이 남았어.'] }
      ]
    },
    {
      id: 'c6', theme: 'gold', name: '황금 궁궐', foe: '옥돌 임금', mark: 'crown', unlock: 'gold',
      blurb: '옻칠 판에 금줄. 옥돌 임금이 여태 배운 모든 것을 시험합니다.',
      stages: [
        { id: '6-1', title: '네 수 앞', kind: 'puzzle', pick: [4, 4, 4],
          intro: ['궁궐 문지기: 네 수 앞을 보지 못하면 문은 열리지 않는다.'] },
        { id: '6-2', title: '문지기', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'double3', ai: 6, me: 1 }, star3: { moves: 36 },
          intro: ['문지기: 여기서부터는 한 수도 그냥 주지 않는다.'] },
        { id: '6-3', title: '속기 결투', kind: 'match', cfg: { game: 'omok', size: 15, rule: 'double3', ai: 5, me: 1, timer: 10 }, star3: { moves: 34 },
          intro: ['한 수에 십 초. 손이 먼저 알고 있어야 합니다.'] },
        { id: '6-4', title: '여섯 알의 방', kind: 'match', cfg: { game: 'connect6', size: 19, ai: 4, me: 2 }, star3: { moves: 36 },
          intro: ['육목의 방. 한 번에 두 알, 막는 것도 두 알입니다.'] },
        { id: '6-5', title: '옥돌의 바둑', kind: 'match', cfg: { game: 'go', size: 9, komi: 6.5, ai: 5, me: 1 }, star3: { margin: 5 },
          intro: ['옥돌 임금: 오목만으로는 왕좌에 닿을 수 없노라. 바둑으로 오라.'] },
        { id: '6-6', title: '옥돌 임금', kind: 'match', boss: true, cfg: { game: 'omok', size: 15, rule: 'renju', ai: 8, me: 1 }, star3: { moves: 40 },
          intro: ['옥돌 임금: 마지막 한 판이로다. 예법은 렌주, 그대가 검은 돌.'], outro: ['옥돌 임금: 과연! 이 판과 돌은 이제 그대의 것이오.', '황금 궁궐 컨셉이 열렸어요.'] }
      ]
    }
  ];

  var RANKS = [[0, '30급'], [6, '25급'], [15, '20급'], [27, '15급'], [42, '10급'], [58, '5급'], [74, '1급'], [90, '초단'], [102, '3단'], [108, '국수']];
  var flat = []; CH.forEach(function (c, ci) { c.stages.forEach(function (s, si) { s.ch = ci; s.idx = flat.length; s.no = si + 1; flat.push(s); }); });

  HP.Story = {
    chapters: CH, stages: flat,
    stage: function (id) { for (var i = 0; i < flat.length; i++) if (flat[i].id === id) return flat[i]; return null; },
    next: function (id) { var s = HP.Story.stage(id); return s && flat[s.idx + 1] ? flat[s.idx + 1] : null; },
    stars: function (save) { var n = 0, st = (save && save.stars) || {}; for (var k in st) n += st[k] || 0; return n; },
    cleared: function (save, id) { return !!(save && save.stars && save.stars[id] > 0); },
    /* 앞 단계를 깨야 열린다(첫 단계는 늘 열림) */
    open: function (save, id) { var s = HP.Story.stage(id); if (!s) return false; if (s.idx === 0) return true; return HP.Story.cleared(save, flat[s.idx - 1].id); },
    chapterDone: function (save, ci) { return CH[ci].stages.every(function (s) { return HP.Story.cleared(save, s.id); }); },
    rank: function (save) { var n = HP.Story.stars(save), r = RANKS[0][1]; RANKS.forEach(function (x) { if (n >= x[0]) r = x[1]; }); return r; },
    /* 컨셉이 열렸는지: 처음부터 넷 + 장을 깨면 하나씩 */
    themeOpen: function (save, themeId) {
      for (var i = 0; i < CH.length; i++) if (CH[i].unlock === themeId) return HP.Story.chapterDone(save, i);
      return true;
    },
    themeLockText: function (themeId) {
      for (var i = 0; i < CH.length; i++) if (CH[i].unlock === themeId) return '혼자 여행 ' + (i + 1) + '장 「' + CH[i].name + '」을 마치면 열려요';
      return '';
    },
    /* 묘수풀이·따내기 문제를 깊이로 골라 온다(단계마다 겹치지 않게 순서대로) */
    pickPuzzles: function (stage) {
      var src = stage.kind === 'puzzle' ? (HP.OMOK_PUZZLES || []) : (HP.GO_PROBLEMS || []);
      var key = stage.kind === 'puzzle' ? 'winIn' : 'movesAllowed', used = {}, out = [];
      /* 앞 단계들이 먼저 쓴 문제는 건너뛴다 */
      flat.forEach(function (s) {
        if (s.kind !== stage.kind || s.idx > stage.idx) return;
        s.pick.forEach(function (n) {
          var found = null, i;
          for (i = 0; i < src.length; i++) if (!used[src[i].id] && src[i][key] === n) { found = src[i]; break; }
          if (!found) for (i = 0; i < src.length; i++) if (!used[src[i].id] && Math.abs(src[i][key] - n) <= 1) { found = src[i]; break; }
          if (!found) for (i = 0; i < src.length; i++) if (src[i][key] === n) { found = src[i]; break; }
          if (found) { used[found.id] = 1; if (s === stage) out.push(found); }
        });
      });
      return out;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
