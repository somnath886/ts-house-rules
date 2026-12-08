export type ApiInvalidReason = "body" | "content-type" | "too-large"

export type ApiFailure<D = never> =
  | { readonly kind: "rejected"; readonly status: number; readonly detail: D | undefined }
  | {
      readonly kind: "invalid"
      readonly status: number
      readonly reason: ApiInvalidReason
    }
  | { readonly kind: "timeout" }
  | { readonly kind: "network" }
  | { readonly kind: "aborted" }
  | { readonly kind: "unexpected" }

export type ApiFailureKind = ApiFailure["kind"]

export type ApiFailureArms<D, A> = {
  readonly [K in ApiFailureKind]: (failure: Extract<ApiFailure<D>, { readonly kind: K }>) => A
}

export type ApiFailureMatcher<D, A> =
  | ApiFailureArms<D, A>
  | (Partial<ApiFailureArms<D, A>> & { readonly otherwise: (failure: ApiFailure<D>) => A })

export class ApiFailures {
  static readonly DEFAULT_MESSAGE = "Something went wrong. Please try again."

  static match<D, A>(failure: ApiFailure<D>, matcher: ApiFailureMatcher<D, A>): A {
    const arm = matcher[failure.kind] as ((failure: ApiFailure<D>) => A) | undefined
    if (arm) return arm(failure)
    return (matcher as { otherwise: (failure: ApiFailure<D>) => A }).otherwise(failure)
  }

  static message(
    failure: ApiFailure<string>,
    fallback: string = ApiFailures.DEFAULT_MESSAGE,
  ): string {
    return failure.kind === "rejected" && failure.detail !== undefined ? failure.detail : fallback
  }

  static isStatus(failure: ApiFailure<unknown>, ...statuses: readonly number[]): boolean {
    return failure.kind === "rejected" && statuses.includes(failure.status)
  }
}
