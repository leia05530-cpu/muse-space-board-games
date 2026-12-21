import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const profileSchema = z.object({
  nickname: z.string(),
  avatar: z.string(),
  difficulty: z.enum(["easy", "normal", "hard"]),
});
const recordSchema = z.object({
  id: z.number(),
  game: z.enum(["sugoroku", "gems", "monopoly"]),
  result: z.enum(["win", "lose", "draw"]),
  score: z.number(),
  detail: z.string(),
  created_at: z.string(),
});

export const Actions = {
  getState: defineAction({
    description: "读取玩家资料与全部战绩（含各游戏胜负统计）。",
    request: z.object({}),
    response: z.object({
      profile: profileSchema.nullable(),
      records: z.array(recordSchema),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      const rows = await db.select().from(schema.records).orderBy(desc(schema.records.id)).limit(100);
      return {
        profile: p ? { nickname: p.nickname, avatar: p.avatar, difficulty: p.difficulty } : null,
        records: rows.map((r) => ({
          id: r.id, game: r.game, result: r.result, score: r.score, detail: r.detail,
          created_at: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  saveProfile: defineAction({
    description: "保存或更新玩家昵称、头像与 AI 强度偏好。",
    request: z.object({
      nickname: z.string().trim().min(1, "昵称不能为空").max(12),
      avatar: z.string().min(1).max(8),
      difficulty: z.enum(["easy", "normal", "hard"]),
    }),
    response: z.object({ profile: profileSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (existing.length) {
        await db.update(schema.profile).set(args).where(eq(schema.profile.id, 1));
      } else {
        await db.insert(schema.profile).values({ id: 1, ...args });
      }
      ctx.invalidateQueries();
      return { profile: args };
    },
  }),

  recordResult: defineAction({
    description: "记录一局游戏结果到战绩。",
    request: z.object({
      game: z.enum(["sugoroku", "gems", "monopoly"]),
      result: z.enum(["win", "lose", "draw"]),
      score: z.number().int(),
      detail: z.string().max(120).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.records).values(args).returning();
      if (!row) throw new Error("记录战绩失败");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  clearData: defineAction({
    description: "清空玩家资料与全部战绩，回到首次填写状态。",
    request: z.object({}),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.batch([db.delete(schema.profile), db.delete(schema.records)]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
