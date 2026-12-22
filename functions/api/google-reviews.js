export function onRequestGet({ request, env }) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff'
  };
  const host = new URL(request.url);
  const origin = request.headers.get('Origin');
  const sameSite = request.headers.get('Sec-Fetch-Site');
  const send = (payload, status = 200) => new Response(JSON.stringify(payload), { status, headers });
  if (!['ggproduzioni.it', 'www.ggproduzioni.it'].includes(host.hostname) ||
      (origin && origin !== host.origin) || (sameSite && sameSite !== 'same-origin')) {
    return send({ state: 'pending' }, 403);
  }
  // This is a website-restricted browser key, not a server-side credential.
  const key = env.GOOGLE_MAPS_WIDGET_BROWSER_KEY;
  if (!/^AIza[A-Za-z0-9_-]{35}$/.test(key || '')) return send({ state: 'pending' });
  return send({ state: 'widget', key, place: 'ChIJS1CArhK4giURNAXjn9WrKlg' });
}
