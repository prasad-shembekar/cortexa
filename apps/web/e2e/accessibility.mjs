const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH);
const axeModule = await import(process.env.AXE_PLAYWRIGHT_MODULE_PATH);
const AxeBuilder = axeModule.default ?? axeModule.AxeBuilder;

if (!AxeBuilder) {
  throw new Error('Could not load @axe-core/playwright AxeBuilder');
}

const baseUrl = process.env.WEB_BASE_URL ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();

try {
  const page = await context.newPage();

  const routes = [
    { path: '/login', heading: 'Sign in' },
    { path: '/register', heading: 'Create your account' },
  ];

  for (const route of routes) {
    await page.goto(`${baseUrl}${route.path}`);
    await page.getByRole('heading', { name: route.heading }).waitFor();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    if (results.violations.length > 0) {
      const details = results.violations
        .map((violation) => {
          const nodes = violation.nodes
            .map((node) => `  - ${node.target.join(', ')}: ${node.failureSummary}`)
            .join('\n');

          return `[${violation.impact}] ${violation.id}: ${violation.help}\n${nodes}`;
        })
        .join('\n\n');

      throw new Error(`Accessibility violations on ${route.path}:\n${details}`);
    }

    console.log(`Accessibility checks passed for ${route.path}`);
  }
} finally {
  await context.close();
  await browser.close();
}
