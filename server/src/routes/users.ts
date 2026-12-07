import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { asyncHandler, HttpError, notFound } from '../errors';
import { requireOwner } from '../auth';
import { audit } from '../audit';

export const usersRouter = Router();

/**
 * Team list. Every member needs names to show "assigned to" and the assign
 * dropdown; only the owner sees emails and templates.
 */
usersRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const users = await prisma.user.findMany({
      where: { orgId: req.user!.orgId },
      include: { template: { select: { id: true, name: true } } },
      orderBy: [{ isOwner: 'desc' }, { name: 'asc' }],
    });
    const isOwner = req.access!.isOwner;
    res.json({
      users: users.map((u) =>
        isOwner
          ? { id: u.id, name: u.name, email: u.email, isOwner: u.isOwner, template: u.template }
          : { id: u.id, name: u.name, isOwner: u.isOwner },
      ),
    });
  }),
);

const assignTemplateSchema = z.object({ templateId: z.string().uuid().nullable() }).strict();

usersRouter.patch(
  '/:id/template',
  requireOwner,
  asyncHandler(async (req, res) => {
    const { templateId } = assignTemplateSchema.parse(req.body);
    const target = await prisma.user.findFirst({ where: { id: req.params.id, orgId: req.user!.orgId } });
    if (!target) throw notFound('User');
    if (target.isOwner) throw new HttpError(400, 'The owner always has full access and cannot be given a template');

    if (templateId) {
      const template = await prisma.permissionTemplate.findFirst({ where: { id: templateId, orgId: req.user!.orgId } });
      if (!template) throw notFound('Template');
    }

    const user = await prisma.user.update({
      where: { id: target.id },
      data: { templateId },
      include: { template: { select: { id: true, name: true } } },
    });
    await audit(req.user!.orgId, req.user!.id, 'user.template_assigned', {
      userId: user.id,
      userName: user.name,
      from: target.templateId,
      to: templateId,
      templateName: user.template?.name ?? null,
    });
    res.json({ user: { id: user.id, name: user.name, email: user.email, isOwner: user.isOwner, template: user.template } });
  }),
);
