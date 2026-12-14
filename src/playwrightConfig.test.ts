jest.mock('@playwright/test', () => ({
  defineConfig: (config: unknown) => config,
  devices: { 'Desktop Chrome': {} },
}));

describe('Playwright base URL', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
    delete process.env.PLAYWRIGHT_BASE_URL;
    delete process.env.HCC_ENV_URL;
    delete process.env.E2E_HCC_ENV_URL;
    delete process.env.E2E_BASE_URL;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('prefers the explicit proxy URL over the upstream HCC URL', async () => {
    process.env.PLAYWRIGHT_BASE_URL = 'https://stage.foo.redhat.com:1337/';
    process.env.HCC_ENV_URL = 'https://console.stage.redhat.com';
    expect((await import('../playwright.config')).default.use?.baseURL).toBe(
      'https://stage.foo.redhat.com:1337/'
    );
  });

  // These name the *upstream* console that the dev proxy forwards to, not a
  // target to test against. They are injected by the Konflux pipeline and are
  // never set on a developer machine, so treating them as fallbacks means they
  // can only take effect in CI - the one place where they are wrong. Resolving
  // to one of them points the browser at stage running the already-deployed
  // bundle, so the suite silently stops exercising the image the pipeline just
  // built. Fall through to the local default instead, which fails loudly.
  it.each([
    ['HCC_ENV_URL', 'https://console.stage.redhat.com'],
    ['E2E_HCC_ENV_URL', 'https://example.test'],
    ['E2E_BASE_URL', 'https://example.test:1337'],
  ])('ignores %s and does not use it as a fallback', async (name, url) => {
    process.env[name] = url;
    expect((await import('../playwright.config')).default.use?.baseURL).toBe(
      'http://localhost:1337'
    );
  });

  it('defaults to localhost', async () => {
    expect((await import('../playwright.config')).default.use?.baseURL).toBe(
      'http://localhost:1337'
    );
  });
});
