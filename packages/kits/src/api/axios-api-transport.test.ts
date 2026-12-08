import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios"
import type { ApiTransportOutcome } from "./api-transport"
import { AxiosApiTransport } from "./axios-api-transport"

const PLANTED = "PLANTED-origin-7.internal.example-9f3c"
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff, 0xfe, 0x00, 0x80])

class Adapters {
  static answering(
    status: number,
    data: unknown,
    headers: Record<string, string> = {},
  ): { adapter: AxiosAdapter; configs: InternalAxiosRequestConfig[] } {
    const configs: InternalAxiosRequestConfig[] = []
    const adapter: AxiosAdapter = async (config) => {
      configs.push(config)
      return { data, status, statusText: "", headers, config }
    }
    return { adapter, configs }
  }

  static failing(make: (config: InternalAxiosRequestConfig) => unknown): AxiosAdapter {
    return async (config) => {
      throw make(config)
    }
  }

  static response(outcome: ApiTransportOutcome) {
    if (outcome.kind !== "response") throw new Error(`no response: ${outcome.kind}`)
    return outcome.response
  }
}

describe("AxiosApiTransport request", () => {
  it("asks for bytes, sends the cookie and never throws on a status", async () => {
    const { adapter, configs } = Adapters.answering(200, new ArrayBuffer(0))
    await new AxiosApiTransport({ adapter }).send({
      method: "POST",
      url: "/api/notes",
      body: { title: "First" },
      accept: "application/json, text/plain, */*",
    })
    const config = configs[0]!
    expect(config.method).toBe("post")
    expect(config.url).toBe("/api/notes")
    expect(config.withCredentials).toBe(true)
    expect(config.responseType).toBe("arraybuffer")
    expect(config.timeout).toBe(0)
    expect(config.transitional?.clarifyTimeoutError).toBe(true)
    expect([200, 204, 302, 400, 401, 404, 500, 502].map((s) => config.validateStatus?.(s))).toEqual(
      Array(8).fill(true),
    )
    expect(config.data).toBe(JSON.stringify({ title: "First" }))
    expect(config.headers.get("Content-Type")).toBe("application/json")
    expect(config.headers.get("Accept")).toBe("application/json, text/plain, */*")
  })

  it("passes headers, timeout and signal, and lets the reader's Accept win", async () => {
    const { adapter, configs } = Adapters.answering(200, new ArrayBuffer(0))
    const controller = new AbortController()
    await new AxiosApiTransport({ adapter }).send({
      method: "GET",
      url: "/api/notes/n1/export",
      headers: { Authorization: "token-1", Accept: "text/html" },
      timeoutMs: 30_000,
      signal: controller.signal,
      accept: "application/pdf, application/json",
    })
    const config = configs[0]!
    expect(config.method).toBe("get")
    expect(config.data).toBeUndefined()
    expect(config.timeout).toBe(30_000)
    expect(config.signal).toBe(controller.signal)
    expect(config.headers.get("Authorization")).toBe("token-1")
    expect(config.headers.get("Accept")).toBe("application/pdf, application/json")
  })

  it("sends a DELETE body and leaves a FormData body alone", async () => {
    const { adapter, configs } = Adapters.answering(200, new ArrayBuffer(0))
    const transport = new AxiosApiTransport({ adapter })
    await transport.send({
      method: "DELETE",
      url: "/api/notes",
      body: { id: "n1" },
      accept: "*/*",
    })
    expect(configs[0]!.method).toBe("delete")
    expect(configs[0]!.data).toBe(JSON.stringify({ id: "n1" }))
    const form = new FormData()
    form.append("json", "{}")
    await transport.send({
      method: "POST",
      url: "/api/notes/import",
      body: form,
      accept: "*/*",
    })
    expect(configs[1]!.data).toBe(form)
    expect(configs[1]!.headers.get("Content-Type")).not.toBe("application/json")
  })
})

