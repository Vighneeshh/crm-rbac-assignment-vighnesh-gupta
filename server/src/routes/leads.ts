import { Router, type Request } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { asyncHandler, forbidden, HttpError, notFound } from '../errors';
import { requirePermission } from '../auth';
import { leadScope, maskLead, type HideableField } from '../permissions';
import { audit } from '../audit';
import { toCsv } from '../csv';

export const leadsRouter = Router();

const STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'WON', 'LOST'] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v === '' ? null : v));

const leadFields = {
  name: z.string().trim().min(1, 'Name is required').max(200),
  email: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => (v === '' ? null : v))
    .refine((v) => v == null || z.string().email().safeParse(v).success, 'Invalid email'),
  phone: optionalText(50),
  company: optionalText(200),
  source: optionalText(100),
  status: z.enum(STATUSES).optional(),
  notes: optionalText(5000),
  assignedToId: z.string().uuid().nullable().optional(),
};

const createSchema = z.object(leadFields).strict();
const updateSchema = z.object(leadFields).partial().strict();
const assignSchema = z.object({ assignedToId: z.string().uuid().nullable() }).strict();

const listQuery = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.enum(STATUSES).optional(),
  assignedTo: z.string().optional(), // a user id, "me" or "unassigned"
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const leadInclude = {
  assignedTo: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
} satisfies Prisma.LeadInclude;

/** Scope + optional search/filter. The scope is always ANDed, filters can only narrow it. */
function buildWhere(req: Request, query: z.infer<typeof listQuery>): Prisma.LeadWhereInput {
  const access = req.access!;
  const and: Prisma.LeadWhereInput[] = [leadScope(access, req.user!.id, req.user!.orgId)];

  if (query.q) {
    const contains = { contains: query.q, mode: 'insensitive' as const };
    // Hidden fields are excluded from search, otherwise a user could discover a
    // hidden phone number by searching for digits and seeing which lead matches.
    const or: Prisma.LeadWhereInput[] = [{ name: contains }, { company: contains }];
    if (!access.hiddenFields.has('email')) or.push({ email: contains });
    if (!access.hiddenFields.has('phone')) or.push({ phone: contains });
    and.push({ OR: or });
  }
  if (query.status) and.push({ status: query.status });
  if (query.assignedTo === 'me') and.push({ assignedToId: req.user!.id });
  else if (query.assignedTo === 'unassigned') and.push({ assignedToId: null });
  else if (query.assignedTo) and.push({ assignedToId: query.assignedTo });

  return { AND: and };
}

/** Load a lead the current user is allowed to access, or 404 (never reveal out-of-scope leads). */
async function findLeadInScope(req: Request) {
  const lead = await prisma.lead.findFirst({
    where: { AND: [{ id: req.params.id }, leadScope(req.access!, req.user!.id, req.user!.orgId)] },
  });
  if (!lead) throw notFound('Lead');
  return lead;
}

/** The assignee must be a member of the current user's organisation. */
async function assertAssignable(req: Request, assignedToId: string | null) {
  if (assignedToId === null) return;
  const member = await prisma.user.findFirst({ where: { id: assignedToId, orgId: req.user!.orgId } });
  if (!member) throw new HttpError(400, 'Assignee is not a member of your organisation');
}

/** Writing to a field you are not allowed to see is not allowed either. */
function assertNoHiddenFieldWrites(req: Request, body: Record<string, unknown>) {
  const blocked = (Object.keys(body) as HideableField[]).filter((k) => req.access!.hiddenFields.has(k));
  if (blocked.length) throw forbidden(`You cannot set hidden field(s): ${blocked.join(', ')}`);
}

// ---------- Routes ----------

leadsRouter.get(
  '/',
  requirePermission('leads.view'),
  asyncHandler(async (req, res) => {
    const query = listQuery.parse(req.query);
    const where = buildWhere(req, query);
    const [total, leads] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        include: leadInclude,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    res.json({ total, page: query.page, pageSize: query.pageSize, leads: leads.map((l) => maskLead(l, req.access!)) });
  }),
);

