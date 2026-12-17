import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function errorBody(code: string, message: string, requestId: string) {
  return { error: { code, message, requestId } };
}

export function notFound(req: Request, res: Response): void {
  res.status(404).json(errorBody("NOT_FOUND", `Route ${req.method} ${req.path} not found`, req.id));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    const message = err.issues.map((i) => `${i.path.join(".") || "query"}: ${i.message}`).join("; ");
    res.status(400).json(errorBody("VALIDATION_ERROR", message, req.id));
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json(errorBody(err.code, err.message, req.id));
    return;
  }
  req.log?.error({ err }, "unhandled error");
  res.status(500).json(errorBody("INTERNAL_ERROR", "Internal server error", req.id));
}
