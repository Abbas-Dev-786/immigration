/**
 * Typed application error model shared by API routes, data access and the
 * pipeline. Error codes, HTTP statuses and user-facing messages are defined
 * once in `ERROR_CATALOG` (see `plans/02-architecture-and-contracts.md` §11).
 */

export const ERROR_CODES = [
  "UNSUPPORTED_FILE_TYPE",
  "FILE_TOO_LARGE",
  "TOO_MANY_DOCUMENTS",
  "TOO_MANY_PAGES",
  "DUPLICATE_DOCUMENT",
  "CORRUPT_PDF",
  "ENCRYPTED_PDF",
  "EMPTY_TEXT",
  "NO_DOCUMENTS",
  "RUN_IN_PROGRESS",
  "MODEL_TIMEOUT",
  "MODEL_RATE_LIMITED",
  "MODEL_SERVER_ERROR",
  "MODEL_INVALID_JSON",
  "MODEL_SCHEMA_INVALID",
  "MODEL_TRUNCATED",
  "MODEL_DOCUMENT_ID_MISMATCH",
  "EXPLANATION_REJECTED",
  "STORAGE_ERROR",
  "DB_ERROR",
  "NO_OP_TRANSITION",
  "RATE_LIMITED",
  "PLAN_LIMIT_REACHED",
  "UNAUTHENTICATED",
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "UNKNOWN",
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

export interface ErrorCatalogEntry {
  readonly status: number
  readonly message: string
  readonly retryable: boolean
}

export const ERROR_CATALOG: Record<ErrorCode, ErrorCatalogEntry> = {
  UNSUPPORTED_FILE_TYPE: {
    status: 415,
    message:
      "This file type is not supported. Upload a PDF, TXT, PNG, or JPG file.",
    retryable: false,
  },
  FILE_TOO_LARGE: {
    status: 413,
    message: "The file exceeds the maximum allowed size.",
    retryable: false,
  },
  TOO_MANY_DOCUMENTS: {
    status: 400,
    message: "This case has reached the maximum number of documents.",
    retryable: false,
  },
  TOO_MANY_PAGES: {
    status: 400,
    message: "The document exceeds the maximum number of pages.",
    retryable: false,
  },
  DUPLICATE_DOCUMENT: {
    status: 409,
    message: "This document has already been uploaded to the case.",
    retryable: false,
  },
  CORRUPT_PDF: {
    status: 422,
    message: "The PDF could not be read. Replace the file and try again.",
    retryable: false,
  },
  ENCRYPTED_PDF: {
    status: 422,
    message:
      "Password-protected PDFs cannot be prepared. Upload an unlocked copy.",
    retryable: false,
  },
  EMPTY_TEXT: {
    status: 422,
    message: "No readable text was found in the document.",
    retryable: false,
  },
  NO_DOCUMENTS: {
    status: 400,
    message: "Add at least one document before running analysis.",
    retryable: false,
  },
  RUN_IN_PROGRESS: {
    status: 409,
    message: "An analysis run is already in progress for this case.",
    retryable: false,
  },
  MODEL_TIMEOUT: {
    status: 504,
    message: "The model timed out after retries. Retry this document.",
    retryable: true,
  },
  MODEL_RATE_LIMITED: {
    status: 429,
    message: "The model provider rate-limited the request. Retry shortly.",
    retryable: true,
  },
  MODEL_SERVER_ERROR: {
    status: 502,
    message: "The model provider returned a server error. Retry this document.",
    retryable: true,
  },
  MODEL_INVALID_JSON: {
    status: 502,
    message: "The model returned malformed JSON. Retry this document.",
    retryable: true,
  },
  MODEL_SCHEMA_INVALID: {
    status: 502,
    message: "The model response did not match the required schema.",
    retryable: false,
  },
  MODEL_TRUNCATED: {
    status: 502,
    message:
      "The model response was truncated before it was complete. Retry this document.",
    retryable: true,
  },
  MODEL_DOCUMENT_ID_MISMATCH: {
    status: 502,
    message: "The model returned a response for a different document.",
    retryable: false,
  },
  EXPLANATION_REJECTED: {
    status: 422,
    message:
      "The generated summary cited unsupported evidence and was rejected.",
    retryable: false,
  },
  STORAGE_ERROR: {
    status: 500,
    message: "File storage is temporarily unavailable. Try again.",
    retryable: true,
  },
  DB_ERROR: {
    status: 500,
    message: "The database request failed. Try again.",
    retryable: true,
  },
  NO_OP_TRANSITION: {
    status: 409,
    message: "The candidate is already in that review state.",
    retryable: false,
  },
  RATE_LIMITED: {
    status: 429,
    message: "Too many requests. Wait a moment and try again.",
    retryable: true,
  },
  PLAN_LIMIT_REACHED: {
    status: 403,
    message: "The active case limit for this workspace has been reached.",
    retryable: false,
  },
  UNAUTHENTICATED: {
    status: 401,
    message: "You must be signed in to do that.",
    retryable: false,
  },
  NOT_FOUND: {
    status: 404,
    message: "The requested resource was not found.",
    retryable: false,
  },
  VALIDATION_ERROR: {
    status: 400,
    message: "The request was invalid.",
    retryable: false,
  },
  UNKNOWN: {
    status: 500,
    message: "Something went wrong. Try again.",
    retryable: false,
  },
}

/** JSON-serializable details attached to an error response. */
export type ErrorDetails = Record<string, unknown>

export interface AppErrorOptions {
  /** Overrides the catalog message with a more specific, still safe message. */
  readonly message?: string
  readonly details?: ErrorDetails
  readonly cause?: unknown
}

export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly retryable: boolean
  readonly details?: ErrorDetails

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    const entry = ERROR_CATALOG[code]
    super(options.message ?? entry.message, { cause: options.cause })
    this.name = "AppError"
    this.code = code
    this.status = entry.status
    this.retryable = entry.retryable
    this.details = options.details
  }
}

export interface ErrorBody {
  readonly error: {
    readonly code: ErrorCode
    readonly message: string
    readonly details?: ErrorDetails
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError
}

export function toAppError(value: unknown): AppError {
  return isAppError(value) ? value : new AppError("UNKNOWN", { cause: value })
}

export function toErrorBody(error: unknown): ErrorBody {
  const appError = toAppError(error)
  return {
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details ? { details: appError.details } : {}),
    },
  }
}
