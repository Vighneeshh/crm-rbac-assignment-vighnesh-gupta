import express from 'express';
import cors from 'cors';
import { config } from './config';
import { prisma } from './db';
import { asyncHandler, errorHandler, HttpError } from './errors';
import { authenticate, requireOwner } from './auth';
import { authRouter } from './routes/auth';
import { leadsRouter } from './routes/leads';
import { templatesRouter } from './routes/templates';
import { usersRouter } from './routes/users';
import { HIDEABLE_FIELDS, PERMISSIONS, VISIBILITY_LABELS } from './permissions';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRouter);

  // Everything below requires a valid session.
  app.use('/api', authenticate);

  /** Catalog the UI uses to render the template editor (labels only, no secrets). */
  app.get('/api/meta/permissions', (_req, res) => {
    res.json({ permissions: PERMISSIONS, hideableFields: HIDEABLE_FIELDS, visibility: VISIBILITY_LABELS });
  });

  app.use('/api/leads', leadsRouter);
  app.use('/api/templates', templatesRouter);
  app.use('/api/users', usersRouter);

  app.get(
    '/api/audit',
    requireOwner,
    asyncHandler(async (req, res) => {
      const logs = await prisma.auditLog.findMany({
        where: { orgId: req.user!.orgId },
        include: { actor: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      res.json({ logs });
    }),
  );

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
  app.use(errorHandler);
  return app;
}
