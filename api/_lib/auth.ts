import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Einfache serverseitige PIN-Prüfung (Header "x-admin-pin" gegen ADMIN_PIN).
 * Gibt false zurück und sendet 401, wenn der PIN nicht passt.
 */
export function requireAdmin(req: VercelRequest, res: VercelResponse): boolean {
  const expected = process.env.ADMIN_PIN || process.env.VITE_ADMIN_PIN;
  if (!expected) {
    res.status(500).json({ error: 'ADMIN_PIN ist auf dem Server nicht gesetzt' });
    return false;
  }
  if (req.headers['x-admin-pin'] !== expected) {
    res.status(401).json({ error: 'Nicht autorisiert' });
    return false;
  }
  return true;
}

export function allowMethods(req: VercelRequest, res: VercelResponse, methods: string[]): boolean {
  if (!methods.includes(req.method ?? '')) {
    res.setHeader('Allow', methods.join(', '));
    res.status(405).json({ error: 'Method not allowed' });
    return false;
  }
  return true;
}
