import { afterEach, describe, expect, it, vi } from "vitest"
import type { ApiTransportOutcome, ApiTransportRequest } from "./api-transport"
import { FetchApiTransport } from "./fetch-api-transport"

const PLANTED = "PLANTED-origin-7.internal.example-9f3c"
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff, 0xfe, 0x00, 0x80])

type Call = { readonly url: string; readonly init: RequestInit }

class Fetches {
  static answering(make: () => Response = () => new Response(null, { status: 200 })): {
    fetch: typeof fetch
    calls: Call[]
  } {
    const calls: Call[] = []
    const fake: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} })
      return make()
    }
    return { fetch: fake, calls }
  }

  static hanging(): { fetch: typeof fetch; calls: Call[] } {
    const calls: Call[] = []
    const fake: typeof fetch = (input, init) =>
      new Promise<Response>((_resolve, reject) => {
        calls.push({ url: String(input), init: init ?? {} })
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException(PLANTED, "AbortError")),
        )
      })
    return { fetch: fake, calls }
  }

  static slowBody(): typeof fetch {
    return async (_input, init) =>
      ({
        status: 200,
        headers: new Headers(),
        arrayBuffer: () =>
          new Promise<ArrayBuffer>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException(PLANTED, "AbortError")),
            )
          }),
      }) as unknown as Response
  }

  static failing(cause: unknown): typeof fetch {
    return async () => {
      throw cause
    }
  }

  static headers(call: Call | undefined): Headers {
    return new Headers(call?.init.headers)
  }

  static response(outcome: ApiTransportOutcome) {
    if (outcome.kind !== "response") throw new Error(`no response: ${outcome.kind}`)
    return outcome.response
  }
}

const GET: ApiTransportRequest = { method: "GET", url: "/api/notes", accept: "*/*" }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("FetchApiTransport request", () => {
  it("sends method, url, Accept, a JSON body and same-origin credentials", async () => {
    const { fetch, calls } = Fetches.answering()
    await new FetchApiTransport({ fetch }).send({
      method: "POST",
      url: "/api/notes",
      body: { title: "First" },
      accept: "application/json, text/plain, */*",
    })
    const call = calls[0]!
    expect(call.url).toBe("/api/notes")
    expect(call.init.method).toBe("POST")
    expect(call.init.credentials).toBe("same-origin")
    expect(call.init.body).toBe(JSON.stringify({ title: "First" }))
    expect(call.init.signal).toBeInstanceOf(AbortSignal)
    const headers = Fetches.headers(call)
    expect(headers.get("content-type")).toBe("application/json")
    expect(headers.get("accept")).toBe("application/json, text/plain, */*")
  })

  it("takes other credentials", async () => {
    const { fetch, calls } = Fetches.answering()
    await new FetchApiTransport({ fetch, credentials: "include" }).send(GET)
    expect(calls[0]!.init.credentials).toBe("include")
  })

  it("passes headers, lets the reader's Accept win and keeps the caller's content type", async () => {
    const { fetch, calls } = Fetches.answering()
    await new FetchApiTransport({ fetch }).send({
      method: "PUT",
      url: "/api/notes/n1",
      body: { title: "Second" },
      headers: {
        Authorization: "token-1",
        Accept: "text/html",
        "Content-Type": "application/merge-patch+json",
      },
      accept: "application/pdf, application/json",
    })
    const headers = Fetches.headers(calls[0])
    expect(headers.get("authorization")).toBe("token-1")
    expect(headers.get("accept")).toBe("application/pdf, application/json")
    expect(headers.get("content-type")).toBe("application/merge-patch+json")
  })

  it("sends an array and a DELETE body as JSON", async () => {
    const { fetch, calls } = Fetches.answering()
    const transport = new FetchApiTransport({ fetch })
    await transport.send({ method: "POST", url: "/x", body: [1, 2], accept: "*/*" })
    await transport.send({ method: "DELETE", url: "/x", body: { id: "n1" }, accept: "*/*" })
    expect(calls.map((call) => call.init.body)).toEqual(["[1,2]", JSON.stringify({ id: "n1" })])
    expect(calls[1]!.init.method).toBe("DELETE")
    expect(Fetches.headers(calls[1]).get("content-type")).toBe("application/json")
  })

  it.each<[string, () => unknown]>([
    [
      "a FormData",
      () => {
        const form = new FormData()
        form.append("json", "{}")
        return form
      },
    ],
    ["a URLSearchParams", () => new URLSearchParams({ q: "a" })],
    ["a Blob", () => new Blob(["a"], { type: "text/plain" })],
    ["an ArrayBuffer", () => PDF.buffer.slice(0)],
    ["a Uint8Array", () => new Uint8Array(PDF)],
    ["a string", () => '{"title":"raw"}'],
  ])("passes %s as it is, with no JSON content type", async (_name, make) => {
    const body = make()
    const { fetch, calls } = Fetches.answering()
    await new FetchApiTransport({ fetch }).send({ method: "POST", url: "/x", body, accept: "*/*" })
    expect(calls[0]!.init.body).toBe(body)
    expect(Fetches.headers(calls[0]).get("content-type")).not.toBe("application/json")
  })

  it("sends no body when there is none", async () => {
    const { fetch, calls } = Fetches.answering()
    await new FetchApiTransport({ fetch }).send(GET)
    expect(calls[0]!.init.body).toBeUndefined()
    expect(Fetches.headers(calls[0]).has("content-type")).toBe(false)
  })

  it("refuses a GET with a body without calling fetch", async () => {
    const { fetch, calls } = Fetches.answering()
    const outcome = await new FetchApiTransport({ fetch }).send({ ...GET, body: { a: 1 } })
    expect(outcome).toEqual({ kind: "unexpected" })
    expect(calls).toHaveLength(0)
  })

  it("is unexpected when the request cannot be built", async () => {
    const { fetch, calls } = Fetches.answering()
    const transport = new FetchApiTransport({ fetch })
    const badHeader = await transport.send({ ...GET, headers: { "bad name": "x" } })
    const badBody = await transport.send({
      method: "POST",
      url: "/x",
      body: BigInt(1),
      accept: "*/*",
    })
    expect([badHeader, badBody]).toEqual([{ kind: "unexpected" }, { kind: "unexpected" }])
    expect(calls).toHaveLength(0)
  })
})

