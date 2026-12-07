/**
 * End-to-end security tests against a real PostgreSQL test database.
 * Every test calls the API directly (no frontend), proving the rules are
 * enforced on the backend and cannot be bypassed by crafting requests.
 */
import { beforeEach, describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, as, login, prisma, resetDb, templateId, userId } from './helpers';

const OWNER = 'owner@acme.test';
const ASHA = 'asha@acme.test'; // Junior Caller: view + edit, assigned only
const ROHAN = 'rohan@acme.test'; // Senior Caller: + create
const MEERA = 'meera@acme.test'; // Manager: everything, all leads
const TARA = 'tara@acme.test'; // Intern: view + create, own + unassigned, email/phone hidden
const NEEL = 'neel@acme.test'; // no template
const GLOBEX_OWNER = 'owner@globex.test';

async function leadOf(email: string) {
  return prisma.lead.findFirstOrThrow({ where: { assignedToId: await userId(email) } });
}

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('authentication', () => {
  it('rejects a wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: ASHA, password: 'nope' });
    expect(res.status).toBe(401);
  });

  it('rejects requests without a token', async () => {
    expect((await request(app).get('/api/leads')).status).toBe(401);
  });

  it('rejects a token signed with a different secret', async () => {
    const forged = jwt.sign({ sub: await userId(OWNER) }, 'attacker-secret');
    expect((await as(forged).get('/api/leads')).status).toBe(401);
  });
});

describe('multi-tenancy: organisations cannot see each other', () => {
  it('lists only leads of the caller organisation', async () => {
    const res = await as(await login(GLOBEX_OWNER)).get('/api/leads?pageSize=100');
    const globex = await prisma.organization.findUniqueOrThrow({ where: { slug: 'globex' } });
    expect(res.body.total).toBe(6);
    expect(res.body.leads.every((l: { orgId: string }) => l.orgId === globex.id)).toBe(true);
  });

  it('returns 404 for read/update/delete of another org lead, even for an owner', async () => {
    const token = await login(GLOBEX_OWNER);
    const acmeLead = await leadOf(ASHA);
    expect((await as(token).get(`/api/leads/${acmeLead.id}`)).status).toBe(404);
    expect((await as(token).put(`/api/leads/${acmeLead.id}`, { name: 'hacked' })).status).toBe(404);
    expect((await as(token).delete(`/api/leads/${acmeLead.id}`)).status).toBe(404);
    expect((await prisma.lead.findUnique({ where: { id: acmeLead.id } }))?.name).toBe(acmeLead.name);
  });

  it('cannot assign a lead to a user from another org', async () => {
    const res = await as(await login(OWNER)).patch(`/api/leads/${(await leadOf(ASHA)).id}/assign`, {
      assignedToId: await userId('sam@globex.test'),
    });
    expect(res.status).toBe(400);
  });

  it('cannot give a user a template from another org, or touch another org user', async () => {
    const token = await login(GLOBEX_OWNER);
    const sam = await userId('sam@globex.test');
    const acmeManager = await templateId('acme', 'Manager');
    expect((await as(token).patch(`/api/users/${sam}/template`, { templateId: acmeManager })).status).toBe(404);
    expect((await as(token).put(`/api/templates/${acmeManager}`, { name: 'x', permissions: [], leadVisibility: 'ALL' })).status).toBe(404);
    const salesRep = await templateId('globex', 'Sales Rep');
    expect((await as(token).patch(`/api/users/${await userId(ASHA)}/template`, { templateId: salesRep })).status).toBe(404);
  });

  it('does not let a client override orgId in the body', async () => {
    const acme = await prisma.organization.findUniqueOrThrow({ where: { slug: 'acme' } });
    const res = await as(await login(GLOBEX_OWNER)).post('/api/leads', { name: 'Sneaky', orgId: acme.id });
    expect(res.status).toBe(400); // unknown keys are rejected by the strict schema
  });
});

