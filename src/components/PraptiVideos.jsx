import { useEffect, useState } from 'react';
import { useLang } from '../i18n.js';
import { usePlaylist, PlaylistPlayer, PlayAll } from './YtPlayer.jsx';

// #/prapti/videos: a YouTube playlist (public/data/prapti-videos.json:
// { playlist, videos: [{ id, title }] }), played on the page as a playlist
// (YtPlayer.jsx: next / previous, auto-next, "play all").
const thumb = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

export default function PraptiVideos() {
  const { t, num } = useLang();
  const [lib, setLib] = useState(null);
  const pl = usePlaylist();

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
      <PlaylistPlayer pl={pl}>
        {pl.playing && <strong>{pl.playing.title}</strong>}
      </PlaylistPlayer>
      <PlayAll pl={pl} items={lib.videos} />
      <div className="vid-list">
        {lib.videos.map((v) => (
          <button
            key={v.id}
            type="button"
            className={`vid-card${pl.playing?.id === v.id ? ' on' : ''}`}
            onClick={() => pl.play(v, lib.videos)}
          >
            <img src={thumb(v.id)} alt="" loading="lazy" />
            <span className="vid-body"><strong>{v.title}</strong></span>
          </button>
        ))}
      </div>
    </div>
  );
}
