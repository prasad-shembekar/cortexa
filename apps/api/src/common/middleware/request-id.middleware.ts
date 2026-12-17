import { Injectable, NestMiddleware } from '@nestjs/common';
import { v4 as uuid } from 'uuid';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const existing = res.getHeader('X-Request-Id');
    const id = typeof existing === 'string' ? existing : uuid();
    req['requestId'] = id;
    res.setHeader('X-Request-Id', id);
    res.setHeader('Cache-Control', 'private, no-store');

    next();
  }
}
