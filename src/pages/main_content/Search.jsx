import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getGenreCover } from '../../gather_music/genreCovers.js';
import { getArtistProfileCover } from '../../gather_music/artistProfileCovers.js';
import SongListItem from './SongListItem.jsx';

const COMMON_GENRE_ORDER = ['Pop', 'R&B', 'Hip Hop', 'Dance/Electronic', 'Rock'];
const PAGINATION_WINDOW_SIZE = 10;

function getPaginationWindow(currentPage, totalPages) {
  const firstPage = Math.floor((currentPage - 1) / PAGINATION_WINDOW_SIZE)
    * PAGINATION_WINDOW_SIZE + 1;

  return {
    firstPage,
    lastPage: Math.min(firstPage + PAGINATION_WINDOW_SIZE - 1, totalPages),
  };
}

function getSongGenres(genre) {
  const values = Array.isArray(genre) ? genre : [genre];
  return values
    .flatMap((value) => typeof value === 'string' ? value.split(/[,;|\n]+/) : [])
    .map((value) => value.trim())
    .filter(Boolean);
}

function formatGenreLabel(genre) {
  return genre.charAt(0).toLocaleUpperCase() + genre.slice(1);
}

/**
 * @fileoverview Fetches and displays song and artist results for the query in
 * the URL, with genre filtering for songs.
 * @module Search
 * @author Anthony, Ian
 * @date 2026-11-09
 */

/**
 * Reads the `q` query parameter and requests matching songs and artists.
 * Song results can be filtered by the genres returned by the API. An
 * AbortController cancels outdated requests when the query changes or the
 * page unmounts.
 *
 * @returns {React.JSX.Element} Search results and loading/error states.
 */
