import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getStore } from '@netlify/blobs';
import { json, requireAuth } from './_shared/auth.mjs';

const STORE_NAME = 'resiter-indicadores';
const DATA_KEY = 'dashboard-data';

async function seedData() {
  const filePath = path.join(process.cwd(), 'data', 'dashboard-data.json');
  const file = await readFile(filePath, 'utf8');
  return JSON.parse(file);
}

function normalizeData(data) {
  if (!data || typeof data !== 'object') throw new Error('El JSON enviado no es válido.');
  if (!Array.isArray(data.indicators)) throw new Error('El JSON debe tener un arreglo indicators.');
  if (!Array.isArray(data.years)) throw new Error('El JSON debe tener un arreglo years.');
  if (!Array.isArray(data.months)) throw new Error('El JSON debe tener un arreglo months.');
  data.meta ||= {};
  data.entries ||= {};
  data.meta.updatedAt = new Date().toISOString();

  for (const year of data.years) {
    const yearKey = String(year);
    data.entries[yearKey] ||= {};
    for (const indicator of data.indicators) {
      if (!indicator.id || !indicator.name) throw new Error('Cada indicador debe tener id y name.');
      data.entries[yearKey][indicator.id] ||= {};
      for (const month of data.months) {
        const monthKey = String(month.id);
        data.entries[yearKey][indicator.id][monthKey] ||= { value: null, numerator: null, denominator: null, notes: '' };
      }
    }
  }
  return data;
}

export default async (request) => {
  const { error } = requireAuth(request);
  if (error) return error;

  const store = getStore({ name: STORE_NAME, consistency: 'strong' });

  if (request.method === 'GET') {
    let data = await store.get(DATA_KEY, { type: 'json' });
    if (!data) {
      data = normalizeData(await seedData());
      await store.setJSON(DATA_KEY, data);
    }
    return json({ data });
  }

  if (request.method === 'PUT') {
    try {
      const incoming = normalizeData(await request.json());
      await store.setJSON(DATA_KEY, incoming);
      return json({ ok: true, updatedAt: incoming.meta.updatedAt });
    } catch (error) {
      return json({ message: error.message || 'No fue posible guardar el JSON.' }, 400);
    }
  }

  if (request.method === 'DELETE') {
    await store.delete(DATA_KEY);
    return json({ ok: true });
  }

  return json({ message: 'Método no permitido.' }, 405);
};

export const config = {
  path: '/api/data'
};