describe('record-level visibility', () => {
  it('ASSIGNED users only see their own leads', async () => {
    const res = await as(await login(ASHA)).get('/api/leads?pageSize=100');
    expect(res.body.total).toBe(5);
    const asha = await userId(ASHA);
    expect(res.body.leads.every((l: { assignedToId: string }) => l.assignedToId === asha)).toBe(true);
  });

  it('ALL visibility sees every lead in the org', async () => {
    const res = await as(await login(MEERA)).get('/api/leads?pageSize=100');
    expect(res.body.total).toBe(25);
  });

  it('ASSIGNED_AND_UNASSIGNED sees own leads plus the unassigned pool', async () => {
    const res = await as(await login(TARA)).get('/api/leads?pageSize=100');
    expect(res.body.total).toBe(2 + 6);
  });

  it('cannot open or edit a colleague lead by guessing its id', async () => {
    const token = await login(ASHA);
    const vikramLead = await leadOf('vikram@acme.test');
    expect((await as(token).get(`/api/leads/${vikramLead.id}`)).status).toBe(404);
    expect((await as(token).put(`/api/leads/${vikramLead.id}`, { status: 'WON' })).status).toBe(404);
  });

  it('search and filters can never widen the scope', async () => {
    const vikram = await userId('vikram@acme.test');
    const res = await as(await login(ASHA)).get(`/api/leads?assignedTo=${vikram}&q=Kulkarni`);
    expect(res.body.total).toBe(0);
  });
});

describe('action permissions', () => {
  it('Junior Caller can edit own lead but not create, delete, assign or export', async () => {
    const token = await login(ASHA);
    const lead = await leadOf(ASHA);
    expect((await as(token).put(`/api/leads/${lead.id}`, { status: 'CONTACTED' })).status).toBe(200);
    expect((await as(token).post('/api/leads', { name: 'New' })).status).toBe(403);
    expect((await as(token).delete(`/api/leads/${lead.id}`)).status).toBe(403);
    expect((await as(token).patch(`/api/leads/${lead.id}/assign`, { assignedToId: null })).status).toBe(403);
    expect((await as(token).get('/api/leads/export')).status).toBe(403);
  });

  it('cannot reassign through the edit endpoint without leads.assign', async () => {
    const lead = await leadOf(ASHA);
    const res = await as(await login(ASHA)).put(`/api/leads/${lead.id}`, { assignedToId: await userId(ROHAN) });
    expect(res.status).toBe(403);
  });

  it('Senior Caller creates leads assigned to themselves and cannot assign to others', async () => {
    const token = await login(ROHAN);
    const created = await as(token).post('/api/leads', { name: 'Fresh Lead', company: 'Fresh Co' });
    expect(created.status).toBe(201);
    expect(created.body.lead.assignedToId).toBe(await userId(ROHAN));
    const res = await as(token).post('/api/leads', { name: 'For Asha', assignedToId: await userId(ASHA) });
    expect(res.status).toBe(403);
  });

  it('Manager can delete, assign and export', async () => {
    const token = await login(MEERA);
    const lead = await leadOf(ASHA);
    expect((await as(token).patch(`/api/leads/${lead.id}/assign`, { assignedToId: await userId(ROHAN) })).status).toBe(200);
    expect((await as(token).delete(`/api/leads/${lead.id}`)).status).toBe(204);
    const csv = await as(token).get('/api/leads/export');
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.trim().split('\r\n')).toHaveLength(1 + 24);
  });

  it('a member without a template can do nothing', async () => {
    expect((await as(await login(NEEL)).get('/api/leads')).status).toBe(403);
  });

  it('records denied attempts in the audit log', async () => {
    await as(await login(ASHA)).get('/api/leads/export');
    const log = await prisma.auditLog.findFirst({ where: { action: 'access.denied', actorId: await userId(ASHA) } });
    expect(log).not.toBeNull();
  });
});

