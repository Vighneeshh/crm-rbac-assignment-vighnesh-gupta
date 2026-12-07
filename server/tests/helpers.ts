import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/db';
import { seed, DEMO_PASSWORD } from '../prisma/seed-data';

export const app = createApp();
export { prisma };

export async function resetDb() {
  await seed(prisma);
}

export async function login(email: string) {
  const res = await request(app).post('/api/auth/login').send({ email, password: DEMO_PASSWORD });
  if (res.status !== 200) throw new Error(`Login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token as string;
}

/** Small wrapper so tests read like "as(asha).get('/api/leads')". */
export function as(token: string) {
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  return {
    get: (url: string) => auth(request(app).get(url)),
    post: (url: string, body?: object) => auth(request(app).post(url)).send(body),
    put: (url: string, body?: object) => auth(request(app).put(url)).send(body),
    patch: (url: string, body?: object) => auth(request(app).patch(url)).send(body),
    delete: (url: string) => auth(request(app).delete(url)),
  };
}

export async function userId(email: string) {
  return (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
}

export async function templateId(orgSlug: string, name: string) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { slug: orgSlug } });
  return (await prisma.permissionTemplate.findFirstOrThrow({ where: { orgId: org.id, name } })).id;
}
