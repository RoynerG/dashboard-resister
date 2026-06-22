import { createToken, json } from './_shared/auth.mjs';

function safeCompare(a, b) {
  return String(a ?? '') === String(b ?? '');
}

export default async (request) => {
  if (request.method !== 'POST') {
    return json({ message: 'Método no permitido.' }, 405);
  }

  const adminPass = process.env.ADMIN_PASS;
  if (!adminPass) {
    return json({ message: 'Falta configurar ADMIN_PASS en las variables de entorno de Netlify.' }, 500);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ message: 'Solicitud inválida.' }, 400);
  }

  if (!safeCompare(body.password, adminPass)) {
    return json({ message: 'Contraseña incorrecta.' }, 401);
  }

  return json({ token: createToken(), expiresIn: 43200 });
};

export const config = {
  path: '/api/login'
};
