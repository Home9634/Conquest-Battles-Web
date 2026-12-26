import crypto from 'crypto';
import { Router } from 'express';
import { PublicUser } from '@conquest/shared';
import { IUserRepository, UserRecord } from '../repositories/interfaces.js';
import { hashPassword, verifyPassword } from './password.js';
import { signAuthToken } from './token.js';
import { AuthenticatedRequest, requireAuth } from './middleware.js';

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    username: user.username,
    swords: user.swords,
    sparks: user.sparks,
    wins: user.wins,
    losses: user.losses,
    createdAt: user.createdAt,
  };
}

export function createLocalAuthRouter(userRepo: IUserRepository): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (username.length < 3 || username.length > 20 || !/^[a-zA-Z0-9_]+$/.test(username)) {
        res.status(400).json({ error: 'Username must be 3-20 alphanumeric/underscore characters.' });
        return;
      }

      if (password.length < 6) {
        res.status(400).json({ error: 'Password must be at least 6 characters.' });
        return;
      }

      const existing = await userRepo.findByUsername(username);
      if (existing) {
        res.status(409).json({ error: 'Username is already taken.' });
        return;
      }

      const passwordHash = await hashPassword(password);
      const user = await userRepo.createLocalUser({
        id: crypto.randomUUID(),
        username,
        passwordHash,
      });

      const token = signAuthToken({ userId: user.id, username: user.username });
      res.status(201).json({ token, user: toPublicUser(user) });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  router.post('/login', async (req, res) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      const user = await userRepo.findByUsername(username);
      if (!user || !user.passwordHash) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      const token = signAuthToken({ userId: user.id, username: user.username });
      res.json({ token, user: toPublicUser(user) });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const user = await userRepo.findById(req.user.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    res.json({ user: toPublicUser(user) });
  });

  return router;
}