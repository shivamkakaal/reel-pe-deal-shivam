// Netlify Function: Auth API using Supabase
// Methods:
//  - POST: Actions: 'signup', 'login', 'reset'

function json(body, init={}){
  return new Response(JSON.stringify(body), {
    headers: {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-allow-methods': 'POST, OPTIONS',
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
    if (req.method === 'POST') {
      const body = await req.json().catch(()=>null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, error: 'Expected JSON object' }, { status: 400 });
      }

      const { action, email, name, phone } = body;
      if (!action) {
        return json({ ok: false, error: 'Missing action' }, { status: 400 });
      }

      if (action === 'signup') {
        if (!name || !phone) {
          return json({ ok: false, error: 'Missing name or phone' }, { status: 400 });
        }

        const cleanPhone = phone.trim();
        const cleanName = name.trim();
        // If email is empty, generate a unique placeholder based on the phone number
        const cleanEmail = email && email.trim() ? email.trim().toLowerCase() : `${cleanPhone}@reelpedeal.placeholder`;

        // Check if user already exists by email or phone
        const checkRes = await fetch(`${supabaseUrl}/rest/v1/users?or=(email.eq.${encodeURIComponent(cleanEmail)},phone.eq.${encodeURIComponent(cleanPhone)})&select=email,phone`, {
          headers: commonHeaders
        });
        if (!checkRes.ok) {
          throw new Error(`Supabase check user error: ${await checkRes.text()}`);
        }
        const existing = await checkRes.json();
        if (existing && existing.length > 0) {
          const matched = existing[0];
          if (matched.phone === cleanPhone) {
            return json({ ok: false, error: 'An account with this phone number already exists.' });
          }
          return json({ ok: false, error: 'An account with this email already exists.' });
        }

        // Insert new user
        const insertRes = await fetch(`${supabaseUrl}/rest/v1/users`, {
          method: 'POST',
          headers: {
            ...commonHeaders,
            'Content-Type': 'application/json',
            'Prefer': 'return=representation'
          },
          body: JSON.stringify({
            email: cleanEmail,
            name: cleanName,
            phone: cleanPhone,
            password_hash: 'passwordless'
          })
        });

        if (!insertRes.ok) {
          throw new Error(`Supabase insert user error: ${await insertRes.text()}`);
        }

        return json({ ok: true, user: { name: cleanName, email: cleanEmail, phone: cleanPhone } });
      }

      if (action === 'login') {
        const identifier = (email || phone || '').trim().toLowerCase();
        if (!identifier) {
          return json({ ok: false, error: 'Missing phone number or email' }, { status: 400 });
        }

        // Match either email or phone
        const query = `or=(email.eq.${encodeURIComponent(identifier)},phone.eq.${encodeURIComponent(identifier)})`;
        const userRes = await fetch(`${supabaseUrl}/rest/v1/users?${query}&select=name,email,phone`, {
          headers: commonHeaders
        });
        if (!userRes.ok) {
          throw new Error(`Supabase login user error: ${await userRes.text()}`);
        }
        const users = await userRes.json();
        if (!users || users.length === 0) {
          return json({ ok: false, error: 'No account found with this phone number or email.' });
        }

        const user = users[0];
        return json({
          ok: true,
          user: {
            name: user.name,
            email: user.email,
            phone: user.phone
          }
        });
      }

      if (action === 'reset') {
        return json({ ok: false, error: 'Password reset is obsolete.' }, { status: 400 });
      }

      return json({ ok: false, error: 'Invalid action' }, { status: 400 });
    }

    return json({ ok: false, error: 'Method not allowed' }, { status: 405 });
  } catch (e) {
    return json({ ok: false, error: String(e && e.message || e) }, { status: 500 });
  }
}
