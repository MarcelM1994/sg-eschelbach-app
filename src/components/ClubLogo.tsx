import { useState } from 'react';

const initials = (name: string) =>
  name.replace(/^(SV|TSV|FC|SG|SpG|VfB|VfL|FV|FVS|SC|TSG|SpVgg)\s+/i, '').replace(/[^A-Za-zÄÖÜäöü]/g, '').slice(0, 2).toUpperCase();

/** Vereinswappen (über /api/image?logo=…); ohne Wappen oder offline: Initialen */
export function ClubLogo({ id, name, size = 20, large = false, own = false, className = '' }: {
  id?: string | null; name: string; size?: number; large?: boolean; own?: boolean; className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (own) {
    return <img src="/icons/wappen.png" alt="" width={size} height={size} className={`inline-block shrink-0 object-contain ${className}`} style={{ width: size, height: size }} />;
  }
  if (!id || failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200 font-bold text-slate-600 ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(8, size * 0.38) }}
        aria-hidden
      >
        {initials(name)}
      </span>
    );
  }
  return (
    <img
      src={`/api/image?logo=${id}${large ? '&s=2' : ''}`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
