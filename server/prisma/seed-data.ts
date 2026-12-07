import type { LeadStatus, LeadVisibility, PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

export const DEMO_PASSWORD = 'Password@123';

interface TemplateSeed {
  name: string;
  description: string;
  permissions: string[];
  leadVisibility: LeadVisibility;
  hiddenFields?: string[];
}

interface OrgSeed {
  name: string;
  slug: string;
  owner: { name: string; email: string };
  templates: TemplateSeed[];
  members: { name: string; email: string; template: string | null }[];
  leads: { name: string; company: string; source: string; status: LeadStatus; assignee: string | null }[];
}

const acmeLeads: OrgSeed['leads'] = [
  ['Aarav Mehta', 'Mehta Builders', 'Website', 'NEW', 'asha'],
  ['Priya Nair', 'Nair Interiors', 'Facebook Ads', 'CONTACTED', 'asha'],
  ['Kabir Singh', 'Singh Logistics', 'Referral', 'QUALIFIED', 'asha'],
  ['Ananya Iyer', 'Iyer & Co', 'Website', 'NEW', 'asha'],
  ['Rahul Verma', 'Verma Textiles', 'Cold Call', 'LOST', 'asha'],
  ['Sneha Kulkarni', 'Kulkarni Foods', 'Google Ads', 'CONTACTED', 'vikram'],
  ['Arjun Reddy', 'Reddy Pharma', 'Website', 'NEW', 'vikram'],
  ['Isha Kapoor', 'Kapoor Jewels', 'Instagram', 'QUALIFIED', 'vikram'],
  ['Dev Malhotra', 'Malhotra Motors', 'Referral', 'WON', 'vikram'],
  ['Neha Joshi', 'Joshi Clinics', 'Trade Show', 'NEW', 'rohan'],
  ['Karan Bhatia', 'Bhatia Exports', 'Website', 'CONTACTED', 'rohan'],
  ['Meera Pillai', 'Pillai Ventures', 'Google Ads', 'QUALIFIED', 'rohan'],
  ['Siddharth Rao', 'Rao Constructions', 'Referral', 'WON', 'rohan'],
  ['Tanvi Desai', 'Desai Fashion', 'Facebook Ads', 'NEW', 'rohan'],
  ['Aditya Ghosh', 'Ghosh Electronics', 'Cold Call', 'CONTACTED', 'meera'],
  ['Riya Sharma', 'Sharma Academy', 'Website', 'QUALIFIED', 'meera'],
  ['Vihaan Gupta', 'Gupta Hardware', 'Trade Show', 'NEW', 'meera'],
  ['Kavya Menon', 'Menon Travels', 'Instagram', 'NEW', 'tara'],
  ['Yash Agarwal', 'Agarwal Steel', 'Referral', 'CONTACTED', 'tara'],
  ['Pooja Saxena', 'Saxena Dental', 'Website', 'NEW', null],
  ['Rohit Chauhan', 'Chauhan Dairy', 'Google Ads', 'NEW', null],
  ['Diya Banerjee', 'Banerjee Books', 'Facebook Ads', 'NEW', null],
  ['Manav Sethi', 'Sethi Realty', 'Cold Call', 'NEW', null],
  ['Aisha Khan', 'Khan Caterers', 'Website', 'CONTACTED', null],
  ['Nikhil Jain', 'Jain Packaging', 'Referral', 'NEW', null],
].map(([name, company, source, status, assignee]) => ({
  name: name!,
  company: company!,
  source: source!,
  status: status as LeadStatus,
  assignee,
}));

const globexLeads: OrgSeed['leads'] = [
  ['Liam Fernandes', 'Fernandes Farms', 'Website', 'NEW', 'sam'],
  ['Zara Ali', 'Ali Hotels', 'Referral', 'CONTACTED', 'sam'],
  ['Omar Shaikh', 'Shaikh Cold Storage', 'Trade Show', 'QUALIFIED', 'sam'],
  ['Nina D\'Souza', 'D\'Souza Schools', 'Google Ads', 'NEW', null],
  ['Ethan Thomas', 'Thomas Warehousing', 'Website', 'WON', null],
  ['Sara Mathew', 'Mathew Hospitals', 'Cold Call', 'NEW', 'sam'],
].map(([name, company, source, status, assignee]) => ({
  name: name!,
  company: company!,
  source: source!,
  status: status as LeadStatus,
  assignee,
}));

export const ORGS: OrgSeed[] = [
  {
    name: 'Acme Realty',
    slug: 'acme',
    owner: { name: 'Olivia Owner', email: 'owner@acme.test' },
    templates: [
      {
        name: 'Junior Caller',
        description: 'Works only their own assigned leads. Cannot create, delete or export.',
        permissions: ['leads.view', 'leads.edit'],
        leadVisibility: 'ASSIGNED',
      },
      {
        name: 'Senior Caller',
        description: 'Can also create new leads.',
        permissions: ['leads.view', 'leads.create', 'leads.edit'],
        leadVisibility: 'ASSIGNED',
      },
      {
        name: 'Manager',
        description: 'Full access to every lead in the organisation.',
        permissions: ['leads.view', 'leads.create', 'leads.edit', 'leads.delete', 'leads.assign', 'leads.export'],
        leadVisibility: 'ALL',
      },
      {
        name: 'Data Entry Intern',
        description: 'Adds leads, picks from the unassigned pool, cannot see contact details.',
        permissions: ['leads.view', 'leads.create'],
        leadVisibility: 'ASSIGNED_AND_UNASSIGNED',
        hiddenFields: ['email', 'phone'],
      },
    ],
    members: [
      { name: 'Asha Junior', email: 'asha@acme.test', template: 'Junior Caller' },
      { name: 'Vikram Junior', email: 'vikram@acme.test', template: 'Junior Caller' },
      { name: 'Rohan Senior', email: 'rohan@acme.test', template: 'Senior Caller' },
      { name: 'Meera Manager', email: 'meera@acme.test', template: 'Manager' },
      { name: 'Tara Intern', email: 'tara@acme.test', template: 'Data Entry Intern' },
      { name: 'Neel Newjoiner', email: 'neel@acme.test', template: null },
    ],
    leads: acmeLeads,
  },
  {
    name: 'Globex Solar',
    slug: 'globex',
    owner: { name: 'Gary Owner', email: 'owner@globex.test' },
    templates: [
      {
        name: 'Sales Rep',
        description: 'Creates and edits their own leads.',
        permissions: ['leads.view', 'leads.create', 'leads.edit'],
        leadVisibility: 'ASSIGNED',
      },
    ],
    members: [{ name: 'Sam Sales', email: 'sam@globex.test', template: 'Sales Rep' }],
    leads: globexLeads,
  },
];

function phoneFor(i: number) {
  return `+91 98${String(76543210 + i * 7919).slice(-8)}`;
}

function emailFor(name: string) {
  return `${name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '')}@example.com`;
}

/** Wipes all data and inserts the demo organisations. Used by `npm run seed` and the tests. */
export async function seed(prisma: PrismaClient) {
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.lead.deleteMany(),
    prisma.user.deleteMany(),
    prisma.permissionTemplate.deleteMany(),
    prisma.organization.deleteMany(),
  ]);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  let leadCounter = 0;

  for (const orgSeed of ORGS) {
    const org = await prisma.organization.create({ data: { name: orgSeed.name, slug: orgSeed.slug } });

    const owner = await prisma.user.create({
      data: { orgId: org.id, name: orgSeed.owner.name, email: orgSeed.owner.email, passwordHash, isOwner: true },
    });

    const templateIds = new Map<string, string>();
    for (const t of orgSeed.templates) {
      const created = await prisma.permissionTemplate.create({
        data: { orgId: org.id, hiddenFields: [], ...t },
      });
      templateIds.set(t.name, created.id);
    }

    // members are keyed by the first part of their email, e.g. "asha"
    const memberIds = new Map<string, string>();
    for (const m of orgSeed.members) {
      const user = await prisma.user.create({
        data: {
          orgId: org.id,
          name: m.name,
          email: m.email,
          passwordHash,
          templateId: m.template ? templateIds.get(m.template)! : null,
        },
      });
      memberIds.set(m.email.split('@')[0], user.id);
    }

    for (const l of orgSeed.leads) {
      leadCounter++;
      await prisma.lead.create({
        data: {
          orgId: org.id,
          name: l.name,
          company: l.company,
          email: emailFor(l.name),
          phone: phoneFor(leadCounter),
          source: l.source,
          status: l.status,
          assignedToId: l.assignee ? memberIds.get(l.assignee)! : null,
          createdById: owner.id,
          createdAt: new Date(Date.now() - leadCounter * 3_600_000),
        },
      });
    }
  }
}