describe("FetchApiTransport default fetch", () => {
  it("looks up the global fetch at send time", async () => {
    const transport = new FetchApiTransport()
    const { fetch, calls } = Fetches.answering()
    vi.stubGlobal("fetch", fetch)
    const outcome = await transport.send(GET)
    expect(Fetches.response(outcome).status).toBe(200)
    expect(calls).toHaveLength(1)
  })

  it("is unexpected when there is no fetch at all", async () => {
    vi.stubGlobal("fetch", undefined)
    expect(await new FetchApiTransport().send(GET)).toEqual({ kind: "unexpected" })
  })
})

describe("FetchApiTransport response", () => {
  it.each([200, 201, 404, 500, 502])("status %i is a response with its body", async (status) => {
    const { fetch } = Fetches.answering(
      () =>
        new Response(`<html>${PLANTED}</html>`, {
          status,
          headers: { "Content-Type": "text/html" },
        }),
    )
    const response = Fetches.response(await new FetchApiTransport({ fetch }).send(GET))
    expect(response.status).toBe(status)
    expect(new TextDecoder().decode(response.bytes)).toBe(`<html>${PLANTED}</html>`)
  })

  it("reads headers in any case", async () => {
    const { fetch } = Fetches.answering(
      () =>
        new Response(PDF, {
          status: 200,
          headers: { "Content-Type": "application/pdf", "X-Request-Id": "r1" },
        }),
    )
    const response = Fetches.response(await new FetchApiTransport({ fetch }).send(GET))
    expect(response.headers.get("content-type")).toBe("application/pdf")
    expect(response.headers.get("CONTENT-TYPE")).toBe("application/pdf")
    expect(response.headers.get("x-request-id")).toBe("r1")
    expect(response.headers.get("x-missing")).toBeUndefined()
  })

  it("gives the exact bytes over a buffer of their own", async () => {
    const sent = new Uint8Array(PDF)
    const { fetch } = Fetches.answering(() => new Response(sent, { status: 200 }))
    const response = Fetches.response(await new FetchApiTransport({ fetch }).send(GET))
    expect(response.bytes).toBeInstanceOf(Uint8Array)
    expect(response.bytes).toEqual(PDF)
    expect(response.bytes.buffer).toBeInstanceOf(ArrayBuffer)
    expect(response.bytes.buffer.byteLength).toBe(PDF.byteLength)
    expect(response.bytes.buffer).not.toBe(sent.buffer)
  })

  it("an empty body is zero bytes", async () => {
    const { fetch } = Fetches.answering(() => new Response(null, { status: 200 }))
    const response = Fetches.response(await new FetchApiTransport({ fetch }).send(GET))
    expect(response.bytes.byteLength).toBe(0)
  })
})

