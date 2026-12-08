import { describe, expect, expectTypeOf, it } from "vitest"
import { z } from "zod/v4"
import { Result } from "../result"
import { ApiFailures, type ApiFailure } from "./api-failure"
import { ApiReader } from "./api-reader"
import type { ApiTransportOutcome, ApiTransportResponse } from "./api-transport"
import { FakeApiTransport } from "./fake-api-transport"

const PLANTED = "PLANTED-origin-7.internal.example-9f3c"
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff, 0xfe, 0x00, 0x80])

class Responses {
  static envelopeOk(data: unknown) {
    return { isOk: true, isError: false, data }
  }

  static envelopeError(error: unknown) {
    return { isOk: false, isError: true, error }
  }

  static of(outcome: ApiTransportOutcome): ApiTransportResponse {
    if (outcome.kind !== "response") throw new Error("not a response")
    return outcome.response
  }

  static json(status: number, value: unknown): ApiTransportResponse {
    return Responses.of(FakeApiTransport.json(status, value))
  }

  static text(status: number, contentType: string, text: string): ApiTransportResponse {
    return Responses.of(FakeApiTransport.text(status, contentType, text))
  }

  static bytes(status: number, contentType: string, bytes: Uint8Array<ArrayBuffer>) {
    return Responses.of(FakeApiTransport.bytes(status, contentType, bytes))
  }

  static readonly HOSTILE: [string, ApiTransportResponse][] = [
    ["a gateway page on 502", Responses.text(502, "text/html", `<html>${PLANTED}</html>`)],
    ["an HTML page on 200", Responses.text(200, "text/html", `<html>${PLANTED}</html>`)],
    ["a bare JSON error on 500", Responses.json(500, { message: PLANTED, status: 500 })],
    ["a JSON string on 500", Responses.json(500, PLANTED)],
    [
      "an envelope whose error is an object",
      Responses.json(400, Responses.envelopeError({ a: PLANTED })),
    ],
    ["an ok envelope on 502", Responses.json(502, Responses.envelopeOk(PLANTED))],
    ["plain text on 403", Responses.text(403, "text/plain", PLANTED)],
    ["a PDF content type on 500", Responses.text(500, "application/pdf", PLANTED)],
  ]
}

