import { ExternalLink, Play, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const YT_EMBED_ORIGIN = 'https://www.youtube-nocookie.com';
export const CONTEXT_PADDING_BEFORE_SEC = 3;
export const CONTEXT_PADDING_AFTER_SEC = 3;
export const DEFAULT_SENTENCE_DURATION_SEC = 6;
export const MAX_CLIP_DURATION_SEC = 35;

export function parseTimestampToSeconds(timestamp?: string): number | null {
  if (!timestamp) return null;
  const m = timestamp.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return (m[1] ? Number(m[1]) * 3600 : 0) + Number(m[2]) * 60 + Number(m[3]);
}

export function formatClipSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface YouTubeEmbedInfo {
  videoId: string;
  startSeconds: number;
  endSeconds: number;
  clipStart: number;
  clipEnd: number;
}

export function parseYouTubeEmbedInfo(
  sourceUrl: string,
  timestamp?: string,
  endTimestamp?: string
): YouTubeEmbedInfo | null {
  if (!sourceUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(sourceUrl);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  let videoId = '';
  if (host === 'youtu.be') {
    videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
  } else if (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com'
  ) {
    if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') ?? '';
    } else if (
      parsed.pathname.startsWith('/embed/') ||
      parsed.pathname.startsWith('/shorts/') ||
      parsed.pathname.startsWith('/live/')
    ) {
      videoId = parsed.pathname.split('/')[2] ?? '';
    }
  }
  if (!YT_ID_RE.test(videoId)) return null;

  let startSeconds = 0;
  const tParam = parsed.searchParams.get('t') ?? parsed.searchParams.get('start');
  if (tParam) {
    const cleaned = tParam.replace(/s$/i, '');
    const n = Number(cleaned);
    if (Number.isFinite(n) && n > 0) startSeconds = Math.floor(n);
  }
  if (startSeconds === 0) {
    const parsedTs = parseTimestampToSeconds(timestamp);
    if (parsedTs !== null) startSeconds = parsedTs;
  }

  const parsedEnd = parseTimestampToSeconds(endTimestamp);
  const endSeconds =
    parsedEnd !== null && parsedEnd > startSeconds
      ? parsedEnd
      : startSeconds + DEFAULT_SENTENCE_DURATION_SEC;

  const clipStart = Math.max(0, startSeconds - CONTEXT_PADDING_BEFORE_SEC);
  const clipEnd = Math.min(
    endSeconds + CONTEXT_PADDING_AFTER_SEC,
    clipStart + MAX_CLIP_DURATION_SEC
  );

  return { videoId, startSeconds, endSeconds, clipStart, clipEnd };
}

/**
 * Inline YouTube Clip Trigger & Privacy-Enhanced Player (youtube-nocookie.com).
 * Uses strict origin-pinned postMessage (no external script tags, zero CSP loosening)
 * so clip auto-stop works reliably even on iOS Safari where URL `end=` is often ignored.
 */
export function YouTubeClipControl({
  sourceUrl,
  timestamp,
  endTimestamp,
  compact = false,
}: {
  sourceUrl: string;
  timestamp?: string;
  endTimestamp?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const [clipPausedAtEnd, setClipPausedAtEnd] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const pausedRef = useRef(false);

  const embed = sourceUrl
    ? parseYouTubeEmbedInfo(sourceUrl, timestamp, endTimestamp)
    : null;

  useEffect(() => {
    if (!open || !embed) return;
    pausedRef.current = false;
    setClipPausedAtEnd(false);

    const onMessage = (event: MessageEvent) => {
      // Zero-Trust postMessage guard: verify exact origin AND exact iframe source
      if (event.origin !== YT_EMBED_ORIGIN) return;
      const win = iframeRef.current?.contentWindow;
      if (!win || event.source !== win) return;
      if (typeof event.data !== 'string' || event.data.length > 8192) return;

      let msg: { event?: unknown; info?: { currentTime?: unknown } };
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      const currentTime = Number(msg?.info?.currentTime);
      if (
        !pausedRef.current &&
        Number.isFinite(currentTime) &&
        currentTime >= embed.clipEnd
      ) {
        pausedRef.current = true;
        setClipPausedAtEnd(true);
        win.postMessage(
          JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
          YT_EMBED_ORIGIN
        );
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, embed?.videoId, embed?.clipEnd, replayNonce]);

  if (!sourceUrl) return null;

  const isOpaqueOrigin =
    typeof window !== 'undefined' &&
    (!window.location?.origin ||
      window.location.origin === 'null' ||
      window.location.protocol === 'file:');

  if (!embed || isOpaqueOrigin) {
    return (
      <a
        href={sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50/90 font-semibold text-red-700 transition hover:bg-red-100 active:scale-95 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
        }`}
      >
        <Play className="h-3 w-3 fill-current" />
        <span>{timestamp ? `原片 ${timestamp}` : '觀看原片'}</span>
        <ExternalLink className="h-3 w-3 opacity-75" />
      </a>
    );
  }

  const pageOrigin =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : '';
  const embedSrc = `${YT_EMBED_ORIGIN}/embed/${embed.videoId}?start=${embed.clipStart}&end=${embed.clipEnd}&autoplay=1&rel=0&playsinline=1&enablejsapi=1${pageOrigin}`;
  const rangeLabel = `${formatClipSeconds(embed.clipStart)}–${formatClipSeconds(embed.clipEnd)}`;

  const handleIframeLoad = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    // Subscribe to player infoDelivery (currentTime) with explicit targetOrigin (never '*')
    win.postMessage(
      JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
      YT_EMBED_ORIGIN
    );
  };

  return (
    <div
      className={open ? 'relative z-30 w-full' : 'inline-flex'}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setReplayNonce((n) => n + 1);
            setOpen(true);
          }}
          className={`inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50/90 font-semibold text-red-700 transition hover:bg-red-100 active:scale-95 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/60 ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-xs'
          }`}
        >
          <Play className="h-3 w-3 fill-current" />
          <span>{timestamp ? `播片段 ${timestamp}` : '播片段'}</span>
        </button>
      ) : (
        <div
          data-testid="inline-youtube-player"
          className="relative z-30 mt-1 w-full overflow-hidden rounded-2xl border border-stone-200 bg-zinc-950 shadow-sm dark:border-zinc-700"
        >
          <div className="flex items-center justify-between gap-2 bg-zinc-900 px-3 py-1.5 text-[11px] text-zinc-200">
            <span className="truncate font-semibold">
              🎧 Shadowing {rangeLabel}
              {clipPausedAtEnd ? ' · 已停' : ''}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReplayNonce((n) => n + 1)}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 font-semibold text-white hover:bg-white/25"
              >
                <RotateCcw className="h-3 w-3" />
                重播這段
              </button>
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="在 YouTube 開啟"
                className="inline-flex items-center gap-0.5 rounded-full bg-white/10 px-2 py-0.5 text-zinc-300 hover:bg-white/20"
              >
                YT
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
              <button
                type="button"
                aria-label="收合影片播放器"
                onClick={() => setOpen(false)}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-zinc-300 hover:bg-white/20"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
          {/* Enforce >= 200x200px viewport required by YouTube Embedded Player policy */}
          <div className="relative aspect-video min-h-[200px] min-w-[200px] w-full bg-black">
            <iframe
              ref={iframeRef}
              key={`${embed.videoId}-${embed.clipStart}-${embed.clipEnd}-${replayNonce}`}
              src={embedSrc}
              onLoad={handleIframeLoad}
              title={`YouTube clip ${rangeLabel}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full min-h-[200px] w-full border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
}
