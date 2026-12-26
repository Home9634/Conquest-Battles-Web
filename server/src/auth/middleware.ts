import { NextFunction, Request, Response } from 'express';
import { Socket } from 'socket.io';
import { AuthTokenPayload, verifyAuthToken } from './token.js';

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing authorization token.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    req.user = verifyAuthToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

export function socketAuthMiddleware(socket: Socket, next: (err?: Error) => void): void {
  const token = socket.handshake.auth?.token;
  if (typeof token !== 'string' || !token) {
    return next(new Error('Unauthorized: missing token'));
  }

  try {
    socket.data.user = verifyAuthToken(token);
    next();
  } catch {
    next(new Error('Unauthorized: invalid token'));
  }
}