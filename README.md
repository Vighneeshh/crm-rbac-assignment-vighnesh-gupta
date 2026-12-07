# CRM Roles & Permission Management System

A multi-tenant mini-CRM where each organisation designs its own **permission templates**, such as "Junior Caller", "Manager" or "Auditor". Templates are reusable and need no code changes. Every rule is enforced on the **backend**.

**Stack:** React 19 + Vite (frontend) · Node.js + Express (API) · PostgreSQL + Prisma (database) · TypeScript everywhere · Vitest + Supertest (tests)

---

## Features

| Area | What it does |
|---|---|
| **Multi-tenancy** | Several independent organisations, each with an owner and team members. Every query is scoped to the logged-in user's organisation, and the database itself rejects cross-organisation links (see [Database design](#database-design)). |
| **Team management** | The owner adds team members (name, email, temporary password, template) and removes them. A removed member's leads go back to the unassigned pool, so no data is lost. |
| **Permission templates** | The owner creates, edits, duplicates, deletes and assigns templates. A template has action permissions (view / create / edit / delete / assign / export), a **lead visibility** rule and optional **hidden fields**. |
| **Live changes** | Permissions are re-read from the database on every request, so editing a template applies to everyone on it on their **next request**, with no re-login. |
| **Lead management** | List, search, filter, paginate, create, edit, delete, assign and export to CSV. Every operation checks permissions. |
| **Record-level access** | Three visibility options: *only assigned leads*, *assigned + unassigned pool*, and *all leads in the organisation*. They apply to the list, search, open, edit, delete, assign and export. |
| **Field-level security** *(bonus)* | Templates can hide `email` and/or `phone`. Hidden values are removed by the server, excluded from search, dropped from CSV exports and cannot be written. |
| **Audit log** *(bonus)* | Records template changes (before/after), template assignments, lead changes, exports and **denied access attempts**. The owner can view it. |
| **"Show restricted actions" switch** *(demo aid)* | Shows buttons the user has no permission for (marked 🔒), so you can click them and watch the **API** refuse. This proves enforcement is not just hidden buttons. |
| **Automated tests** *(bonus)* | 47 tests, most of them attacks sent straight to the API against a real PostgreSQL database. |

---

## Quick start

**Prerequisites:** Node.js 20+ (tested on Node 24). PostgreSQL is optional, because the project can run a bundled one for you.

```bash
# 1. Install dependencies (root, server, client)
npm run install:all

# 2. Environment
cp server/.env.example server/.env        # Windows PowerShell: Copy-Item server/.env.example server/.env
# Then set JWT_SECRET in server/.env to any long random string.

# 3. Database: choose ONE
#  a) No PostgreSQL installed? Start the bundled one in a separate terminal and leave it running:
npm run db:local          # PostgreSQL on port 5433, creates crm_rbac and crm_rbac_test
#  b) Have PostgreSQL already? Point DATABASE_URL / TEST_DATABASE_URL in server/.env at it.

# 4. Create the tables and load demo data
npm run setup

# 5. Run the API (http://localhost:4000) and the web app (http://localhost:5173)
npm run dev
```

Open **http://localhost:5173** and click any demo account.

```bash
npm test                  # backend test suite (needs the database running; uses crm_rbac_test)
npm --prefix server run seed   # reset demo data at any time
```

---

## Demo logins

Every account uses the password **`Password@123`**.

| Organisation | Email | Template | What to expect |
|---|---|---|---|
| Acme Realty | `owner@acme.test` | **Owner** | Everything, plus Templates / Team / Activity pages |
| Acme Realty | `meera@acme.test` | Manager | All 25 leads; create, edit, delete, assign, export |
| Acme Realty | `rohan@acme.test` | Senior Caller | Only own leads; can create |
| Acme Realty | `asha@acme.test` | Junior Caller | Only own 5 leads; view + edit only |
| Acme Realty | `vikram@acme.test` | Junior Caller | Only own leads (different ones from Asha) |
| Acme Realty | `tara@acme.test` | Data Entry Intern | Own + unassigned leads; **email and phone hidden** |
| Acme Realty | `neel@acme.test` | *none* | No access until the owner assigns a template |
| Globex Solar | `owner@globex.test` | **Owner** | A separate tenant: sees none of Acme's data |
| Globex Solar | `sam@globex.test` | Sales Rep | Own Globex leads |

