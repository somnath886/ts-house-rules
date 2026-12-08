import { z } from "zod/v4"
import { AsyncResult, Result } from "../result"
import { ApiFailures, type ApiFailure } from "./api-failure"
import { ApiReader } from "./api-reader"
import type { ApiRequest, ApiTransport, ApiTransportOutcome } from "./api-transport"
import { FetchApiTransport } from "./fetch-api-transport"

export class BaseApiService {
  private readonly transport: ApiTransport

  constructor(transport: ApiTransport = new FetchApiTransport()) {
    this.transport = transport
  }

  protected send<T, D>(
    request: ApiRequest,
    reader: ApiReader<T, D>,
  ): AsyncResult<T, ApiFailure<D>> {
    return Result.tryAsync(
      () => this.transport.send({ ...request, accept: reader.accept }),
      (): ApiFailure<D> => ({ kind: "unexpected" }),
    ).andThen((outcome) => BaseApiService.settle(outcome, reader))
  }

  protected envelope<T>(request: ApiRequest, data: z.ZodType<T>): AsyncResult<T, string> {
    return this.send(request, ApiReader.envelope(data)).mapError((failure) =>
      ApiFailures.message(failure),
    )
  }

  private static settle<T, D>(
    outcome: ApiTransportOutcome,
    reader: ApiReader<T, D>,
  ): Result<T, ApiFailure<D>> {
    return Result.try(
      (): Result<T, ApiFailure<D>> =>
        outcome.kind === "response"
          ? reader.read(outcome.response)
          : Result.error({ kind: outcome.kind }),
      (): ApiFailure<D> => ({ kind: "unexpected" }),
    ).andThen((read) => read)
  }
}
