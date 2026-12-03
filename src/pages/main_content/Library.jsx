import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getGenreCover } from '../../gather_music/genreCovers.js';
import SongListItem from './SongListItem.jsx';

/**
 * @fileoverview Renders the user's library and saved songs.
 * @module Library
 */

export default function Library({
  authStatus = 'checking',
  userId = null,
  showSavedSongs = false,
}) {
  const [savedSongs, setSavedSongs] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [removingSongIds, setRemovingSongIds] = useState(new Set());
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!showSavedSongs || authStatus !== 'authenticated' || !userId) return undefined;

    const controller = new AbortController();
    setIsLoading(true);
    setError('');

    async function fetchSavedSongs() {
      try {
        const params = new URLSearchParams({
          user_id: userId,
          page: String(page),
        });
        const response = await fetch(
          `http://localhost:5000/api/library/userSongs?${params.toString()}`,
          { credentials: 'include', signal: controller.signal },
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Unable to load saved songs.');
        }

        setSavedSongs(Array.isArray(data.songs) ? data.songs : []);
        setTotalPages(Number.isInteger(data.total_pages) ? data.total_pages : 0);
      } catch (fetchError) {
        if (fetchError.name !== 'AbortError') {
          setError(fetchError.message || 'Unable to load saved songs.');
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void fetchSavedSongs();
    return () => controller.abort();
  }, [authStatus, page, refreshKey, showSavedSongs, userId]);

  async function removeSong(song) {
    setError('');
    setRemovingSongIds((currentIds) => new Set(currentIds).add(song.id));

    try {
      const response = await fetch(
        `http://localhost:5000/api/library/userSongs/${encodeURIComponent(song.id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user_id: userId }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to remove this song.');
      }

      setSavedSongs((currentSongs) => currentSongs.filter((item) => item.id !== song.id));
      if (savedSongs.length === 1 && page > 1) {
        setPage((currentPage) => currentPage - 1);
      }
      setRefreshKey((currentKey) => currentKey + 1);
    } catch (removeError) {
      setError(removeError.message || 'Unable to remove this song.');
    } finally {
      setRemovingSongIds((currentIds) => {
        const nextIds = new Set(currentIds);
        nextIds.delete(song.id);
        return nextIds;
      });
    }
  }

  return (
    <main className="library-page">
      <h1>{showSavedSongs ? 'Saved Songs' : 'Library'}</h1>
      {showSavedSongs ? (
        <Link className="library-back-link" to="/library">Back to Library</Link>
      ) : (
        <>
          <p>Songs you add through the search bar will appear in your library.</p>
          <Link className="library-tile" to="/library/saved-songs">
            <span className="library-tile__icon" aria-hidden="true">👍</span>
            <span>Saved Songs</span>
          </Link>
        </>
      )}

      {showSavedSongs && authStatus === 'checking' && (
        <p className="home-empty" role="status">Checking your session…</p>
      )}
      {showSavedSongs && authStatus === 'guest' && (
        <p className="home-empty">
          Log in to view your saved songs. <Link to="/login">Log in</Link>.
        </p>
      )}
      {showSavedSongs && authStatus === 'error' && (
        <p className="library-error" role="alert">
          Unable to verify your session. Retry the session check and try again.
        </p>
      )}
      {showSavedSongs && authStatus === 'authenticated' && !userId && (
        <p className="library-error" role="alert">
          Your account could not be loaded. Please retry the session check.
        </p>
      )}
      {showSavedSongs && authStatus === 'authenticated' && isLoading && (
        <p className="home-empty" role="status">Loading saved songs…</p>
      )}
      {showSavedSongs && error && <p className="library-error" role="alert">{error}</p>}
      {showSavedSongs && authStatus === 'authenticated' && !isLoading && !error && (
        savedSongs.length > 0 ? (
          <>
            <ul className="album-songs search-page__song-list" aria-label="Saved songs">
              {savedSongs.map((song) => (
                <SongListItem
                  key={song.id}
                  song={song}
                  coverUrl={getGenreCover(song) || song.albums?.cover_image_url}
                  isPending={removingSongIds.has(song.id)}
                  onRemove={removeSong}
                />
              ))}
            </ul>
            <nav className="search-page__pagination" aria-label="Saved songs pagination">
              <button
                className="search-page__pagination-button"
                type="button"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((currentPage) => currentPage - 1)}
              >
                Previous
              </button>
              <span aria-live="polite">
                Page {page}{totalPages > 0 ? ` of ${totalPages}` : ''}
              </span>
              <button
                className="search-page__pagination-button"
                type="button"
                disabled={page >= totalPages || isLoading}
                onClick={() => setPage((currentPage) => currentPage + 1)}
              >
                Next
              </button>
            </nav>
          </>
        ) : (
          <p className="home-empty">
            No saved songs yet. <Link to="/search">Search for songs</Link> and bookmark them to add them here.
          </p>
        )
      )}
    </main>
  );
}
