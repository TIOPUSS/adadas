import { Request, Response, NextFunction } from 'express';
import logger from '../lib/logger';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;

  constructor(message: string, statusCode: number = 500, isOperational: boolean = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export class ValidationError extends AppError {
  public fields?: string[];
  constructor(message: string, fields?: string[]) {
    super(message, 400);
    this.fields = fields;
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'Recurso não encontrado') {
    super(message, 404);
    Object.setPrototypeOf(this, NotFoundError.prototype);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = 'Não autorizado') {
    super(message, 401);
    Object.setPrototypeOf(this, UnauthorizedError.prototype);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Acesso negado') {
    super(message, 403);
    Object.setPrototypeOf(this, ForbiddenError.prototype);
  }
}

export function sanitizeErrorMessage(error: any): string {
  if (error instanceof AppError) {
    return error.message;
  }

  if (error?.code === 'P2002') {
    return 'Registro duplicado. Este valor já existe no sistema.';
  }
  if (error?.code === 'P2025') {
    return 'Registro não encontrado.';
  }
  if (error?.code === 'P2003') {
    return 'Não é possível remover este registro pois ele está sendo usado.';
  }

  if (IS_PRODUCTION) {
    return 'Erro interno do servidor. Tente novamente mais tarde.';
  }

  return error?.message || 'Erro desconhecido';
}

export function errorHandler(err: Error, req: Request & { requestId?: string; user?: { id: string; tenantId: string } }, res: Response, _next: NextFunction) {
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const message = sanitizeErrorMessage(err);

  const logContext: Record<string, unknown> = {
    method: req.method,
    url: req.url,
    statusCode,
    requestId: req.requestId,
    userAgent: req.headers['user-agent'],
  };

  if (statusCode >= 500) {
    logContext.err = err;
    logContext.stack = err.stack;
    logContext.userId = (req as any).user?.id;
    logContext.tenantId = (req as any).user?.tenantId;
    logger.error(logContext, 'Internal server error');
  } else {
    logger.warn(logContext, `Client error: ${message}`);
  }

  const response: any = { error: message };

  if (err instanceof ValidationError && err.fields) {
    response.fields = err.fields;
  }

  if (!IS_PRODUCTION && req.requestId) {
    response.requestId = req.requestId;
  }

  res.status(statusCode).json(response);
}
