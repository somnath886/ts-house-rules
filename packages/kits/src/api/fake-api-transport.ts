import type { ApiTransport, ApiTransportOutcome, ApiTransportRequest } from "./api-transport"

export class FakeApiTransport implements ApiTransport {
  readonly requests: ApiTransportRequest[] = []
  private readonly outcomes: ApiTransportOutcome[]

  constructor(...outcomes: ApiTransportOutcome[]) {
    this.outcomes = outcomes
  }

  async send(request: ApiTransportRequest): Promise<ApiTransportOutcome> {
    this.requests.push(request)
    const next = this.outcomes.shift()
    if (!next) throw new Error("FakeApiTransport: no scripted outcome left")
    return next
  }

  static bytes(
    status: number,
    contentType: string,
    bytes: Uint8Array<ArrayBuffer>,
    extraHeaders: Record<string, string> = {},
  ): ApiTransportOutcome {
    const headers = new Map<string, string>()
    for (const [name, value] of Object.entries({ "content-type": contentType, ...extraHeaders })) {
      headers.set(name.toLowerCase(), value)
    }
    return {
      kind: "response",
      response: { status, bytes, headers: { get: (name) => headers.get(name.toLowerCase()) } },
    }
  }

  static text(status: number, contentType: string, text: string): ApiTransportOutcome {
    return FakeApiTransport.bytes(
      status,
      contentType,
      new Uint8Array(new TextEncoder().encode(text)),
    )
  }

  static json(status: number, value: unknown): ApiTransportOutcome {
    return FakeApiTransport.text(status, "application/json", JSON.stringify(value))
  }

  static ok(data: unknown, status = 200): ApiTransportOutcome {
    return FakeApiTransport.json(status, { isOk: true, isError: false, data })
  }

  static error(error: unknown, status = 400): ApiTransportOutcome {
    return FakeApiTransport.json(status, { isOk: false, isError: true, error })
  }
}
