import { useRef, useState } from "react";

export type Difficulty = "easy" | "normal" | "hard";
export type GameProps = {
  nickname: string;
  avatar: string;
  difficulty: Difficulty;
  onFinish: (result: "win" | "lose" | "draw", score: number, detail: string) => void;
  onExit: () => void;
};

export const DIFF_LABEL: Record<Difficulty, string> = { easy: "轻松", normal: "普通", hard: "高手" };
const rnd = (n: number) => Math.floor(Math.random() * n);
const shuffle = <T,>(a: T[]): T[] => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = rnd(i + 1); const t = r[i] as T; r[i] = r[j] as T; r[j] = t; }
  return r;
};

export function Dice({ value, rolling }: { value: number; rolling?: boolean }) {
  const pips: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  return (
    <div aria-label={`骰子 ${value} 点`} className={`grid h-16 w-16 grid-cols-3 grid-rows-3 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-black/10 ${rolling ? "anim-shake" : "anim-pop"}`}>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={`m-auto h-3 w-3 rounded-full ${(pips[value] ?? []).includes(i) ? (value === 1 ? "bg-[var(--red)]" : "bg-neutral-800") : "bg-transparent"}`} />
      ))}
    </div>
  );
}

function rollDice(diff: Difficulty, isAI: boolean): number {
  let v = 1 + rnd(6);
  if (isAI && diff === "easy" && v >= 5 && Math.random() < 0.6) v = 1 + rnd(4);
  if (isAI && diff === "hard" && v <= 2 && Math.random() < 0.55) v = 3 + rnd(4);
  return v;
}

function GameShell({ title, onExit, children, status }: { title: string; onExit: () => void; children: React.ReactNode; status: string }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-3 pb-24">
      <div className="flex items-center gap-2 py-3">
        <button type="button" onClick={onExit} className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium text-[#faf6ec]">← 返回</button>
        <h2 className="font-display text-xl font-bold text-[#faf6ec]">{title}</h2>
      </div>
      <p role="status" className="mb-3 rounded-xl bg-black/25 px-3 py-2 text-sm text-[#f5edd8]">{status}</p>
      {children}
    </div>
  );
}

function EndBanner({ text, onExit, onRestart }: { text: string; onExit: () => void; onRestart: () => void }) {
  return (
    <div className="anim-pop mt-4 rounded-2xl bg-[var(--surface)] p-5 text-center shadow-xl">
      <p className="font-display text-2xl font-bold text-[var(--text)]">{text}</p>
      <p className="mt-1 text-sm text-[var(--dim)]">战绩已记入你的战绩簿</p>
      <div className="mt-4 flex justify-center gap-3">
        <button type="button" onClick={onRestart} className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]">再来一局</button>
        <button type="button" onClick={onExit} className="rounded-full bg-[var(--surface2)] px-5 py-2.5 font-semibold text-[var(--text)]">回大厅</button>
      </div>
    </div>
  );
}

