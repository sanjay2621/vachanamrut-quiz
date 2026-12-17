import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';

// #/prapti/videos: a YouTube playlist (public/data/prapti-videos.json:
// { playlist, videos: [{ id, title }] }), played in an embedded youtube-nocookie player.
const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

export default function PraptiVideos() {
  const { t, num } = useLang();
  const [lib, setLib] = useState(null);
  const [playing, setPlaying] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/data/prapti-videos.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && setLib(d || { videos: [] }))
      .catch(() => !cancelled && setLib({ videos: [] }));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!lib) return <div className="center-msg">{t('loading')}</div>;
  if (!lib.videos.length) return <p className="subject-note">{t('praptiVideosNone')}</p>;

  return (
    <div className="vid">
      <p className="pv-meta">{t('praptiVideosIntro', { n: num(lib.videos.length) })}</p>
      {playing && (
        <div className="vid-player">
          <div className="vid-frame">
            <iframe
              key={playing.id}
              src={`https://www.youtube-nocookie.com/embed/${playing.id}?autoplay=1&rel=0`}
              title={playing.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
          <div className="vid-player-info">
            <strong>{playing.title}</strong>
            <span className="vid-actions">
              <a className="btn btn-ghost" href={`https://www.youtube.com/watch?v=${playing.id}`} target="_blank" rel="noreferrer">{t('vidOpenYoutube')}</a>
              <button type="button" className="btn btn-ghost" onClick={() => setPlaying(null)}>{t('vidClose')}</button>
            </span>
          </div>
        </div>
      )}
      <div className="vid-list">
        {lib.videos.map((v) => (
          <button
            key={v.id}
            type="button"
            className={`vid-card${playing?.id === v.id ? ' on' : ''}`}
            onClick={() => {
              setPlaying(v);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <img src={thumb(v.id)} alt="" loading="lazy" />
            <span className="vid-body"><strong>{v.title}</strong></span>
          </button>
        ))}
      </div>
    </div>
  );
}
