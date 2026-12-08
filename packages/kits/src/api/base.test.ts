import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"
import { z } from "zod/v4"
import type { AsyncResult, Result } from "../result"
import { ApiFailures, type ApiFailure } from "./api-failure"
import { ApiReader } from "./api-reader"
import type { ApiTransport, ApiTransportOutcome } from "./api-transport"
import { BaseApiService } from "./base"
import { FakeApiTransport } from "./fake-api-transport"

const PLANTED = "PLANTED-origin-7.internal.example-9f3c"
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff, 0xfe, 0x00, 0x80])

class ProbeApiService extends BaseApiService {
  async getKey() {
    return this.envelope({ method: "GET", url: "/api/probe/key" }, z.string())
  }

  async getFile(signal?: AbortSignal) {
    return this.send(
      { method: "GET", url: "/api/probe/file", timeoutMs: 5_000, signal },
      ApiReader.binary({ contentTypes: ["application/pdf"] }),
    )
  }

  async getNotes() {
    return this.send({ method: "GET", url: "/api/probe/notes" }, ApiReader.text())
  }

  async postThing(body: { name: string }) {
    return this.send(
      { method: "POST", url: "/api/probe/thing", body, headers: { Authorization: "t" } },
      ApiReader.json(z.object({ id: z.number() }), z.object({ error: z.string() })),
    )
  }

  chain() {
    return this.envelope({ method: "GET", url: "/api/probe/key" }, z.string())
  }

  raw() {
    return this.send({ method: "GET", url: "/api/probe/key" }, ApiReader.envelope(z.string()))
  }
}

class RejectingTransport implements ApiTransport {
  send(): Promise<ApiTransportOutcome> {
    return Promise.reject(new Error(PLANTED))
  }
}

class ThrowingTransport implements ApiTransport {
  send(): Promise<ApiTransportOutcome> {
    throw new Error(PLANTED)
  }
}

class ThrowingReader extends ApiReader<string> {
  readonly accept = "*/*"
  read(): Result<string, ApiFailure> {
    throw new Error(PLANTED)
  }
}

