import {
  HttpException,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { CatalogBook } from "./catalog.js";

type Entry = { books: CatalogBook[]; expires: number };
const unavailable = () =>
  new ServiceUnavailableException(
    "O catálogo está indisponível. Tente novamente ou adicione o livro manualmente.",
  );

/** Uma fila curta e um cache por provedor, compartilhados por todas as contas da instância. */
export class CatalogReader {
  private readonly cache = new Map<string, Entry>();
  private readonly pending = new Map<string, Promise<CatalogBook[]>>();
  private nextStart = 0;
  private cooldown = 0;
  private readonly logger = new Logger("CatalogReader");

  constructor(
    private readonly source: string,
    private readonly interval: number,
    private readonly defaultTtl: number,
    private readonly timeoutMs = 6500,
  ) {}

  async load(
    url: URL,
    decode: (body: unknown) => CatalogBook[],
    options: {
      key?: string;
      headers?: Record<string, string>;
      missingIsEmpty?: boolean;
    } = {},
  ) {
    const key = options.key ?? url.href;
    const now = Date.now();
    const cached = this.cache.get(key);
    if (cached && cached.expires > now) return cached.books;
    const shared = this.pending.get(key);
    if (shared) return shared;
    const delay = Math.max(this.nextStart - now, 0);
    if (now < this.cooldown || delay > 2500)
      throw new HttpException(
        "O catálogo está ocupado. Tente novamente em instantes.",
        429,
      );
    this.nextStart = now + delay + this.interval;
    const get = async () => {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (Date.now() < this.cooldown) throw unavailable();
      const start = Date.now();
      const failed = (reason: string) => {
        this.logger.warn(
          `${this.source}: ${reason} após ${Date.now() - start} ms`,
        );
        return unavailable();
      };
      let response: Response;
      try {
        response = await fetch(url, {
          headers: { Accept: "application/json", ...options.headers },
          signal: AbortSignal.timeout(this.timeoutMs),
          redirect: "error",
        });
      } catch (error) {
        throw failed(
          error instanceof Error && error.name === "TimeoutError"
            ? "tempo limite"
            : "falha de rede",
        );
      }
      if (response.status === 429) {
        const retry = response.headers.get("retry-after");
        const ms =
          retry && /^\d+$/.test(retry)
            ? Number(retry) * 1000
            : Date.parse(retry ?? "") - Date.now();
        this.cooldown =
          Date.now() + Math.max(1000, Number.isFinite(ms) ? ms : 30_000);
      }
      const missing = response.status === 404 && options.missingIsEmpty;
      if (!response.ok && !missing) throw failed("HTTP " + response.status);
      let books: CatalogBook[];
      try {
        books = missing ? [] : decode(await response.json());
      } catch {
        throw failed("resposta inválida");
      }
      const control = response.headers.get("cache-control") ?? "";
      const maxAge = control.match(/(?:^|,)\s*max-age\s*=\s*(\d+)/i);
      const age = Number(response.headers.get("age") ?? "0");
      const ttl = /(?:no-store|no-cache|private)/i.test(control)
        ? 0
        : maxAge
          ? Math.min(600_000, Math.max(0, Number(maxAge[1]) - age) * 1000)
          : this.defaultTtl;
      if (ttl > 0) {
        if (this.cache.size >= 160)
          this.cache.delete(this.cache.keys().next().value!);
        this.cache.set(key, { books, expires: Date.now() + ttl });
      }
      return books;
    };
    const result = get();
    this.pending.set(key, result);
    try {
      return await result;
    } finally {
      this.pending.delete(key);
    }
  }
}
