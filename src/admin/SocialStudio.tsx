import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImagePlus, Loader2, Save, Send, Sparkles, Trash2 } from 'lucide-react';
import { useToast } from '../components/Toast';
import { effectiveAdminPin, isDemoMode } from '../config';
import type { ClubData } from '../hooks/useClubData';
import * as api from '../lib/api';
import { suggestCaption, templateCaption } from '../lib/captions';
import { eventHeadline, squadLabel } from '../lib/eventUtils';
import { canvasToBlob, GRAPHIC_HEIGHT, GRAPHIC_WIDTH, loadImage, renderGraphic } from '../lib/graphic';
import { formatDate, formatTime, isPast } from '../lib/time';
import type { SocialPost } from '../lib/types';

type GraphicType = 'MATCHDAY' | 'RESULT';
const LOGO_KEY = 'sge-club-logo-url';

export function SocialStudio({ data }: { data: ClubData }) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [type, setType] = useState<GraphicType>('MATCHDAY');
  const [eventId, setEventId] = useState<string>('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [captionSource, setCaptionSource] = useState<'template' | 'claude' | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [clubLogoUrl, setClubLogoUrl] = useState<string | null>(() => localStorage.getItem(LOGO_KEY));
  const [clubLogo, setClubLogo] = useState<HTMLImageElement | null>(null);
  const [opponentLogo, setOpponentLogo] = useState<HTMLImageElement | null>(null);
  const [posts, setPosts] = useState<SocialPost[]>([]);

  const matches = useMemo(() => {
    const all = data.events.filter((e) => e.event_type === 'MATCH' && e.match_status !== 'CANCELED');
    return type === 'MATCHDAY'
      ? all.filter((e) => !isPast(e.starts_at, 0) && e.match_status === 'SCHEDULED')
      : all.filter((e) => e.match_status === 'FINISHED' || (isPast(e.starts_at) && e.home_score != null)).reverse();
  }, [data.events, type]);

  const event = matches.find((e) => e.id === eventId) ?? null;

  // Standardauswahl: nächstes Spiel bzw. letztes Ergebnis
  useEffect(() => {
    if (!matches.find((m) => m.id === eventId)) setEventId(matches[0]?.id ?? '');
  }, [matches, eventId]);

  // Caption-Vorschlag aus Vorlage, wenn Spiel/Typ wechselt
  useEffect(() => {
    if (!event) return;
    const s = templateCaption(event, type);
    setCaption(s.caption);
    setHashtags(s.hashtags);
    setCaptionSource('template');
  }, [event, type]);

  useEffect(() => {
    if (!clubLogoUrl) return setClubLogo(null);
    loadImage(clubLogoUrl).then(setClubLogo).catch(() => setClubLogo(null));
  }, [clubLogoUrl]);

  useEffect(() => {
    setOpponentLogo(null);
  }, [eventId]);

  // Grafik rendern
  useEffect(() => {
    if (!canvasRef.current || !event) return;
    const draw = () => renderGraphic(canvasRef.current!, { event, type, clubLogo, opponentLogo });
    draw();
    // nach dem Laden von Webfonts erneut zeichnen
    void document.fonts?.ready.then(draw);
  }, [event, type, clubLogo, opponentLogo]);

  useEffect(() => {
    api.fetchSocialPosts().then(setPosts).catch(() => {});
  }, []);

  async function onClubLogo(file: File) {
    try {
      const url = await api.uploadSocialImage(file, `logos/club-logo.${file.name.split('.').pop() || 'png'}`);
      const finalUrl = isDemoMode ? url : `${url}?v=${Date.now()}`;
      localStorage.setItem(LOGO_KEY, finalUrl);
      setClubLogoUrl(finalUrl);
      toast('Vereinslogo gespeichert');
    } catch (err) {
      toast(`Logo-Upload fehlgeschlagen: ${err instanceof Error ? err.message : err}`, 'error');
    }
  }

  async function onOpponentLogo(file: File) {
    const reader = new FileReader();
    reader.onload = () => loadImage(String(reader.result)).then(setOpponentLogo);
    reader.readAsDataURL(file);
  }

  async function generate() {
    if (!event) return;
    setGenerating(true);
    const s = await suggestCaption(event, type, effectiveAdminPin);
    setCaption(s.caption);
    setHashtags(s.hashtags);
    setCaptionSource(s.source);
    setGenerating(false);
    if (s.source === 'template') toast('Claude-API nicht erreichbar – Vorlage verwendet', 'error');
  }

  async function download() {
    if (!canvasRef.current || !event) return;
    const blob = await canvasToBlob(canvasRef.current);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${type.toLowerCase()}-${event.starts_at.slice(0, 10)}-${(event.opponent ?? 'spiel').replace(/\W+/g, '-').toLowerCase()}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function saveDraft(): Promise<SocialPost | null> {
    if (!canvasRef.current || !event) return null;
    setSaving(true);
    try {
      const blob = await canvasToBlob(canvasRef.current);
      const path = `posts/${event.starts_at.slice(0, 10)}-${type.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}.png`;
      const imageUrl = await api.uploadSocialImage(blob, path);
      const post = await api.createSocialPost({
        event_id: event.id,
        post_type: type,
        caption,
        hashtags,
        image_url: imageUrl,
        status: 'DRAFT',
        scheduled_for: null,
        published_at: null,
      });
      setPosts((cur) => [post, ...cur]);
      toast('Entwurf gespeichert');
      return post;
    } catch (err) {
      toast(`Speichern fehlgeschlagen: ${err instanceof Error ? err.message : err}`, 'error');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function publish(post: SocialPost) {
    if (isDemoMode) return toast('Im Demo-Modus nicht verfügbar (Bild muss öffentlich in Supabase liegen)', 'error');
    if (!confirm('Diesen Beitrag jetzt auf Instagram veröffentlichen?')) return;
    setPublishing(true);
    try {
      const res = await fetch('/api/publish-instagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-pin': effectiveAdminPin },
        body: JSON.stringify({ postId: post.id, imageUrl: post.image_url, caption: `${post.caption}\n\n${post.hashtags ?? ''}`.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; mediaId?: string };
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setPosts((cur) => cur.map((p) => (p.id === post.id ? { ...p, status: 'PUBLISHED', published_at: new Date().toISOString() } : p)));
      toast('Auf Instagram veröffentlicht 🎉');
    } catch (err) {
      toast(`Veröffentlichen fehlgeschlagen: ${err instanceof Error ? err.message : err}`, 'error');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {(['MATCHDAY', 'RESULT'] as GraphicType[]).map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={`rounded-xl border-2 py-2 text-sm font-semibold ${type === t ? 'border-club-600 bg-club-50 text-club-700' : 'border-slate-200 text-slate-600'}`}
            >
              {t === 'MATCHDAY' ? 'Matchday-Ankündigung' : 'Ergebnis-Post'}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="label">Spiel</span>
          <select className="input" value={eventId} onChange={(e) => setEventId(e.target.value)}>
            {matches.length === 0 && <option value="">Keine passenden Spiele</option>}
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {formatDate(m.starts_at)} {formatTime(m.starts_at)} · {squadLabel(m.squad).replace(' Mannschaft', '.')} · {eventHeadline(m)}
                {m.home_score != null ? ` (${m.home_score}:${m.away_score})` : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <label className="btn-secondary cursor-pointer !py-2 text-xs">
            <ImagePlus size={14} /> Vereinslogo {clubLogoUrl ? 'ändern' : 'hochladen'}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => e.target.files?.[0] && onClubLogo(e.target.files[0])} />
          </label>
          <label className="btn-secondary cursor-pointer !py-2 text-xs">
            <ImagePlus size={14} /> Gegner-Logo
            <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onOpponentLogo(e.target.files[0])} />
          </label>
          {clubLogoUrl && (
            <button className="btn-secondary !py-2 text-xs" onClick={() => { localStorage.removeItem(LOGO_KEY); setClubLogoUrl(null); }}>
              <Trash2 size={14} /> Logo entfernen
            </button>
          )}
        </div>
      </div>

      {event ? (
        <>
          <div className="card">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-semibold">Vorschau</span>
              <span className="text-xs text-slate-500">{GRAPHIC_WIDTH}×{GRAPHIC_HEIGHT}px</span>
            </div>
            <canvas
              ref={canvasRef}
              width={GRAPHIC_WIDTH}
              height={GRAPHIC_HEIGHT}
              className="mx-auto block aspect-[4/5] w-full max-w-sm rounded-xl shadow-md"
            />
          </div>

          <div className="card space-y-3">
            <div className="flex items-center justify-between">
              <span className="label !mb-0">Caption</span>
              <button onClick={generate} disabled={generating} className="flex items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-100">
                {generating ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                Mit Claude formulieren
              </button>
            </div>
            <textarea className="input" rows={8} value={caption} onChange={(e) => setCaption(e.target.value)} />
            <label className="block">
              <span className="label">Hashtags</span>
              <textarea className="input text-xs" rows={2} value={hashtags} onChange={(e) => setHashtags(e.target.value)} />
            </label>
            {captionSource && (
              <p className="text-xs text-slate-500">Quelle: {captionSource === 'claude' ? 'Claude API' : 'Vorlage'}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button onClick={download} className="btn-secondary"><Download size={16} /> PNG laden</button>
            <button onClick={saveDraft} disabled={saving} className="btn-primary">
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Als Entwurf
            </button>
          </div>
        </>
      ) : (
        <p className="py-8 text-center text-sm text-slate-500">Kein Spiel für diesen Post-Typ vorhanden.</p>
      )}

      {posts.length > 0 && (
        <div className="card">
          <h3 className="mb-2 font-semibold">Gespeicherte Beiträge</h3>
          <ul className="divide-y divide-slate-100">
            {posts.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                {p.image_url && <img src={p.image_url} alt="" className="h-16 w-[3.2rem] rounded-md object-cover" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{p.caption.split('\n')[0]}</div>
                  <div className="text-xs text-slate-500">
                    {p.post_type} · {formatDate(p.created_at)} ·{' '}
                    <span className={p.status === 'PUBLISHED' ? 'font-semibold text-emerald-700' : ''}>{p.status}</span>
                  </div>
                </div>
                {p.status !== 'PUBLISHED' && (
                  <button onClick={() => publish(p)} disabled={publishing} className="btn-secondary !px-3 !py-1.5 text-xs">
                    <Send size={14} /> Instagram
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
