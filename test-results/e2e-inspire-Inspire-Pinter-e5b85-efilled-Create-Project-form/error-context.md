# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e/inspire.spec.js >> Inspire (Pinterest) >> connect, swipe, image failure + retry, swipe up lands on a prefilled Create Project form
- Location: e2e/inspire.spec.js:47:3

# Error details

```
Error: Set E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD or E2E_USERS_FILE
```

```
Error: ENOENT: no such file or directory, open '/Users/amareshparida/Documents/GitHub/Arviah/arviah-frontend/e2e/.results/e2e-state.json'
```

# Test source

```ts
  1   | import { execFileSync } from 'node:child_process';
  2   | import fs from 'node:fs';
  3   | import { test as base, expect } from '@playwright/test';
  4   | import { STATE_FILE, backendDir, backendEnv } from './env.js';
  5   | 
  6   | export { expect };
  7   | 
> 8   | export const state = () => JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      |                                          ^ Error: ENOENT: no such file or directory, open '/Users/amareshparida/Documents/GitHub/Arviah/arviah-frontend/e2e/.results/e2e-state.json'
  9   | 
  10  | /** JSON call against the E2E backend; never throws on HTTP errors. */
  11  | export async function api(method, path, { token, body, admin } = {}) {
  12  |   const headers = {};
  13  |   if (token) headers.authorization = `Bearer ${token}`;
  14  |   if (body !== undefined) headers['content-type'] = 'application/json';
  15  |   const res = await fetch(`${state().apiUrl}${path}`, {
  16  |     method,
  17  |     headers,
  18  |     body: body !== undefined ? JSON.stringify(body) : undefined,
  19  |   });
  20  |   const text = await res.text();
  21  |   let json = {};
  22  |   try {
  23  |     json = text ? JSON.parse(text) : {};
  24  |   } catch {
  25  |     json = { raw: text };
  26  |   }
  27  |   void admin;
  28  |   return { status: res.status, body: json };
  29  | }
  30  | 
  31  | /** Fresh login through the API, returning the stored-session object the app keeps in localStorage. */
  32  | export async function apiLogin(user) {
  33  |   const res = await api('POST', '/api/user/auth/login', { body: { type: 'email', email: user.email, password: user.password } });
  34  |   const data = res.body?.data;
  35  |   if (!data?.token) throw new Error(`Login failed for ${user.email}: ${res.status} ${res.body?.message}`);
  36  |   const userObj = data.user || data;
  37  |   return { ...userObj, token: data.token };
  38  | }
  39  | 
  40  | /** Signs the browser in the way authService.login does (mirah_session_user in localStorage). */
  41  | export async function signIn(page, user) {
  42  |   const session = await apiLogin(user);
  43  |   await page.goto('/login');
  44  |   await page.evaluate((s) => localStorage.setItem('mirah_session_user', JSON.stringify(s)), session);
  45  |   return session;
  46  | }
  47  | 
  48  | let adminTokenCache = null;
  49  | function adminCreds() {
  50  |   let email = process.env.E2E_ADMIN_EMAIL || '';
  51  |   let password = process.env.E2E_ADMIN_PASSWORD || '';
  52  |   const file = process.env.E2E_USERS_FILE;
  53  |   if ((!email || !password) && file && fs.existsSync(file)) {
  54  |     const m = /admin:[\s\S]*?email\s*:\s*(\S+)[\s\S]*?password\s*:\s*(\S+)/i.exec(fs.readFileSync(file, 'utf8'));
  55  |     if (m) [email, password] = [email || m[1], password || m[2]];
  56  |   }
  57  |   return { email, password };
  58  | }
  59  | 
  60  | export async function adminToken() {
  61  |   if (adminTokenCache) return adminTokenCache;
  62  |   const creds = adminCreds();
  63  |   if (!creds.email) throw new Error('Set E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD or E2E_USERS_FILE');
  64  |   const res = await api('POST', '/api/admin/auth/login', { body: creds });
  65  |   adminTokenCache = res.body?.data?.token ?? res.body?.token;
  66  |   if (!adminTokenCache) throw new Error(`Admin login failed: ${res.status}`);
  67  |   return adminTokenCache;
  68  | }
  69  | 
  70  | /** Promo codes must start with E2E<RUNID> so the backend cleanup removes them. */
  71  | export function promoCode(suffix) {
  72  |   return `E2E${state().runId.toUpperCase()}${suffix}`.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 40);
  73  | }
  74  | 
  75  | export async function createPromo(def) {
  76  |   const res = await api('POST', '/api/admin/promo-codes', { token: await adminToken(), body: { isActive: true, ...def } });
  77  |   if (res.status !== 201) throw new Error(`Promo create failed: ${res.status} ${res.body?.message}`);
  78  |   return res.body.data;
  79  | }
  80  | 
  81  | /** Inserts projects in given states for a seeded user (see mira-backend/e2e/web/seedProjects.ts). */
  82  | export function seedProjects(spec) {
  83  |   const out = execFileSync('node', ['-r', 'ts-node/register', 'e2e/web/seedProjects.ts', JSON.stringify(spec)], {
  84  |     cwd: backendDir(),
  85  |     env: backendEnv(state().runId),
  86  |     encoding: 'utf8',
  87  |   });
  88  |   return JSON.parse(out.trim().split('\n').filter((l) => l.startsWith('{')).pop());
  89  | }
  90  | 
  91  | /** Moves an E2E project to a status (see mira-backend/e2e/web/setProjectStatus.ts). */
  92  | export function setProjectStatus(projectId, status) {
  93  |   execFileSync('node', ['-r', 'ts-node/register', 'e2e/web/setProjectStatus.ts', JSON.stringify({ projectId, status })], {
  94  |     cwd: backendDir(),
  95  |     env: backendEnv(state().runId),
  96  |     encoding: 'utf8',
  97  |   });
  98  | }
  99  | 
  100 | /** Creates a fresh, verified user straight in the DB (no OTP) for tests that need their own account. */
  101 | export function createUser(kind) {
  102 |   const out = execFileSync(
  103 |     'node',
  104 |     ['-r', 'ts-node/register', '-e', `
  105 |       const f = require('./e2e/support/fixtures');
  106 |       f.createUser(${JSON.stringify(kind)}, { label: 'web-extra' })
  107 |         .then((u) => { process.stdout.write(JSON.stringify(u) + '\\n'); return f.closeDb(); })
  108 |         .catch((e) => { console.error(e.message); process.exit(1); });`],
```