describe("ApiReader.envelope", () => {
  const reader = ApiReader.envelope(z.string())

  it("has the type of its schemas", () => {
    expectTypeOf(reader).toEqualTypeOf<ApiReader<string, string>>()
    expectTypeOf(ApiReader.envelope(z.number(), z.object({ code: z.number() }))).toEqualTypeOf<
      ApiReader<number, { code: number }>
    >()
    expect(reader.accept).toBe("application/json, text/plain, */*")
  })

  it.each<[string, ApiTransportResponse, unknown]>([
    [
      "an ok envelope",
      Responses.json(200, Responses.envelopeOk("key-1")),
      Responses.envelopeOk("key-1"),
    ],
    [
      "an ok envelope with the wrong data",
      Responses.json(200, Responses.envelopeOk(7)),
      Responses.envelopeError({ kind: "invalid", status: 200, reason: "body" }),
    ],
    [
      "an error envelope on 200",
      Responses.json(200, Responses.envelopeError("Limit reached")),
      Responses.envelopeError({ kind: "rejected", status: 200, detail: "Limit reached" }),
    ],
    [
      "an error envelope on 401",
      Responses.json(401, Responses.envelopeError("Unauthorized")),
      Responses.envelopeError({ kind: "rejected", status: 401, detail: "Unauthorized" }),
    ],
    [
      "an error envelope whose error fails its schema",
      Responses.json(400, Responses.envelopeError({ a: PLANTED })),
      Responses.envelopeError({ kind: "rejected", status: 400, detail: undefined }),
    ],
    [
      "a gateway page",
      Responses.text(502, "text/html", `<html>${PLANTED}</html>`),
      Responses.envelopeError({ kind: "rejected", status: 502, detail: undefined }),
    ],
    [
      "an HTML page on 200",
      Responses.text(200, "text/html", `<html>${PLANTED}</html>`),
      Responses.envelopeError({ kind: "invalid", status: 200, reason: "body" }),
    ],
    [
      "an ok envelope on an error status",
      Responses.json(502, Responses.envelopeOk(PLANTED)),
      Responses.envelopeError({ kind: "rejected", status: 502, detail: undefined }),
    ],
    [
      "an empty 204",
      Responses.text(204, "", ""),
      Responses.envelopeError({ kind: "invalid", status: 204, reason: "body" }),
    ],
    [
      "contradicting flags",
      Responses.json(200, { isOk: true, isError: true, data: "x" }),
      Responses.envelopeError({ kind: "invalid", status: 200, reason: "body" }),
    ],
  ])("%s", (_name, response, expected) => {
    expect(reader.read(response).state).toEqual(expected)
  })

  it("gives the error schema's output as the detail", () => {
    const typed = ApiReader.envelope(z.string(), z.object({ code: z.number() }))
    const result = typed.read(
      Responses.json(409, Responses.envelopeError({ code: 7, internal: PLANTED })),
    )
    expect(result.unwrapError()).toEqual({ kind: "rejected", status: 409, detail: { code: 7 } })
  })

  it("does not read an error body over the cap", () => {
    const long = "x".repeat(ApiReader.MAX_ERROR_BYTES)
    const result = reader.read(Responses.json(400, Responses.envelopeError(long)))
    expect(result.unwrapError()).toEqual({ kind: "rejected", status: 400, detail: undefined })
    const fits = reader.read(Responses.json(400, Responses.envelopeError("short")))
    expect(fits.unwrapError()).toEqual({ kind: "rejected", status: 400, detail: "short" })
  })

  it("reads a large success body: the cap is for error bodies only", () => {
    const long = "x".repeat(ApiReader.MAX_ERROR_BYTES * 2)
    expect(reader.read(Responses.json(200, Responses.envelopeOk(long))).unwrap()).toBe(long)
  })

  it("reads a body that starts with a byte-order mark", () => {
    const body = `﻿${JSON.stringify(Responses.envelopeOk("bom"))}`
    expect(reader.read(Responses.text(200, "application/json", body)).unwrap()).toBe("bom")
  })

  it("as a message, matches Result.parse with the default message for the same body", () => {
    const bodies: [number, string][] = [
      [200, JSON.stringify(Responses.envelopeOk("key-1"))],
      [200, JSON.stringify(Responses.envelopeOk(7))],
      [200, JSON.stringify(Responses.envelopeError("Limit reached"))],
      [401, JSON.stringify(Responses.envelopeError("Unauthorized"))],
      [400, JSON.stringify(Responses.envelopeError({ a: PLANTED }))],
      [502, `<html>${PLANTED}</html>`],
      [200, `<html>${PLANTED}</html>`],
      [500, JSON.stringify({ message: PLANTED, status: 500 })],
      [500, JSON.stringify(PLANTED)],
      [204, ""],
      [200, "null"],
      [200, "[]"],
    ]
    for (const [status, body] of bodies) {
      const raw = Result.try(
        (): unknown => JSON.parse(body),
        () => body,
      ).match({ ok: (value) => value, error: (text) => text })
      const before = Result.parse(z.string(), z.string(), raw, ApiFailures.DEFAULT_MESSAGE)
      const after = reader
        .read(Responses.text(status, "application/json", body))
        .mapError((failure) => ApiFailures.message(failure))
      expect(after.state, `${status} ${body.slice(0, 40)}`).toEqual(before.state)
    }
  })
})

describe("ApiReader.json", () => {
  const LIST = z.object({ types: z.array(z.string()) })

  it("reads a 2xx body with the data schema", () => {
    const reader = ApiReader.json(LIST)
    expectTypeOf(reader).toEqualTypeOf<ApiReader<{ types: string[] }, never>>()
    expect(reader.read(Responses.json(200, { types: ["a"], extra: 1 })).unwrap()).toEqual({
      types: ["a"],
    })
  })

  it("a 2xx body that fails the schema is invalid", () => {
    const reader = ApiReader.json(LIST)
    expect(reader.read(Responses.json(200, { types: "a" })).unwrapError()).toEqual({
      kind: "invalid",
      status: 200,
      reason: "body",
    })
    expect(reader.read(Responses.text(200, "text/html", "<html>")).unwrapError()).toEqual({
      kind: "invalid",
      status: 200,
      reason: "body",
    })
  })

  it("without an error schema an error body is never read", () => {
    const reader = ApiReader.json(LIST)
    expect(reader.read(Responses.json(403, { error: PLANTED })).unwrapError()).toEqual({
      kind: "rejected",
      status: 403,
      detail: undefined,
    })
  })

  it("with an error schema the detail is that schema's output", () => {
    const reader = ApiReader.json(
      LIST,
      z.object({ error: z.string() }).transform((body) => body.error),
    )
    expectTypeOf(reader).toEqualTypeOf<ApiReader<{ types: string[] }, string>>()
    expect(
      reader.read(Responses.json(413, { error: "Too big", trace: PLANTED })).unwrapError(),
    ).toEqual({
      kind: "rejected",
      status: 413,
      detail: "Too big",
    })
    expect(reader.read(Responses.json(500, { message: PLANTED })).unwrapError()).toEqual({
      kind: "rejected",
      status: 500,
      detail: undefined,
    })
  })

  it("a 2xx body is data even if it would pass the error schema", () => {
    const reader = ApiReader.json(z.object({ error: z.string() }), z.string())
    expect(reader.read(Responses.json(200, { error: "fine" })).unwrap()).toEqual({ error: "fine" })
  })
})

