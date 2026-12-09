import { useEffect, useState } from 'react';
import { ChevronRight, Instagram, Play } from 'lucide-react';

interface Feed {
  configured: boolean;
  error?: string;
  profile?: { username: string; name?: string; followers?: number; posts?: number; picture: string | null };
  posts?: { id: string; caption: string; type: string; image: string; permalink: string; timestamp: string }[];
}

const CACHE_KEY = 'sge-insta-cache';

/** Instagram-Block auf der Startseite: Galerie, falls die Instagram-API eingerichtet ist, sonst ein einfacher Link. */
export function InstagramSection({ username }: { username?: string }) {
  const [feed, setFeed] = useState<Feed | null>(() => {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null'); } catch { return null; }
  });

  useEffect(() => {
    fetch('/api/instagram-feed')
      .then((r) => r.json())
      .then((f: Feed) => {
        if (f.configured && f.posts?.length) {
          setFeed(f);
          localStorage.setItem(CACHE_KEY, JSON.stringify(f));
        } else if (!f.configured) {
          setFeed(null);
          localStorage.removeItem(CACHE_KEY);
        }
      })
      .catch(() => {});
  }, []);

  const name = feed?.profile?.username || username;
  if (!name) return null;
  const profileUrl = `https://www.instagram.com/${encodeURIComponent(name)}/`;

  if (!feed?.posts?.length) {
    return (
      <a href={profileUrl} target="_blank" rel="noreferrer"
        className="mt-3 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] p-3 text-white shadow-sm">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20"><Instagram size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">Folge uns auf Instagram</span>
          <span className="block truncate text-xs text-white/85">@{name} · Spieltage, Ergebnisse & mehr</span>
        </span>
        <ChevronRight size={18} />
      </a>
    );
  }

  const p = feed.profile!;
  return (
    <section className="card mt-4 !p-0 overflow-hidden">
      <a href={profileUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3">
        <span className="rounded-full bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af] p-[2px]">
          {p.picture
            ? <img src={p.picture} alt="" className="h-11 w-11 rounded-full border-2 border-white object-cover" />
            : <span className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-club-600 text-white"><Instagram size={20} /></span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">@{p.username}</span>
          <span className="block text-xs text-slate-500">
            {p.posts != null && <>{p.posts} Beiträge</>}{p.followers != null && <> · {p.followers.toLocaleString('de-DE')} Follower</>}
          </span>
        </span>
        <span className="rounded-lg bg-gradient-to-r from-[#dd2a7b] to-[#8134af] px-3 py-1.5 text-xs font-bold text-white">Folgen</span>
      </a>
      <div className="grid grid-cols-3 gap-0.5">
        {feed.posts.slice(0, 6).map((post) => (
          <a key={post.id} href={post.permalink} target="_blank" rel="noreferrer" className="relative block aspect-square bg-slate-100">
            <img src={post.image} alt={post.caption.slice(0, 80)} loading="lazy" className="h-full w-full object-cover" />
            {post.type === 'VIDEO' && <Play size={18} className="absolute right-1.5 top-1.5 fill-white text-white drop-shadow" />}
          </a>
        ))}
      </div>
      {feed.posts[0]?.caption && (
        <a href={feed.posts[0].permalink} target="_blank" rel="noreferrer" className="block p-3 text-sm text-slate-700">
          <b>{p.username}</b> <span className="line-clamp-2 inline">{feed.posts[0].caption}</span>
        </a>
      )}
    </section>
  );
}
