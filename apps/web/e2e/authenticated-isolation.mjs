import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH);
const web = new URL(process.env.WEB_BASE_URL ?? 'http://localhost:3000');
const api = (process.env.API_BASE_URL ?? `${web.origin}/v1`).replace(/\/$/, '');
const fixture = process.env.CORTEXA_CREATE_FIXTURES === '1';
if (fixture && (web.hostname !== 'localhost' || new URL(api).hostname !== 'localhost')) {
  throw new Error('Automatic fixture creation requires local test servers.');
}
const run = randomUUID().slice(0, 12);
const emails = fixture ? [`owner-${run}@example.test`, `member-${run}@example.test`] :
  [process.env.CORTEXA_OWNER_EMAIL, process.env.CORTEXA_MEMBER_EMAIL];
const password = fixture ? `Test!${randomUUID()}` : process.env.CORTEXA_TEST_PASSWORD;
assert.ok(emails.every(Boolean) && emails[0] !== emails[1] && password, 'Provide two dedicated test users.');

async function call(path, { token, workspace, method = 'GET', body, expected = [200, 201, 202, 204] } = {}) {
  const result = await fetch(api + path, {
    method,
    headers: { Origin: web.origin, ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(workspace ? { 'X-Workspace-Id': workspace } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.ok(expected.includes(result.status), `${method} ${path} returned ${result.status}`);
  if (token) assert.match(result.headers.get('cache-control') ?? '', /\bno-store\b/);
  if (result.status < 300 && result.status !== 204) return (await result.json()).data;
}

const browser = await chromium.launch();
try {
  if (fixture) {
    for (const [index, email] of emails.entries()) {
      await call('/auth/register', { method: 'POST', body: { email, password, displayName: `Browser user ${index}` } });
    }
  }
  const actors = [];
  for (const email of emails) {
    const page = await browser.newPage();
    await page.goto(new URL('/login', web).href);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    const [response] = await Promise.all([
      page.waitForResponse((reply) => new URL(reply.url()).pathname === '/v1/auth/login' && reply.request().method() === 'POST'),
      page.getByRole('button', { name: 'Sign in' }).click(),
    ]);
    assert.ok(response.ok(), 'Interactive login failed.');
    await page.waitForURL('**/dashboard');
    const { data } = await response.json();
    actors.push({ page, token: data.accessToken });
  }
  const [owner, member] = actors;
  const note = (title) => ({ title, visibility: 'PRIVATE', type: 'NOTE' });
  const personal = await call('/content', { token: owner.token, method: 'POST', body: note('Private ' + run) });
  await call(`/content/${personal.id}`, { token: member.token, expected: [404] });
  const org = await call('/organizations', { token: owner.token, method: 'POST', body: { name: 'Browser team ' + run } });
  const workspace = org.workspaces[0].id;
  const team = await call('/content', { token: owner.token, workspace, method: 'POST', body: note('Team source ' + run) });
  await call(`/content/${team.id}`, { token: member.token, workspace, expected: [404] });

  const invitation = await call(`/organizations/${org.id}/invitations`, {
    token: owner.token, method: 'POST', body: { email: emails[1], role: 'MEMBER' },
  });
  await call('/organizations/invitations/accept', {
    token: member.token, method: 'POST', body: { token: invitation.invitationToken },
  });
  // Confirm membership through the API before testing the browser refresh flow.
  await call(`/content/${team.id}`, { token: member.token, workspace });
  await member.page.evaluate((selected) => sessionStorage.setItem('cortexa.active-workspace', selected), workspace);
  const [opened] = await Promise.all([
    // Full navigation clears the in-memory access token. The client retries after
    // refreshing its HttpOnly session; ignore only the initial authentication challenge.
    member.page.waitForResponse((reply) => new URL(reply.url()).pathname === `/v1/content/${team.id}` &&
      reply.request().method() === 'GET' && reply.status() !== 401),
    member.page.goto(new URL(`/information/${team.id}`, web).href),
  ]);
  assert.ok(opened.ok(), `A current member could not open team content (HTTP ${opened.status()}).`);
  assert.equal(await opened.request().headerValue('x-workspace-id'), workspace);
  assert.equal((await opened.json()).data.id, team.id);
  const members = await call(`/organizations/${org.id}/members`, { token: owner.token });
  const target = members.find(({ user }) => user.email === emails[1]);
  assert.ok(target, 'The accepted membership was not returned.');
  await call(`/organizations/${org.id}/members/${target.id}`, { token: owner.token, method: 'DELETE' });
  await call(`/content/${team.id}`, { token: member.token, workspace, expected: [404] });
  await call('/search?q=Team', { token: member.token, workspace, expected: [404] });
  console.log('Two authenticated browsers verified personal, team and revoked access over the real API.');
} finally {
  await browser.close();
}
