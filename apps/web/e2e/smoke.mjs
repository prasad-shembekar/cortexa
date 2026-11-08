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

  console.log('Browser smoke journeys passed: authentication forms, registration navigation, and protected AI/search routes.');
} finally {
  await browser.close();
}
