import { z } from "zod";
import { uuid } from "../../platform/http/validation.js";
import { challengeFormats, itemProblem } from "./domain/challenge.js";

export const formats = z.enum(challengeFormats);
const key = z
  .string()
  .min(1)
  .max(60)
  .regex(/^[\p{L}\p{N}_-]+$/u)
  .refine((k) => !["__proto__", "prototype", "constructor"].includes(k));
export const rulesSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(1200),
    instructions: z.string().trim().max(4000),
    format: formats,
    items: z
      .array(z.strictObject({ key, label: z.string().trim().min(1).max(300) }))
      .max(100),
  })
  .superRefine((rules, ctx) => {
    const message = itemProblem(rules);
    if (message) ctx.addIssue({ code: "custom", message });
  });
export const progressSchema = z.record(key, z.union([uuid, z.literal("*")]));
