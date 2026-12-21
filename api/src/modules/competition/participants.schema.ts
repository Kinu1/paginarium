import { z } from "zod";
import { uuid } from "../../platform/http/validation.js";
export const revision = z.number().int().positive().max(2147483646);
export const participants = z
  .array(uuid)
  .length(12)
  .refine((ids) => new Set(ids).size === 12, {
    message: "Escolha 12 livros diferentes.",
  });