> Tip: each browser tab keeps its own session (`sessionStorage`). Log in as the owner in one tab and as Asha in another, change Asha's template, and watch her access change.

---

## Research: what I looked at and how it shaped the design

I studied how established CRMs separate *what you can do* from *which records you can see*:

| Platform | What I noticed | What I took from it |
|---|---|---|
| **Salesforce** | Separates **Profiles / Permission Sets** (object and action permissions) from **record sharing** (org-wide defaults, role hierarchy, sharing rules) and **Field-Level Security**. | Three independent layers in one template: actions, record visibility, hidden fields. |
| **Zoho CRM** | **Profiles** control module and action access; **Roles** and data-sharing rules control whose records are visible; field-level permissions per profile. | Visibility is a separate setting from actions. A "Senior Caller" and a "Manager" can share actions yet see different records. |
| **HubSpot** | Per-object permissions with record scopes like *All / Team only / Owned only*, packaged into reusable **permission sets**. | The visibility options (*assigned / assigned + unassigned / all*), and making templates reusable and duplicable. |
| **Pipedrive** | **Permission sets** plus **visibility groups**, managed by an admin. | Only an administrator edits permission sets, which avoids self-escalation. |
| **TeleCRM** (and similar calling CRMs) | Built around callers working an assigned lead queue, with managers seeing everything. | The example templates, and an *unassigned pool* option so juniors can pick up new leads. |

**Concepts and decisions:**

- **RBAC with templates instead of fixed roles.** A template is data: a list of permission keys plus settings. A new role is a row in the database, not a code change.
- **Deny by default.** A member with no template can do nothing. Unknown permission keys in the database are ignored.
- **Least privilege for administration.** Only the organisation **owner** can manage templates and assignments. Even a "Manager" with every lead permission cannot, so nobody can edit their own template or move themselves onto a stronger one. I considered a `templates.manage` permission. I rejected it for this scope because a holder could grant themselves anything, and preventing that needs extra rules (e.g. "can only grant permissions you hold").
- **Multi-tenancy model.** I compared three approaches: a database per tenant, a schema per tenant, and a shared schema with an `orgId` column. I chose the **shared schema with `orgId`** because it is the simplest to run and suits many small tenants. The risk is forgetting a filter, so I mitigated it in three ways (next section). PostgreSQL Row-Level Security would be the next hardening step.
- **Record-level access as one function.** `leadScope()` builds the visibility filter, and *every* lead query uses it. A new endpoint therefore cannot forget it, and search filters can only narrow results, never widen them.
- **Out-of-scope = 404, not 403.** Asking for a lead you can't see answers "not found", so attackers can't probe which IDs exist.

---

## Security approach

| Requirement | How it is enforced |
|---|---|
| Enforced on the backend | `requirePermission(...)` guards every lead route. `requireOwner` guards templates, team and audit. The React UI only *reflects* permissions, and the "Show restricted actions" switch demonstrates this. |
| No cross-organisation access | `orgId` always comes from the authenticated user, **never from the request**. Request bodies use strict schemas (`orgId`, `isOwner` and other unknown keys → 400). Lookups filter by `orgId` and return 404 otherwise. **Composite foreign keys** `(id, orgId)` make the database reject a lead assigned to, or a template given to, a user from another organisation. |
| No unauthorised direct API calls | Each request verifies the JWT (HS256, pinned algorithm), re-loads the user and template, and re-checks permissions and scope. Reassigning through the edit endpoint still needs `leads.assign`. Writing a hidden field returns 403. |
| No self-escalation | Only owners can change templates and assignments. `isOwner` is not writable through any endpoint. The owner cannot be given a template. |
| Changes apply on the next request | The JWT holds only the user ID. Permissions are never cached in the token. |
| Other hardening | bcrypt password hashes; constant-time-ish login (dummy hash for unknown emails); simple login brute-force limit; zod validation on all input; **CSV formula-injection** protection in exports; denied attempts written to the audit log. |

---

## Database design

```
Organization 1──* User *──0..1 PermissionTemplate *──1 Organization
Organization 1──* Lead  (assignedTo → User, createdBy → User)
Organization 1──* AuditLog (actor → User)
```

