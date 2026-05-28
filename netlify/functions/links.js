// Netlify Function: Custom Links API using Supabase
// Methods:
//  - GET:    returns all custom links
//  - POST:   upsert a single link (id, name, url, sort_order)
//  - DELETE: deletes a single link by id

function json(body, init = {}) {
  return new Response(JSON.stringify(body), {
    headers: {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
      'cache-control': 'no-store, no-cache, must-revalidate',
      'pragma': 'no-cache',
      'expires': '0',
      ...init.headers
    },
    status: init.status || 200
  });
}

export default async function handler(req) {
  if (req.method === 'OPTIONS') return json({ ok: true });

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return json({ ok: false, error: 'Supabase credentials are not configured.' }, { status: 500 });
  }

  const commonHeaders = {
    'apikey': supabaseKey,
    'Authorization': `Bearer ${supabaseKey}`
  };

  try {
    // GET: return all links ordered by sort_order
    if (req.method === 'GET') {
      const res = await fetch(`${supabaseUrl}/rest/v1/custom_links?select=*&order=sort_order.asc,created_at.asc`, {
        headers: commonHeaders,
        cache: 'no-store'
      });
      if (!res.ok) {
        throw new Error(`Supabase GET error: ${res.statusText} (${res.status})`);
      }
      const data = await res.json();
      return json({ ok: true, data });
    }

    // POST: upsert a single link
    if (req.method === 'POST') {
      const body = await req.json().catch(() => null);
      if (!body || !body.id || !body.name || !body.url) {
        return json({ ok: false, error: 'Missing required fields: id, name, url' }, { status: 400 });
      }

      const payload = {
        id: body.id,
        name: body.name,
        url: body.url,
        sort_order: typeof body.sort_order === 'number' ? body.sort_order : 0
      };

      const upsertRes = await fetch(`${supabaseUrl}/rest/v1/custom_links`, {
        method: 'POST',
        headers: {
          ...commonHeaders,
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-duplicates'
        },
        body: JSON.stringify(payload)
      });
      if (!upsertRes.ok) {
        throw new Error(`Supabase POST upsert error: ${await upsertRes.text()}`);
      }

      return json({ ok: true });
    }

    // DELETE: delete a single link by id
    if (req.method === 'DELETE') {
      let id = undefined;
      try {
        const url = new URL(req.url);
        id = url.searchParams.get('id') || id;
      } catch {}
      if (!id) {
        const body = await req.json().catch(() => null);
        id = body && body.id;
      }
      if (!id) return json({ ok: false, error: 'Missing id' }, { status: 400 });

      const deleteRes = await fetch(`${supabaseUrl}/rest/v1/custom_links?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: commonHeaders
      });
      if (!deleteRes.ok) {
        throw new Error(`Supabase DELETE error: ${await deleteRes.text()}`);
      }

      return json({ ok: true, message: 'Link deleted' });
    }

    return json({ ok: false, error: 'Method not allowed' }, { status: 405 });
  } catch (e) {
    return json({ ok: false, error: String(e && e.message || e) }, { status: 500 });
  }
}
