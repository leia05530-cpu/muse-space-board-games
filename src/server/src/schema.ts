import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  nickname: text("nickname").notNull(),
  avatar: text("avatar").notNull(),
  difficulty: text("difficulty", { enum: ["easy", "normal", "hard"] }).notNull().default("normal"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const records = sqliteTable("records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  game: text("game", { enum: ["sugoroku", "gems", "monopoly"] }).notNull(),
  result: text("result", { enum: ["win", "lose", "draw"] }).notNull(),
  score: integer("score").notNull().default(0),
  detail: text("detail").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
