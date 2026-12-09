const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export const formatEuro = (cents: number) => eur.format(cents / 100);

/** "3,33" / "3.33" / "3" → 333 Cent. Ungültig → null */
export function parseEuro(input: string): number | null {
  const s = input.trim().replace(/\s|€/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

/** Bereinigt die Eingabe zum PayPal.me-Namen (akzeptiert auch komplette Links). */
export function normalizePaypalMe(input: string): string {
  return input.trim().replace(/^https?:\/\//i, '').replace(/^(www\.)?paypal\.me\//i, '').replace(/\/.*$/, '').replace(/^@/, '');
}

/** PayPal.me-Link mit vorausgefülltem Betrag */
export function paypalLink(user: string, cents: number): string {
  const amount = (cents / 100).toFixed(2);
  return `https://paypal.me/${encodeURIComponent(user)}/${amount}EUR`;
}
