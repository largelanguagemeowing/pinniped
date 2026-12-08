// A test run needs a deployment; the config itself loads without one, for tools that read it (knip).
export default function globalSetup() {
  if (!process.env.PLAYWRIGHT_BASE_URL?.trim()) {
    throw new Error(
      'Missing PLAYWRIGHT_BASE_URL. Copy .env.e2e.example to .env.e2e and set the deployment URL.'
    );
  }
}
