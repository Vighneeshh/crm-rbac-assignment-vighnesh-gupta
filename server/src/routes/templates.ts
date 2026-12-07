import { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { asyncHandler, HttpError, notFound } from '../errors';
import { requireOwner } from '../auth';
import { ALL_HIDEABLE_FIELDS, validateTemplatePermissions } from '../permissions';
import { audit } from '../audit';

/**
 * Permission templates: owner-only.
 * Only the owner can create/edit/assign templates, which is what makes
 * self-escalation impossible: a member can never edit the template they are on,
 * nor move themselves onto a more powerful one. `isOwner` itself is not
 * writable through any API.
 */
export const templatesRouter = Router();
templatesRouter.use(requireOwner);

const templateSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(60),
    description: z.string().trim().max(300).default(''),
    permissions: z.array(z.string()).max(50).transform((p) => [...new Set(p)]),
    leadVisibility: z.enum(['ASSIGNED', 'ASSIGNED_AND_UNASSIGNED', 'ALL']),
    hiddenFields: z
      .array(z.enum(ALL_HIDEABLE_FIELDS as [string, ...string[]]))
      .default([])
      .transform((f) => [...new Set(f)]),
  })
  .strict()
  .superRefine((t, ctx) => {
    const error = validateTemplatePermissions(t.permissions);
    if (error) ctx.addIssue({ code: 'custom', path: ['permissions'], message: error });
  });

async function findTemplateInOrg(req: Request) {
  const template = await prisma.permissionTemplate.findFirst({
    where: { id: req.params.id, orgId: req.user!.orgId },
  });
  if (!template) throw notFound('Template');
  return template;
}

const withUsers = {
  users: { select: { id: true, name: true, email: true }, orderBy: { name: 'asc' as const } },
};

templatesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const templates = await prisma.permissionTemplate.findMany({
      where: { orgId: req.user!.orgId },
      include: withUsers,
      orderBy: { createdAt: 'asc' },
    });
    res.json({ templates });
  }),
);

templatesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = templateSchema.parse(req.body);
    const template = await prisma.permissionTemplate.create({
      data: { ...data, orgId: req.user!.orgId },
      include: withUsers,
    });
    await audit(req.user!.orgId, req.user!.id, 'template.created', { templateId: template.id, ...data });
    res.status(201).json({ template });
  }),
);

templatesRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const before = await findTemplateInOrg(req);
    const data = templateSchema.parse(req.body);
    const template = await prisma.permissionTemplate.update({
      where: { id: before.id },
      data,
      include: withUsers,
    });
    await audit(req.user!.orgId, req.user!.id, 'template.updated', {
      templateId: template.id,
      name: template.name,
      before: {
        permissions: before.permissions,
        leadVisibility: before.leadVisibility,
        hiddenFields: before.hiddenFields,
      },
      after: { permissions: data.permissions, leadVisibility: data.leadVisibility, hiddenFields: data.hiddenFields },
    });
    res.json({ template });
  }),
);

templatesRouter.post(
  '/:id/duplicate',
  asyncHandler(async (req, res) => {
    const source = await findTemplateInOrg(req);
    let name = `${source.name} (copy)`;
    for (let i = 2; await prisma.permissionTemplate.findFirst({ where: { orgId: source.orgId, name } }); i++) {
      name = `${source.name} (copy ${i})`;
    }
    const template = await prisma.permissionTemplate.create({
      data: {
        orgId: source.orgId,
        name,
        description: source.description,
        permissions: source.permissions,
        leadVisibility: source.leadVisibility,
        hiddenFields: source.hiddenFields,
      },
      include: withUsers,
    });
    await audit(req.user!.orgId, req.user!.id, 'template.created', { templateId: template.id, copiedFrom: source.id });
    res.status(201).json({ template });
  }),
);

templatesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const template = await findTemplateInOrg(req);
    const inUse = await prisma.user.count({ where: { templateId: template.id } });
    if (inUse > 0) {
      throw new HttpError(409, `This template is assigned to ${inUse} user(s). Reassign them first.`);
    }
    await prisma.permissionTemplate.delete({ where: { id: template.id } });
    await audit(req.user!.orgId, req.user!.id, 'template.deleted', { templateId: template.id, name: template.name });
    res.status(204).end();
  }),
);
