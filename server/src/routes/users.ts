import { Router } from 'express';
import bcrypt from 'bcryptjs';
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

const createUserSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100),
    email: z.string().trim().toLowerCase().email('Invalid email').max(200),
    password: z.string().min(8, 'Password must be at least 8 characters').max(200),
    templateId: z.string().uuid().nullable().default(null),
  })
  .strict();

/**
 * Owner adds a team member to THEIR organisation. orgId comes from the session
 * and `isOwner` is not accepted (strict schema), so this cannot create an owner
 * or a user in another organisation.
 */
usersRouter.post(
  '/',
  requireOwner,
  asyncHandler(async (req, res) => {
    const data = createUserSchema.parse(req.body);
    if (data.templateId) {
      const template = await prisma.permissionTemplate.findFirst({ where: { id: data.templateId, orgId: req.user!.orgId } });
      if (!template) throw notFound('Template');
    }
    if (await prisma.user.findUnique({ where: { email: data.email } })) {
      throw new HttpError(409, 'A user with this email already exists');
    }

    const user = await prisma.user.create({
      data: {
        orgId: req.user!.orgId,
        name: data.name,
        email: data.email,
        passwordHash: await bcrypt.hash(data.password, 10),
        templateId: data.templateId,
      },
      include: { template: { select: { id: true, name: true } } },
    });
    await audit(req.user!.orgId, req.user!.id, 'user.created', {
      userId: user.id,
      userName: user.name,
      templateName: user.template?.name ?? null,
    });
    res.status(201).json({ user: { id: user.id, name: user.name, email: user.email, isOwner: user.isOwner, template: user.template } });
  }),
);

/** Remove a member. Their leads go back to the unassigned pool so no data is lost. */
usersRouter.delete(
  '/:id',
  requireOwner,
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findFirst({ where: { id: req.params.id, orgId: req.user!.orgId } });
    if (!target) throw notFound('User');
    if (target.isOwner) throw new HttpError(400, 'The organisation owner cannot be removed');

    const [unassigned] = await prisma.$transaction([
      prisma.lead.updateMany({ where: { orgId: target.orgId, assignedToId: target.id }, data: { assignedToId: null } }),
      prisma.lead.updateMany({ where: { orgId: target.orgId, createdById: target.id }, data: { createdById: null } }),
      prisma.user.delete({ where: { id: target.id } }),
    ]);
    await audit(req.user!.orgId, req.user!.id, 'user.removed', {
      userId: target.id,
      userName: target.name,
      leadsUnassigned: unassigned.count,
    });
    res.status(204).end();
  }),
);