describe('field-level security', () => {
  it('hides email and phone from the API response', async () => {
    const res = await as(await login(TARA)).get('/api/leads');
    expect(res.body.leads[0].phone).toBeNull();
    expect(res.body.leads[0].email).toBeNull();
    expect(res.body.leads[0].maskedFields).toEqual(expect.arrayContaining(['email', 'phone']));
  });

  it('does not let search reveal hidden values', async () => {
    const lead = await leadOf(TARA);
    const res = await as(await login(TARA)).get(`/api/leads?q=${encodeURIComponent(lead.phone!.slice(-6))}`);
    expect(res.body.total).toBe(0);
  });

  it('rejects writes to hidden fields', async () => {
    const res = await as(await login(TARA)).post('/api/leads', { name: 'X', phone: '123' });
    expect(res.status).toBe(403);
  });
});

describe('no self-escalation', () => {
  it('a member cannot edit any template, including their own', async () => {
    const token = await login(ASHA);
    const junior = await templateId('acme', 'Junior Caller');
    const res = await as(token).put(`/api/templates/${junior}`, {
      name: 'Junior Caller',
      permissions: ['leads.view', 'leads.delete', 'leads.export'],
      leadVisibility: 'ALL',
    });
    expect(res.status).toBe(403);
    expect((await as(token).get('/api/templates')).status).toBe(403);
  });

  it('a member cannot move themselves onto a stronger template', async () => {
    const res = await as(await login(ASHA)).patch(`/api/users/${await userId(ASHA)}/template`, {
      templateId: await templateId('acme', 'Manager'),
    });
    expect(res.status).toBe(403);
  });

  it('even a Manager (all lead permissions) cannot manage templates or access', async () => {
    const token = await login(MEERA);
    expect((await as(token).post('/api/templates', { name: 'God', permissions: ['leads.view'], leadVisibility: 'ALL' })).status).toBe(403);
    expect((await as(token).patch(`/api/users/${await userId(ASHA)}/template`, { templateId: null })).status).toBe(403);
  });

  it('isOwner cannot be set through the API', async () => {
    const res = await as(await login(OWNER)).patch(`/api/users/${await userId(ASHA)}/template`, {
      templateId: null,
      isOwner: true,
    });
    expect(res.status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { email: ASHA } })).isOwner).toBe(false);
  });
});

describe('template changes apply on the next request (same token)', () => {
  it('granting and revoking permissions and visibility', async () => {
    const owner = await login(OWNER);
    const asha = await login(ASHA);
    const junior = await templateId('acme', 'Junior Caller');
    const lead = await leadOf(ASHA);

    expect((await as(asha).delete(`/api/leads/${lead.id}`)).status).toBe(403);

    const updated = await as(owner).put(`/api/templates/${junior}`, {
      name: 'Junior Caller',
      permissions: ['leads.view', 'leads.edit', 'leads.delete'],
      leadVisibility: 'ALL',
    });
    expect(updated.status).toBe(200);

    expect((await as(asha).get('/api/leads?pageSize=100')).body.total).toBe(25);
    expect((await as(asha).delete(`/api/leads/${lead.id}`)).status).toBe(204);

    await as(owner).patch(`/api/users/${await userId(ASHA)}/template`, { templateId: null });
    expect((await as(asha).get('/api/leads')).status).toBe(403);
  });
});

describe('template validation', () => {
  it('rejects unknown permissions, missing view, duplicate names and deleting a template in use', async () => {
    const owner = await login(OWNER);
    expect((await as(owner).post('/api/templates', { name: 'A', permissions: ['leads.view', 'root'], leadVisibility: 'ALL' })).status).toBe(400);
    expect((await as(owner).post('/api/templates', { name: 'B', permissions: ['leads.delete'], leadVisibility: 'ALL' })).status).toBe(400);
    expect((await as(owner).post('/api/templates', { name: 'Manager', permissions: ['leads.view'], leadVisibility: 'ALL' })).status).toBe(409);
    expect((await as(owner).delete(`/api/templates/${await templateId('acme', 'Manager')}`)).status).toBe(409);
  });

  it('creates, duplicates and deletes an unused template', async () => {
    const owner = await login(OWNER);
    const created = await as(owner).post('/api/templates', {
      name: 'Auditor',
      permissions: ['leads.view', 'leads.export'],
      leadVisibility: 'ALL',
      hiddenFields: ['phone'],
    });
    expect(created.status).toBe(201);
    const copy = await as(owner).post(`/api/templates/${created.body.template.id}/duplicate`);
    expect(copy.body.template.name).toBe('Auditor (copy)');
    expect((await as(owner).delete(`/api/templates/${copy.body.template.id}`)).status).toBe(204);
  });
});

