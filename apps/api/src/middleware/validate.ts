import type { Request } from 'express';
import type { z } from 'zod';

export const parseBody = <S extends z.ZodType>(schema: S, req: Request): z.infer<S> =>
  schema.parse(req.body ?? {});
export const parseParams = <S extends z.ZodType>(schema: S, req: Request): z.infer<S> =>
  schema.parse(req.params);
export const parseQuery = <S extends z.ZodType>(schema: S, req: Request): z.infer<S> =>
  schema.parse(req.query);
