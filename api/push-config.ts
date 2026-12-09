/** GET /api/push-config – öffentlicher VAPID-Schlüssel für Push-Abos */
import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(_req: VercelRequest, res: VercelResponse) {
  const publicKey = process.env.VAPID_PUBLIC_KEY || null;
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ publicKey, configured: !!(publicKey && process.env.VAPID_PRIVATE_KEY) });
}
