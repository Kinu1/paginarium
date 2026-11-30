import { ArgumentsHost, Catch, ExceptionFilter } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { DomainError } from "../../shared/domain-error.js";

const responses = {
  invalid: { statusCode: 400, error: "Bad Request" },
  conflict: { statusCode: 409, error: "Conflict" },
  "not-found": { statusCode: 404, error: "Not Found" },
} as const;

@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter {
  constructor(private readonly adapter: HttpAdapterHost) {}

  catch(exception: DomainError, host: ArgumentsHost) {
    const status = responses[exception.kind];
    this.adapter.httpAdapter.reply(
      host.switchToHttp().getResponse(),
      { message: exception.message, ...status },
      status.statusCode,
    );
  }
}