describe("ApiReader.text", () => {
  it("reads UTF-8 text of an allowed type", () => {
    const reader = ApiReader.text()
    expectTypeOf(reader).toEqualTypeOf<ApiReader<string, never>>()
    expect(reader.accept).toBe("text/plain, application/json")
    const response = Responses.text(200, "Text/Plain; charset=utf-8", "héllo ✓\n")
    expect(reader.read(response).unwrap()).toBe("héllo ✓\n")
  })

  it("does not turn JSON-looking text into a value", () => {
    expect(
      ApiReader.text()
        .read(Responses.text(200, "text/plain", '{"a":1}'))
        .unwrap(),
    ).toBe('{"a":1}')
  })

  it("an empty body is an empty string", () => {
    expect(
      ApiReader.text()
        .read(Responses.text(200, "text/plain", ""))
        .unwrap(),
    ).toBe("")
  })

  it("refuses a type that is not listed, such as an HTML page on 200", () => {
    const html = Responses.text(200, "text/html", `<html>${PLANTED}</html>`)
    expect(ApiReader.text().read(html).unwrapError()).toEqual({
      kind: "invalid",
      status: 200,
      reason: "content-type",
    })
    const csv = ApiReader.text({ contentTypes: ["text/csv"] })
    expect(csv.accept).toBe("text/csv, application/json")
    expect(csv.read(Responses.text(200, "text/csv", "a,b\n")).unwrap()).toBe("a,b\n")
    expect(csv.read(Responses.text(200, "text/plain", "a,b\n")).isError()).toBe(true)
    const any = ApiReader.text({ contentTypes: ["text/*"] })
    expect(any.read(Responses.text(200, "text/markdown", "# a")).unwrap()).toBe("# a")
    expect(any.read(Responses.text(200, "application/json", "{}")).isError()).toBe(true)
    expect(any.read(Responses.text(200, "", "x")).isError()).toBe(true)
  })

  it("refuses a body over the cap and one that is not UTF-8", () => {
    const small = ApiReader.text({ maxBytes: 4 })
    expect(small.read(Responses.text(200, "text/plain", "12345")).unwrapError()).toEqual({
      kind: "invalid",
      status: 200,
      reason: "too-large",
    })
    expect(small.read(Responses.text(200, "text/plain", "1234")).unwrap()).toBe("1234")
    const broken = Responses.bytes(200, "text/plain", new Uint8Array([0xff, 0xfe, 0x80]))
    expect(ApiReader.text().read(broken).unwrapError()).toEqual({
      kind: "invalid",
      status: 200,
      reason: "body",
    })
  })

  it("never returns the text of an error status", () => {
    const result = ApiReader.text().read(Responses.text(500, "text/plain", PLANTED))
    expect(result.unwrapError()).toEqual({ kind: "rejected", status: 500, detail: undefined })
  })

  it("reads an envelope's sentence from an error body when asked", () => {
    const reader = ApiReader.text({ error: ApiReader.ENVELOPE_ERROR })
    expect(
      reader.read(Responses.json(403, Responses.envelopeError("No access"))).unwrapError(),
    ).toEqual({
      kind: "rejected",
      status: 403,
      detail: "No access",
    })
  })
})

