const ipCache = new Map();

// SSO 管理员（2026-12-31 加固）：会话 cookie 签名，管理操作只认 SSO 管理员
const SSO_CALLBACK = 'https://message.0515364.xyz/__sso/callback';
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function signAt(env, username, exp) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SSO_SECRET||''), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(username + '.' + exp)));
}
async function isAdmin(req, env) {
  const m = (req.headers.get('Cookie')||'').match(/(?:^|;\s*)message_admin=([^;]+)/);
  if (!m) return false;
  const [u, exp, sig] = decodeURIComponent(m[1]).split('.');
  return !!u && Number(exp) > Date.now() && (await signAt(env, u, exp)) === sig;
}
function corsHeaders(req) {
  const origin = req?.headers.get('Origin') || '';
  const ok = origin === 'https://0515364.xyz' || /^https:\/\/[a-z0-9-]+\.0515364\.xyz$/.test(origin);
  return {
    ...(ok ? {'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Vary': 'Origin'} : {}),
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS,PATCH',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}


export default {
  async fetch(request, env) {
    const bucket = env.BUCKET;
    const url = new URL(request.url);
    const clientIP = request.headers.get('CF-Connecting-IP') || 'unknown';

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders(request) });
    }

    if (url.pathname === '/__sso/login') {
      const state = crypto.randomUUID();
      const ret = url.searchParams.get('return') || 'https://0515364.xyz/pages/message.html';
      const target = 'https://sso.0515364.xyz/authorize?client_id=message&redirect_uri=' +
        encodeURIComponent(SSO_CALLBACK) + '&state=' + state;
      return new Response(null, { status: 302, headers: { Location: target,
        'Set-Cookie': 'message_state=' + state + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600',
        'X-Return': ret } });
    }
    if (url.pathname === '/__sso/callback') {
      const state = url.searchParams.get('state'), code = url.searchParams.get('code');
      const cookieState = ((request.headers.get('Cookie')||'').match(/(?:^|;\s*)message_state=([^;]+)/)||[])[1];
      if (!state || state !== cookieState || !code) return new Response('登录校验失败', { status: 400 });
      let d = {};
      try {
        const doFetch = env.SSO && env.SSO.fetch ? env.SSO.fetch.bind(env.SSO) : fetch;
        const r = await doFetch('https://sso.0515364.xyz/oauth/token', { method: 'POST',
          headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ code, client_id: 'message', client_secret: env.SSO_SECRET, redirect_uri: SSO_CALLBACK }) });
        d = await r.json().catch(() => ({})); if (!r.ok) d = {};
      } catch { d = {}; }
      if (!d.user) return new Response('登录失败', { status: 401 });
      if (d.user.role !== 'admin') return new Response('只有管理员可以管理留言', { status: 403 });
      const exp = Date.now() + 30*864e5;
      const sess = d.user.username + '.' + exp + '.' + await signAt(env, d.user.username, exp);
      return new Response(null, { status: 302, headers: {
        Location: 'https://0515364.xyz/pages/message.html',
        'Set-Cookie': 'message_admin=' + sess + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + (30*86400) } });
    }
    if (url.pathname === '/__sso/me') {
      return jsonResponse({ admin: await isAdmin(request, env) }, request);
    }
    if (url.pathname === '/__sso/logout') {
      return new Response(null, { status: 204, headers: { ...corsHeaders(request),
        'Set-Cookie': 'message_admin=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' } });
    }

    if (request.method === 'GET') {
      const page = parseInt(url.searchParams.get('page') || '1');
      const limit = parseInt(url.searchParams.get('limit') || '20');
      const list = await bucket.list();
      const messages = [];

      for (const obj of list.objects) {
        const res = await bucket.get(obj.key);
        if (res) {
          const text = await res.text();
          try {
            const item = JSON.parse(text);
            item._key = obj.key;
            messages.push(item);
          } catch (_) {}
        }
      }

      messages.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      const start = (page - 1) * limit;
      const end = start + limit;

      return jsonResponse({
        total: messages.length,
        page,
        limit,
        messages: messages.slice(start, end)
      }, request);
    }

    if (request.method === 'POST') {
      const now = Date.now();
      const recent = ipCache.get(clientIP) || [];
      const filtered = recent.filter(ts => now - ts < 60000);
      if (filtered.length >= 5) return new Response('Too Many Requests', { status: 429 });
      filtered.push(now);
      ipCache.set(clientIP, filtered);

      const data = await request.json().catch(() => null);
      if (!data?.name || !data?.message) {
        return new Response('Invalid input', { status: 400 });
      }

      const key = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      const record = {
        name: data.name.slice(0, 100),
        message: data.message.slice(0, 1000),
        timestamp: Date.now(),
        replies: []
      };

      await bucket.put(key, JSON.stringify(record));
      return jsonResponse({ success: true }, request);
    }

    if (request.method === 'DELETE') {
      if (!(await isAdmin(request, env))) return new Response('Forbidden', { status: 403, headers: corsHeaders(request) });
      const { key } = await request.json().catch(() => ({}));
      if (!key) return new Response('Missing key', { status: 400 });

      await bucket.delete(key);
      return jsonResponse({ deleted: key }, request);
    }

    if (request.method === 'PATCH') {
      if (!(await isAdmin(request, env))) return new Response('Forbidden', { status: 403, headers: corsHeaders(request) });
      const data = await request.json().catch(() => ({}));
      if (!data.key) return new Response('Missing key', { status: 400 });

      const res = await bucket.get(data.key);
      if (!res) return new Response('Not Found', { status: 404 });

      const text = await res.text();
      const record = JSON.parse(text);

      // 添加回复
      if (data.name && data.message) {
        record.replies = record.replies || [];
        record.replies.push({
          name: data.name.slice(0, 100),
          message: data.message.slice(0, 1000),
          timestamp: Date.now()
        });
      }

      // 删除回复
      if (typeof data.delete_reply === 'number') {
        if (Array.isArray(record.replies) && data.delete_reply >= 0) {
          record.replies.splice(data.delete_reply, 1);
        }
      }

      // 修改回复
      if (data.update_reply && typeof data.update_reply.index === 'number' && data.update_reply.message) {
        if (Array.isArray(record.replies) && record.replies[data.update_reply.index]) {
          record.replies[data.update_reply.index].message = data.update_reply.message.slice(0, 1000);
        }
      }

      await bucket.put(data.key, JSON.stringify(record));
      return jsonResponse({ updated: data.key }, request);
    }

    return new Response('Method Not Allowed', { status: 405 });
  }
};

function jsonResponse(data, req) {
  return new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json', ...corsHeaders(req) }
  });
}