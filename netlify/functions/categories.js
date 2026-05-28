// Netlify Function: Categories API using Supabase
// Methods:
//  - GET:    returns categories as a flat array of strings
//  - POST:   replaces/updates categories

function json(body, init={}){
  return new Response(JSON.stringify(body), {
    headers: {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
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
    if (req.method === 'GET') {
      const res = await fetch(`${supabaseUrl}/rest/v1/categories?select=name&order=name.asc`, {
        headers: commonHeaders,
        cache: 'no-store'
      });
      if (!res.ok) {
        throw new Error(`Supabase GET categories error: ${res.statusText} (${res.status})`);
      }
      const rawData = await res.json();
      const data = Array.isArray(rawData) ? rawData.map(c => c.name) : [];
      return json({ ok: true, data });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(()=>null);
      if (!body || !Array.isArray(body)) {
        return json({ ok: false, error: 'Expected an array of category names' }, { status: 400 });
      }

      // Clean and deduplicate names
      const names = [...new Set(body.map(name => String(name || '').trim()).filter(Boolean))];

      // 1. Delete categories not in the list
      let deleteUrl = `${supabaseUrl}/rest/v1/categories`;
      if (names.length > 0) {
        const encodedNames = names.map(name => `"${name.replace(/"/g, '""')}"`).join(',');
        deleteUrl += `?name=not.in.(${encodeURIComponent(encodedNames)})`;
      }
      const deleteRes = await fetch(deleteUrl, {
        method: 'DELETE',
        headers: commonHeaders
      });
      if (!deleteRes.ok) {
        throw new Error(`Supabase DELETE unused categories error: ${await deleteRes.text()}`);
      }

      // 2. Upsert the list
      if (names.length > 0) {
        const upsertPayload = names.map(name => ({ name }));
        const upsertRes = await fetch(`${supabaseUrl}/rest/v1/categories`, {
          method: 'POST',
          headers: {
            ...commonHeaders,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates'
          },
          body: JSON.stringify(upsertPayload)
        });
        if (!upsertRes.ok) {
          throw new Error(`Supabase POST upsert categories error: ${await upsertRes.text()}`);
        }
      }

      return json({ ok: true });
    }

    return json({ ok: false, error: 'Method not allowed' }, { status: 405 });
  } catch (e) {
    return json({ ok: false, error: String(e && e.message || e) }, { status: 500 });
  }
}
