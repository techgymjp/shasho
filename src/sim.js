// 遊びの決まりごとだけを持つ。画面にも音にも依存しない。
export const DT = 1 / 120;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a, b, k) => a + (b - a) * k;
const toward = (v, to, by) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

function makeRunner(type, v0, cfg) {
  return {
    type, v0, v: v0, d: cfg.run.startDist,
    tt: 0,        // 癖が出てからの時間
    tell: 0,      // 癖の進み具合 0〜1
    acted: false, // 加速した、または歩き出した
    state: 'run', // run / wait / stop / in
  };
}

// 誰にも邪魔されずに走るときの1歩分
function advance(r, dt, cfg) {
  if (r.type === 'sprint' || r.type === 'quit') {
    const k = cfg[r.type];
    if (r.tt > 0 || r.d < r.v0 * k.lead) r.tt += dt;
    r.tell = Math.min(1, r.tt / (r.type === 'sprint' ? 0.3 : k.tellTime));
    if (r.tt >= k.tellTime) {
      r.acted = true;
      let to = r.type === 'sprint' ? r.v0 * k.speedUp : k.walk;
      if (r.type === 'quit' && r.tt > k.tellTime + k.walkFor) to = 0;
      r.v = toward(r.v, to, k.accel * dt);
    }
  }
  r.d -= r.v * dt;
}

function travelTime(type, v0, cfg) {
  if (type !== 'sprint') return cfg.run.startDist / v0;
  const r = makeRunner(type, v0, cfg);
  let t = 0;
  while (r.d > 0) { advance(r, DT, cfg); t += DT; }
  return t;
}

export class Round {
  constructor(cfg, index, seed) {
    this.cfg = cfg;
    this.index = index;
    this.rand = rng(seed);
    this.k = cfg.rounds > 1 ? index / (cfg.rounds - 1) : 0;
    this.runners = [];
    this.pending = [];
    this.nextId = 0;
    this.close = 0;            // 0=全開 1=閉まりきり
    this.door = 'open';        // open / closing / opening / closed
    this.holding = false;
    this.penalty = 0;
    this.contacts = 0;
    this.reopens = 0;
    this.boarded = 0;
    this.events = [];
    this.lastKind = '';
    this.frozen = 0;           // 待つべき人のために止めた時間
    this.waited = 0;
    this.done = '';            // depart=発車 / stopped=運転士が止めた / refused=待つべき人の前で閉めた
    this.culprit = -1;         // 失敗の原因になった人
    this.almost = null;        // あと一歩で間に合わなかった人 { r, sec }
    this.planned = cfg.time.unlock - 0.7;
    this.t = -cfg.run.startDist / cfg.run.speedMin - 1;
    this.plan();
    // 電車が着くところから始める
    while (this.t < -cfg.time.arrive) this.move(DT);
    this.events.length = 0;
    this.guests();
  }

  between(a, b) { return a + (b - a) * this.rand(); }

  add(type, arrival) {
    const c = this.cfg.run;
    const r = makeRunner(type, this.between(c.speedMin, c.speedMax), this.cfg);
    r.id = this.nextId++;
    r.lane = ((r.id * 0.618) % 1) * 2 - 1;
    r.seed = this.rand();
    r.stair = Math.floor(((r.seed * 53) % 1) * (this.cfg.stairs ?? 1)); // どの階段から来るか
    r.bag = type === 'sprint' || this.rand() < 0.55; // かばんを持つだけでは見分けられない
    r.spawn = arrival - travelTime(type, r.v0, this.cfg);
    this.pending.push(r);
  }