describe('CSV export', () => {
  it('is scoped, drops hidden columns and neutralises formulas', async () => {
    const owner = await login(OWNER);
    await as(owner).post('/api/leads', { name: '=HYPERLINK("http://evil.example")' });
    const csv = (await as(owner).get('/api/leads/export')).text;
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"")"`);

    const auditor = await as(owner).post('/api/templates', {
      name: 'Auditor',
      permissions: ['leads.view', 'leads.export'],
      leadVisibility: 'ASSIGNED',
      hiddenFields: ['phone'],
    });
    await as(owner).patch(`/api/users/${await userId(NEEL)}/template`, { templateId: auditor.body.template.id });
    const neelCsv = (await as(await login(NEEL)).get('/api/leads/export')).text;
    expect(neelCsv.split('\r\n')[0]).not.toContain('phone');
    expect(neelCsv.trim().split('\r\n')).toHaveLength(1); // header only: Neel has no assigned leads
  });
});

describe('team members', () => {
  const newMember = { name: 'Priya New', email: 'priya@acme.test', password: 'Welcome@123' };

  it('owner adds a member who can log in with the given template', async () => {
    const owner = await login(OWNER);
    const res = await as(owner).post('/api/users', { ...newMember, templateId: await templateId('acme', 'Junior Caller') });
    expect(res.status).toBe(201);
    expect(res.body.user.template.name).toBe('Junior Caller');

    const loginRes = await request(app).post('/api/auth/login').send({ email: newMember.email, password: newMember.password });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.org.name).toBe('Acme Realty');
    expect(loginRes.body.user.permissions).toEqual(['leads.view', 'leads.edit']);
  });

  it('rejects duplicates, short passwords, foreign templates and isOwner', async () => {
    const owner = await login(OWNER);
    expect((await as(owner).post('/api/users', { ...newMember, email: ASHA })).status).toBe(409);
    expect((await as(owner).post('/api/users', { ...newMember, password: 'short' })).status).toBe(400);
    expect((await as(owner).post('/api/users', { ...newMember, templateId: await templateId('globex', 'Sales Rep') })).status).toBe(404);
    expect((await as(owner).post('/api/users', { ...newMember, isOwner: true })).status).toBe(400);
  });

  it('members, even Managers, cannot add or remove users', async () => {
    const meera = await login(MEERA);
    expect((await as(meera).post('/api/users', newMember)).status).toBe(403);
    expect((await as(meera).delete(`/api/users/${await userId(ASHA)}`)).status).toBe(403);
  });

  it('removing a member returns their leads to the unassigned pool', async () => {
    const owner = await login(OWNER);
    const asha = await userId(ASHA);
    expect((await as(owner).delete(`/api/users/${asha}`)).status).toBe(204);
    expect(await prisma.user.findUnique({ where: { id: asha } })).toBeNull();
    const acme = await prisma.organization.findUniqueOrThrow({ where: { slug: 'acme' } });
    expect(await prisma.lead.count({ where: { orgId: acme.id } })).toBe(25);
    expect(await prisma.lead.count({ where: { orgId: acme.id, assignedToId: null } })).toBe(6 + 5);
  });

  it('cannot remove the owner or a user from another org', async () => {
    const owner = await login(OWNER);
    expect((await as(owner).delete(`/api/users/${await userId(OWNER)}`)).status).toBe(400);
    expect((await as(owner).delete(`/api/users/${await userId('sam@globex.test')}`)).status).toBe(404);
  });
});