class ReaderProbeService extends BaseApiService {
  async broken() {
    return this.send({ method: "GET", url: "/x" }, new ThrowingReader())
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("BaseApiService types", () => {
  it("send and envelope give an AsyncResult; an async method gives a promise of a Result", () => {
    const service = new ProbeApiService(new FakeApiTransport())
    expectTypeOf(service.chain()).toEqualTypeOf<AsyncResult<string, string>>()
    expectTypeOf(service.raw()).toEqualTypeOf<AsyncResult<string, ApiFailure<string>>>()
    expectTypeOf(service.getKey()).toEqualTypeOf<Promise<Result<string, string>>>()
    expectTypeOf(service.getFile()).toEqualTypeOf<Promise<Result<Blob, ApiFailure>>>()
    expectTypeOf(service.getNotes()).toEqualTypeOf<Promise<Result<string, ApiFailure>>>()
    expectTypeOf(service.postThing({ name: "a" })).toEqualTypeOf<
      Promise<Result<{ id: number }, ApiFailure<{ error: string }>>>
    >()
  })

  it("a service method fits a plain { isOk, unwrap, unwrapError } shape", async () => {
    const act = async (
      run: () => Promise<{ isOk: () => boolean; unwrap: () => string; unwrapError: () => string }>,
    ) => run()
    const service = new ProbeApiService(new FakeApiTransport(FakeApiTransport.ok("key-1")))
    const result = await act(() => service.getKey())
    expect(result.isOk() && result.unwrap()).toBe("key-1")
  })
})

describe("BaseApiService.send", () => {
  it("hands the transport the request plus the reader's Accept", async () => {
    const transport = new FakeApiTransport(
      FakeApiTransport.bytes(200, "application/pdf", PDF),
      FakeApiTransport.json(200, { id: 1 }),
    )
    const service = new ProbeApiService(transport)
    const controller = new AbortController()
    await service.getFile(controller.signal)
    await service.postThing({ name: "a" })
    expect(transport.requests).toEqual([
      {
        method: "GET",
        url: "/api/probe/file",
        timeoutMs: 5_000,
        signal: controller.signal,
        accept: "application/pdf, application/json",
      },
      {
        method: "POST",
        url: "/api/probe/thing",
        body: { name: "a" },
        headers: { Authorization: "t" },
        accept: "application/json, text/plain, */*",
      },
    ])
  })

  it("reads binary, text and plain JSON", async () => {
    const service = new ProbeApiService(
      new FakeApiTransport(
        FakeApiTransport.bytes(200, "application/pdf", PDF),
        FakeApiTransport.text(200, "text/plain", "note"),
        FakeApiTransport.json(201, { id: 7 }),
      ),
    )
    const file = (await service.getFile()).unwrap()
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(PDF)
    expect((await service.getNotes()).unwrap()).toBe("note")
    expect((await service.postThing({ name: "a" })).unwrap()).toEqual({ id: 7 })
  })

  it.each(["timeout", "network", "aborted", "unexpected"] as const)(
    "an outcome with no response is a %s failure",
    async (kind) => {
      const service = new ProbeApiService(new FakeApiTransport({ kind }))
      expect((await service.getFile()).unwrapError()).toEqual({ kind })
    },
  )

  it("gives the reader's failure for a response it refuses", async () => {
    const service = new ProbeApiService(
      new FakeApiTransport(
        FakeApiTransport.text(200, "text/html", "<html>"),
        FakeApiTransport.json(413, { error: "Too big" }),
      ),
    )
    expect((await service.getFile()).unwrapError()).toEqual({
      kind: "invalid",
      status: 200,
      reason: "content-type",
    })
    expect((await service.postThing({ name: "a" })).unwrapError()).toEqual({
      kind: "rejected",
      status: 413,
      detail: { error: "Too big" },
    })
  })

  it("never rejects: a transport that rejects or throws is unexpected", async () => {
    for (const transport of [
      new RejectingTransport(),
      new ThrowingTransport(),
      new FakeApiTransport(),
    ]) {
      const result = await new ProbeApiService(transport).getFile()
      expect(result.unwrapError()).toEqual({ kind: "unexpected" })
      expect(JSON.stringify(result)).not.toContain(PLANTED)
    }
  })

  it("never rejects: a transport that resolves with something that is not an outcome", async () => {
    for (const outcome of [undefined, null, 5, {}, { kind: "response" }]) {
      const transport = { send: () => Promise.resolve(outcome) } as unknown as ApiTransport
      const file = await new ProbeApiService(transport).getFile()
      expect(file.isError()).toBe(true)
      const key = await new ProbeApiService(transport).getKey()
      expect(key.unwrapError()).toBe(ApiFailures.DEFAULT_MESSAGE)
    }
    const none = { send: () => Promise.resolve(undefined) } as unknown as ApiTransport
    expect((await new ProbeApiService(none).getFile()).unwrapError()).toEqual({
      kind: "unexpected",
    })
  })

  it("never rejects: a reader that throws is unexpected", async () => {
    const service = new ReaderProbeService(new FakeApiTransport(FakeApiTransport.ok("x")))
    const result = await service.broken()
    expect(result.unwrapError()).toEqual({ kind: "unexpected" })
  })

  it("logs nothing, whatever happens", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    )
    await new ProbeApiService(new RejectingTransport()).getKey()
    await new ReaderProbeService(new FakeApiTransport(FakeApiTransport.ok("x"))).broken()
    await new ProbeApiService(
      new FakeApiTransport(FakeApiTransport.text(502, "text/html", `<html>${PLANTED}</html>`)),
    ).getKey()
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
  })

  it("uses the fetch transport when none is given, with the global fetch looked up at send time", async () => {
    const service = new ProbeApiService()
    const calls: [string, RequestInit | undefined][] = []
    const stub: typeof fetch = async (input, init) => {
      calls.push([String(input), init])
      return new Response(JSON.stringify({ isOk: true, isError: false, data: "key-1" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    }
    vi.stubGlobal("fetch", stub)
    expect((await service.getKey()).unwrap()).toBe("key-1")
    expect(calls.map(([url, init]) => [url, init?.method, init?.credentials])).toEqual([
      ["/api/probe/key", "GET", "same-origin"],
    ])
  })
})

describe("BaseApiService.envelope", () => {
  it("gives the data of an ok envelope", async () => {
    const transport = new FakeApiTransport(FakeApiTransport.ok("key-1"))
    const result = await new ProbeApiService(transport).getKey()
    expect(result.unwrap()).toBe("key-1")
    expect(transport.requests).toEqual([
      { method: "GET", url: "/api/probe/key", accept: "application/json, text/plain, */*" },
    ])
  })

  it("gives the route's sentence for an error envelope, on any status", async () => {
    const service = new ProbeApiService(
      new FakeApiTransport(
        FakeApiTransport.error("Unauthorized", 401),
        FakeApiTransport.error("Limit reached", 200),
      ),
    )
    expect((await service.getKey()).unwrapError()).toBe("Unauthorized")
    expect((await service.getKey()).unwrapError()).toBe("Limit reached")
  })

  it.each<[string, ApiTransportOutcome]>([
    ["a gateway page", FakeApiTransport.text(502, "text/html", `<html>${PLANTED}</html>`)],
    ["an HTML page on 200", FakeApiTransport.text(200, "text/html", `<html>${PLANTED}</html>`)],
    ["a bare JSON error", FakeApiTransport.json(500, { message: PLANTED })],
    ["an error that is not a string", FakeApiTransport.error({ a: PLANTED }, 400)],
    ["data of the wrong type", FakeApiTransport.ok({ a: PLANTED })],
    ["an ok envelope on an error status", FakeApiTransport.ok(PLANTED, 502)],
    ["a timeout", { kind: "timeout" }],
    ["no network", { kind: "network" }],
    ["an abort", { kind: "aborted" }],
  ])("gives the default sentence for %s", async (_name, outcome) => {
    const result = await new ProbeApiService(new FakeApiTransport(outcome)).getKey()
    expect(result.state).toEqual({ isOk: false, isError: true, error: ApiFailures.DEFAULT_MESSAGE })
  })

  it("can be chained before it is awaited", async () => {
    const service = new ProbeApiService(new FakeApiTransport(FakeApiTransport.ok("key-1")))
    expect(
      await service
        .chain()
        .map((key) => key.length)
        .unwrapOr(0),
    ).toBe(5)
  })
})