describe("ApiReader.binary", () => {
  const pdf = ApiReader.binary({ contentTypes: ["application/pdf"] })

  it("returns the exact bytes as a Blob of the checked type", async () => {
    expectTypeOf(pdf).toEqualTypeOf<ApiReader<Blob, never>>()
    expect(pdf.accept).toBe("application/pdf, application/json")
    const blob = pdf.read(Responses.bytes(200, "Application/PDF; qs=1", PDF)).unwrap()
    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toBe("application/pdf")
    expect(blob.size).toBe(PDF.byteLength)
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(PDF)
  })

  it("refuses a type that is not listed", () => {
    for (const type of ["text/html", "application/json", "application/pdfx", "", "image/png"]) {
      expect(pdf.read(Responses.bytes(200, type, PDF)).unwrapError(), type).toEqual({
        kind: "invalid",
        status: 200,
        reason: "content-type",
      })
    }
  })

  it("matches a whole type, and types the Blob with what was sent", () => {
    const image = ApiReader.binary({ contentTypes: ["image/*"] })
    expect(image.read(Responses.bytes(200, "image/webp", PDF)).unwrap().type).toBe("image/webp")
    expect(image.read(Responses.bytes(200, "imagex/png", PDF)).isError()).toBe(true)
    expect(image.read(Responses.bytes(200, "text/image/png", PDF)).isError()).toBe(true)
  })

  it("refuses an empty body and one over the cap", () => {
    expect(
      pdf.read(Responses.bytes(200, "application/pdf", new Uint8Array(0))).unwrapError(),
    ).toEqual({ kind: "invalid", status: 200, reason: "body" })
    const small = ApiReader.binary({ contentTypes: ["application/pdf"], maxBytes: 4 })
    expect(small.read(Responses.bytes(200, "application/pdf", PDF)).unwrapError()).toEqual({
      kind: "invalid",
      status: 200,
      reason: "too-large",
    })
  })

  it("an error status is rejected whatever its content type", () => {
    expect(pdf.read(Responses.bytes(404, "application/pdf", PDF)).unwrapError()).toEqual({
      kind: "rejected",
      status: 404,
      detail: undefined,
    })
  })

  it("reads an envelope's sentence from an error body when asked", () => {
    const reader = ApiReader.binary({
      contentTypes: ["application/pdf"],
      error: ApiReader.ENVELOPE_ERROR,
    })
    expectTypeOf(reader).toEqualTypeOf<ApiReader<Blob, string>>()
    expect(
      reader.read(Responses.json(403, Responses.envelopeError("Not yours"))).unwrapError(),
    ).toEqual({
      kind: "rejected",
      status: 403,
      detail: "Not yours",
    })
    expect(reader.read(Responses.json(403, Responses.envelopeOk(PLANTED))).unwrapError()).toEqual({
      kind: "rejected",
      status: 403,
      detail: undefined,
    })
  })
})

describe("no reader lets an unexpected body out", () => {
  const readers: [string, ApiReader<unknown, unknown>][] = [
    ["envelope", ApiReader.envelope(z.string())],
    [
      "envelope with an error schema",
      ApiReader.envelope(z.string(), z.object({ code: z.number() })),
    ],
    ["json", ApiReader.json(z.object({ ok: z.literal(true) }))],
    [
      "json with an error schema",
      ApiReader.json(z.object({ ok: z.literal(true) }), z.object({ error: z.string() })),
    ],
    ["text", ApiReader.text()],
    ["text with the envelope error", ApiReader.text({ error: ApiReader.ENVELOPE_ERROR })],
    ["binary", ApiReader.binary({ contentTypes: ["application/pdf"] })],
    [
      "binary with the envelope error",
      ApiReader.binary({ contentTypes: ["application/pdf"], error: ApiReader.ENVELOPE_ERROR }),
    ],
  ]

  for (const [readerName, reader] of readers) {
    for (const [bodyName, response] of Responses.HOSTILE) {
      it(`${readerName}: ${bodyName}`, () => {
        const result: Result<unknown, ApiFailure<unknown>> = reader.read(response)
        expect(result.isError()).toBe(true)
        expect(JSON.stringify(result)).not.toContain(PLANTED)
      })
    }
  }

  it("positive control: a string envelope error does come out", () => {
    const result = ApiReader.envelope(z.string()).read(
      Responses.json(400, Responses.envelopeError(PLANTED)),
    )
    expect(JSON.stringify(result)).toContain(PLANTED)
  })
})

describe("the success-status boundary", () => {
  it.each([
    [0, false],
    [100, false],
    [199, false],
    [200, true],
    [204, true],
    [299, true],
    [300, false],
    [304, false],
    [399, false],
    [400, false],
  ])("an ok envelope on %i is data: %s", (status, isData) => {
    const result = ApiReader.envelope(z.string()).read(
      Responses.of(FakeApiTransport.ok("d", status)),
    )
    expect(result.isOk()).toBe(isData)
    if (!isData) {
      expect(result.unwrapError()).toEqual({ kind: "rejected", status, detail: undefined })
    }
  })

  it("binary, text and json use the same boundary", () => {
    const readers = [
      ApiReader.binary({ contentTypes: ["text/plain"] }),
      ApiReader.text(),
      ApiReader.json(z.unknown()),
    ]
    for (const reader of readers) {
      expect(reader.read(Responses.text(299, "text/plain", "1")).isOk()).toBe(true)
      expect(reader.read(Responses.text(300, "text/plain", "1")).isError()).toBe(true)
      expect(reader.read(Responses.text(199, "text/plain", "1")).isError()).toBe(true)
    }
  })
})

