import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

export const uuid = z.uuid().toLowerCase();
export const parseId = (value: string) => parse(uuid, value);

export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new BadRequestException(
      first.code === "custom" && first.message !== "Invalid input"
        ? first.message
        : "Valor inválido em " + (first.path.join(".") || "requisição") + ".",
    );
  }
  return result.data;
}
