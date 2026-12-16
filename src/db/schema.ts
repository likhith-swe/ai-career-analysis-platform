import { integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { MarketRole, MockAnswer, MockQuestion, MockReport, ScanReport, VideoMetrics, VideoReport } from "@/lib/types";
import { account, session, user, verification } from "./auth-schema";

export { account, session, user, verification };

export const profiles = pgTable("profiles", {
  ownerKey: text("owner_key").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  targetRole: text("target_role").notNull().default(""),
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const scans = pgTable("scans", {
  id: text("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  targetRole: text("target_role").notNull(),
  fileName: text("file_name").notNull(),
  resumeText: text("resume_text").notNull(),
  jobText: text("job_text").notNull(),
  score: integer("score").notNull(),
  report: jsonb("report").$type<ScanReport>().notNull(),
  skills: jsonb("skills").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const marketRoles = pgTable("market_roles", {
  id: text("id").primaryKey(),
  payload: jsonb("payload").$type<MarketRole>().notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

export const marketMeta = pgTable("market_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const videoAnalyses = pgTable("video_analyses", {
  id: text("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  targetRole: text("target_role").notNull(),
  question: text("question").notNull().default(""),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  provider: text("provider").notNull(),
  metrics: jsonb("metrics").$type<VideoMetrics>().notNull(),
  report: jsonb("report").$type<VideoReport>().notNull(),
  transcript: text("transcript").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const mockSessions = pgTable("mock_sessions", {
  id: text("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  targetRole: text("target_role").notNull(),
  difficulty: text("difficulty").notNull(),
  status: text("status").notNull().default("in_progress"),
  questions: jsonb("questions").$type<MockQuestion[]>().notNull(),
  answers: jsonb("answers").$type<MockAnswer[]>().notNull().default([]),
  report: jsonb("report").$type<MockReport>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const savedRoles = pgTable("saved_roles", {
  id: text("id").primaryKey(),
  ownerKey: text("owner_key").notNull(),
  roleId: text("role_id").notNull(),
  payload: jsonb("payload").$type<MarketRole>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("saved_roles_owner_role_idx").on(table.ownerKey, table.roleId),
]);

export const loginEvents = pgTable("login_events", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  provider: text("provider").notNull().default("credential"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  loggedInAt: timestamp("logged_in_at", { withTimezone: true }).notNull().defaultNow(),
});

export const emailOtpLogs = pgTable("email_otp_logs", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  purpose: text("purpose").notNull(),
  status: text("status").notNull(),
  deliveryProvider: text("delivery_provider").notNull(),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
});

export const reportDeliveries = pgTable("report_deliveries", {
  id: text("id").primaryKey(),
  reportType: text("report_type").notNull(),
  reportId: text("report_id").notNull(),
  studentName: text("student_name").notNull(),
  studentEmail: text("student_email").notNull(),
  targetRole: text("target_role").notNull(),
  score: integer("score"),
  recipientEmail: text("recipient_email").notNull(),
  status: text("status").notNull(),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(1),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});
