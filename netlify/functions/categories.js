// Netlify Function: Categories API (GET returns categories, POST replaces the list)
// Storage: Netlify Blobs via npm package for local + prod compatibility

import { getStore } from '@netlify/blobs';

const STORE_NAME = 'rpd_store_v1';
const KEY = 'categories.json';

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
  try {
    const store = getStore(STORE_NAME);
    if (req.method === 'GET') {
      const data = await store.get(KEY, { type: 'json' });
      return json({ ok: true, data: Array.isArray(data) ? data : [] });
    }
    if (req.method === 'POST') {
      const body = await req.json().catch(()=>null);
      if (!body || !Array.isArray(body)) return json({ ok:false, error:'Expected an array' }, { status: 400 });
      // Persist as JSON to avoid stringifying to "[object Object]"
      await store.setJSON(KEY, body);
      return json({ ok: true });
    }
    return json({ ok:false, error:'Method not allowed' }, { status: 405 });
  } catch (e) {
    return json({ ok:false, error: String(e && e.message || e) }, { status: 500 });
  }
}
