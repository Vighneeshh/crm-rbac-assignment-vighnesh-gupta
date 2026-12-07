import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { PermissionTemplate, User } from '@prisma/client';
import { config } from './config';
import { prisma } from './db';
import { HttpError, forbidden } from './errors';
import { resolveAccess, type Access, type Permission } from './permissions';
import { audit } from './audit';

export type AuthUser = User & { template: PermissionTemplate | null };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      access?: Access;
    }
  }
}

/**
 * The token carries ONLY the user id. Permissions are deliberately not put in
 * the JWT: they are re-read from the database on every request, so editing a
 * template (or re-assigning one) applies on the user's next request instead of
 * when their token expires.
 */
export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new HttpError(401, 'Authentication required');

    let userId: string;
    try {
      const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      if (typeof payload === 'string' || typeof payload.sub !== 'string') throw new Error('bad payload');
      userId = payload.sub;
    } catch {
      throw new HttpError(401, 'Invalid or expired session, please log in again');
    }

    const user = await prisma.user.findUnique({ where: { id: userId }, include: { template: true } });
    if (!user) throw new HttpError(401, 'User no longer exists');

    req.user = user;
    req.access = resolveAccess(user);
    next();
  } catch (err) {
    next(err);
  }
}

/** Route guard: user must hold every listed permission. Denials are audited. */
export function requirePermission(...perms: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const missing = perms.filter((p) => !req.access!.permissions.has(p));
    if (missing.length === 0) return next();
    // Await the log write so the 403 is only sent once the attempt is recorded.
    void audit(req.user!.orgId, req.user!.id, 'access.denied', {
      method: req.method,
      path: req.originalUrl,
      missing,
    }).then(() => next(forbidden(`Missing permission: ${missing.join(', ')}`)));
  };
}

/** Route guard: only the organisation owner can manage templates and team access. */
export function requireOwner(req: Request, _res: Response, next: NextFunction) {
  if (req.access!.isOwner) return next();
  void audit(req.user!.orgId, req.user!.id, 'access.denied', {
    method: req.method,
    path: req.originalUrl,
    missing: ['owner'],
  }).then(() => next(forbidden('Only the organisation owner can do this')));
}
