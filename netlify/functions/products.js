// Netlify Function: Products API
// Methods:
//  - GET:    returns products list
//  - POST:   replaces entire list (legacy behavior)
//  - DELETE: deletes a single product by id
// Storage: Netlify Blobs via npm package for local + prod compatibility

import { getStore } from '@netlify/blobs';

const STORE_NAME = 'rpd_store_v1';
const KEY = 'products.json';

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
  try {
    const store = getStore(STORE_NAME);
    if (req.method === 'GET') {
      // Robust read: try JSON first, then fallback to text and parse
      let data = [];
      try {
        const j = await store.get(KEY, { type: 'json' });
        if (Array.isArray(j)) data = j; else if (j && typeof j === 'object') data = []; else data = [];
      } catch (_) {
        try {
          const t = await store.get(KEY, { type: 'text' });
          if (typeof t === 'string' && t.trim()) {
            try {
              const parsed = JSON.parse(t);
              data = Array.isArray(parsed) ? parsed : [];
            } catch {
              // If old bad value like "[object Object]", treat as empty and repair below on next write
              data = [];
            }
          } else {
            data = [];
          }
        } catch {}
      }
      return json({ ok: true, data });
    }
    if (req.method === 'POST') {
      const body = await req.json().catch(()=>null);
      if (!body || !Array.isArray(body)) return json({ ok:false, error:'Expected an array' }, { status: 400 });
      // Persist as JSON to avoid stringifying to "[object Object]"
      await store.setJSON(KEY, body);
      return json({ ok: true });
    }
    if (req.method === 'DELETE') {
      // Admin-protected via Netlify Basic Auth headers (see netlify.toml)
      // Accept id via query param or JSON body
      let id = undefined;
      try {
        const url = new URL(req.url);
        id = url.searchParams.get('id') || id;
      } catch {}
      if (!id) {
        const body = await req.json().catch(()=>null);
        id = body && body.id;
      }
      if (!id) return json({ ok:false, error:'Missing id' }, { status: 400 });

      const list = (await store.get(KEY, { type: 'json' })) || [];
      if (!Array.isArray(list)) return json({ ok:false, error:'Corrupt store' }, { status: 500 });
      const before = list.length;
      const remaining = list.filter(p => String(p?.id) !== String(id));
      if (remaining.length === before) {
        // Not found but idempotent success
        return json({ ok: true, message: 'Product already deleted or not found' });
      }

      // Attempt Cloudinary deletion if configured and product image appears to be a Cloudinary URL
      try {
        const deletedItem = list.find(p => String(p?.id) === String(id));
        const img = deletedItem && deletedItem.image;
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
        const apiKey = process.env.CLOUDINARY_API_KEY;
        const apiSecret = process.env.CLOUDINARY_API_SECRET;
        if (img && cloudName && apiKey && apiSecret && /res\.cloudinary\.com/.test(img)) {
          // Derive public_id from URL (best-effort)
          // Example: https://res.cloudinary.com/<cloud>/image/upload/v1699999999/folder/name.jpg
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
            // Fire and forget
            fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, { method:'POST', body: form });
          }
        }
      } catch {}

      // Persist the updated list as JSON
      await store.setJSON(KEY, remaining);
      return json({ ok: true, message: 'Product deleted' });
    }
    return json({ ok:false, error:'Method not allowed' }, { status: 405 });
  } catch (e) {
    return json({ ok:false, error: String(e && e.message || e) }, { status: 500 });
  }
}
