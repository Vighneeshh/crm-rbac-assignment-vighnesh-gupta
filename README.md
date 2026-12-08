# CRM Roles & Permission Management System

**🎥 Video walkthrough:** [VIDEO_LINK_HERE](VIDEO_LINK_HERE)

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

### The common pattern

Every CRM I looked at answers **three separate questions**, usually with three separate settings:

1. **What can you do?** Actions such as create, edit, delete and export (*profiles*, *permission sets*, *roles*).
2. **Which records can you see?** Record-level visibility such as own, team or all (*sharing rules*, *visibility groups*, *record scopes*).
3. **Which fields can you see?** Field-level security, e.g. hiding phone numbers.

Keeping these apart is what makes roles configurable. Two people can have the same actions but see different records, and that is exactly the "Junior Caller vs Manager" example in the brief.

### Platform by platform

| Platform | How it works (from its docs) | What I took into my design |
|---|---|---|
| **Salesforce** | Each user has one **profile**, any number of **permission sets** and one **role**. Salesforce recommends keeping profiles minimal and adding access through permission sets. **Organization-wide defaults** set the baseline access to records you don't own, and its guidance is to set them to the *most restrictive* level and open up from there with the **role hierarchy** (managers see subordinates' records) and **sharing rules**. Profiles and permission sets also control **field-level** read/edit access. | The three layers above. **Deny by default**: a member with no template has no access, and access is only added through a template. |
| **Zoho CRM** | **Profiles** hold entity-level and field-level permissions, and fields can be set to *edit*, *view* or *hide*. **Roles** form a hierarchy (every role reports to another) that controls whose data you see, and **data sharing rules** extend that. Zoho's default profiles cannot be edited, so admins **clone** them and change the copy. | A **Duplicate template** button, because cloning a role and tweaking it is how admins really work. Field hiding (I implemented *hide*; *read-only* is a natural next step). |
| **HubSpot** | Per-object **View / Edit / Delete** permissions, each scoped to *all records*, *their team's records* or *only their own records*. When access is restricted to own or team records, an extra **"Unassigned"** checkbox lets the user also work records with no owner. Permission changes take effect **after the user logs out and back in**. | The **"assigned + unassigned"** visibility option comes straight from this. HubSpot's need to re-login is something I deliberately improved on: in my app a change applies on the **next request**. |
| **Pipedrive** | Splits **permission sets** ("what users can do": Admin, Regular and Custom) from **visibility groups** ("what users can see"). A user belongs to exactly one visibility group. Admin-level users bypass visibility, and only users with account-settings access can manage these. | Confirms the split between actions and visibility. Like Pipedrive's admins, my **owner** bypasses visibility and is the only one who can manage templates and access. |
| **TeleCRM** (a calling-first CRM, closest to the brief's caller roles) | Built-in roles **Root, Admin, Manager, Caller and Marketing**. Root's permissions can't be changed, while Root and Admin can adjust the others. In TeleCRM's own example, sales reps see only their own leads and managers see the team's. It literally calls the per-role configuration **"Permission Templates"**, including role-specific lead filters and columns, and every action is logged against the user. | Same vocabulary as the brief. A fixed, unchangeable top role (my **owner** always has full access and can't be given a template) and an **activity log** of every action. |

### Security and architecture research

