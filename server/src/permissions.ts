/**
 * Permission model — the single source of truth for "who can do what".
 *
 * Two layers, inspired by how Salesforce / Zoho separate them:
 *   1. Action permissions (RBAC): can this user perform `leads.delete` at all?
 *   2. Record-level access: *which* leads can this user see/act on?
 * Plus an optional third layer: field-level security (hide phone/email).
 *
 * Everything here is a pure function of the user record, so it is easy to unit
 * test, and because the user + template are re-loaded from the database on
 * every request, a template change takes effect on the very next request.
 */
import type { LeadVisibility, Prisma } from '@prisma/client';

export const PERMISSIONS = {
  'leads.view': 'View leads',
  'leads.create': 'Create leads',
  'leads.edit': 'Edit leads',
  'leads.delete': 'Delete leads',
  'leads.assign': 'Assign / reassign leads',
  'leads.export': 'Export leads to CSV',
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

/** Lead fields an organisation may hide from a template (field-level security). */
export const HIDEABLE_FIELDS = {
  email: 'Email address',
  phone: 'Phone number',
} as const;
export type HideableField = keyof typeof HIDEABLE_FIELDS;
export const ALL_HIDEABLE_FIELDS = Object.keys(HIDEABLE_FIELDS) as HideableField[];

export const VISIBILITY_LABELS: Record<LeadVisibility, string> = {
  ASSIGNED: 'Only leads assigned to them',
  ASSIGNED_AND_UNASSIGNED: 'Their leads + unassigned pool',
  ALL: 'All leads in the organisation',
};

export interface Access {
  isOwner: boolean;
  permissions: Set<Permission>;
  leadVisibility: LeadVisibility;
  hiddenFields: Set<HideableField>;
}

interface UserWithTemplate {
  isOwner: boolean;
  template: {
    permissions: string[];
    leadVisibility: LeadVisibility;
    hiddenFields: string[];
  } | null;
}

/** Compute what a user is allowed to do. Unknown keys stored in the DB are ignored. */
export function resolveAccess(user: UserWithTemplate): Access {
  if (user.isOwner) {
    return {
      isOwner: true,
      permissions: new Set(ALL_PERMISSIONS),
      leadVisibility: 'ALL',
      hiddenFields: new Set(),
    };
  }
  // Deny by default: a member without a template can do nothing.
  if (!user.template) {
    return { isOwner: false, permissions: new Set(), leadVisibility: 'ASSIGNED', hiddenFields: new Set() };
  }
  return {
    isOwner: false,
    permissions: new Set(user.template.permissions.filter(isPermission)),
    leadVisibility: user.template.leadVisibility,
    hiddenFields: new Set(user.template.hiddenFields.filter(isHideableField)),
  };
}

export function isPermission(value: string): value is Permission {
  return value in PERMISSIONS;
}

export function isHideableField(value: string): value is HideableField {
  return value in HIDEABLE_FIELDS;
}

/**
 * Prisma `where` clause limiting leads to the ones this user may touch.
 * EVERY lead query (list, search, get, update, delete, assign, export) goes
 * through this, so record-level access cannot be forgotten in one endpoint.
 * `orgId` always comes from the authenticated user, never from the request.
 */
export function leadScope(access: Access, userId: string, orgId: string): Prisma.LeadWhereInput {
  switch (access.leadVisibility) {
    case 'ALL':
      return { orgId };
    case 'ASSIGNED_AND_UNASSIGNED':
      return { orgId, OR: [{ assignedToId: userId }, { assignedToId: null }] };
    case 'ASSIGNED':
    default:
      return { orgId, assignedToId: userId };
  }
}

/** Remove hidden fields from a lead before it leaves the server. */
export function maskLead<T extends { email?: string | null; phone?: string | null }>(
  lead: T,
  access: Access,
): T & { maskedFields: HideableField[] } {
  const masked = { ...lead, maskedFields: [] as HideableField[] };
  for (const field of access.hiddenFields) {
    if (field in masked) {
      (masked as Record<string, unknown>)[field] = null;
      masked.maskedFields.push(field);
    }
  }
  return masked;
}

/**
 * Validate the permission list of a template. Any action on a lead implies
 * being able to see it, so every other lead permission requires `leads.view`.
 */
export function validateTemplatePermissions(perms: string[]): string | null {
  const unknown = perms.filter((p) => !isPermission(p));
  if (unknown.length) return `Unknown permission(s): ${unknown.join(', ')}`;
  if (perms.length > 0 && !perms.includes('leads.view')) {
    return 'Any lead permission requires "leads.view"';
  }
  return null;
}
