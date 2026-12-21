import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { Sugoroku, Gems, Monopoly, DIFF_LABEL, type Difficulty } from "./games";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type GameKey = "sugoroku" | "gems" | "monopoly";
const GAME_META: Record<GameKey, { title: string; icon: string; desc: string; tint: string }> = {
  sugoroku: { title: "双六环游棋盘", icon: "🎲", desc: "掷骰环游 30 格，踩事件攒金币，先到终点者胜", tint: "#f59e0b" },
  gems: { title: "宝石收集兑换", icon: "💎", desc: "拿宝石换卡牌攒折扣，先集满 10 分获胜", tint: "#2563eb" },
  monopoly: { title: "扑克大富翁", icon: "🃏", desc: "买地收租，扑克桌与 AI 比牌下注赢钱", tint: "#dc2626" },
};
const AVATARS = ["🎲", "🦊", "🐼", "🐰", "🦁", "🐸", "🚀", "🌟"];
const EXAMPLE = { nickname: "小棋手", avatar: "🎲", difficulty: "normal" as Difficulty };

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const [view, setView] = useState<"home" | GameKey>("home");
  const [editing, setEditing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const saveProfile = useMutation({
    mutationFn: (p: { nickname: string; avatar: string; difficulty: Difficulty }) => api.saveProfile(p),
    onSuccess: () => { invalidate(); setEditing(false); setNotice("资料已保存"); },
    onError: () => setNotice("保存失败，请重试"),
  });
  const record = useMutation({
    mutationFn: (r: { game: GameKey; result: "win" | "lose" | "draw"; score: number; detail: string }) => api.recordResult(r),
    onSuccess: invalidate,
    onError: () => setNotice("战绩记录失败"),
  });
  const clear = useMutation({
    mutationFn: () => api.clearData({}),
    onSuccess: () => { invalidate(); setConfirmClear(false); setView("home"); setNotice("已清空，回到首次填写"); },
    onError: () => setNotice("清空失败，请重试"),
  });

  if (state.isPending) {
    return <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[#faf6ec]">摆棋盘中…</div>;
  }
  if (state.error || !state.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)] px-6 text-center text-[#faf6ec]">
        <p>加载失败，请重试。</p>
        <button type="button" onClick={() => state.refetch()} className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]">重新加载</button>
      </div>
    );
  }
  const data: State = state.data;
  const profile = data.profile;

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-[var(--bg)]" style={{ backgroundImage: "radial-gradient(circle at 50% 0%, var(--bg) 0%, var(--bg2) 100%)" }}>
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {children}
      {notice && view === "home" && <p role="status" className="pb-6 text-center text-sm text-[#cfe3d2]">{notice}</p>}
    </div>
  );

  if (!profile || editing) {
    return shell(
      <ProfileForm
        initial={profile ?? EXAMPLE}
        isFirst={!profile}
        saving={saveProfile.isPending}
        onSave={(p) => saveProfile.mutate(p)}
        onCancel={profile ? () => setEditing(false) : undefined}
      />,
    );
  }

  if (view !== "home") {
    const props = {
      nickname: profile.nickname,
      avatar: profile.avatar,
      difficulty: profile.difficulty,
      onExit: () => setView("home"),
      onFinish: (result: "win" | "lose" | "draw", score: number, detail: string) =>
        record.mutate({ game: view, result, score, detail }),
    };
    return shell(
      view === "sugoroku" ? <Sugoroku {...props} /> : view === "gems" ? <Gems {...props} /> : <Monopoly {...props} />,
    );
  }

  const stats = (g: GameKey) => {
    const rows = data.records.filter((r) => r.game === g);
    return { total: rows.length, wins: rows.filter((r) => r.result === "win").length };
  };
  const totalWins = data.records.filter((r) => r.result === "win").length;

  return shell(
    <main className="mx-auto w-full max-w-2xl px-4 pb-24">
      <header className="flex items-center gap-3 py-5">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface)] text-3xl shadow-lg">{profile.avatar}</span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display truncate text-2xl font-bold text-[#faf6ec]">{profile.nickname} 的桌游桌</h1>
          <p className="text-sm text-[#cfe3d2]">共玩 {data.records.length} 局 · 获胜 {totalWins} 局 · AI 强度 {DIFF_LABEL[profile.difficulty]}</p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="shrink-0 rounded-full bg-white/15 px-3.5 py-2 text-sm font-medium text-[#faf6ec]">编辑资料</button>
      </header>

      <div className="mb-4 flex items-center gap-2 rounded-2xl bg-black/25 p-2">
        <span className="pl-2 text-sm font-medium text-[#f5edd8]">AI 强度</span>
        {(["easy", "normal", "hard"] as Difficulty[]).map((d) => (
          <button key={d} type="button" aria-pressed={profile.difficulty === d}
            onClick={() => saveProfile.mutate({ nickname: profile.nickname, avatar: profile.avatar, difficulty: d })}
            className={`flex-1 rounded-full py-2 text-sm font-bold ${profile.difficulty === d ? "bg-[var(--gold)] text-white" : "bg-white/10 text-[#f5edd8]"}`}>
            {DIFF_LABEL[d]}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.keys(GAME_META) as GameKey[]).map((g) => {
          const meta = GAME_META[g]; const s = stats(g);
          return (
            <button key={g} type="button" onClick={() => { setNotice(""); setView(g); }}
              className="rounded-3xl bg-[var(--surface)] p-5 text-left shadow-xl transition-transform active:scale-[0.98]">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl text-4xl" style={{ background: meta.tint + "33" }}>{meta.icon}</span>
              <span className="font-display mt-3 block text-xl font-bold text-[var(--text)]">{meta.title}</span>
              <span className="mt-1 block text-sm leading-relaxed text-[var(--dim)]">{meta.desc}</span>
              <span className="mt-3 block text-sm font-semibold" style={{ color: meta.tint }}>
                {s.total ? `已玩 ${s.total} 局 · 胜 ${s.wins} 局` : "还没玩过，来一局 →"}
              </span>
            </button>
          );
        })}
      </div>

      <section className="mt-6 rounded-3xl bg-[var(--surface)] p-5 shadow-xl">
        <h2 className="font-display text-lg font-bold text-[var(--text)]">📖 战绩簿</h2>
        {data.records.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dim)]">暂无战绩，玩完一局会自动记在这里。</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {data.records.slice(0, 15).map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <span className="text-xl">{GAME_META[r.game].icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-[var(--text)]">{r.detail || GAME_META[r.game].title}</span>
                  <span className="block text-xs text-[var(--dim)]">{new Date(r.created_at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                </span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold text-white ${r.result === "win" ? "bg-emerald-600" : r.result === "lose" ? "bg-neutral-400" : "bg-amber-500"}`}>
                  {r.result === "win" ? "胜" : r.result === "lose" ? "负" : "平"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-6 text-center">
        {!confirmClear ? (
          <button type="button" onClick={() => setConfirmClear(true)} className="rounded-full bg-white/10 px-4 py-2 text-sm text-[#f5edd8]">清空资料与战绩</button>
        ) : (
          <div className="anim-pop rounded-2xl bg-[var(--surface)] p-4 shadow-xl">
            <p className="text-sm font-medium text-[var(--text)]">确定清空昵称、头像和全部战绩吗？清空后回到首次填写。</p>
            <div className="mt-3 flex justify-center gap-3">
              <button type="button" disabled={clear.isPending} onClick={() => clear.mutate()} className="rounded-full bg-[var(--red)] px-5 py-2.5 font-bold text-white disabled:opacity-50">确定清空</button>
              <button type="button" onClick={() => setConfirmClear(false)} className="rounded-full bg-[var(--surface2)] px-5 py-2.5 font-bold text-[var(--text)]">取消</button>
            </div>
          </div>
        )}
      </div>
    </main>,
  );
}

function ProfileForm({ initial, isFirst, saving, onSave, onCancel }: {
  initial: { nickname: string; avatar: string; difficulty: Difficulty };
  isFirst: boolean;
  saving: boolean;
  onSave: (p: { nickname: string; avatar: string; difficulty: Difficulty }) => void;
  onCancel?: () => void;
}) {
  const [nickname, setNickname] = useState(initial.nickname);
  const [avatar, setAvatar] = useState(initial.avatar);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty);
  const [error, setError] = useState("");

  return (
    <main className="mx-auto w-full max-w-md px-4 pb-28 pt-4">
      <div className="text-center">
        <p className="text-4xl" aria-hidden>🎲💎🃏</p>
        <h1 className="font-display mt-3 text-3xl font-bold text-[#faf6ec]">桌游合集</h1>
        <p className="mt-1.5 text-sm text-[#cfe3d2]">双六棋盘 · 宝石兑换 · 扑克大富翁，和 AI 来一局</p>
      </div>
      <form className="mt-6 rounded-3xl bg-[var(--surface)] p-5 shadow-xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (!nickname.trim()) { setError("请填写昵称，或点「用示例开始」"); return; }
          onSave({ nickname: nickname.trim(), avatar, difficulty });
        }}>
        <h2 className="font-display text-lg font-bold text-[var(--text)]">{isFirst ? "先填你的玩家资料" : "编辑玩家资料"}</h2>
        {isFirst && <p className="mt-1 text-sm text-[var(--dim)]">下面是示例，可以直接改成你的，或清空重填。</p>}
        <div className="mt-4 flex items-center justify-between">
          <label htmlFor="nickname" className="text-sm font-semibold text-[var(--text)]">昵称</label>
          {isFirst && <button type="button" onClick={() => { setNickname(""); setError(""); }} className="py-1 text-sm text-[var(--dim)] underline">清空示例</button>}
        </div>
        <input id="nickname" {...FIELDS.saveProfile.nickname} value={nickname} onChange={(e) => { setNickname(e.target.value); setError(""); }}
          placeholder="比如：小棋手"
          className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-3.5 py-3 text-[var(--text)] outline-none focus:ring-2 focus:ring-[var(--gold)]" />
        {error && <p role="alert" className="mt-1.5 text-sm text-[var(--red)]">{error}</p>}

        <p className="mt-4 text-sm font-semibold text-[var(--text)]">选个棋子头像</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {AVATARS.map((a) => (
            <button key={a} type="button" aria-label={`头像 ${a}`} aria-pressed={avatar === a} onClick={() => setAvatar(a)}
              className={`flex h-12 w-12 items-center justify-center rounded-2xl text-2xl ${avatar === a ? "bg-[var(--gold)] ring-2 ring-[var(--accent)]" : "bg-[var(--surface2)]"}`}>{a}</button>
          ))}
        </div>

        <p className="mt-4 text-sm font-semibold text-[var(--text)]">AI 对手强度</p>
        <div className="mt-2 flex gap-2">
          {(["easy", "normal", "hard"] as Difficulty[]).map((d) => (
            <button key={d} type="button" aria-pressed={difficulty === d} onClick={() => setDifficulty(d)}
              className={`flex-1 rounded-full py-2.5 font-bold ${difficulty === d ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)] text-[var(--text)]"}`}>
              {DIFF_LABEL[d]}
            </button>
          ))}
        </div>

        <button type="submit" disabled={saving} className="mt-5 w-full rounded-full bg-[var(--red)] py-3.5 text-lg font-bold text-white shadow disabled:opacity-50">
          {saving ? "保存中…" : isFirst ? "保存并开始玩" : "保存"}
        </button>
        <div className="mt-3 flex justify-center gap-4">
          {onCancel && (
            <button type="button" onClick={onCancel} className="py-1 text-sm text-[var(--dim)] underline">取消</button>
          )}
        </div>
      </form>
    </main>
  );
}
