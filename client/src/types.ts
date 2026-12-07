export type Permission =
  | 'leads.view'
  | 'leads.create'
  | 'leads.edit'
  | 'leads.delete'
  | 'leads.assign'
  | 'leads.export';

export type LeadVisibility = 'ASSIGNED' | 'ASSIGNED_AND_UNASSIGNED' | 'ALL';
export type HideableField = 'email' | 'phone';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'WON' | 'LOST';
export const LEAD_STATUSES: LeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'WON', 'LOST'];

export interface Me {
  id: string;
  name: string;
  email: string;
  isOwner: boolean;
  org: { id: string; name: string };
  template: { id: string; name: string } | null;
  permissions: Permission[];
  leadVisibility: LeadVisibility;
  hiddenFields: HideableField[];
}

export interface Lead {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  source: string | null;
  status: LeadStatus;
  notes: string | null;
  assignedToId: string | null;
  assignedTo: { id: string; name: string } | null;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  maskedFields: HideableField[];
}

export interface Template {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  leadVisibility: LeadVisibility;
  hiddenFields: HideableField[];
  updatedAt: string;
  users: { id: string; name: string; email: string }[];
}

export interface TeamMember {
  id: string;
  name: string;
  email?: string;
  isOwner: boolean;
  template?: { id: string; name: string } | null;
}

export interface Catalog {
  permissions: Record<Permission, string>;
  hideableFields: Record<HideableField, string>;
  visibility: Record<LeadVisibility, string>;
}

export interface AuditEntry {
  id: string;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
  actor: { id: string; name: string } | null;
}
