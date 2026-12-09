import type { Player } from '../lib/types';

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export function Avatar({ player, size = 40 }: { player: Pick<Player, 'name' | 'photo_url'>; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.38 };
  return player.photo_url ? (
    <img src={player.photo_url} alt="" style={style} className="shrink-0 rounded-full bg-slate-200 object-cover" />
  ) : (
    <span style={style} className="flex shrink-0 items-center justify-center rounded-full bg-club-100 font-bold text-club-700">
      {initials(player.name)}
    </span>
  );
}
