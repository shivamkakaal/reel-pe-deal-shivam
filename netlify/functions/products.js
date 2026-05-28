// Netlify Function: Products API using Supabase
// Methods:
//  - GET:    returns products list
//  - POST:   replaces/updates products list
//  - DELETE: deletes a single product by id

function json(body, init={}){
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
    if (req.method === 'GET') {
      const res = await fetch(`${supabaseUrl}/rest/v1/products?select=*&order=created_at.asc`, {
        headers: commonHeaders,
        cache: 'no-store'
      });
      if (!res.ok) {
        throw new Error(`Supabase GET error: ${res.statusText} (${res.status})`);
      }
      const data = await res.json();
      return json({ ok: true, data });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(()=>null);
      if (!body || !Array.isArray(body)) {
        return json({ ok: false, error: 'Expected an array' }, { status: 400 });
      }

      // 1. Extract and upsert any categories first to avoid foreign key errors
      const categories = [...new Set(body.map(p => p.category).filter(Boolean))];
      if (categories.length > 0) {
        const catPayload = categories.map(name => ({ name }));
        const catRes = await fetch(`${supabaseUrl}/rest/v1/categories`, {
          method: 'POST',
          headers: {
            ...commonHeaders,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates'
          },
          body: JSON.stringify(catPayload)
        });
        if (!catRes.ok) {
          console.error('Failed to upsert categories:', await catRes.text());
        }
      }

      // 2. Delete products not in the new list (to emulate full overwrite)
      const ids = body.map(p => p.id).filter(Boolean);
      let deleteUrl = `${supabaseUrl}/rest/v1/products`;
      if (ids.length > 0) {
        const encodedIds = ids.map(id => `"${id.replace(/"/g, '""')}"`).join(',');
        deleteUrl += `?id=not.in.(${encodeURIComponent(encodedIds)})`;
      }
      const deleteRes = await fetch(deleteUrl, {
        method: 'DELETE',
        headers: commonHeaders
      });
      if (!deleteRes.ok) {
        throw new Error(`Supabase DELETE unused error: ${await deleteRes.text()}`);
      }

      // 3. Upsert the new list
      if (body.length > 0) {
        const upsertPayload = body.map(p => ({
          id: p.id,
          name: p.name,
          price: Number(p.price),
          mrp: p.mrp ? Number(p.mrp) : null,
          category: p.category || null,
          image: p.image || null,
          affiliate: p.affiliate || p.url || null,
          rating: p.rating ? Number(p.rating) : null,
          reviews: p.reviews ? Number(p.reviews) : null
        }));

        const upsertRes = await fetch(`${supabaseUrl}/rest/v1/products`, {
          method: 'POST',
          headers: {
            ...commonHeaders,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates'
          },
          body: JSON.stringify(upsertPayload)
        });
        if (!upsertRes.ok) {
          throw new Error(`Supabase POST upsert error: ${await upsertRes.text()}`);
        }
      }

      return json({ ok: true });
    }

    if (req.method === 'DELETE') {
      let id = undefined;
      try {
        const url = new URL(req.url);
        id = url.searchParams.get('id') || id;
      } catch {}
      if (!id) {
        const body = await req.json().catch(()=>null);
        id = body && body.id;
      }
      if (!id) return json({ ok: false, error: 'Missing id' }, { status: 400 });

      // Check if Cloudinary deletion is needed
      try {
        const pRes = await fetch(`${supabaseUrl}/rest/v1/products?id=eq.${encodeURIComponent(id)}&select=image`, {
          headers: commonHeaders
        });
        if (pRes.ok) {
          const list = await pRes.json();
          const img = list && list[0] && list[0].image;
          const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
          const apiKey = process.env.CLOUDINARY_API_KEY;
          const apiSecret = process.env.CLOUDINARY_API_SECRET;
          if (img && cloudName && apiKey && apiSecret && /res\.cloudinary\.com/.test(img)) {
            const m = img.match(/\/upload\/v\d+\/(.+)\.[a-zA-Z0-9]+(?:\?.*)?$/);
            const publicId = m ? m[1] : null;
            if (publicId) {
              const ts = Math.floor(Date.now()/1000);
              const toSign = `public_id=${publicId}&timestamp=${ts}${apiSecret}`;
              const sig = await (async ()=>{
                const enc = new TextEncoder();
                const data = enc.encode(toSign);
                const buf = await crypto.subtle.digest('SHA-1', data);
                return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
              })();
              const form = new URLSearchParams();
              form.set('public_id', publicId);
              form.set('timestamp', String(ts));
              form.set('api_key', apiKey);
              form.set('signature', sig);
              fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, { method:'POST', body: form });
            }
          }
        }
      } catch(cloudinaryErr) {
        console.error('Cloudinary deletion failed:', cloudinaryErr);
      }

      // Delete from Supabase
      const deleteRes = await fetch(`${supabaseUrl}/rest/v1/products?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: commonHeaders
      });
      if (!deleteRes.ok) {
        throw new Error(`Supabase DELETE error: ${await deleteRes.text()}`);
      }

      return json({ ok: true, message: 'Product deleted' });
    }

    return json({ ok: false, error: 'Method not allowed' }, { status: 405 });
  } catch (e) {
    return json({ ok: false, error: String(e && e.message || e) }, { status: 500 });
  }
}
