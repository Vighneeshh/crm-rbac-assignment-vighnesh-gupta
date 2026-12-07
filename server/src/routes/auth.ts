import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db';
import { asyncHandler, HttpError } from '../errors';
import { authenticate, signToken, type AuthUser } from '../auth';
import { resolveAccess } from '../permissions';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

// Used when the email is unknown, so the response time does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// Small in-memory brute-force guard: 10 failed attempts per email per 15 minutes.
const failures = new Map<string, { count: number; resetAt: number }>();
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);

    const entry = failures.get(email);
    if (entry && entry.resetAt > Date.now() && entry.count >= MAX_FAILURES) {
      throw new HttpError(429, 'Too many failed attempts. Try again in a few minutes.');
    }

    const user = await prisma.user.findUnique({ where: { email }, include: { template: true, org: true } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      const current = entry && entry.resetAt > Date.now() ? entry : { count: 0, resetAt: Date.now() + WINDOW_MS };
      current.count += 1;
      failures.set(email, current);
      throw new HttpError(401, 'Invalid email or password');
    }
    failures.delete(email);

    res.json({ token: signToken(user.id), user: serializeMe(user, user.org) });
  }),
);

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: req.user!.orgId } });
    res.json({ user: serializeMe(req.user!, org) });
  }),
);

/** What the frontend needs to render the UI. The backend never trusts this back. */
export function serializeMe(user: AuthUser, org: { id: string; name: string }) {
  const access = resolveAccess(user);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isOwner: user.isOwner,
    org: { id: org.id, name: org.name },
    template: user.template ? { id: user.template.id, name: user.template.name } : null,
    permissions: [...access.permissions],
    leadVisibility: access.leadVisibility,
    hiddenFields: [...access.hiddenFields],
  };
}
