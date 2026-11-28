import { z } from "zod";

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,24}$/, "Username must be 3–24 characters: letters, numbers, underscore.")
    .optional(),
  bio: z.string().trim().max(280).default(""),
  photo_url: z.string().trim().url().optional().or(z.literal(""))
});

const publicHandle = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,32}$/, "Use a valid username or Trueverse ID.");

export const positiveInteractionSchema = z.object({
  recipient_trueverse_id: publicHandle,
  title: z.string().trim().min(4).max(120),
  description: z.string().trim().min(12).max(1000)
});

export const negativeReportSchema = z.object({
  reported_trueverse_id: publicHandle,
  title: z.string().trim().min(4).max(120),
  description: z.string().trim().min(20).max(1600),
  evidence_url: z.string().trim().url()
});

export const helpRequestSchema = z.object({
  title: z.string().trim().min(4).max(120),
  description: z.string().trim().min(12).max(1000),
  location: z.string().trim().max(120).optional().or(z.literal(""))
});

export const responseSchema = z.object({
  message: z.string().trim().min(4).max(800)
});

export const reportReviewSchema = z.object({
  status: z.enum(["approved", "rejected", "disputed"]),
  admin_notes: z.string().trim().max(1000).optional()
});

export const otpVerificationSchema = z.object({
  email: z.string().email(),
  token: z.string().trim().min(6).max(12),
  type: z.enum(["signup", "email", "magiclink"]).default("signup")
});

export const followSchema = z.object({
  following_trueverse_id: publicHandle
});

export const appreciationSchema = z.object({
  activity_id: z.string().trim().min(1).max(64)
});

export const activityCommentSchema = z.object({
  activity_id: z.string().trim().min(1).max(64),
  body: z.string().trim().min(1).max(500)
});

const skillLabelList = z
  .array(z.string().trim().min(1).max(64))
  .min(1, "Add at least one skill.")
  .max(12, "Use at most 12 skills.");

export const goalWriteSchema = z
  .object({
    title: z.string().trim().min(8).max(120),
    description: z.string().trim().min(12).max(1000),
    skills_offered: skillLabelList,
    skills_needed: skillLabelList,
    work_mode: z.enum(["remote", "local"]),
    visibility: z.enum(["private", "discoverable"]).default("private")
  })
  .superRefine((value, ctx) => {
    const offered = new Set(value.skills_offered.map((s) => s.toLowerCase()));
    for (const needed of value.skills_needed) {
      if (offered.has(needed.toLowerCase())) {
        ctx.addIssue({
          code: "custom",
          message: "A skill cannot be both offered and needed on the same goal.",
          path: ["skills_needed"]
        });
        break;
      }
    }
  });

export const goalUpdateSchema = goalWriteSchema;
