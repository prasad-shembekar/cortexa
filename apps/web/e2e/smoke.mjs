const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH);

const baseUrl = process.env.WEB_BASE_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({ headless: true });

try {
  const page = await browser.newPage();

  await page.goto(`${baseUrl}/login`);
  await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  await page.getByLabel('Email').waitFor();
  await page.getByLabel('Password').waitFor();
  await page.getByRole('button', { name: 'Sign in' }).waitFor();

  const loginEmail = page.getByLabel('Email');
  const loginPassword = page.getByLabel('Password');
  if ((await loginEmail.getAttribute('required')) === null) {
    throw new Error('Login email must be required');
  }
  if ((await loginPassword.getAttribute('required')) === null) {
    throw new Error('Login password must be required');
  }

  await page.getByRole('link', { name: 'Create one' }).click();
  await page.waitForURL('**/register');
  await page.getByRole('heading', { name: 'Create your account' }).waitFor();
  await page.getByLabel('Name').waitFor();
  await page.getByLabel('Email').waitFor();
  await page.getByLabel('Password').waitFor();

  const registerPassword = page.getByLabel('Password');
  if ((await registerPassword.getAttribute('minlength')) !== '8') {
    throw new Error('Registration password must enforce the 8-character minimum');
  }

  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.waitForURL('**/login');

  for (const route of ['/search', '/assistant']) {
    await page.goto(`${baseUrl}${route}`);
    await page.waitForURL((url) =>
      url.pathname === '/login' && url.searchParams.get('redirect') === route,
    );
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
  }

  await page.route('**/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    let data = [];
    if (path === '/v1/auth/refresh') data = { accessToken: 'browser-fixture' };
    if (path === '/v1/auth/me') data = { sub: 'member', email: 'member@example.test', displayName: 'Member' };
    if (path === '/v1/organizations') {
      data = [{
        id: 'team', name: 'Test organization', members: [{ role: 'MEMBER' }],
        workspaces: [{ id: 'team-workspace', name: 'Research' }],
      }];
    }
    await route.fulfill({
      json: { success: true, data, meta: { total: 0, page: 1, limit: 20, totalPages: 0 } },
      headers: {
        'access-control-allow-origin': baseUrl,
        'access-control-allow-credentials': 'true',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'Authorization, Content-Type, X-Workspace-Id',
      },
    });
  });

  await page.goto(`${baseUrl}/information`);
  const workspace = page.getByLabel('Workspace', { exact: true });
  await workspace.getByRole('option', { name: 'Research' }).waitFor({ state: 'attached' });
  const contentRequest = (id) => page.waitForRequest((request) =>
    new URL(request.url()).pathname === '/v1/content'
      && request.method() === 'GET'
      && (request.headers()['x-workspace-id'] ?? '') === id,
  );
  await Promise.all([contentRequest('team-workspace'), workspace.selectOption('team-workspace')]);
  await workspace.getByRole('option', { name: 'Research' }).waitFor({ state: 'attached' });
  if (await workspace.inputValue() !== 'team-workspace') throw new Error('Workspace selection was lost across navigation.');
  await Promise.all([contentRequest(''), workspace.selectOption('')]);

  console.log('Browser smoke journeys passed, including personal and team workspace switching.');
} finally {
  await browser.close();
}
