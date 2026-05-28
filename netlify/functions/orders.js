// Netlify Function: Orders API using Supabase
// Methods:
//  - GET:  Returns list of orders
//  - POST: Inserts a new order OR updates status of an existing order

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
      const res = await fetch(`${supabaseUrl}/rest/v1/orders?select=*&order=created_at.desc`, {
        headers: commonHeaders,
        cache: 'no-store'
      });
      if (!res.ok) {
        throw new Error(`Supabase GET orders error: ${await res.text()}`);
      }
      const data = await res.json();
      const formatted = data.map(o => ({
        id: o.id,
        ts: o.created_at ? Date.parse(o.created_at) : Date.now(),
        total: Number(o.total || 0),
        status: o.status || 'new',
        address: o.address,
        items: o.items,
        customer: {
          name: o.customer_name,
          email: o.customer_email,
          phone: o.customer_phone
        }
      }));
      return json({ ok: true, data: formatted });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(()=>null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, error: 'Expected order payload' }, { status: 400 });
      }

      // Handle order status update action from Admin
      if (body.action === 'updateStatus') {
        const { id, status } = body;
        if (!id || !status) {
          return json({ ok: false, error: 'Missing order id or status' }, { status: 400 });
        }

        const updateRes = await fetch(`${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: {
            ...commonHeaders,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ status })
        });

        if (!updateRes.ok) {
          throw new Error(`Supabase PATCH order status error: ${await updateRes.text()}`);
        }

        return json({ ok: true, message: 'Order status updated' });
      }

      // Default behavior: Insert new order
      const payload = {
        id: body.id || ('ORD-' + Date.now()),
        customer_name: body.customer?.name || null,
        customer_email: body.customer?.email || null,
        customer_phone: body.customer?.phone || null,
        total: Number(body.total),
        status: body.status || 'new',
        address: body.address || null,
        items: body.items || null
      };

      const insertRes = await fetch(`${supabaseUrl}/rest/v1/orders`, {
        method: 'POST',
        headers: {
          ...commonHeaders,
          'Content-Type': 'application/json',
          'Prefer': 'return=representation'
        },
        body: JSON.stringify(payload)
      });

      if (!insertRes.ok) {
        throw new Error(`Supabase POST order error: ${await insertRes.text()}`);
      }

      return json({ ok: true });
    }

    return json({ ok: false, error: 'Method not allowed' }, { status: 405 });
  } catch (e) {
    return json({ ok: false, error: String(e && e.message || e) }, { status: 500 });
  }
}