  // 回によって来る人たち
  guests() {
    const { assist, pair } = this.cfg, n = this.index + 1;
    const extra = (type, d, v, more) => ({
      ...makeRunner(type, v, this.cfg), d, id: this.nextId++, lane: 0.3, seed: this.rand(), bag: false, ...more,
    });
    if (assist.rounds.includes(n)) {
      const type = assist.rounds.indexOf(n) % 2 ? 'cane' : 'stroller';
      this.pending.push(extra(type, assist.dist, assist[type], { assist: true, spawn: this.between(...assist.appear) }));
    }
    if (pair.rounds.includes(n)) {
      this.runners.push(extra('pair', 0.62, 0, { state: 'stay' }), extra('mate', -0.5, 0, { state: 'stay' }));
    }
  }
  get pair() { return this.runners.find((r) => r.type === 'pair' && !r.called); }
  // 声をかける
  call() {
    const p = this.pair;
    if (!p || this.done) return false;
    p.called = true;
    this.events.push({ type: 'call' });
    return true;
  }
  // 発車の合図をしてはいけない人（ドアに近すぎる人）
  get tooNear() { return this.runners.find((r) => r.state !== 'in' && r.type !== 'mate' && r.d < this.cfg.clear.line); }
  signal() {
    const near = this.tooNear;
    this.done = near ? 'stopped' : 'depart';
    if (near) this.culprit = near.id;
    this.events.push({ type: this.done });
  }

  // 「人のかたまり → 切れ目」を、先のほうまで作っておく
  plan() {
    const f = this.cfg.flow, n = this.index + 1;
    const horizon = this.t + this.cfg.run.startDist / this.cfg.run.speedMin + 24;
    while (this.planned < horizon) {
      let size = Math.max(2, Math.round(lerp(...f.cluster, this.k) + this.between(-1, 1)));
      // 最初の切れ目が、メロディの終わりといつも重ならないようにする
      if (!this.nextId) size += Math.floor(this.between(0, f.firstExtra + 1));
      for (let i = 0; i < size; i++) {
        if (i) this.planned += this.between(...f.spacing);
        this.add('steady', this.planned);
      }
      const gap = lerp(...f.gap, this.k) * this.between(0.93, 1.07);
      const kinds = [];
      if (n >= f.sprintFrom) kinds.push('sprint');
      if (n >= f.quitFrom) kinds.push('quit');
      let kind = 'plain';
      if (kinds.length && (n === f.sprintFrom || n === f.quitFrom || this.rand() < f.trickRate)) {
        kind = kinds[Math.floor(this.rand() * kinds.length)];
        if (n === f.quitFrom && this.lastKind !== 'quit') kind = 'quit';
      }
      this.lastKind = kind;
      if (kind === 'sprint') {
        // 切れ目に見えた所へ飛び込んでくる。本当の切れ目はそのあと
        this.planned += this.between(...f.spacing);
        this.add('sprint', this.planned);
      } else if (kind === 'quit') {
        // 来るように見えて来ない。そこが切れ目になる
        this.add('quit', this.planned + gap * 0.5);
      }
      this.planned += gap;
    }
  }

  get delay() {
    return this.penalty + Math.max(0, this.t - this.frozen - this.cfg.time.onTime);
  }
  get locked() { return this.t < this.cfg.time.unlock; }
  get gapWidth() { return this.cfg.door.width * (1 - this.close); }
  get waiting() { return this.runners.find((r) => r.assist && r.state !== 'in'); }
  get success() { return this.done === 'depart' && this.delay < this.cfg.time.successUnder; }

  get points() {
    const s = this.cfg.score;
    return (this.success ? (this.delay < 1 ? s.onTime : s.late) : 0) + this.waited * s.waited + (this.done === 'refused' ? s.refused : 0);
  }

  press() {
    if (this.locked || this.done) return false;
    if (this.door === 'closed') { this.signal(); return true; }
    this.holding = true;
    return true;
  }
  release() { this.holding = false; }

  step(dt = DT) {
    if (!this.done) {
      this.t += dt;
      if (this.door !== 'closed') {
        if (this.waiting) this.frozen += dt;
        this.moveDoor(dt);
        this.plan();
      }
    }
    this.move(dt, true);
  }