// Must be declared before "/:id".
leadsRouter.get(
  '/export',
  requirePermission('leads.view', 'leads.export'),
  asyncHandler(async (req, res) => {
    const query = listQuery.parse(req.query);
    const leads = await prisma.lead.findMany({
      where: buildWhere(req, query),
      include: leadInclude,
      orderBy: { createdAt: 'desc' },
      take: 10_000,
    });
    const access = req.access!;
    const columns = ['name', 'company', 'email', 'phone', 'status', 'source', 'assignedTo', 'createdAt'].filter(
      (c) => !access.hiddenFields.has(c as HideableField), // hidden columns are dropped entirely
    );
    const rows = leads.map((l) => {
      const row: Record<string, string> = {
        name: l.name,
        company: l.company ?? '',
        email: l.email ?? '',
        phone: l.phone ?? '',
        status: l.status,
        source: l.source ?? '',
        assignedTo: l.assignedTo?.name ?? '',
        createdAt: l.createdAt.toISOString(),
      };
      return columns.map((c) => row[c]);
    });

    await audit(req.user!.orgId, req.user!.id, 'lead.exported', { count: leads.length, filters: query });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(toCsv(columns, rows));
  }),
);

leadsRouter.get(
  '/:id',
  requirePermission('leads.view'),
  asyncHandler(async (req, res) => {
    await findLeadInScope(req);
    const lead = await prisma.lead.findUniqueOrThrow({ where: { id: req.params.id }, include: leadInclude });
    res.json({ lead: maskLead(lead, req.access!) });
  }),
);

leadsRouter.post(
  '/',
  requirePermission('leads.view', 'leads.create'),
  asyncHandler(async (req, res) => {
    const body = createSchema.parse(req.body);
    assertNoHiddenFieldWrites(req, req.body ?? {});

    const canAssign = req.access!.permissions.has('leads.assign');
    let assignedToId = body.assignedToId === undefined ? req.user!.id : body.assignedToId;
    if (assignedToId !== req.user!.id && !canAssign) {
      throw forbidden('Missing permission: leads.assign (you can only create leads assigned to yourself)');
    }
    await assertAssignable(req, assignedToId);

    const lead = await prisma.lead.create({
      data: { ...body, assignedToId, orgId: req.user!.orgId, createdById: req.user!.id },
      include: leadInclude,
    });
    await audit(req.user!.orgId, req.user!.id, 'lead.created', { leadId: lead.id, name: lead.name });
    res.status(201).json({ lead: maskLead(lead, req.access!) });
  }),
);

leadsRouter.put(
  '/:id',
  requirePermission('leads.view', 'leads.edit'),
  asyncHandler(async (req, res) => {
    const body = updateSchema.parse(req.body);
    assertNoHiddenFieldWrites(req, req.body ?? {});
    const existing = await findLeadInScope(req);

    if (body.assignedToId !== undefined && body.assignedToId !== existing.assignedToId) {
      if (!req.access!.permissions.has('leads.assign')) throw forbidden('Missing permission: leads.assign');
      await assertAssignable(req, body.assignedToId);
    }

    const lead = await prisma.lead.update({ where: { id: existing.id }, data: body, include: leadInclude });
    await audit(req.user!.orgId, req.user!.id, 'lead.updated', { leadId: lead.id, fields: Object.keys(body) });
    res.json({ lead: maskLead(lead, req.access!) });
  }),
);

leadsRouter.patch(
  '/:id/assign',
  requirePermission('leads.view', 'leads.assign'),
  asyncHandler(async (req, res) => {
    const { assignedToId } = assignSchema.parse(req.body);
    const existing = await findLeadInScope(req);
    await assertAssignable(req, assignedToId);

    const lead = await prisma.lead.update({ where: { id: existing.id }, data: { assignedToId }, include: leadInclude });
    await audit(req.user!.orgId, req.user!.id, 'lead.assigned', {
      leadId: lead.id,
      from: existing.assignedToId,
      to: assignedToId,
    });
    res.json({ lead: maskLead(lead, req.access!) });
  }),
);

leadsRouter.delete(
  '/:id',
  requirePermission('leads.view', 'leads.delete'),
  asyncHandler(async (req, res) => {
    const existing = await findLeadInScope(req);
    await prisma.lead.delete({ where: { id: existing.id } });
    await audit(req.user!.orgId, req.user!.id, 'lead.deleted', { leadId: existing.id, name: existing.name });
    res.status(204).end();
  }),
);