- `PermissionTemplate.permissions` is a `text[]` of keys validated against a **catalog in code** (`server/src/permissions.ts`). Adding a permission means one line in the catalog, with no migration. I chose this over one boolean column per permission (a migration for every new permission) and over a join table (more complex with no benefit at this size).
- `leadVisibility` is a Postgres **enum**. `hiddenFields` is a `text[]`.
- **Tenant-safe composite foreign keys:** `User(templateId, orgId) → PermissionTemplate(id, orgId)` and `Lead(assignedToId, orgId) → User(id, orgId)`. Even a bug in the application code cannot link records across organisations.
- Indexes on `(orgId, assignedToId)` and `(orgId, createdAt)` match the most common queries.
- Templates in use cannot be deleted (409), so users are never silently left without a role.

Schema: [`server/prisma/schema.prisma`](server/prisma/schema.prisma) · Migration: [`server/prisma/migrations`](server/prisma/migrations) · Seed: [`server/prisma/seed-data.ts`](server/prisma/seed-data.ts)

---

## API overview

| Method & path | Who |
|---|---|
| `POST /api/auth/login`, `GET /api/auth/me` | anyone / logged in |
| `GET /api/leads?q=&status=&assignedTo=&page=` | `leads.view` (scoped) |
| `GET /api/leads/:id` | `leads.view` (scoped) |
| `POST /api/leads` | `leads.create` (+ `leads.assign` to assign to someone else) |
| `PUT /api/leads/:id` | `leads.edit` (+ `leads.assign` to change the assignee) |
| `PATCH /api/leads/:id/assign` | `leads.assign` |
| `DELETE /api/leads/:id` | `leads.delete` |
| `GET /api/leads/export` | `leads.export` (scoped, hidden columns dropped) |
| `GET/POST/PUT/DELETE /api/templates`, `POST /api/templates/:id/duplicate` | owner |
| `GET /api/users` | logged in (owner sees emails and templates) |
| `POST /api/users` (add member), `DELETE /api/users/:id` (remove member) | owner |
| `PATCH /api/users/:id/template` | owner |
| `GET /api/audit` | owner |

---

## Project structure

```
server/
  prisma/            schema, migrations, seed data
  src/permissions.ts permission catalog, resolveAccess, leadScope, maskLead  ← the core logic
  src/auth.ts        JWT, authenticate, requirePermission, requireOwner
  src/routes/        auth, leads, templates, users
  tests/             unit tests + API security tests
  scripts/local-db.ts  optional bundled PostgreSQL
client/
  src/auth.tsx       session + permission state, re-synced on focus / every 15s / on 403
  src/pages/         Login, Leads, LeadForm, Templates, TemplateEditor, Team, Activity
```

---

## Development process & AI usage

I built this with Claude (Claude Code) as a pair programmer, then reviewed and tested the output. The pitfalls below came up while designing it with AI. Each is now handled, and most are covered by a test:

1. **Permissions in the JWT vs. in the database.** The first idea was to put permissions in the token. That breaks the requirement that changes apply on the next request, so the token now carries only the user ID and permissions load per request.
2. **Search leaking hidden fields.** Field-level hiding at first only masked the response. A user could still search for phone digits and see which lead matched, so hidden fields are now excluded from search. A test covers this.
3. **Reassign through the back door.** `PUT /leads/:id` accepted `assignedToId`, which would let someone with only `edit` reassign leads. The endpoint now requires `leads.assign` for that field.
4. **Tenant safety in the database.** Application checks alone felt fragile, so I added composite foreign keys so the database also rejects cross-tenant links.
5. **CSV injection.** Exported cells starting with `=`, `+`, `-` or `@` are prefixed so they can't run as formulas in Excel.
6. **Demo-ability.** Added per-tab sessions and the "Show restricted actions" switch, so the walkthrough can prove backend enforcement without dev tools.

## Possible next steps

- PostgreSQL Row-Level Security as a second line of tenant isolation
- Delegated administration (a `team.manage` permission that can only grant permissions the holder has)
- Team/hierarchy visibility ("my team's leads"), like Salesforce role hierarchy
- Email invitations and forced password change on first login (members are currently added with a temporary password), refresh tokens with revocation, persistent rate limiting
- Permission templates for more modules (contacts, deals, reports)
