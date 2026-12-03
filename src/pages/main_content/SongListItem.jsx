import { Link, useLocation } from 'react-router-dom';
import { getGenreCover } from '../../gather_music/genreCovers.js';

export default function SongListItem({
  song,
  coverUrl,
  isSaved = false,
  isPending = false,
  onSave,
  onRemove,
}) {
  const location = useLocation();
  const album = Array.isArray(song.albums) ? song.albums[0] : song.albums;
  const resolvedCoverUrl = coverUrl || getGenreCover(song) || album?.cover_image_url;

  return (
    <li className="search-page__song">
      <Link
        className="search-page__song-link"
        to={`/songs/${encodeURIComponent(song.id)}`}
        state={{
          song,
          coverUrl: resolvedCoverUrl,
          from: `${location.pathname}${location.search}`,
        }}
      >
        <div className="song-artwork album-cover search-page__artwork">
          {resolvedCoverUrl && <img src={resolvedCoverUrl} alt="" />}
        </div>
        <span className="search-page__song-copy">
          <span className="album-songs__title">{song.title}</span>
          <span className="album-songs__artist">
            {song.artist_name || 'Unknown artist'}
          </span>
        </span>
      </Link>
      {(onSave || onRemove) && (
        <div className="search-page__song-actions">
          {onSave && (
            <button
              className={`search-page__bookmark${isSaved ? ' search-page__bookmark--saved' : ''}`}
              type="button"
              aria-label={isSaved ? `${song.title} is saved` : `Save ${song.title} to your library`}
              aria-pressed={isSaved}
              disabled={isSaved || isPending}
              onClick={() => onSave(song)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 3.75h12v17l-6-4-6 4v-17z" />
              </svg>
            </button>
          )}
          {onRemove && (
            <button
              className="search-page__remove"
              type="button"
              aria-label={`Remove ${song.title} from your library`}
              disabled={isPending}
              onClick={() => onRemove(song)}
            >
              ×
            </button>
          )}
        </div>
      )}
    </li>
  );
}
