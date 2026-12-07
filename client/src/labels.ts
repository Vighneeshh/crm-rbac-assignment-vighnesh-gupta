import type { LeadVisibility, Permission } from './types';

export const PERMISSION_SHORT: Record<Permission, string> = {
  'leads.view': 'View',
  'leads.create': 'Create',
  'leads.edit': 'Edit',
  'leads.delete': 'Delete',
  'leads.assign': 'Assign',
  'leads.export': 'Export',
};

export const VISIBILITY_SHORT: Record<LeadVisibility, string> = {
  ASSIGNED: 'assigned leads only',
  ASSIGNED_AND_UNASSIGNED: 'assigned + unassigned',
  ALL: 'all leads',
};

export const PERMISSION_ORDER: Permission[] = [
  'leads.view',
  'leads.create',
  'leads.edit',
  'leads.delete',
  'leads.assign',
  'leads.export',
];