export default function Search({ authStatus = 'guest', userId = null }) {
  const [songs, setSongs] = useState([]);
  const [artists, setArtists] = useState([]);
  const [savedSongIds, setSavedSongIds] = useState(new Set());
  const [pendingSaveIds, setPendingSaveIds] = useState(new Set());
  const [libraryError, setLibraryError] = useState('');
  const [activeResultType, setActiveResultType] = useState('songs');
  const [isLoadingSongs, setIsLoadingSongs] = useState(false);
  const [isLoadingArtists, setIsLoadingArtists] = useState(false);
  const [songError, setSongError] = useState('');
  const [artistError, setArtistError] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('all');
  const [hasNextPage, setHasNextPage] = useState(false);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNextArtistPage, setHasNextArtistPage] = useState(false);
  const [totalArtistPages, setTotalArtistPages] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const query = searchParams.get('q')?.trim() || '';
  const requestedPage = Number(searchParams.get('page'));
  const currentPage = Number.isInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : 1;
  const requestedArtistPage = Number(searchParams.get('artist_page'));
  const currentArtistPage = Number.isInteger(requestedArtistPage) && requestedArtistPage > 0
    ? requestedArtistPage
    : 1;

  useEffect(() => {
    setSelectedGenre('all');
    setActiveResultType('songs');
  }, [query]);

  useEffect(() => {
    if (!query) {
      setSongs([]);
      setSongError('');
      setIsLoadingSongs(false);
      setHasNextPage(false);
      setTotalPages(0);
      return undefined;
    }

    const controller = new AbortController();
    setSongs([]);
    setIsLoadingSongs(true);
    setSongError('');
    setHasNextPage(false);
    setTotalPages(0);

    async function fetchSongs() {
      try {
        const params = new URLSearchParams({
          q: query,
          page: String(currentPage),
        });
        const response = await fetch(
          `http://localhost:5000/api/search/songs?${params.toString()}`,
          { signal: controller.signal },
        );
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Unable to search songs.');
        }

        setSongs(Array.isArray(data.songs) ? data.songs.slice(0, 20) : []);
        setTotalPages(Number.isInteger(data.total_pages) ? data.total_pages : 0);
        setHasNextPage(
          typeof data.has_next === 'boolean'
            ? data.has_next
            : Number(data.total_pages) > currentPage,
        );
      } catch (error) {
        if (error.name !== 'AbortError') {
          setSongs([]);
          setSongError(error.message || 'Unable to search songs.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingSongs(false);
        }
      }
    }

    void fetchSongs();
    return () => controller.abort();
  }, [query, currentPage]);

  useEffect(() => {
    if (authStatus !== 'authenticated' || !userId) {
      setSavedSongIds(new Set());
      return undefined;
    }

    const controller = new AbortController();
    setLibraryError('');

    async function fetchSavedSongIds() {
      try {
        const savedIds = new Set();
        let page = 1;
        let hasNextPage = true;

        while (hasNextPage) {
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

          (data.songs || []).forEach((song) => savedIds.add(song.id));
          hasNextPage = data.has_next === true;
          page += 1;
        }

        setSavedSongIds(savedIds);
      } catch (error) {
        if (error.name !== 'AbortError') {
          setLibraryError(error.message || 'Unable to load saved songs.');
        }
      }
    }

    void fetchSavedSongIds();
    return () => controller.abort();
  }, [authStatus, userId]);

  useEffect(() => {
    if (!query) {
      setArtists([]);
      setArtistError('');
      setIsLoadingArtists(false);
      setHasNextArtistPage(false);
      setTotalArtistPages(0);
      return undefined;
    }

    const controller = new AbortController();
    setArtists([]);
    setIsLoadingArtists(true);
    setArtistError('');

    async function fetchArtists() {
      try {
        const params = new URLSearchParams({
          q: query,
          page: String(currentArtistPage),
        });
        const response = await fetch(
          `http://localhost:5000/api/search/artists?${params.toString()}`,
          { signal: controller.signal },
        );
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Unable to search artists.');
        }

        setArtists(Array.isArray(data.artists) ? data.artists.slice(0, 20) : []);
        setTotalArtistPages(Number.isInteger(data.total_pages) ? data.total_pages : 0);
        setHasNextArtistPage(
          typeof data.has_next === 'boolean'
            ? data.has_next
            : Number(data.total_pages) > currentArtistPage,
        );
      } catch (error) {
        if (error.name !== 'AbortError') {
          setArtists([]);
          setTotalArtistPages(0);
          setHasNextArtistPage(false);
          setArtistError(error.message || 'Unable to search artists.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingArtists(false);
        }
      }
    }

    void fetchArtists();
    return () => controller.abort();
  }, [query, currentArtistPage]);

  function navigateToPage(page) {
    const params = new URLSearchParams(location.search);
    params.set('q', query);
    params.set('page', String(page));
    setActiveResultType('songs');
    navigate({ pathname: location.pathname, search: `?${params.toString()}` });
  }

  function navigateToArtistPage(page) {
    const params = new URLSearchParams(location.search);
    params.set('q', query);
    params.set('artist_page', String(page));
    setActiveResultType('artists');
    navigate({ pathname: location.pathname, search: `?${params.toString()}` });
  }

  const genreByKey = new Map();
  songs.forEach((song) => {
    getSongGenres(song.genre).forEach((genre) => {
      const key = genre.toLocaleLowerCase();
      if (!genreByKey.has(key)) genreByKey.set(key, genre);
    });
  });
  const availableGenres = [...genreByKey.values()];
  const normalizedGenres = new Set(genreByKey.keys());
  const genreOptions = [
    ...COMMON_GENRE_ORDER
      .filter((genre) => normalizedGenres.has(genre.toLocaleLowerCase()))
      .map((genre) => genreByKey.get(genre.toLocaleLowerCase())),
    ...availableGenres
      .filter((genre) => !COMMON_GENRE_ORDER.some(
        (commonGenre) => commonGenre.toLocaleLowerCase() === genre.toLocaleLowerCase(),
      ))
      .sort((a, b) => a.localeCompare(b)),
  ];
  const filteredSongs = selectedGenre === 'all'
    ? songs
    : songs.filter(
      (song) => getSongGenres(song.genre)
        .some((genre) => genre.toLocaleLowerCase() === selectedGenre.toLocaleLowerCase()),
    );
  const isLoading = activeResultType === 'songs' ? isLoadingSongs : isLoadingArtists;
  const searchError = activeResultType === 'songs' ? songError : artistError;
  const resultCount = activeResultType === 'songs' ? filteredSongs.length : artists.length;

  async function saveSong(song) {
    if (authStatus !== 'authenticated') {
      setLibraryError('You need to be logged in to save songs to your library.');
      return;
    }
    if (!userId) {
      setLibraryError('Your account could not be loaded. Please retry the session check.');
      return;
    }

    setLibraryError('');
    setPendingSaveIds((currentIds) => new Set(currentIds).add(song.id));

    try {
      const response = await fetch('http://localhost:5000/api/library/userSongs', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, song_id: song.id }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to save this song.');
      }

      setSavedSongIds((currentIds) => new Set(currentIds).add(song.id));
    } catch (error) {
      setLibraryError(error.message || 'Unable to save this song.');
    } finally {
      setPendingSaveIds((currentIds) => {
        const nextIds = new Set(currentIds);
        nextIds.delete(song.id);
        return nextIds;
      });
    }
  }

  function renderPagination(position) {
    if (!query) return null;
    const isArtistPagination = activeResultType === 'artists';
    const page = isArtistPagination ? currentArtistPage : currentPage;
    const pageCount = isArtistPagination ? totalArtistPages : totalPages;
    const canGoNext = isArtistPagination ? hasNextArtistPage : hasNextPage;
    const isLoadingPages = isArtistPagination ? isLoadingArtists : isLoadingSongs;
    const navigateToSelectedPage = isArtistPagination
      ? navigateToArtistPage
      : navigateToPage;
    const { firstPage, lastPage } = getPaginationWindow(page, pageCount);

    return (
      <nav
        className={`search-page__pagination search-page__pagination--${position}`}
        aria-label={`${activeResultType} search pagination`}
      >
        <button
          className="search-page__pagination-button"
          type="button"
          disabled={page <= 1 || isLoadingPages}
          onClick={() => navigateToSelectedPage(page - 1)}
        >
          Previous
        </button>
        {firstPage > 1 && (
          <button
            className="search-page__pagination-button search-page__pagination-ellipsis"
            type="button"
            aria-label={`Jump to page ${Math.max(1, firstPage - PAGINATION_WINDOW_SIZE)}`}
            disabled={isLoadingPages}
            onClick={() => navigateToSelectedPage(Math.max(1, firstPage - PAGINATION_WINDOW_SIZE))}
          >
            …
          </button>
        )}
        {Array.from(
          { length: Math.max(0, lastPage - firstPage + 1) },
          (_, index) => firstPage + index,
        ).map((pageNumber) => (
          <button
            className="search-page__pagination-button search-page__pagination-number"
            type="button"
            key={pageNumber}
            aria-label={`Page ${pageNumber}`}
            aria-current={pageNumber === page ? 'page' : undefined}
            disabled={isLoadingPages || pageNumber === page}
            onClick={() => navigateToSelectedPage(pageNumber)}
          >
            {pageNumber}
          </button>
        ))}
        {lastPage < pageCount && (
          <>
            <button
              className="search-page__pagination-button search-page__pagination-ellipsis"
              type="button"
              aria-label={`Jump to page ${lastPage + 1}`}
              disabled={isLoadingPages}
              onClick={() => navigateToSelectedPage(lastPage + 1)}
            >
              …
            </button>
            <button
              className="search-page__pagination-button search-page__pagination-number"
              type="button"
              aria-label={`Page ${pageCount}`}
              disabled={isLoadingPages}
              onClick={() => navigateToSelectedPage(pageCount)}
            >
              {pageCount}
            </button>
          </>
        )}
        <button
          className="search-page__pagination-button"
          type="button"
          disabled={!canGoNext || isLoadingPages}
          onClick={() => navigateToSelectedPage(page + 1)}
        >
          Next
        </button>
      </nav>
    );
  }

  return (
    <main className="search-page">
      <section className="search-page__results" aria-label="Search">
        {query && (
          <div className="search-page__filters">
            <div className="search-page__result-types" role="group" aria-label="Search result type">
              <button
                className="search-page__filter-button"
                type="button"
                aria-pressed={activeResultType === 'songs'}
                onClick={() => {
                  setActiveResultType('songs');
                  if (currentPage > totalPages && totalPages > 0) navigateToPage(1);
                }}
              >
                Songs
              </button>
              <button
                className="search-page__filter-button"
                type="button"
                aria-pressed={activeResultType === 'artists'}
                onClick={() => {
                  setActiveResultType('artists');
                  if (currentArtistPage > totalArtistPages && totalArtistPages > 0) {
                    navigateToArtistPage(1);
                  }
                }}
              >
                Artists
              </button>
            </div>
            {activeResultType === 'songs' && songs.length > 0 && genreOptions.length > 0 && (
              <select
                id="search-genre"
                className="search-page__genre-select"
                aria-label="Filter songs by genre"
                value={selectedGenre}
                onChange={(event) => setSelectedGenre(event.target.value)}
              >
                <option value="all">All genres</option>
                {genreOptions.map((genre) => (
                  <option key={genre} value={genre}>{formatGenreLabel(genre)}</option>
                ))}
              </select>
            )}
          </div>
        )}
        {renderPagination('top')}
        {!query && <p className="home-empty">Enter a song title in the search bar to get started.</p>}
        {isLoading && (
          <p className="home-empty" role="status">
            Searching {activeResultType}…
          </p>
        )}
        {searchError && <p className="search-page__error" role="alert">{searchError}</p>}
        {libraryError && (
          <p className="search-page__error" role="alert">
            {libraryError}
            {authStatus === 'guest' && <> <Link to="/login">Log in</Link>.</>}
          </p>
        )}
        {!isLoading && !searchError && query && resultCount === 0 && (
          <p className="home-empty">
            {activeResultType === 'songs' ? 'No songs found.' : 'No artists found.'}
          </p>
        )}
        {!isLoading && !searchError && activeResultType === 'songs' && filteredSongs.length > 0 && (
          <ul className="album-songs search-page__song-list" aria-label="Song search results">
            {filteredSongs.map((song) => {
              const coverUrl = getGenreCover(song, selectedGenre)
                || song.albums?.cover_image_url;

              return (
                <SongListItem
                  key={song.id}
                  song={song}
                  coverUrl={coverUrl}
                  isSaved={savedSongIds.has(song.id)}
                  isPending={pendingSaveIds.has(song.id)}
                  onSave={saveSong}
                />
              );
            })}
          </ul>
        )}
        {!isLoading && !searchError && activeResultType === 'artists' && artists.length > 0 && (
          <ul className="album-songs search-page__song-list" aria-label="Artist search results">
            {artists.map((artist) => {
              const profileCover = getArtistProfileCover(artist.name) || artist.image_url;

              return (
                <li className="search-page__song" key={artist.id}>
                  <Link
                    className="search-page__song-link"
                    to={`/artists/${encodeURIComponent(artist.id)}`}
                    state={{
                      artist,
                      from: `${location.pathname}${location.search}`,
                    }}
                  >
                    <div className="song-artwork album-cover search-page__artwork">
                      {profileCover && <img src={profileCover} alt="" />}
                    </div>
                    <span className="album-songs__title">{artist.name}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {renderPagination('bottom')}
      </section>
    </main>
  );
}