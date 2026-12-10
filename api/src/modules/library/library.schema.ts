import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { bookIssues, readingIssues } from "./reading-policy.js";

import { parse, uuid } from "../../platform/http/validation.js";
import { workKey, libraryEditionKey } from "../catalog/catalog.schema.js";
const year = z.number().int().min(1).max(9999);
const monthPattern = /^([0-9]{4})-(0[1-9]|1[0-2])$/;
const dayPattern = /^([0-9]{4})-(0[1-9]|1[0-2])-([0-9]{2})$/;

function validDay(value: string) {
  if (!dayPattern.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value + "T12:00:00Z");
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

const completed = z
  .string()
  .refine(
    (value) =>
      validDay(value) ||
      (monthPattern.test(value) && !value.startsWith("0000")),
  );
const labels = z.string().trim().min(1).max(64);
const cover = z.url({ protocol: /^https$/ }).max(2048);
export const createBook = z.strictObject({
  title: z.string().trim().min(1).max(500),
  author: z.string().trim().min(1).max(500),
  coverUrl: cover.nullish(),
  workKey: workKey.nullish(),
  editionKey: libraryEditionKey.nullish(),
});
const revisionNumber = z.number().int().min(1).max(2147483646);
export const patchBook = createBook
  .pick({ title: true, author: true, coverUrl: true })
  .partial()
  .extend({ revision: revisionNumber });

export const reading = z
  .strictObject({
    id: uuid,
    format: z.enum(["physical", "ebook", "audio"]),
    started: z.string().refine(validDay).nullish(),
    currentPage: z.number().int().min(0).max(2147483647).nullish(),
    totalPages: z.number().int().min(1).max(2147483647).nullish(),
    progressPercent: z.number().min(0).max(100).nullish(),
    days: z
      .array(z.string().refine(validDay))
      .max(20000)
      .refine((days) => new Set(days).size === days.length),
    finished: completed.nullable(),
    rating: z.number().min(0).max(5).multipleOf(0.25).nullable(),
    favorite: z.boolean(),
    review: z.string().max(30000),
  })
  .superRefine((reading, ctx) => {
    for (const issue of readingIssues(reading))
      ctx.addIssue({
        code: "custom",
        path: issue.field ? [issue.field] : [],
        message: issue.message,
      });
  });

export const updateBook = z
  .strictObject({
    revision: revisionNumber,
    status: z.enum(["want", "reading", "rereading", "read", "abandoned"]),
    tags: z
      .array(labels)
      .max(40)
      .transform((tags) => Array.from(new Set(tags))),
    plannedYears: z
      .array(year)
      .max(250)
      .transform((years) => Array.from(new Set(years)).sort((a, b) => a - b)),
    readings: z.array(reading).max(300),
  })
  .superRefine((book, ctx) => {
    for (const issue of bookIssues(book))
      ctx.addIssue({
        code: "custom",
        path: [issue.field],
        message: issue.message,
      });
  });

const key = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[\p{L}\p{N}_-]+$/u)
  .refine((k) => !["__proto__", "constructor", "prototype"].includes(k));
const choices = (max: number, mark = false) =>
  z
    .record(key, mark ? z.union([uuid, z.literal("*")]) : uuid)
    .refine((map) => Object.keys(map).length <= max);
export const updateYear = z.strictObject({
  revision: z.number().int().min(0).max(2147483646),
  squares: choices(25, true),
  squareLabels: z.record(
    z.string().regex(/^(?:[0-9]|1[013-9]|2[0-4])$/),
    z.string().trim().min(1).max(300),
  ).optional(),
  letters: choices(26),
  colors: choices(16),
  monthly: choices(12),
  rounds: choices(32),
});

export const parseYear = (value: string) => {
  if (!/^[0-9]{4}$/.test(value)) throw new BadRequestException("Ano inválido.");
  return parse(year, Number(value));
};
export const parseRevision = (value: unknown) => {
  if (typeof value !== "string" || !/^\d{1,10}$/.test(value))
    throw new BadRequestException("Informe a revisão do livro.");
  return parse(revisionNumber, Number(value));
};
