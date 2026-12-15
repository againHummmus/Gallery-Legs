// Forwards a request to the Art Institute of Chicago, the way vite.config.js does in
// development. Their servers sit behind Cloudflare, which turns away image requests
// that don't identify the client with the AIC-User-Agent header
// (https://api.artic.edu/docs/#authentication). A browser can't add that header
// itself, so the site asks this function, on its own domain, instead.

const DEFAULT_USER_AGENT = 'gallery-legs';

/**
 * @param context Pages Functions context
 * @param target  'https://api.artic.edu' or 'https://www.artic.edu'
 * @param prefix  the path this function is served under, e.g. '/aic-api'
 * @param cacheTtl seconds Cloudflare keeps a successful answer at its edge
 */
export async function proxyToAic({ request, env }, target, prefix, cacheTtl) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }

  const url = new URL(request.url);
  const upstream = new URL(url.pathname.slice(prefix.length) + url.search, target);

  // Only what the museum needs: no cookies, origin or referer of the visitor.
  const headers = new Headers({ 'AIC-User-Agent': env.AIC_USER_AGENT || DEFAULT_USER_AGENT });
  // Like the development proxy, the visitor's own User-Agent goes along.
  // Compression is left to the runtime.
  for (const name of ['user-agent', 'accept', 'accept-language', 'if-none-match', 'if-modified-since']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const response = await fetch(upstream, {
    method: request.method,
    headers,
    // Works are the same for everyone: keep them at the edge, so the museum is asked once.
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': cacheTtl, '404': 60, '500-599': 0 } },
  });

  const answer = new Response(response.body, response);
  for (const name of ['set-cookie', 'access-control-allow-origin']) answer.headers.delete(name);
  if (response.ok) answer.headers.set('Cache-Control', `public, max-age=${cacheTtl}`);
  return answer;
}
