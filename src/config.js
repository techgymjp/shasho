// 調整する数値は、すべてこのファイルにあります。
// 時間は秒、距離はメートル、速さはメートル毎秒。
export const CONFIG = {
  rounds: 6,            // 1回で回る駅の数
  machine: 75,          // 勝負の相手。2022年の実験での、機械の成功率(%)

  door: {
    closeTime: 1.0,     // 押してから閉まりきるまで
    openTime: 0.45,     // 開き直すのにかかる時間
    width: 1.8,         // 全開のときの幅
    bodyWidth: 0.7,     // すき間がこれより狭いとき、人が居ると接触
    bodyDepth: 0.3,     // 体の前後の厚み(中心から片側)
  },

  time: {
    arrive: 2.2,        // 電車が止まり、ドアが開くまで
    unlock: 3.0,        // 発車メロディの長さ。鳴り終わるまで閉められない
    onTime: 10.0,       // この時刻を過ぎると遅れが増えていく
    reopenDelay: 3,     // 途中で離したときの遅れ
    contactDelay: 10,   // 接触したときの遅れ
    successUnder: 10,   // 遅れがこれより少なければ成功
  },

  run: {
    speedMin: 3.8,      // 走る速さの下限と上限
    speedMax: 4.7,
    startDist: 33,      // 階段の上からドアまでの道のり
  },

  // 人の間隔。[最初の駅, 最後の駅] で、その間はなめらかに変わる
  flow: {
    spacing: [0.38, 0.56],     // かたまりの中での、前の人との間隔(最小, 最大)
    gap: [1.7, 1.15],         // 閉められる切れ目の長さ
    cluster: [2, 4],           // かたまりの人数(平均)
    firstExtra: 5,             // 最初のかたまりに足す人数の最大。最初の切れ目の時刻をばらけさせる
    sprintFrom: 2,             // 何駅目から「急に速くなる人」が出るか
    quitFrom: 3,               // 何駅目から「あきらめる人」が出るか
    trickRate: 0.85,           // 切れ目に癖のある人がからむ割合
  },

  // 急に速くなる人：かばんを胸に抱える → 加速
  sprint: {
    lead: 2.05,          // ふつうに走れば着く何秒前に、癖が出るか
    tellTime: 0.75,     // かばんを抱えてから加速するまで
    speedUp: 2.2,      // 速さが何倍になるか
    accel: 14,
  },

  // あきらめる人：腕の振りが小さくなる → 歩く
  quit: {
    lead: 3.2,
    tellTime: 1.2,      // 腕の振りが小さくなりきるまで
    walk: 1.0,
    walkFor: 1.6,       // 歩いてから立ち止まるまで
    accel: 7,
  },

  // つえの人、ベビーカーの人。エレベーターから、ゆっくり向かってくる。
  // 見えてから乗り終わるまで時計が止まるので、待っても遅れは付かない
  assist: {
    rounds: [4, 6],            // 何駅目に来るか
    appear: [0.2, 1.8],        // 姿を見せる時刻
    dist: 10.5,                // エレベーターからドアまでの道のり
    cane: 1.35,                // 歩く速さ
    stroller: 1.6,
    grace: 1.0,                // 見えてからこの時間がたつ前に閉め始めたら、責めない
  },

  // 別れを惜しむ2人。声をかけるまで、ドアのそばを離れない
  pair: {
    rounds: [5, 6],
    react: 0.5,                // 声をかけてから動き出すまで
  },

  // 閉まったあと、ドアのそばで止まった人が下がるまで
  clear: {
    line: 1.3,                 // ドアからこれより近い人がいたら、合図してはいけない
    pauseMin: 0.4,             // 下がり始めるまでの時間
    pauseMax: 1.5,
    speed: 1.7,
  },

  // あと一歩の顔。閉まりきったとき、着くまでこの秒数より近かった人を映す
  almost: { under: 1.6, show: 2.7 },
  // アプリの広告。失敗した駅を、広告を見てやり直せる回数（1回の挑戦で）と、案内を出しておく秒数
  ads: { redos: 3, offer: 8 },
  // 発車。show 秒のあいだ、だんだん速くなってホームを離れる。進む距離は pull × 秒 × 秒（m）
  depart: { wait: 0.7, show: 2.8, pull: 1.4 },

  score: { onTime: 100, late: 50, waited: 100, refused: -100 },

  // 癖の見た目の大きさ。1が標準。大きいほど分かりやすい
  look: { tell: 1.0 },

  // 路線ごとの違い。ここに書いたものだけ、上の値と置きかわる
  lines: {
    easy: {},
    rush: {                    // 朝ラッシュ：階段が3つ、人が途切れない
      stairs: 3,
      flow: { spacing: [0.2, 0.36], gap: [1.6, 1.25], cluster: [7, 11], firstExtra: 6, sprintFrom: 1, quitFrom: 2, trickRate: 0.9 },
      time: { onTime: 13 },    // 切れ目が少ないので、少し長く待てる
      assist: { rounds: [2, 4, 6] },
      pair: { rounds: [3, 5, 6] },
    },
  },
};
export function forLine(cfg, id) {
  const c = structuredClone(cfg);
  for (const [k, v] of Object.entries(cfg.lines[id])) c[k] = typeof v === 'object' ? { ...c[k], ...structuredClone(v) } : v;
  return c;
}

// 画面の「調整」から動かせる倍率
export const TUNABLES = [
  { id: 'close', label: 'ドアが閉まる時間', min: 0.6, max: 1.6, step: 0.05 },
  { id: 'speed', label: '走る速さ', min: 0.7, max: 1.4, step: 0.05 },
  { id: 'gap', label: '人の切れ目の長さ', min: 0.7, max: 1.6, step: 0.05 },
  { id: 'tell', label: '癖の大きさ', min: 0.4, max: 1.8, step: 0.1 },
];

export function tuned(t = {}) {
  const c = structuredClone(CONFIG);
  c.door.closeTime *= t.close ?? 1;
  c.run.speedMin *= t.speed ?? 1;
  c.run.speedMax *= t.speed ?? 1;
  c.flow.gap = c.flow.gap.map((g) => g * (t.gap ?? 1));
  c.lines.rush.flow.gap = c.lines.rush.flow.gap.map((g) => g * (t.gap ?? 1));
  c.look.tell *= t.tell ?? 1;
  return c;
}