describe("AxiosApiTransport.timeout", () => {
  it.each([
    [undefined, 0],
    [0, 0],
    [-1, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
    [0.4, 1],
    [50, 50],
    [30_000, 30_000],
  ])("%s ms is sent as %i", async (timeoutMs, sent) => {
    expect(AxiosApiTransport.timeout(timeoutMs)).toBe(sent)
    const { adapter, configs } = Adapters.answering(200, new ArrayBuffer(0))
    await new AxiosApiTransport({ adapter }).send({
      method: "GET",
      url: "/x",
      accept: "*/*",
      timeoutMs,
    })
    expect(configs[0]!.timeout).toBe(sent)
  })
})

describe("AxiosApiTransport response", () => {
  it("gives the bytes and headers of a success", async () => {
    const { adapter } = Adapters.answering(200, PDF.buffer.slice(0), {
      "Content-Type": "application/pdf",
    })
    const outcome = await new AxiosApiTransport({ adapter }).send({
      method: "GET",
      url: "/x",
      accept: "*/*",
    })
    const response = Adapters.response(outcome)
    expect(response.status).toBe(200)
    expect(response.bytes).toEqual(PDF)
    expect(response.headers.get("content-type")).toBe("application/pdf")
    expect(response.headers.get("CONTENT-TYPE")).toBe("application/pdf")
    expect(response.headers.get("x-missing")).toBeUndefined()
  })

  it("gives an error status as a response, body included", async () => {
    const page = new TextEncoder().encode(`<html>${PLANTED}</html>`)
    const { adapter } = Adapters.answering(502, Buffer.from(page), { "content-type": "text/html" })
    const outcome = await new AxiosApiTransport({ adapter }).send({
      method: "GET",
      url: "/x",
      accept: "*/*",
    })
    const response = Adapters.response(outcome)
    expect(response.status).toBe(502)
    expect(new TextDecoder().decode(response.bytes)).toContain(PLANTED)
  })

  it.each([
    ["an ArrayBuffer", PDF.buffer.slice(0)],
    ["a Uint8Array", new Uint8Array(PDF)],
    ["a node Buffer from the shared pool", Buffer.from(PDF)],
    [
      "a view into a larger buffer",
      new Uint8Array(new Uint8Array([9, 9, ...PDF, 9]).buffer, 2, PDF.byteLength),
    ],
  ])("bytes copies %s", (_name, data) => {
    const bytes = AxiosApiTransport.bytes(data)
    expect(bytes).toEqual(PDF)
    expect(bytes.buffer.byteLength).toBe(PDF.byteLength)
    expect(bytes.buffer).not.toBe((data as { buffer?: unknown }).buffer ?? data)
  })

  it.each([
    ["a string", "text"],
    ["null", null],
    ["undefined", undefined],
    ["an object", { a: 1 }],
  ])("bytes is empty for %s", (_name, data) => {
    expect(AxiosApiTransport.bytes(data).byteLength).toBe(0)
  })
})

describe("AxiosApiTransport failures", () => {
  it.each([
    ["ETIMEDOUT", "timeout"],
    ["ECONNABORTED", "aborted"],
    ["ERR_CANCELED", "aborted"],
    ["ERR_NETWORK", "network"],
    ["ECONNREFUSED", "unexpected"],
    ["ERR_BAD_RESPONSE", "unexpected"],
    [undefined, "unexpected"],
  ])("code %s is %s", async (code, kind) => {
    const adapter = Adapters.failing((config) => new AxiosError(PLANTED, code, config))
    const outcome = await new AxiosApiTransport({ adapter }).send({
      method: "GET",
      url: "/x",
      accept: "*/*",
    })
    expect(outcome).toEqual({ kind })
    expect(AxiosApiTransport.classify(new AxiosError(PLANTED, code))).toBe(kind)
  })

  it("anything that is not an axios error is unexpected, and nothing of it is kept", async () => {
    const adapter = Adapters.failing(() => new Error(PLANTED))
    const outcome = await new AxiosApiTransport({ adapter }).send({
      method: "GET",
      url: "/x",
      accept: "*/*",
    })
    expect(outcome).toEqual({ kind: "unexpected" })
    expect(JSON.stringify(outcome)).not.toContain(PLANTED)
    expect(AxiosApiTransport.classify("ETIMEDOUT")).toBe("unexpected")
    expect(AxiosApiTransport.classify({ code: "ETIMEDOUT" })).toBe("unexpected")
  })

  it("a signal that is already aborted is aborted", async () => {
    const { adapter } = Adapters.answering(200, new ArrayBuffer(0))
    const outcome = await new AxiosApiTransport({ adapter }).send({
      method: "GET",
      url: "/x",
      accept: "*/*",
      signal: AbortSignal.abort(),
    })
    expect(outcome).toEqual({ kind: "aborted" })
  })
})

describe("AxiosApiTransport over a real socket", () => {
  let server: Server
  let origin = ""

  beforeAll(async () => {
    server = createServer((request, response) => {
      if (request.url === "/pdf") {
        response.writeHead(200, { "Content-Type": "application/pdf" })
        response.end(Buffer.from(PDF))
      } else if (request.url === "/gateway") {
        response.writeHead(502, { "Content-Type": "text/html" })
        response.end(`<html>${PLANTED}</html>`)
      } else if (request.url === "/echo") {
        const chunks: Buffer[] = []
        request.on("data", (chunk: Buffer) => chunks.push(chunk))
        request.on("end", () => {
          response.writeHead(200, { "Content-Type": "application/json" })
          response.end(
            JSON.stringify({
              method: request.method,
              accept: request.headers.accept,
              contentType: request.headers["content-type"],
              body: Buffer.concat(chunks).toString("utf8"),
            }),
          )
        })
      }
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  })

  it("returns binary bytes exactly", async () => {
    const outcome = await new AxiosApiTransport().send({
      method: "GET",
      url: `${origin}/pdf`,
      accept: "*/*",
    })
    const response = Adapters.response(outcome)
    expect(response.bytes).toEqual(PDF)
    expect(response.headers.get("content-type")).toBe("application/pdf")
  })

  it("resolves a 502 page as a response", async () => {
    const outcome = await new AxiosApiTransport().send({
      method: "GET",
      url: `${origin}/gateway`,
      accept: "*/*",
    })
    expect(Adapters.response(outcome).status).toBe(502)
  })

  it("puts a JSON body on the wire for POST and DELETE", async () => {
    const transport = new AxiosApiTransport()
    for (const method of ["POST", "DELETE"] as const) {
      const outcome = await transport.send({
        method,
        url: `${origin}/echo`,
        body: { id: "n1" },
        accept: "application/json, text/plain, */*",
      })
      const echoed = JSON.parse(new TextDecoder().decode(Adapters.response(outcome).bytes))
      expect(echoed).toEqual({
        method,
        accept: "application/json, text/plain, */*",
        contentType: "application/json",
        body: JSON.stringify({ id: "n1" }),
      })
    }
  })

  it("reports a timeout as a timeout", async () => {
    const outcome = await new AxiosApiTransport().send({
      method: "GET",
      url: `${origin}/never-answers`,
      accept: "*/*",
      timeoutMs: 50,
    })
    expect(outcome).toEqual({ kind: "timeout" })
  })
})