describe("FetchApiTransport.timeout", () => {
  it.each([
    [undefined, 0],
    [0, 0],
    [-1, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
    [0.4, 1],
    [50, 50],
    [30_000, 30_000],
    [1e12, FetchApiTransport.MAX_TIMEOUT_MS],
  ])("%s ms is %i", (timeoutMs, ms) => {
    expect(FetchApiTransport.timeout(timeoutMs)).toBe(ms)
  })

  it("aborts after the rounded-up timeout and reports a timeout", async () => {
    vi.useFakeTimers()
    const { fetch, calls } = Fetches.hanging()
    let outcome: ApiTransportOutcome | undefined
    const pending = new FetchApiTransport({ fetch })
      .send({ ...GET, timeoutMs: 49.2 })
      .then((settled) => (outcome = settled))
    await vi.advanceTimersByTimeAsync(49)
    expect(outcome).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    await pending
    expect(outcome).toEqual({ kind: "timeout" })
    expect(calls[0]!.init.signal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("covers reading the body too", async () => {
    vi.useFakeTimers()
    const pending = new FetchApiTransport({ fetch: Fetches.slowBody() }).send({
      ...GET,
      timeoutMs: 20,
    })
    await vi.advanceTimersByTimeAsync(20)
    expect(await pending).toEqual({ kind: "timeout" })
  })

  it("sets no timer without a timeout", async () => {
    vi.useFakeTimers()
    const { fetch } = Fetches.hanging()
    const controller = new AbortController()
    const pending = new FetchApiTransport({ fetch }).send({ ...GET, signal: controller.signal })
    await vi.advanceTimersByTimeAsync(0)
    expect(vi.getTimerCount()).toBe(0)
    controller.abort()
    expect(await pending).toEqual({ kind: "aborted" })
  })

  it("clears the timer after a success and after a failure", async () => {
    vi.useFakeTimers()
    const { fetch } = Fetches.answering()
    await new FetchApiTransport({ fetch }).send({ ...GET, timeoutMs: 10_000 })
    expect(vi.getTimerCount()).toBe(0)
    await new FetchApiTransport({ fetch: Fetches.failing(new TypeError(PLANTED)) }).send({
      ...GET,
      timeoutMs: 10_000,
    })
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe("FetchApiTransport failures", () => {
  it("a signal that is already aborted is aborted, and fetch is not called", async () => {
    const { fetch, calls } = Fetches.answering()
    const outcome = await new FetchApiTransport({ fetch }).send({
      ...GET,
      signal: AbortSignal.abort(),
    })
    expect(outcome).toEqual({ kind: "aborted" })
    expect(calls).toHaveLength(0)
  })

  it("aborting the caller's signal during the call is aborted, even with a timeout", async () => {
    const { fetch, calls } = Fetches.hanging()
    const controller = new AbortController()
    const pending = new FetchApiTransport({ fetch }).send({
      ...GET,
      timeoutMs: 60_000,
      signal: controller.signal,
    })
    await Promise.resolve()
    controller.abort()
    expect(await pending).toEqual({ kind: "aborted" })
    expect(calls[0]!.init.signal).not.toBe(controller.signal)
    expect(calls[0]!.init.signal?.aborted).toBe(true)
  })

  it("a TypeError from fetch is a network failure", async () => {
    const outcome = await new FetchApiTransport({
      fetch: Fetches.failing(new TypeError(PLANTED)),
    }).send(GET)
    expect(outcome).toEqual({ kind: "network" })
    expect(JSON.stringify(outcome)).not.toContain(PLANTED)
  })

  it("a TypeError while reading the body is a network failure", async () => {
    const broken: typeof fetch = async () =>
      ({
        status: 200,
        headers: new Headers(),
        arrayBuffer: () => Promise.reject(new TypeError(PLANTED)),
      }) as unknown as Response
    expect(await new FetchApiTransport({ fetch: broken }).send(GET)).toEqual({ kind: "network" })
  })

  it.each<[string, unknown]>([
    ["an Error", new Error(PLANTED)],
    ["an AbortError nobody asked for", new DOMException(PLANTED, "AbortError")],
    ["a string", PLANTED],
    ["an object", { name: "TypeError", message: PLANTED }],
  ])("anything else is unexpected: %s", async (_name, cause) => {
    const outcome = await new FetchApiTransport({ fetch: Fetches.failing(cause) }).send(GET)
    expect(outcome).toEqual({ kind: "unexpected" })
    expect(JSON.stringify(outcome)).not.toContain(PLANTED)
  })

  it("a fetch that throws synchronously never rejects the send", async () => {
    const throwing = (() => {
      throw new TypeError(PLANTED)
    }) as unknown as typeof fetch
    expect(await new FetchApiTransport({ fetch: throwing }).send(GET)).toEqual({ kind: "network" })
  })
})

describe("FetchApiTransport.classify", () => {
  it.each<[unknown, boolean, boolean, string]>([
    [new DOMException("x", "AbortError"), true, false, "timeout"],
    [new DOMException("x", "AbortError"), true, true, "timeout"],
    [new DOMException("x", "AbortError"), false, true, "aborted"],
    [new TypeError("x"), false, true, "aborted"],
    [new TypeError("x"), false, false, "network"],
    [new Error("x"), false, false, "unexpected"],
    [undefined, false, false, "unexpected"],
  ])("%s, timed out %s, aborted %s is %s", (cause, timedOut, aborted, kind) => {
    expect(FetchApiTransport.classify(cause, timedOut, aborted)).toBe(kind)
  })
})

describe("FetchApiTransport helpers", () => {
  it("isRaw, isJson and body sort the bodies", () => {
    expect(FetchApiTransport.isRaw("a")).toBe(true)
    expect(FetchApiTransport.isRaw(new FormData())).toBe(true)
    expect(FetchApiTransport.isRaw({ a: 1 })).toBe(false)
    expect(FetchApiTransport.isJson(undefined)).toBe(false)
    expect(FetchApiTransport.isJson(null)).toBe(true)
    expect(FetchApiTransport.body(undefined)).toBeUndefined()
    expect(FetchApiTransport.body(null)).toBe("null")
    expect(FetchApiTransport.body({ a: 1 })).toBe('{"a":1}')
  })

  it("init carries the signal and credentials it is given", () => {
    const controller = new AbortController()
    const init = FetchApiTransport.init(GET, "omit", controller.signal)
    expect(init?.signal).toBe(controller.signal)
    expect(init?.credentials).toBe("omit")
    expect(new Headers(init?.headers).get("accept")).toBe("*/*")
  })

  it("follow aborts the controller with the signal until it is undone", () => {
    const source = new AbortController()
    const followed = new AbortController()
    const undo = FetchApiTransport.follow(source.signal, followed)
    undo()
    source.abort()
    expect(followed.signal.aborted).toBe(false)

    const again = new AbortController()
    const target = new AbortController()
    FetchApiTransport.follow(again.signal, target)
    again.abort()
    expect(target.signal.aborted).toBe(true)

    const late = new AbortController()
    FetchApiTransport.follow(AbortSignal.abort(), late)
    expect(late.signal.aborted).toBe(true)
    expect(() => FetchApiTransport.follow(undefined, new AbortController())()).not.toThrow()
  })

  it("headers copies the received headers and reads them in any case", () => {
    const received = new Headers({ "Content-Type": "text/csv" })
    const headers = FetchApiTransport.headers(received)
    received.set("content-type", "text/html")
    expect(headers.get("CONTENT-TYPE")).toBe("text/csv")
  })
})
