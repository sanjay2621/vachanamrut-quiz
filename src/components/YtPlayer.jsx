import { useCallback, useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n.js';

// Shared playlist player for the video pages (Guruhari Ashirwad, Prapti videos).
// One YouTube IFrame API player (youtube-nocookie host) is kept alive and handed the
// next id with loadVideoById, so the next video starts on its own when one ends (a new
// iframe per video would be blocked from autoplaying on phones). If the API script
// cannot load, a plain embed iframe is shown instead (no auto-next).

const AUTO_KEY = 'vachanamrut-quiz:vid-autonext';

let apiPromise = null;
function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => {
        apiPromise = null;
        reject(new Error('yt api'));
      };
      document.head.appendChild(s);
      setTimeout(() => reject(new Error('yt api timeout')), 10000);
    });
  }
  return apiPromise;
}

function YtFrame({ id, title, onEnd }) {
  const host = useRef(null);
  const player = useRef(null);
  const ready = useRef(false);
  const endRef = useRef(onEnd);
  const idRef = useRef(id);
  const [failed, setFailed] = useState(false);
  endRef.current = onEnd;
  idRef.current = id;

  useEffect(() => {
    let dead = false;
    loadApi()
      .then((YT) => {
        if (dead || !host.current) return;
        const el = document.createElement('div');
        host.current.appendChild(el);
        player.current = new YT.Player(el, {
          host: 'https://www.youtube-nocookie.com',
          videoId: idRef.current,
          playerVars: { autoplay: 1, rel: 0, playsinline: 1 },
          events: {
            onReady: (e) => {
              ready.current = true;
              e.target.playVideo();
            },
            onStateChange: (e) => {
              if (e.data === 0) endRef.current?.();
            },
          },
        });
      })
      .catch(() => !dead && setFailed(true));
    return () => {
      dead = true;
      ready.current = false;
      try {
        player.current?.destroy();
      } catch {
        /* ignore */
      }
      player.current = null;
    };
  }, []);

  useEffect(() => {
    if (ready.current && player.current) player.current.loadVideoById(id);
  }, [id]);

  return (
    <div className="vid-frame">
      {failed ? (
        <iframe
          key={id}
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <div ref={host} className="vid-host" />
      )}
    </div>
  );
}

// Playing video + the list it was started from.
export function usePlaylist() {
  const [state, setState] = useState({ queue: [], i: -1 });
  const [autoNext, setAuto] = useState(() => {
    try {
      return localStorage.getItem(AUTO_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const setAutoNext = useCallback((on) => {
    setAuto(on);
    try {
      localStorage.setItem(AUTO_KEY, on ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, []);
  const play = useCallback((v, list) => {
    const queue = list && list.length ? list : [v];
    const i = queue.findIndex((x) => x.id === v.id);
    setState({ queue, i: i < 0 ? 0 : i });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  const step = useCallback((d) => setState((s) => (s.queue[s.i + d] ? { ...s, i: s.i + d } : s)), []);
  const close = useCallback(() => setState({ queue: [], i: -1 }), []);
  const playing = state.queue[state.i] || null;
  return {
    playing,
    queue: state.queue,
    index: state.i,
    next: state.queue[state.i + 1] || null,
    hasPrev: state.i > 0,
    play,
    step,
    close,
    autoNext,
    setAutoNext,
  };
}

// Player + playlist controls; `children` go under the controls (title, tags, …).
export function PlaylistPlayer({ pl, label, children }) {
  const { t, num } = useLang();
  const { playing, queue, index, next, hasPrev, step, close, autoNext, setAutoNext } = pl;
  if (!playing) return null;
  const onEnd = () => {
    if (autoNext && next) step(1);
  };
  return (
    <div className="vid-player">
      <YtFrame id={playing.id} title={playing.title} onEnd={onEnd} />
      <div className="vid-player-info">
        {queue.length > 1 && (
          <div className="vid-queue">
            <button type="button" className="btn btn-ghost btn-sm" disabled={!hasPrev} onClick={() => step(-1)} aria-label={t('vidPrev')}>⏮ {t('vidPrev')}</button>
            <span className="vid-queue-pos">{t('vidQueuePos', { i: num(index + 1), n: num(queue.length) })}</span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!next} onClick={() => step(1)} aria-label={t('vidNext')}>{t('vidNext')} ⏭</button>
            <label className="vid-auto">
              <input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} /> {t('vidAutoNext')}
            </label>
          </div>
        )}
        {children}
        {next && (
          <button type="button" className="vid-upnext" onClick={() => step(1)}>
            <img src={`https://i.ytimg.com/vi/${next.id}/default.jpg`} alt="" loading="lazy" />
            <span>
              <small>{t('vidUpNext')}</small>
              <strong>{label ? label(next) : next.title}</strong>
            </span>
          </button>
        )}
        <span className="vid-actions">
          <a className="btn btn-ghost" href={`https://www.youtube.com/watch?v=${playing.id}`} target="_blank" rel="noreferrer">{t('vidOpenYoutube')}</a>
          <button type="button" className="btn btn-ghost" onClick={close}>{t('vidClose')}</button>
        </span>
      </div>
    </div>
  );
}

// "Play all" button for a list.
export function PlayAll({ pl, items }) {
  const { t, num } = useLang();
  if (items.length < 2) return null;
  return (
    <button type="button" className="btn btn-primary btn-sm vid-playall" onClick={() => pl.play(items[0], items)}>
      ▶ {t('vidPlayAll', { n: num(items.length) })}
    </button>
  );
}
