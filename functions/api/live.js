// Pages Functions entry (used if this repo is ever built by Cloudflare Git
// integration instead of direct upload). Logic mirrors _worker.js.
import { handleLive } from '../../_worker.js';
export async function onRequest({ request, env }) {
  return handleLive(request, env);
}