  moveDoor(dt) {
    const c = this.cfg.door;
    if (this.door === 'open' && this.holding) {
      this.door = 'closing';
      this.culprit = -1;
      this.closingAt = this.t;
      this.events.push({ type: 'closing' });
    }
    if (this.door === 'closing') {
      if (!this.holding) {
        this.door = 'opening';
        this.penalty += this.cfg.time.reopenDelay;
        this.reopens++;
        this.events.push({ type: 'reopen' });
      } else {
        this.close = Math.min(1, this.close + dt / c.closeTime);
        const hit = this.gapWidth < c.bodyWidth &&
          this.runners.find((r) => r.state !== 'in' && r.state !== 'stay' && Math.abs(r.d) < c.bodyDepth);
        if (hit) {
          this.door = 'opening';
          this.holding = false;
          this.penalty += this.cfg.time.contactDelay;
          this.contacts++;
          hit.bump = 1;
          this.culprit = hit.id;
          this.events.push({ type: 'contact', who: hit.type, id: hit.id });
        } else if (this.close >= 1) {
          this.door = 'closed';
          for (const r of this.runners) {
            if ((r.type !== 'steady' && r.type !== 'sprint') || r.state === 'in' || r.d < 0) continue;
            const sec = r.d / Math.max(r.v, 1);
            if (sec < Math.min(this.cfg.almost.under, this.almost?.sec ?? 99)) this.almost = { r, sec };
          }
          this.events.push({ type: 'closed' });
          const w = this.waiting;
          if (w && this.closingAt - w.spawn > this.cfg.assist.grace) {
            this.done = 'refused';
            this.culprit = w.id;
            this.events.push({ type: 'refused' });
          }
        }
      }
    } else if (this.door === 'opening') {
      this.close = Math.max(0, this.close - dt / c.openTime);
      if (this.close === 0) this.door = 'open';
    }
  }

  move(dt, live = false) {
    if (!live) this.t += dt;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (this.pending[i].spawn <= this.t) this.runners.push(...this.pending.splice(i, 1));
    }
    const c = this.cfg.door;
    const narrow = this.gapWidth < c.bodyWidth;
    let queue = 0;
    this.runners.sort((a, b) => a.d - b.d);
    for (const r of this.runners) {
      if (r.bump) r.bump = Math.max(0, r.bump - dt * 2.2);
      if (r.state === 'stay') {
        if (r.called) {
          r.tt += dt;
          r.v = r.tt > this.cfg.pair.react && r.d < 1.8 ? this.cfg.clear.speed : 0;
          r.d += r.v * dt;
        }
        continue;
      }
      if (r.state === 'in') { r.d -= Math.min(r.v, 2.6) * dt; continue; }
      if (this.door === 'closed') {
        // 閉まったら必ず止まる。ドアにはぶつからない
        const room = r.d - 0.6, k = this.cfg.clear;
        r.state = 'stop';
        if (r.v === 0 || r.back) {
          // 止まった人は、ひと呼吸おいてから黄色い線の外へ下がる
          r.still = (r.still ?? 0) + dt;
          r.back = r.still > k.pauseMin + (k.pauseMax - k.pauseMin) * r.seed && r.d < k.line + 0.15;
          r.v = r.back ? k.speed : 0;
          r.d += r.v * dt;
          continue;
        }
        r.v = room <= 0.02 ? 0 : Math.max(0, r.v - Math.max(5, (r.v * r.v) / (2 * room)) * dt);
        r.d -= r.v * dt;
        continue;
      }
      // 開き直している間は、ドアの前で待つ
      if (this.door === 'opening' && narrow && r.d > -c.bodyDepth) {
        const line = 0.45 + queue * 0.35;
        if (r.d < line + 0.5) {
          queue++;
          r.state = 'wait';
          if (r.d > line) r.d = Math.max(line, r.d - r.v * dt);
          continue;
        }
      }
      if (r.state === 'wait') r.state = 'run';
      advance(r, dt, this.cfg);
      if (r.d < -c.bodyDepth) { r.state = 'in'; this.boarded++; if (r.assist) { this.waited++; this.events.push({ type: 'waited' }); } }
    }
    this.runners = this.runners.filter((r) => r.d > -2.2);
  }
}