/* ---------------- 双六棋盘 ---------------- */
const S_CELLS = 30;
type CellEvent = { label: string; icon: string; kind: "coin" | "forward" | "back" | "rest" | "again" | "none"; amount: number };
function cellEvent(i: number): CellEvent {
  if (i === 0) return { label: "起点", icon: "🏁", kind: "none", amount: 0 };
  if (i === S_CELLS - 1) return { label: "终点", icon: "🏆", kind: "none", amount: 0 };
  const table: Record<number, CellEvent> = {
    3: { label: "拾到金币", icon: "🪙", kind: "coin", amount: 30 },
    5: { label: "顺风前进", icon: "🍃", kind: "forward", amount: 2 },
    7: { label: "踩到香蕉皮", icon: "🍌", kind: "back", amount: 2 },
    9: { label: "宝箱", icon: "🎁", kind: "coin", amount: 50 },
    11: { label: "午睡一回合", icon: "💤", kind: "rest", amount: 1 },
    13: { label: "再掷一次", icon: "🎲", kind: "again", amount: 0 },
    15: { label: "集市赚钱", icon: "🧺", kind: "coin", amount: 40 },
    17: { label: "迷路了", icon: "🌀", kind: "back", amount: 3 },
    19: { label: "搭顺风车", icon: "🛺", kind: "forward", amount: 3 },
    21: { label: "交过路费", icon: "💸", kind: "coin", amount: -30 },
    23: { label: "再掷一次", icon: "🎲", kind: "again", amount: 0 },
    25: { label: "温泉休息", icon: "♨️", kind: "rest", amount: 1 },
    27: { label: "金矿", icon: "⛏️", kind: "coin", amount: 60 },
  };
  return table[i] ?? { label: "", icon: "", kind: "none", amount: 0 };
}
const CELL_TINTS = ["#fde68a", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#fed7aa", "#ddd6fe"];

export function Sugoroku({ nickname, avatar, difficulty, onFinish, onExit }: GameProps) {
  const [pos, setPos] = useState<[number, number]>([0, 0]);
  const [coins, setCoins] = useState<[number, number]>([100, 100]);
  const [rest, setRest] = useState<[boolean, boolean]>([false, false]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [dice, setDice] = useState(1);
  const [rolling, setRolling] = useState(false);
  const [status, setStatus] = useState(`轮到${nickname}掷骰，先到终点者胜，金币计入得分。`);
  const [over, setOver] = useState<string | null>(null);
  const [round, setRound] = useState(1);
  const finished = useRef(false);
  const busy = useRef(false);

  const names = [nickname, "AI 对手"];

  function finish(winner: 0 | 1, c: [number, number]) {
    if (finished.current) return;
    finished.current = true;
    setOver(winner === 0 ? `🎉 ${nickname} 获胜！` : "AI 对手先到终点");
    setStatus(winner === 0 ? "你率先抵达终点！" : "AI 率先抵达终点，再接再厉。");
    onFinish(winner === 0 ? "win" : "lose", c[0], `双六 · 金币 ${c[0]} · 第 ${round} 轮`);
  }

  function doTurn(who: 0 | 1, curPos: [number, number], curCoins: [number, number], curRest: [boolean, boolean]) {
    if (busy.current || finished.current) return;
    busy.current = true;
    setRolling(true);
    let ticks = 0;
    const iv = setInterval(() => { setDice(1 + rnd(6)); ticks++; if (ticks > 6) clearInterval(iv); }, 70);
    setTimeout(() => {
      const v = rollDice(difficulty, who === 1);
      setDice(v); setRolling(false);
      const p: [number, number] = [...curPos];
      const c: [number, number] = [...curCoins];
      const r: [boolean, boolean] = [...curRest];
      let msg = `${names[who]} 掷出 ${v} 点`;
      if (r[who]) {
        r[who] = false;
        msg += "，但正在休息，这回合跳过。";
        setRest(r); busy.current = false;
        setStatus(msg);
        next(who, p, c, r);
        return;
      }
      p[who] = Math.min(S_CELLS - 1, p[who] + v);
      const ev = cellEvent(p[who]);
      let again = false;
      if (ev.kind === "coin") { c[who] = Math.max(0, c[who] + ev.amount); msg += `，${ev.label} ${ev.amount > 0 ? "+" : ""}${ev.amount} 金币`; }
      if (ev.kind === "forward") { p[who] = Math.min(S_CELLS - 1, p[who] + ev.amount); msg += `，${ev.label}，再前进 ${ev.amount} 格`; }
      if (ev.kind === "back") { p[who] = Math.max(0, p[who] - ev.amount); msg += `，${ev.label}，后退 ${ev.amount} 格`; }
      if (ev.kind === "rest") { r[who] = true; msg += `，${ev.label}`; }
      if (ev.kind === "again") { again = true; msg += `，${ev.label}！`; }
      setPos(p); setCoins(c); setRest(r);
      busy.current = false;
      if (p[who] >= S_CELLS - 1) { setStatus(msg); finish(who, c); return; }
      setStatus(msg + (again ? "" : who === 0 ? "。轮到 AI…" : `。轮到${nickname}。`));
      if (again) {
        if (who === 1) setTimeout(() => doTurn(1, p, c, r), 900);
        else setTurn(0);
      } else next(who, p, c, r);
    }, 520);
  }

  function next(who: 0 | 1, p: [number, number], c: [number, number], r: [boolean, boolean]) {
    if (who === 0) { setTurn(1); setTimeout(() => doTurn(1, p, c, r), 900); }
    else { setTurn(0); setRound((x) => x + 1); }
  }

  function restart() {
    finished.current = false; busy.current = false;
    setPos([0, 0]); setCoins([100, 100]); setRest([false, false]); setTurn(0);
    setOver(null); setRound(1); setDice(1);
    setStatus(`新一局开始，轮到${nickname}掷骰。`);
  }

  // snake layout: row 0 left->right is cells 24..29? Build display order top row = last cells
  const rows: number[][] = [];
  for (let row = 0; row < 5; row++) {
    const base = (4 - row) * 6;
    const cells = Array.from({ length: 6 }, (_, i) => base + i);
    if ((4 - row) % 2 === 1) cells.reverse();
    rows.push(cells);
  }

  return (
    <GameShell title="🎲 双六环游棋盘" onExit={onExit} status={status}>
      <div className="mb-3 flex items-stretch gap-2">
        {([0, 1] as const).map((i) => (
          <div key={i} className={`flex-1 rounded-2xl bg-[var(--surface)] p-3 shadow ${turn === i && !over ? "ring-2 ring-[var(--gold)]" : ""}`}>
            <p className="truncate font-semibold text-[var(--text)]">{i === 0 ? avatar : "🤖"} {names[i]}{rest[i] ? " 💤" : ""}</p>
            <p className="text-sm text-[var(--dim)]">第 {pos[i] + 1} 格 · 🪙 {coins[i]}</p>
          </div>
        ))}
        <div className="flex items-center rounded-2xl bg-[var(--surface)] px-3 shadow"><Dice value={dice} rolling={rolling} /></div>
      </div>

      <div className="rounded-2xl bg-[var(--surface)] p-2 shadow-xl">
        {rows.map((cells, ri) => (
          <div key={ri} className="grid grid-cols-6 gap-1.5 pb-1.5 last:pb-0">
            {cells.map((idx) => {
              const ev = cellEvent(idx);
              return (
                <div key={idx} className="relative flex aspect-[4/5] flex-col items-center justify-center rounded-xl text-center"
                  style={{ background: idx === S_CELLS - 1 ? "#f59e0b" : CELL_TINTS[idx % 6] }}>
                  <span className="absolute left-1 top-0.5 text-[10px] font-bold text-black/40">{idx + 1}</span>
                  {ev.icon && <span className="text-base leading-none sm:text-xl" aria-hidden>{ev.icon}</span>}
                  {ev.label && <span className="mt-0.5 hidden px-0.5 text-[9px] leading-tight text-black/60 sm:block">{ev.label}</span>}
                  <span className="absolute bottom-0.5 flex gap-0.5 text-sm leading-none sm:text-base">
                    {pos[0] === idx && <span className="anim-pop" title={nickname}>{avatar}</span>}
                    {pos[1] === idx && <span className="anim-pop" title="AI 对手">🤖</span>}
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {!over && (
        <button type="button" disabled={turn !== 0 || rolling}
          onClick={() => doTurn(0, pos, coins, rest)}
          className="mt-4 w-full rounded-full bg-[var(--red)] py-3.5 text-lg font-bold text-white shadow-lg disabled:opacity-40">
          {turn === 0 ? "🎲 掷骰子" : "AI 行动中…"}
        </button>
      )}
      {over && <EndBanner text={over} onExit={onExit} onRestart={restart} />}
      <p className="mt-3 text-center text-xs text-[#cfe3d2]">第 {round} 轮 · AI 强度：{DIFF_LABEL[difficulty]} · 踩到事件格会触发金币、进退或休息</p>
    </GameShell>
  );
}

/* ---------------- 宝石收集兑换 ---------------- */
const GEM_COLORS = [
  { key: "ruby", name: "红宝石", icon: "♦️", bg: "#dc2626" },
  { key: "sapphire", name: "蓝宝石", icon: "🔷", bg: "#2563eb" },
  { key: "emerald", name: "祖母绿", icon: "🟢", bg: "#059669" },
  { key: "onyx", name: "黑曜石", icon: "⚫", bg: "#374151" },
  { key: "diamond", name: "钻石", icon: "💎", bg: "#e5e7eb" },
] as const;
type GemKey = (typeof GEM_COLORS)[number]["key"];
type GemBag = Record<GemKey, number>;
const emptyBag = (): GemBag => ({ ruby: 0, sapphire: 0, emerald: 0, onyx: 0, diamond: 0 });
const bagTotal = (b: GemBag) => GEM_COLORS.reduce((s, c) => s + b[c.key], 0);

type GemCard = { id: number; bonus: GemKey; points: number; cost: GemBag };
let cardSeq = 1;
function makeCard(): GemCard {
  const bonus = GEM_COLORS[rnd(5)]?.key ?? "ruby";
  const tier = rnd(10);
  const points = tier < 5 ? 0 : tier < 8 ? 1 : tier < 9 ? 2 : 3;
  const cost = emptyBag();
  const colors = shuffle([...GEM_COLORS]).slice(0, 2 + rnd(2));
  let total = 3 + points * 2 + rnd(2);
  for (const c of colors) { const v = Math.max(1, Math.round(total / colors.length) + rnd(2) - 1); cost[c.key] = v; }
  total = bagTotal(cost);
  void total;
  return { id: cardSeq++, bonus, points, cost };
}
function canAfford(card: GemCard, gems: GemBag, bonus: GemBag): boolean {
  return GEM_COLORS.every((c) => gems[c.key] + bonus[c.key] >= card.cost[c.key]);
}
function payCost(card: GemCard, gems: GemBag, bonus: GemBag, bank: GemBag): { gems: GemBag; bank: GemBag } {
  const g = { ...gems }; const b = { ...bank };
  for (const c of GEM_COLORS) {
    const pay = Math.max(0, card.cost[c.key] - bonus[c.key]);
    g[c.key] -= pay; b[c.key] += pay;
  }
  return { gems: g, bank: b };
}

export function Gems({ nickname, avatar, difficulty, onFinish, onExit }: GameProps) {
  const [bank, setBank] = useState<GemBag>(() => ({ ruby: 5, sapphire: 5, emerald: 5, onyx: 5, diamond: 5 }));
  const [gems, setGems] = useState<[GemBag, GemBag]>([emptyBag(), emptyBag()]);
  const [bonus, setBonus] = useState<[GemBag, GemBag]>([emptyBag(), emptyBag()]);
  const [points, setPoints] = useState<[number, number]>([0, 0]);
  const [market, setMarket] = useState<GemCard[]>(() => Array.from({ length: 6 }, makeCard));
  const [selected, setSelected] = useState<GemKey[]>([]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [status, setStatus] = useState(`拿宝石或兑换卡牌，先集满 10 分获胜。卡牌提供永久折扣。`);
  const [over, setOver] = useState<string | null>(null);
  const finished = useRef(false);
  const stateRef = useRef({ bank, gems, bonus, points, market });
  stateRef.current = { bank, gems, bonus, points, market };

  function checkWin(who: 0 | 1, pts: [number, number]) {
    if (pts[who] >= 10 && !finished.current) {
      finished.current = true;
      setOver(who === 0 ? `🎉 ${nickname} 集满宝石获胜！` : "AI 先集满 10 分");
      setStatus(who === 0 ? "你率先达到 10 分！" : "AI 率先达到 10 分。");
      onFinish(who === 0 ? "win" : "lose", pts[0], `宝石兑换 · ${pts[0]} : ${pts[1]}`);
      return true;
    }
    return false;
  }

  function applyTake(who: 0 | 1, picks: GemKey[]) {
    const s = stateRef.current;
    const b = { ...s.bank };
    const g: [GemBag, GemBag] = [{ ...s.gems[0] }, { ...s.gems[1] }];
    for (const k of picks) { b[k] -= 1; g[who][k] += 1; }
    setBank(b); setGems(g);
    return { b, g };
  }
  function applyBuy(who: 0 | 1, card: GemCard) {
    const s = stateRef.current;
    const { gems: paid, bank: b } = payCost(card, s.gems[who], s.bonus[who], s.bank);
    const g: [GemBag, GemBag] = who === 0 ? [paid, s.gems[1]] : [s.gems[0], paid];
    const bo: [GemBag, GemBag] = [{ ...s.bonus[0] }, { ...s.bonus[1] }];
    bo[who][card.bonus] += 1;
    const pts: [number, number] = [...s.points];
    pts[who] += card.points;
    const m = s.market.map((c) => (c.id === card.id ? makeCard() : c));
    setBank(b); setGems(g); setBonus(bo); setPoints(pts); setMarket(m);
    return pts;
  }

  function aiTurn() {
    if (finished.current) return;
    const s = stateRef.current;
    const affordable = s.market.filter((c) => canAfford(c, s.gems[1], s.bonus[1]));
    const wantBuy = affordable.length > 0 && (difficulty !== "easy" || Math.random() < 0.6);
    if (wantBuy) {
      const sorted = [...affordable].sort((a, b) =>
        difficulty === "easy" ? Math.random() - 0.5 : (b.points * 3 + bagTotal(b.cost)) - (a.points * 3 + bagTotal(a.cost)));
      const card = sorted[0] as GemCard;
      const pts = applyBuy(1, card);
      setStatus(`AI 兑换了 ${GEM_COLORS.find((c) => c.key === card.bonus)?.name}卡（+${card.points} 分）。轮到${nickname}。`);
      if (!checkWin(1, pts)) setTurn(0);
      return;
    }
    // take gems toward best target card
    const target = [...s.market].sort((a, b) => {
      const need = (c: GemCard) => GEM_COLORS.reduce((sum, col) => sum + Math.max(0, c.cost[col.key] - s.gems[1][col.key] - s.bonus[1][col.key]), 0);
      return difficulty === "hard" ? (need(a) - a.points * 2) - (need(b) - b.points * 2) : need(a) - need(b);
    })[0] as GemCard;
    const needed = GEM_COLORS.filter((c) => target.cost[c.key] > s.gems[1][c.key] + s.bonus[1][c.key] && s.bank[c.key] > 0).map((c) => c.key);
    let picks: GemKey[] = [];
    if (difficulty === "easy" && Math.random() < 0.5) {
      picks = shuffle(GEM_COLORS.filter((c) => s.bank[c.key] > 0).map((c) => c.key)).slice(0, 3);
    } else if (needed.length === 1 && s.bank[needed[0] as GemKey] >= 4 && bagTotal(s.gems[1]) <= 8) {
      picks = [needed[0] as GemKey, needed[0] as GemKey];
    } else {
      picks = needed.slice(0, 3);
      for (const c of GEM_COLORS) { if (picks.length >= 3) break; if (!picks.includes(c.key) && s.bank[c.key] > 0) picks.push(c.key); }
    }
    picks = picks.slice(0, Math.max(0, 10 - bagTotal(s.gems[1])));
    if (picks.length === 0) { setStatus(`AI 无宝石可拿，跳过。轮到${nickname}。`); setTurn(0); return; }
    applyTake(1, picks);
    setStatus(`AI 拿了 ${picks.map((k) => GEM_COLORS.find((c) => c.key === k)?.name).join("、")}。轮到${nickname}。`);
    setTurn(0);
  }

  function endPlayerTurn(msg: string, pts?: [number, number]) {
    setSelected([]);
    if (pts && checkWin(0, pts)) return;
    setStatus(msg + " AI 思考中…");
    setTurn(1);
    setTimeout(aiTurn, 950);
  }

  function toggleGem(k: GemKey) {
    if (turn !== 0 || over) return;
    setSelected((sel) => {
      if (sel.includes(k)) {
        // second click on single selected = take 2 of same if allowed
        if (sel.length === 1 && bank[k] >= 4) return [k, k];
        return sel.filter((x) => x !== k);
      }
      if (sel.length >= 3) return sel;
      if (sel.length === 2 && sel[0] === sel[1]) return sel;
      return [...sel, k];
    });
  }

  const selValid = selected.length === 3 || (selected.length === 2 && selected[0] === selected[1]) || selected.length === 1;
  const handAfter = bagTotal(gems[0]) + selected.length;

  function confirmTake() {
    if (!selValid || handAfter > 10) return;
    applyTake(0, selected);
    endPlayerTurn(`你拿了 ${selected.map((k) => GEM_COLORS.find((c) => c.key === k)?.name).join("、")}。`);
  }
  function buy(card: GemCard) {
    if (turn !== 0 || over || !canAfford(card, gems[0], bonus[0])) return;
    const pts = applyBuy(0, card);
    endPlayerTurn(`你兑换了 ${GEM_COLORS.find((c) => c.key === card.bonus)?.name}卡（+${card.points} 分，永久 -1 折扣）。`, pts);
  }
  function restart() {
    finished.current = false;
    setBank({ ruby: 5, sapphire: 5, emerald: 5, onyx: 5, diamond: 5 });
    setGems([emptyBag(), emptyBag()]); setBonus([emptyBag(), emptyBag()]);
    setPoints([0, 0]); setMarket(Array.from({ length: 6 }, makeCard));
    setSelected([]); setTurn(0); setOver(null);
    setStatus("新一局：拿宝石或兑换卡牌，先集满 10 分获胜。");
  }

  const playerPanel = (who: 0 | 1) => (
    <div className={`flex-1 rounded-2xl bg-[var(--surface)] p-3 shadow ${turn === who && !over ? "ring-2 ring-[var(--gold)]" : ""}`}>
      <p className="truncate font-semibold text-[var(--text)]">{who === 0 ? avatar : "🤖"} {who === 0 ? nickname : "AI 对手"} · <span className="text-[var(--gold)]">{points[who]} 分</span></p>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {GEM_COLORS.map((c) => (
          <span key={c.key} className="rounded-full px-1.5 py-0.5 text-xs font-semibold text-white" style={{ background: c.bg, color: c.key === "diamond" ? "#374151" : "#fff" }}>
            {c.icon}{gems[who][c.key]}{bonus[who][c.key] > 0 ? `+${bonus[who][c.key]}` : ""}
          </span>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-[var(--dim)]">手牌 {bagTotal(gems[who])}/10 · +N 为卡牌折扣</p>
    </div>
  );

  return (
    <GameShell title="💎 宝石收集兑换" onExit={onExit} status={status}>
      <div className="mb-3 flex gap-2">{playerPanel(0)}{playerPanel(1)}</div>

      <div className="rounded-2xl bg-[var(--surface)] p-3 shadow-xl">
        <p className="mb-2 text-sm font-semibold text-[var(--text)]">宝石银行 <span className="font-normal text-[var(--dim)]">（点选 3 种不同，或连点两次拿 2 颗同色）</span></p>
        <div className="flex flex-wrap gap-2">
          {GEM_COLORS.map((c) => {
            const count = selected.filter((k) => k === c.key).length;
            return (
              <button key={c.key} type="button" aria-label={`拿${c.name}，银行剩 ${bank[c.key]} 颗`}
                disabled={turn !== 0 || !!over || bank[c.key] === 0}
                onClick={() => toggleGem(c.key)}
                className={`flex min-w-[60px] flex-col items-center rounded-2xl px-2 py-2 text-white shadow disabled:opacity-35 ${count ? "ring-4 ring-[var(--gold)]" : ""}`}
                style={{ background: c.bg, color: c.key === "diamond" ? "#374151" : "#fff" }}>
                <span className="text-xl leading-none">{c.icon}</span>
                <span className="mt-1 text-xs font-semibold">{c.name}</span>
                <span className="text-xs opacity-90">剩 {bank[c.key]}{count ? ` · 选 ${count}` : ""}</span>
              </button>
            );
          })}
        </div>
        {!over && (
          <button type="button" disabled={turn !== 0 || !selValid || selected.length === 0 || handAfter > 10}
            onClick={confirmTake}
            className="mt-3 w-full rounded-full bg-[var(--accent)] py-3 font-bold text-[var(--on-accent)] disabled:opacity-40">
            {handAfter > 10 ? "手牌将超过 10 颗，请少拿" : selected.length ? `确认拿取 ${selected.length} 颗宝石` : "先点选要拿的宝石，或直接兑换下方卡牌"}
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {market.map((card) => {
          const afford = canAfford(card, gems[0], bonus[0]);
          const bc = GEM_COLORS.find((c) => c.key === card.bonus);
          return (
            <div key={card.id} className={`rounded-2xl bg-[var(--surface)] p-3 shadow ${afford && turn === 0 && !over ? "ring-2 ring-emerald-500" : ""}`}>
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-full text-lg" style={{ background: bc?.bg }}>{bc?.icon}</span>
                <span className="font-display text-2xl font-bold text-[var(--gold)]">{card.points}<span className="text-xs"> 分</span></span>
              </div>
              <p className="mt-1 text-xs text-[var(--dim)]">{bc?.name}折扣卡</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {GEM_COLORS.filter((c) => card.cost[c.key] > 0).map((c) => (
                  <span key={c.key} className="rounded-full px-1.5 py-0.5 text-xs font-semibold text-white" style={{ background: c.bg, color: c.key === "diamond" ? "#374151" : "#fff" }}>
                    {c.icon}{card.cost[c.key]}
                  </span>
                ))}
              </div>
              <button type="button" disabled={!afford || turn !== 0 || !!over} onClick={() => buy(card)}
                aria-label={`兑换${bc?.name}卡，${card.points}分`}
                className="mt-2 w-full rounded-full bg-emerald-700 py-2 text-sm font-bold text-white disabled:bg-neutral-300 disabled:text-neutral-500">
                {afford ? "兑换此卡" : "宝石不足"}
              </button>
            </div>
          );
        })}
      </div>
      {over && <EndBanner text={over} onExit={onExit} onRestart={restart} />}
      <p className="mt-3 text-center text-xs text-[#cfe3d2]">AI 强度：{DIFF_LABEL[difficulty]} · 先到 10 分获胜</p>
    </GameShell>
  );
}

/* ---------------- 扑克大富翁 ---------------- */
type Tile = { name: string; icon: string; kind: "start" | "prop" | "poker" | "chance" | "tax" | "rest"; price?: number; rent?: number; color?: string };
const TILES: Tile[] = [
  { name: "起点", icon: "🏁", kind: "start" },
  { name: "小吃街", icon: "🍜", kind: "prop", price: 120, rent: 30, color: "#f59e0b" },
  { name: "扑克桌", icon: "🃏", kind: "poker" },
  { name: "书店", icon: "📚", kind: "prop", price: 160, rent: 40, color: "#38bdf8" },
  { name: "机会", icon: "🎁", kind: "chance" },
  { name: "咖啡馆", icon: "☕", kind: "prop", price: 200, rent: 55, color: "#a78bfa" },
  { name: "公园", icon: "🌳", kind: "rest" },
  { name: "花店", icon: "💐", kind: "prop", price: 220, rent: 60, color: "#f472b6" },
  { name: "扑克桌", icon: "🃏", kind: "poker" },
  { name: "电影院", icon: "🎬", kind: "prop", price: 280, rent: 80, color: "#fb7185" },
  { name: "缴税", icon: "🧾", kind: "tax" },
  { name: "商场", icon: "🛍️", kind: "prop", price: 340, rent: 100, color: "#34d399" },
  { name: "机会", icon: "🎁", kind: "chance" },
  { name: "酒店", icon: "🏨", kind: "prop", price: 420, rent: 130, color: "#facc15" },
  { name: "扑克桌", icon: "🃏", kind: "poker" },
  { name: "机场", icon: "✈️", kind: "prop", price: 500, rent: 160, color: "#60a5fa" },
];
// perimeter positions on 5x5 grid, clockwise from top-left
const PERIM: [number, number][] = [
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
  [4, 1], [4, 2], [4, 3], [4, 4],
  [3, 4], [2, 4], [1, 4], [0, 4],
  [0, 3], [0, 2], [0, 1],
];

type PlayingCard = { rank: number; suit: number };
const SUITS = ["♠", "♥", "♦", "♣"];
const RANK_LABEL = (r: number) => (r === 14 ? "A" : r === 13 ? "K" : r === 12 ? "Q" : r === 11 ? "J" : String(r));
function dealHand(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) deck.push({ rank: r, suit: s });
  return shuffle(deck).slice(0, 5);
}
function evalHand(hand: PlayingCard[]): { score: number; label: string } {
  const ranks = hand.map((c) => c.rank).sort((a, b) => b - a);
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = hand.every((c) => c.suit === hand[0]?.suit);
  const uniq = [...new Set(ranks)];
  const straight = uniq.length === 5 && ((uniq[0] as number) - (uniq[4] as number) === 4 || JSON.stringify(uniq) === JSON.stringify([14, 5, 4, 3, 2]));
  const tie = ranks.reduce((s, r, i) => s + r / Math.pow(20, i + 1), 0);
  const g0 = groups[0]?.[1] ?? 1; const g1 = groups[1]?.[1] ?? 0;
  if (straight && flush) return { score: 8 + tie, label: "同花顺" };
  if (g0 === 4) return { score: 7 + tie, label: "四条" };
  if (g0 === 3 && g1 === 2) return { score: 6 + tie, label: "葫芦" };
  if (flush) return { score: 5 + tie, label: "同花" };
  if (straight) return { score: 4 + tie, label: "顺子" };
  if (g0 === 3) return { score: 3 + tie, label: "三条" };
  if (g0 === 2 && g1 === 2) return { score: 2 + tie, label: "两对" };
  if (g0 === 2) return { score: 1 + tie, label: "一对" };
  return { score: tie, label: "高牌" };
}
const CHANCES = [
  { text: "捡到钱包，+120 元", delta: 120 }, { text: "中了小奖，+200 元", delta: 200 },
  { text: "手机摔坏维修，-100 元", delta: -100 }, { text: "请朋友吃饭，-80 元", delta: -80 },
  { text: "副业收入，+150 元", delta: 150 }, { text: "交通罚款，-60 元", delta: -60 },
];

export function Monopoly({ nickname, avatar, difficulty, onFinish, onExit }: GameProps) {
  const [pos, setPos] = useState<[number, number]>([0, 0]);
  const [money, setMoney] = useState<[number, number]>([1500, 1500]);
  const [owner, setOwner] = useState<(0 | 1 | null)[]>(Array(16).fill(null));
  const [turn, setTurn] = useState<0 | 1>(0);
  const [dice, setDice] = useState(1);
  const [rolling, setRolling] = useState(false);
  const [status, setStatus] = useState(`掷骰环游买地收租，踩到扑克桌与 AI 比牌赢钱。对方破产或 15 轮后资产高者胜。`);
  const [pendingBuy, setPendingBuy] = useState<number | null>(null);
  const [poker, setPoker] = useState<{ mine: PlayingCard[]; ai: PlayingCard[] } | null>(null);
  const [pokerMsg, setPokerMsg] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const [round, setRound] = useState(1);
  const finished = useRef(false);
  const busy = useRef(false);
  const st = useRef({ pos, money, owner, round });
  st.current = { pos, money, owner, round };
  const names = [nickname, "AI 对手"];
  const netWorth = (who: 0 | 1, m: [number, number], o: (0 | 1 | null)[]) =>
    m[who] + o.reduce<number>((s, ow, i) => s + (ow === who ? (TILES[i]?.price ?? 0) : 0), 0);

  function finishByWorth(m: [number, number], o: (0 | 1 | null)[], reason: string) {
    if (finished.current) return;
    finished.current = true;
    const mine = netWorth(0, m, o); const ai = netWorth(1, m, o);
    const result = mine > ai ? "win" : mine < ai ? "lose" : "draw";
    setOver(result === "win" ? `🎉 ${nickname} 获胜！` : result === "lose" ? "AI 资产更高" : "平局！");
    setStatus(`${reason} 你的总资产 ${mine} 元，AI ${ai} 元。`);
    onFinish(result, mine, `扑克大富翁 · 资产 ${mine} : ${ai}`);
  }
  function checkBankrupt(m: [number, number], o: (0 | 1 | null)[]): boolean {
    if (m[0] < 0 || m[1] < 0) { finishByWorth(m, o, m[0] < 0 ? "你破产了！" : "AI 破产了！"); return true; }
    return false;
  }

  function endTurn(who: 0 | 1) {
    if (finished.current) return;
    if (who === 0) { setTurn(1); setTimeout(() => aiMove(), 1000); }
    else {
      const r = st.current.round + 1;
      setRound(r);
      if (r > 15) { finishByWorth(st.current.money, st.current.owner, "15 轮结束，结算资产。"); return; }
      setTurn(0);
    }
  }

  function resolve(who: 0 | 1, p: [number, number], m: [number, number], o: (0 | 1 | null)[], movedMsg: string) {
    const tile = TILES[p[who]] as Tile;
    let msg = movedMsg;
    if (tile.kind === "prop") {
      const ow = o[p[who]];
      if (ow === null) {
        if (who === 0) {
          setPos(p); setMoney(m); setOwner(o);
          setPendingBuy(p[who]);
          setStatus(`${msg}「${tile.name}」无人拥有，售价 ${tile.price} 元，租金 ${tile.rent} 元。买吗？`);
          return;
        }
        const price = tile.price ?? 0;
        const buyChance = difficulty === "easy" ? 0.45 : difficulty === "normal" ? 0.75 : 0.95;
        const keepReserve = difficulty === "hard" ? 150 : 0;
        if (m[1] - price >= keepReserve && Math.random() < buyChance) {
          m[1] -= price; o[p[who]] = 1;
          msg += `AI 买下了「${tile.name}」（-${price} 元）。`;
        } else msg += `AI 没有买「${tile.name}」。`;
      } else if (ow === who) {
        msg += `「${tile.name}」是${who === 0 ? "你" : "AI"}的地盘，安心休息。`;
      } else if (ow === 0 || ow === 1) {
        const rent = tile.rent ?? 0;
        m[who] -= rent; m[ow] += rent;
        msg += `${names[who]} 踩到${ow === 0 ? "你" : "AI"}的「${tile.name}」，付租金 ${rent} 元。`;
      }
    } else if (tile.kind === "poker") {
      setPos(p); setMoney(m); setOwner(o);
      if (who === 0) {
        setPoker({ mine: dealHand(), ai: dealHand() });
        setPokerMsg("");
        setStatus(`${msg}来到扑克桌！看你的牌，选择下注金额与 AI 比牌。`);
        return;
      }
      // AI vs player auto showdown with modest bet
      const mine = dealHand(); const ai = dealHand();
      const bet = difficulty === "hard" ? 150 : 100;
      const ms = evalHand(mine); const as = evalHand(ai);
      if (as.score > ms.score) { m[0] -= bet; m[1] += bet; msg += `AI 在扑克桌以${as.label}赢了你的${ms.label}，你输 ${bet} 元。`; }
      else if (ms.score > as.score) { m[0] += bet; m[1] -= bet; msg += `你在扑克桌以${ms.label}赢了 AI 的${as.label}，赢 ${bet} 元！`; }
      else msg += `扑克桌平局（都是${ms.label}）。`;
    } else if (tile.kind === "chance") {
      const ch = CHANCES[rnd(CHANCES.length)] as (typeof CHANCES)[number];
      m[who] += ch.delta;
      msg += `${names[who]} ${ch.text}。`;
    } else if (tile.kind === "tax") {
      m[who] -= 100; msg += `${names[who]} 缴税 100 元。`;
    } else if (tile.kind === "rest") {
      msg += `${names[who]} 在公园休息。`;
    } else {
      msg += `${names[who]} 回到起点。`;
    }
    setPos(p); setMoney(m); setOwner(o);
    setStatus(msg + (who === 0 ? " 轮到 AI…" : ` 轮到${nickname}。`));
    if (!checkBankrupt(m, o)) endTurn(who);
  }

  function move(who: 0 | 1) {
    if (busy.current || finished.current) return;
    busy.current = true; setRolling(true);
    const iv = setInterval(() => setDice(1 + rnd(6)), 70);
    setTimeout(() => {
      clearInterval(iv);
      const v = rollDice(difficulty, who === 1);
      setDice(v); setRolling(false); busy.current = false;
      const s = st.current;
      const p: [number, number] = [...s.pos];
      const m: [number, number] = [...s.money];
      const o = [...s.owner];
      const from = p[who];
      p[who] = (p[who] + v) % 16;
      let msg = `${names[who]} 掷出 ${v} 点，`;
      if (from + v >= 16) { m[who] += 200; msg += "经过起点领 200 元，"; }
      resolve(who, p, m, o, msg);
    }, 520);
  }
  function aiMove() { move(1); }

  function decideBuy(buyIt: boolean) {
    if (pendingBuy === null) return;
    const s = st.current;
    const m: [number, number] = [...s.money];
    const o = [...s.owner];
    const tile = TILES[pendingBuy] as Tile;
    if (buyIt && m[0] >= (tile.price ?? 0)) {
      m[0] -= tile.price ?? 0; o[pendingBuy] = 0;
      setStatus(`你买下了「${tile.name}」，以后 AI 踩到要付你 ${tile.rent} 元租金。轮到 AI…`);
    } else setStatus(`你没有买「${tile.name}」。轮到 AI…`);
    setMoney(m); setOwner(o); setPendingBuy(null);
    if (!checkBankrupt(m, o)) endTurn(0);
  }

  function pokerBet(bet: number) {
    if (!poker) return;
    const ms = evalHand(poker.mine); const as = evalHand(poker.ai);
    // AI fold logic by strength: hard AI folds weak hands vs big bets
    const aiWeak = as.score < 1;
    const foldChance = difficulty === "hard" ? (aiWeak ? 0.75 : 0) : difficulty === "normal" ? (aiWeak ? 0.4 : 0) : 0.1;
    const s = st.current;
    const m: [number, number] = [...s.money];
    let msg: string;
    if (bet > 0 && Math.random() < foldChance) {
      m[0] += 50; m[1] -= 50;
      msg = `AI 弃牌了！你赢下底池 50 元（你的牌：${ms.label}）。`;
    } else if (bet === 0) {
      m[0] -= 50; m[1] += 50;
      msg = `你弃牌，输掉底池 50 元。AI 的牌是${as.label}。`;
    } else if (ms.score > as.score) {
      m[0] += bet; m[1] -= bet;
      msg = `你的${ms.label}赢了 AI 的${as.label}，赢 ${bet} 元！🎉`;
    } else if (ms.score < as.score) {
      m[0] -= bet; m[1] += bet;
      msg = `AI 的${as.label}赢了你的${ms.label}，输 ${bet} 元。`;
    } else msg = `平局，都是${ms.label}，互不输赢。`;
    setPokerMsg(msg);
    setMoney(m);
    setStatus(msg + " 点「继续」轮到 AI。");
  }
  function pokerContinue() {
    setPoker(null); setPokerMsg("");
    if (!checkBankrupt(st.current.money, st.current.owner)) endTurn(0);
  }

  function restart() {
    finished.current = false; busy.current = false;
    setPos([0, 0]); setMoney([1500, 1500]); setOwner(Array(16).fill(null));
    setTurn(0); setPendingBuy(null); setPoker(null); setOver(null); setRound(1); setDice(1);
    setStatus("新一局开始，掷骰出发！");
  }

  const cardView = (c: PlayingCard, hidden: boolean) => (
    <span key={`${c.suit}-${c.rank}`} className={`flex h-16 w-11 flex-col items-center justify-center rounded-lg text-base font-bold shadow ${hidden ? "bg-red-700 text-white" : "bg-white"} ${!hidden && (c.suit === 1 || c.suit === 2) ? "text-red-600" : !hidden ? "text-neutral-900" : ""}`}>
      {hidden ? "🂠" : <>{RANK_LABEL(c.rank)}<span className="text-lg leading-none">{SUITS[c.suit]}</span></>}
    </span>
  );

  return (
    <GameShell title="🃏 扑克大富翁" onExit={onExit} status={status}>
      <div className="mb-3 flex items-stretch gap-2">
        {([0, 1] as const).map((i) => (
          <div key={i} className={`flex-1 rounded-2xl bg-[var(--surface)] p-3 shadow ${turn === i && !over ? "ring-2 ring-[var(--gold)]" : ""}`}>
            <p className="truncate font-semibold text-[var(--text)]">{i === 0 ? avatar : "🤖"} {names[i]}</p>
            <p className="text-sm text-[var(--dim)]">💰 {money[i]} 元 · 资产 {netWorth(i, money, owner)}</p>
          </div>
        ))}
        <div className="flex items-center rounded-2xl bg-[var(--surface)] px-3 shadow"><Dice value={dice} rolling={rolling} /></div>
      </div>

      <div className="relative mx-auto aspect-square w-full max-w-[520px] rounded-2xl bg-[var(--surface)] p-2 shadow-xl">
        <div className="grid h-full grid-cols-5 grid-rows-5 gap-1.5">
          {TILES.map((tile, idx) => {
            const [gx, gy] = PERIM[idx] as [number, number];
            const ow = owner[idx];
            return (
              <div key={idx} className="relative flex flex-col items-center justify-center rounded-xl text-center"
                style={{ gridColumn: gx + 1, gridRow: gy + 1, background: tile.color ? tile.color + "55" : "var(--surface2)", outline: ow !== null ? `2px solid ${ow === 0 ? "#059669" : "#dc2626"}` : undefined }}>
                <span className="text-base leading-none sm:text-xl" aria-hidden>{tile.icon}</span>
                <span className="mt-0.5 px-0.5 text-[10px] font-semibold leading-tight text-[var(--text)]">{tile.name}</span>
                {tile.price && <span className="text-[9px] leading-tight text-[var(--dim)]">{ow === null ? `${tile.price}元` : ow === 0 ? "你的地" : "AI的地"}</span>}
                <span className="absolute bottom-0.5 flex gap-0.5 text-sm leading-none">
                  {pos[0] === idx && <span className="anim-pop">{avatar}</span>}
                  {pos[1] === idx && <span className="anim-pop">🤖</span>}
                </span>
              </div>
            );
          })}
          <div className="flex flex-col items-center justify-center rounded-xl bg-[var(--bg)] text-center" style={{ gridColumn: "2 / 5", gridRow: "2 / 5" }}>
            <p className="font-display text-lg font-bold text-[#faf6ec] sm:text-2xl">扑克大富翁</p>
            <p className="mt-1 px-3 text-xs text-[#cfe3d2]">第 {round} / 15 轮 · AI 强度 {DIFF_LABEL[difficulty]}<br />买地收租 · 扑克桌比牌赢钱</p>
          </div>
        </div>
      </div>

      {pendingBuy !== null && !over && (
        <div className="anim-pop mt-4 flex gap-3">
          <button type="button" disabled={money[0] < (TILES[pendingBuy]?.price ?? 0)} onClick={() => decideBuy(true)}
            className="flex-1 rounded-full bg-emerald-700 py-3.5 font-bold text-white disabled:opacity-40">
            买下「{TILES[pendingBuy]?.name}」{TILES[pendingBuy]?.price} 元
          </button>
          <button type="button" onClick={() => decideBuy(false)} className="flex-1 rounded-full bg-[var(--surface)] py-3.5 font-bold text-[var(--text)] shadow">不买</button>
        </div>
      )}

      {poker && !over && (
        <div className="anim-pop mt-4 rounded-2xl bg-[var(--surface)] p-4 shadow-xl">
          <p className="text-sm font-semibold text-[var(--text)]">🤖 AI 的牌 {pokerMsg ? `（${evalHand(poker.ai).label}）` : ""}</p>
          <div className="mt-1.5 flex gap-1.5">{poker.ai.map((c) => cardView(c, !pokerMsg))}</div>
          <p className="mt-3 text-sm font-semibold text-[var(--text)]">{avatar} 你的牌（{evalHand(poker.mine).label}）</p>
          <div className="mt-1.5 flex gap-1.5">{poker.mine.map((c) => cardView(c, false))}</div>
          {!pokerMsg ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {[50, 100, 200].map((b) => (
                <button key={b} type="button" disabled={money[0] < b} onClick={() => pokerBet(b)}
                  className="flex-1 rounded-full bg-[var(--red)] py-3 font-bold text-white disabled:opacity-40">下注 {b}</button>
              ))}
              <button type="button" onClick={() => pokerBet(0)} className="flex-1 rounded-full bg-[var(--surface2)] py-3 font-bold text-[var(--text)]">弃牌 -50</button>
            </div>
          ) : (
            <button type="button" onClick={pokerContinue} className="mt-4 w-full rounded-full bg-[var(--accent)] py-3 font-bold text-[var(--on-accent)]">继续</button>
          )}
        </div>
      )}

      {!over && pendingBuy === null && !poker && (
        <button type="button" disabled={turn !== 0 || rolling} onClick={() => move(0)}
          className="mt-4 w-full rounded-full bg-[var(--red)] py-3.5 text-lg font-bold text-white shadow-lg disabled:opacity-40">
          {turn === 0 ? "🎲 掷骰子" : "AI 行动中…"}
        </button>
      )}
      {over && <EndBanner text={over} onExit={onExit} onRestart={restart} />}
    </GameShell>
  );
}