- **OWASP Top 10, A01 "Broken Access Control"** (the #1 web risk) says to **deny by default** and to **enforce record ownership** in the data model, instead of letting any user act on any record. The OWASP **IDOR** cheat sheet explains that guessing another record's ID is only dangerous when the server skips the per-object check, and that random IDs are *not* a substitute for that check. For APIs, OWASP lists this as **BOLA**, the #1 API risk.
  → Every lead query goes through one scope filter (`leadScope()`), out-of-scope IDs return **404**, and the tests try to open colleagues' and other organisations' leads.
- **Multi-tenancy in PostgreSQL** (AWS prescriptive guidance, AWS Database Blog, PlanetScale) offers three models: **shared tables with a tenant ID** (cheapest, most common, but one missing `WHERE tenant_id = ?` leaks data), **schema per tenant** and **database per tenant** (strongest isolation, highest operating cost). Postgres **Row-Level Security** is described as a database-level safety net on top of the application's own filtering.
  → I chose **shared tables with `orgId`** and added two safety nets of my own: the org always comes from the session, and **composite foreign keys** stop the database from linking records across organisations. RLS is my documented next step.

### Decisions that came out of this

- **Templates are data, not code.** A template is a list of permission keys plus a visibility setting and hidden fields. A new role is a new row, created in the UI.
- **Deny by default.** No template means no access, and unknown permission keys stored in the database are ignored (Salesforce's "most restrictive first", OWASP A01).
- **Only the owner administers access.** Pipedrive and TeleCRM keep permission management with admins. I considered a `templates.manage` permission but rejected it for now: whoever holds it could grant themselves anything, and preventing that needs a rule like "you can only grant permissions you already have".
- **Visibility options:** *assigned only*, *assigned + unassigned* (HubSpot's "Unassigned" option) and *all*. *Team* visibility (HubSpot, Salesforce role hierarchy) is the obvious next addition, but it needs a teams model.
- **Instant effect.** Permissions are re-read on every request instead of stored in the login token, so there is no logout/login step as HubSpot needs.
- **Out-of-scope = 404, not 403** (OWASP IDOR guidance), so nobody can probe which lead IDs exist.

### Sources

- Salesforce: [Data security overview (Trailhead)](https://trailhead.salesforce.com/en/content/learn/modules/data_security/data_security_overview) · [Data security model explained visually](https://developer.salesforce.com/blogs/developer-relations/2017/04/salesforce-data-security-model-explained-visually) · [Tips and hints for sharing data](https://developer.salesforce.com/docs/atlas.en-us.salesforce_sharing_cheatsheet.meta/salesforce_sharing_cheatsheet/sharing_cheatsheet.htm)
- Zoho CRM: [FAQs: Roles and Profiles](https://help.zoho.com/portal/en/kb/crm/faqs/roles-and-profiles/articles/faqs-roles-and-profiles) · [Control entity and field permissions using profiles](https://help.zoho.com/portal/en/community/topic/2-1-control-entity-and-field-permissions-using-profiles?page=1)
- HubSpot: [User permissions guide](https://knowledge.hubspot.com/user-management/hubspot-user-permissions-guide) · [Assign access to records](https://knowledge.hubspot.com/records/assign-access-to-records)
- Pipedrive: [Visibility and permissions overview](https://support.pipedrive.com/en/article/visibility-and-permissions-overview) · [Permission sets](https://support.pipedrive.com/en/article/permission-sets) · [Visibility groups](https://support.pipedrive.com/en/article/visibility-groups)
- TeleCRM: [User management](https://devweb.telecrm.in/features/user-management) · [Admin LMS: filters and permission templates](https://lms.telecrm.in/telecrm/create--share-filters-co20ch5tp15)
- OWASP: [A01:2025 Broken Access Control](https://owasp.org/Top10/2025/A01_2025-Broken_Access_Control/) · [IDOR Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html) · [Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)
- Multi-tenancy: [AWS: SaaS multi-tenant PostgreSQL decision matrix](https://docs.aws.amazon.com/prescriptive-guidance/latest/saas-multitenant-managed-postgresql/matrix.html) · [AWS: Multi-tenant data isolation with PostgreSQL RLS](https://aws.amazon.com/blogs/database/multi-tenant-data-isolation-with-postgresql-row-level-security) · [PlanetScale: Approaches to tenancy in Postgres](https://dev.to/planetscale/approaches-to-tenancy-in-postgres-2m83)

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
- Team/hierarchy visibility ("my team's leads"), like Salesforce's role hierarchy and HubSpot's "team" scope
- Read-only fields (Zoho offers edit / view / hide; this app has hide)
- Email invitations and forced password change on first login (members are currently added with a temporary password), refresh tokens with revocation, persistent rate limiting
- Permission templates for more modules (contacts, deals, reports)
