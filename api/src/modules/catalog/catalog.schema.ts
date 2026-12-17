import { z } from "zod";
import { parse } from "../../platform/http/validation.js";
import { isbn13 } from "./isbn.js";

export const workKey = z.string().regex(/^\/works\/OL\d{1,16}W$/);
export const editionKey = z.string().regex(/^\/books\/OL\d{1,16}M$/);
export const parseWork = (value: unknown) => parse(workKey, value);
export const libraryEditionKey = z.union([
  editionKey,
  z
    .string()
    .regex(/^isbn:97[89]\d{10}$/)
    .refine((value) => isbn13(value.slice(5)) === value.slice(5)),
]);
export const parseSource = (value: unknown) =>
  parse(z.object({ source: z.literal("google-books").optional() }), { source: value }).source;
export const parseQuery = (value: unknown) =>
  parse(z.string().trim().min(1).max(200), value);