describe("the default caps", () => {
  const sized = (contentType: string, size: number, status = 200) =>
    Responses.bytes(status, contentType, new Uint8Array(size).fill(0x61))

  it("are 25 MiB, 5 MiB and 64 KiB", () => {
    expect([
      ApiReader.MAX_BINARY_BYTES,
      ApiReader.MAX_TEXT_BYTES,
      ApiReader.MAX_ERROR_BYTES,
    ]).toEqual([25 * 1024 * 1024, 5 * 1024 * 1024, 64 * 1024])
  })

  it("binary keeps a body of exactly the default cap and refuses one byte more", () => {
    const pdf = ApiReader.binary({ contentTypes: ["application/pdf"] })
    expect(pdf.read(sized("application/pdf", ApiReader.MAX_BINARY_BYTES)).isOk()).toBe(true)
    expect(
      pdf.read(sized("application/pdf", ApiReader.MAX_BINARY_BYTES + 1)).unwrapError(),
    ).toEqual({
      kind: "invalid",
      status: 200,
      reason: "too-large",
    })
  })

  it("text keeps a body of exactly the default cap and refuses one byte more", () => {
    expect(ApiReader.text().read(sized("text/plain", ApiReader.MAX_TEXT_BYTES)).isOk()).toBe(true)
    expect(
      ApiReader.text()
        .read(sized("text/plain", ApiReader.MAX_TEXT_BYTES + 1))
        .unwrapError(),
    ).toEqual({ kind: "invalid", status: 200, reason: "too-large" })
  })

  it("a plain JSON error body is read up to the cap and not beyond it", () => {
    const reader = ApiReader.json(
      z.object({ ok: z.literal(true) }),
      z.object({ error: z.string() }).transform((body) => body.error),
    )
    const wrapper = JSON.stringify({ error: "" }).length
    const atCap = "x".repeat(ApiReader.MAX_ERROR_BYTES - wrapper)
    expect(reader.read(Responses.json(413, { error: atCap })).unwrapError()).toEqual({
      kind: "rejected",
      status: 413,
      detail: atCap,
    })
    expect(reader.read(Responses.json(413, { error: `${atCap}x` })).unwrapError()).toEqual({
      kind: "rejected",
      status: 413,
      detail: undefined,
    })
  })
})

describe("ApiReader.json on a body that is not JSON", () => {
  it.each([
    ["z.unknown()", z.unknown()],
    ["z.any()", z.any()],
    ["z.void()", z.void()],
    ["an optional object", z.object({ a: z.number() }).optional()],
  ])("a 2xx page or an empty 2xx is invalid even for %s", (_name, schema) => {
    const reader = ApiReader.json(schema)
    for (const response of [
      Responses.text(200, "text/html", `<html>${PLANTED}</html>`),
      Responses.text(200, "application/json", ""),
      Responses.text(204, "", ""),
    ]) {
      expect(reader.read(response).unwrapError()).toEqual({
        kind: "invalid",
        status: response.status,
        reason: "body",
      })
    }
  })

  it("a JSON null, false or 0 is still a value", () => {
    expect(ApiReader.json(z.null()).read(Responses.json(200, null)).unwrap()).toBeNull()
    expect(ApiReader.json(z.boolean()).read(Responses.json(200, false)).unwrap()).toBe(false)
    expect(ApiReader.json(z.number()).read(Responses.json(200, 0)).unwrap()).toBe(0)
  })
})

describe("ENVELOPE_ERROR and the allow-list", () => {
  it("ENVELOPE_ERROR does not read a bare { error } body", () => {
    const reader = ApiReader.binary({
      contentTypes: ["application/pdf"],
      error: ApiReader.ENVELOPE_ERROR,
    })
    const result = reader.read(Responses.json(403, { error: PLANTED }))
    expect(result.unwrapError()).toEqual({ kind: "rejected", status: 403, detail: undefined })
  })

  it("an entry is matched whatever its case and spacing", () => {
    const pdf = ApiReader.binary({ contentTypes: [" Application/PDF "] })
    expect(pdf.read(Responses.bytes(200, "application/pdf", PDF)).isOk()).toBe(true)
  })

  it("*/* is not a whole type and matches nothing", () => {
    const any = ApiReader.binary({ contentTypes: ["*/*"] })
    expect(any.read(Responses.bytes(200, "application/pdf", PDF)).isError()).toBe(true)
  })
})
