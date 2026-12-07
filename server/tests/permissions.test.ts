import { describe, expect, it } from 'vitest';
import { leadScope, maskLead, resolveAccess, validateTemplatePermissions } from '../src/permissions';
import { escapeCsvCell } from '../src/csv';

const template = (overrides = {}) => ({
  permissions: ['leads.view'],
  leadVisibility: 'ASSIGNED' as const,
  hiddenFields: [] as string[],
  ...overrides,
});

describe('resolveAccess', () => {
  it('gives the owner every permission and ALL visibility', () => {
    const a = resolveAccess({ isOwner: true, template: null });
    expect(a.permissions.has('leads.delete')).toBe(true);
    expect(a.leadVisibility).toBe('ALL');
  });

  it('denies everything to a member without a template', () => {
    const a = resolveAccess({ isOwner: false, template: null });
    expect(a.permissions.size).toBe(0);
  });

  it('ignores unknown permission keys stored in the database', () => {
    const a = resolveAccess({ isOwner: false, template: template({ permissions: ['leads.view', 'admin.everything'] }) });
    expect([...a.permissions]).toEqual(['leads.view']);
  });
});

describe('leadScope', () => {
  const base = { isOwner: false, permissions: new Set<never>(), hiddenFields: new Set<never>() };
  it('ASSIGNED limits to own leads in the org', () => {
    expect(leadScope({ ...base, leadVisibility: 'ASSIGNED' }, 'u1', 'o1')).toEqual({ orgId: 'o1', assignedToId: 'u1' });
  });
  it('ALL is still limited to the org', () => {
    expect(leadScope({ ...base, leadVisibility: 'ALL' }, 'u1', 'o1')).toEqual({ orgId: 'o1' });
  });
  it('ASSIGNED_AND_UNASSIGNED includes the unassigned pool', () => {
    expect(leadScope({ ...base, leadVisibility: 'ASSIGNED_AND_UNASSIGNED' }, 'u1', 'o1')).toEqual({
      orgId: 'o1',
      OR: [{ assignedToId: 'u1' }, { assignedToId: null }],
    });
  });
});

describe('maskLead', () => {
  it('nulls hidden fields and reports which were masked', () => {
    const access = resolveAccess({ isOwner: false, template: template({ hiddenFields: ['phone'] }) });
    const out = maskLead({ name: 'A', email: 'a@x.com', phone: '123' }, access);
    expect(out.phone).toBeNull();
    expect(out.email).toBe('a@x.com');
    expect(out.maskedFields).toEqual(['phone']);
  });
});

describe('validateTemplatePermissions', () => {
  it('rejects unknown permissions', () => {
    expect(validateTemplatePermissions(['leads.view', 'users.manage'])).toMatch(/Unknown/);
  });
  it('requires leads.view when any other lead permission is present', () => {
    expect(validateTemplatePermissions(['leads.delete'])).toMatch(/leads.view/);
  });
  it('allows an empty template (no access)', () => {
    expect(validateTemplatePermissions([])).toBeNull();
  });
});

describe('escapeCsvCell', () => {
  it('neutralises spreadsheet formulas', () => {
    expect(escapeCsvCell('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(escapeCsvCell('+91 99')).toBe("'+91 99");
  });
  it('quotes commas and newlines', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
  });
});
