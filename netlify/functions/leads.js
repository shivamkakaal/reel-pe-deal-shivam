// Netlify Function: Leads API using Supabase
// Methods:
//  - GET:  Returns list of leads
//  - POST: Inserts a new lead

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
      const res = await fetch(`${supabaseUrl}/rest/v1/leads?select=*&order=created_at.desc`, {
        headers: commonHeaders,
        cache: 'no-store'
      });
      if (!res.ok) {
        throw new Error(`Supabase GET leads error: ${await res.text()}`);
      }
      const data = await res.json();
      const formatted = data.map(l => ({
        id: l.id,
        name: l.name,
        email: l.email,
        phone: l.phone,
        source: l.source,
        ts: l.created_at ? Date.parse(l.created_at) : Date.now()
      }));
      return json({ ok: true, data: formatted });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(()=>null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, error: 'Expected lead object' }, { status: 400 });
      }

      const payload = {
        name: body.name || null,
        email: body.email || null,
        phone: body.phone || null,
        source: body.source || 'welcome'
      };

      const insertRes = await fetch(`${supabaseUrl}/rest/v1/leads`, {
        method: 'POST',
        headers: {
          ...commonHeaders,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify(payload)
      });

      if (!insertRes.ok) {
        throw new Error(`Supabase POST lead error: ${await insertRes.text()}`);
      }

      return json({ ok: true });
    }

    return json({ ok: false, error: 'Method not allowed' }, { status: 405 });
  } catch (e) {
    return json({ ok: false, error: String(e && e.message || e) }, { status: 500 });
  }
}
