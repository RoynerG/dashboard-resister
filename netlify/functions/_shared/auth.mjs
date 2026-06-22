import crypto from 'node:crypto';

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

export function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function secret() {
  return process.env.SESSION_SECRET || 'dev-only-change-this-secret';
}

function sign(value) {
  return crypto.createHmac('sha256', secret()).update(value).digest('base64url');
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function createToken(payload = {}) {
  const body = Buffer.from(JSON.stringify({
    sub: 'admin',
    role: 'admin',
    exp: Date.now() + TOKEN_TTL_MS,
    ...payload
  })).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function verifyAuth(request) {
  const header = request.headers.get('authorization') || '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (!token || !token.includes('.')) return null;
  const [body, signature] = token.split('.');
  if (!safeEqual(signature, sign(body))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function requireAuth(request) {
  const auth = verifyAuth(request);
  if (!auth) return { error: json({ message: 'Sesión inválida o vencida. Vuelve a iniciar sesión.' }, 401) };
  return { auth };
}
