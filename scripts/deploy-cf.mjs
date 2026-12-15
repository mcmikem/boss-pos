// Deploy to Cloudflare with the current git commit baked into the Worker.
//
// Why: /api/version is how the till's "Update available" banner tells
// "server has a newer build" from "already newest". On Vercel/Render the
// platform sets VERCEL_GIT_COMMIT_SHA; on Cloudflare nothing does, so the
// endpoint answered "dev" and the banner could never fire there. Wrangler's
// --define substitutes process.env.VERCEL_GIT_COMMIT_SHA at bundle time with
// exactly the commit the client bundle was built from (vite's buildCommit()
// reads the same git HEAD), so both sides compare the same 7-char stamp.
//
// A plain `wrangler deploy` still works — it just reports "dev" and the
// banner stays quiet while the service worker's autoUpdate path applies
// new builds on reload.
import { execFileSync } from 'node:child_process';

function resolveCommit() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA;
  if (process.env.RENDER_GIT_COMMIT) return process.env.RENDER_GIT_COMMIT;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

const sha = resolveCommit();
const args = ['wrangler', 'deploy'];
if (sha) {
  args.push('--define', `process.env.VERCEL_GIT_COMMIT_SHA:"${sha}"`);
  console.log(`Deploying boss-pos at ${sha.slice(0, 7)} (baked into /api/version)`);
} else {
  console.warn('No git commit resolved — deploying without a build stamp (/api/version will report "dev")');
}

try {
  execFileSync('npx', args, { stdio: 'inherit', shell: process.platform === 'win32' });
} catch (err) {
  process.exit(err.status ?? 1);
}
