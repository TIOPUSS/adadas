import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';

interface ValidateOptions {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
}

function extractZodErrors(e: unknown): { field: string; message: string }[] {
  if (e instanceof ZodError) {
    return e.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  }
  return [];
}

export function validate(schemas: ValidateOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const errors: { field: string; message: string }[] = [];

    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
    } catch (e) {
      errors.push(...extractZodErrors(e));
    }

    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params) as any;
      }
    } catch (e) {
      errors.push(...extractZodErrors(e));
    }

    try {
      if (schemas.query) {
        req.query = schemas.query.parse(req.query) as any;
      }
    } catch (e) {
      errors.push(...extractZodErrors(e));
    }

    if (errors.length > 0) {
      return res.status(400).json({
        error: 'Dados inválidos',
        details: errors,
      });
    }

    next();
  };
}
