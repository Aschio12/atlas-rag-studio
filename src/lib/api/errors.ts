/**
 * Errors from the engine (RFC 9457 problem documents) and from the network, in one class, so the
 * UI has a single thing to catch and to describe in words.
 */

export type Problem = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  request_id?: string | null;
  errors?: { loc: string[]; msg: string; type: string }[];
  provider?: string;
};

export class ApiError extends Error {
  /** HTTP status, or 0 when the request never got an answer. */
  readonly status: number;
  readonly title: string;
  readonly requestId: string | null;
  readonly provider: string | null;
  /** Validation problems by field name: `{ email: "must be a valid email address" }`. */
  readonly fieldErrors: Record<string, string>;

  constructor(
    status: number,
    detail: string,
    opts: {
      title?: string;
      requestId?: string | null;
      provider?: string | null;
      fieldErrors?: Record<string, string>;
    } = {},
  ) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.title = opts.title ?? "";
    this.requestId = opts.requestId ?? null;
    this.provider = opts.provider ?? null;
    this.fieldErrors = opts.fieldErrors ?? {};
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }
  get isUnauthorized(): boolean {
    return this.status === 401;
  }
}

function isProblem(body: unknown): body is Problem {
  return typeof body === "object" && body !== null;
}

/** Build an ApiError from a failed response's status and decoded body (a problem document, text or nothing). */
export function fromResponse(status: number, body: unknown, headerRequestId?: string | null): ApiError {
  const problem: Problem = isProblem(body) ? body : {};
  const fieldErrors: Record<string, string> = {};
  for (const e of problem.errors ?? []) {
    const field = e.loc?.at(-1);
    if (field && !(field in fieldErrors)) fieldErrors[field] = e.msg;
  }
  const detail =
    problem.detail ?? (typeof body === "string" && body.trim() ? body.trim().slice(0, 300) : "");
  return new ApiError(status, detail || `The server answered ${status}`, {
    title: problem.title,
    requestId: problem.request_id ?? headerRequestId ?? null,
    provider: problem.provider ?? null,
    fieldErrors,
  });
}

export function networkError(url: string): ApiError {
  return new ApiError(0, `Could not reach the engine at ${url}`, { title: "Network error" });
}

export type Described = { message: string; detail?: string };

/** What to tell a person, and what to offer for a bug report. Never exposes a stack trace. */
export function describe(error: unknown): Described {
  if (!(error instanceof ApiError)) {
    return { message: "Something unexpected went wrong. Reload the page and try again." };
  }
  const detail = error.requestId ? `request ${error.requestId}` : undefined;
  if (error.isNetwork) {
    return {
      message: "Can't reach the engine. Check that it is running and that this address is right.",
      detail: error.message,
    };
  }
  switch (error.status) {
    case 401:
      return { message: "Your session has ended. Sign in again to continue.", detail };
    case 403:
      return { message: "You don't have permission to do that in this workspace.", detail };
    case 404:
      return { message: error.message || "That doesn't exist, or you can't see it.", detail };
    case 409:
    case 400:
      return { message: error.message, detail };
    case 413:
      return { message: "That file is too large for this workspace.", detail };
    case 415:
      return { message: error.message || "That kind of file isn't supported.", detail };
    case 422: {
      const first = Object.entries(error.fieldErrors)[0];
      return { message: first ? `${first[0]}: ${first[1]}` : error.message, detail };
    }
    case 429:
      return { message: "Too many requests. Wait a moment and try again.", detail };
    case 502:
      return {
        message: error.provider
          ? `A service the engine depends on (${error.provider}) failed. Try again in a moment.`
          : "A service the engine depends on failed. Try again in a moment.",
        detail,
      };
    default:
      return error.status >= 500
        ? { message: "The engine had a problem. Try again, and share the request id if it persists.", detail }
        : { message: error.message, detail };
  }
}
