import { describe, expect, it } from "vitest"
import type { ApiTransportOutcome, ApiTransportResponse } from "./api-transport"
import { FakeApiTransport } from "./fake-api-transport"

class Outcomes {
  static response(outcome: ApiTransportOutcome): ApiTransportResponse {
    if (outcome.kind !== "response") throw new Error(`no response: ${outcome.kind}`)
    return outcome.response
  }

  static body(outcome: ApiTransportOutcome): unknown {
    return JSON.parse(new TextDecoder().decode(Outcomes.response(outcome).bytes))
  }
}

describe("FakeApiTransport.send", () => {
  it("answers with the scripted outcomes in order and records every request", async () => {
    const first = FakeApiTransport.ok("one")
    const second: ApiTransportOutcome = { kind: "timeout" }
    const transport = new FakeApiTransport(first, second)
    const requests = [
      { method: "GET" as const, url: "/api/notes", accept: "*/*" },
      { method: "POST" as const, url: "/api/notes", body: { title: "a" }, accept: "*/*" },
    ]
    expect(await transport.send(requests[0]!)).toBe(first)
    expect(await transport.send(requests[1]!)).toBe(second)
    expect(transport.requests).toEqual(requests)
  })

  it("rejects once the script runs out, after recording the request", async () => {
    const transport = new FakeApiTransport()
    await expect(transport.send({ method: "GET", url: "/x", accept: "*/*" })).rejects.toThrow(
      "FakeApiTransport: no scripted outcome left",
    )
    expect(transport.requests).toHaveLength(1)
  })
})

describe("FakeApiTransport.bytes", () => {
  it("is a response with the exact bytes, status and content type", () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46])
    const response = Outcomes.response(FakeApiTransport.bytes(201, "application/pdf", bytes))
    expect(response.status).toBe(201)
    expect(response.bytes).toBe(bytes)
    expect(response.headers.get("content-type")).toBe("application/pdf")
  })

  it("looks headers up in any case and adds extra headers", () => {
    const response = Outcomes.response(
      FakeApiTransport.bytes(200, "text/plain", new Uint8Array(0), { "X-Request-Id": "r1" }),
    )
    expect(response.headers.get("Content-Type")).toBe("text/plain")
    expect(response.headers.get("x-request-id")).toBe("r1")
    expect(response.headers.get("X-REQUEST-ID")).toBe("r1")
    expect(response.headers.get("x-missing")).toBeUndefined()
  })

  it("lets an extra header replace the content type", () => {
    const response = Outcomes.response(
      FakeApiTransport.bytes(200, "text/plain", new Uint8Array(0), { "Content-Type": "text/csv" }),
    )
    expect(response.headers.get("content-type")).toBe("text/csv")
  })
})

describe("FakeApiTransport.text and json", () => {
  it("text encodes the string as UTF-8", () => {
    const response = Outcomes.response(FakeApiTransport.text(404, "text/html", "héllo"))
    expect(response.status).toBe(404)
    expect(response.headers.get("content-type")).toBe("text/html")
    expect(response.bytes).toEqual(new TextEncoder().encode("héllo"))
    expect(response.bytes.buffer).toBeInstanceOf(ArrayBuffer)
  })

  it("json serialises the value with a JSON content type", () => {
    const outcome = FakeApiTransport.json(500, { message: "down" })
    expect(Outcomes.response(outcome).status).toBe(500)
    expect(Outcomes.response(outcome).headers.get("content-type")).toBe("application/json")
    expect(Outcomes.body(outcome)).toEqual({ message: "down" })
  })
})

describe("FakeApiTransport.ok and error", () => {
  it("ok is an ok envelope, 200 unless told otherwise", () => {
    expect(Outcomes.response(FakeApiTransport.ok("key-1")).status).toBe(200)
    expect(Outcomes.body(FakeApiTransport.ok("key-1"))).toEqual({
      isOk: true,
      isError: false,
      data: "key-1",
    })
    expect(Outcomes.response(FakeApiTransport.ok("key-1", 502)).status).toBe(502)
  })

  it("error is an error envelope, 400 unless told otherwise", () => {
    expect(Outcomes.response(FakeApiTransport.error("Denied")).status).toBe(400)
    expect(Outcomes.body(FakeApiTransport.error("Denied"))).toEqual({
      isOk: false,
      isError: true,
      error: "Denied",
    })
    expect(Outcomes.response(FakeApiTransport.error("Denied", 200)).status).toBe(200)
  })
})
