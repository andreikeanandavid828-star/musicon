import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import SongArtwork from '../../gather_music/SongArtwork.jsx';
import { getGenreCover } from '../../gather_music/genreCovers.js';
import { songs as originalSongs } from '../../gather_music/songs.jsx';
import { addLibrarySong, fetchAllLibrarySongs } from '../../libraryApi.js';

const SAMPLE_RATING_DISTRIBUTION = [
  { stars: 1, percentage: 12 },
  { stars: 2, percentage: 8 },
  { stars: 3, percentage: 10 },
  { stars: 4, percentage: 24 },
  { stars: 5, percentage: 46 },
];

/**
 * Displays details for a selected search result or local catalog song.
 *
 * @param {Object} props - Optional song data for rendering this page directly.
 * @param {Object|null} [props.song] - Song record matching the search API or home catalog shape.
 * @returns {React.JSX.Element} The song detail page.
 */
export default function IndividualSong({
  song: providedSong = null,
  authStatus = 'guest',
  userId = null,
}) {
  const { songId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [ratingSaving, setRatingSaving] = useState(false);
  const [ratingError, setRatingError] = useState('');
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [libraryError, setLibraryError] = useState('');
  const stateSong = location.state?.song;
  const originalSong = originalSongs.find((catalogSong) => catalogSong.id === songId);
  const song = providedSong || (stateSong?.id === songId ? stateSong : originalSong);
  const displayedRating = hoverRating || rating;
  const artistName = song?.artist_name
    || song?.artist
    || (originalSong?.id === song?.id ? 'Musicon Originals' : 'Unknown artist');
  const album = Array.isArray(song?.albums) ? song.albums[0] : song?.albums;
  const searchCoverUrl = stateSong?.id === songId ? location.state?.coverUrl : null;
  const coverUrl = searchCoverUrl || getGenreCover(song) || album?.cover_image_url;
  

  
  useEffect(() => {
    setRating(0);
    setHoverRating(0);
    setRatingError('');

    if (!song?.id) return;

    let active = true;

    async function loadRating() {
      try {
        const response = await fetch(
          `http://localhost:5000/api/ratings/${song.id}`,
          { credentials: 'include' }
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? 'This song is not available for ratings yet.'
              : data.error || 'Could not load rating.'
          );
        }

        if (active) {
          setRating(data.user_rating ?? 0);
        }
      } catch (error) {
        if (active) setRatingError(error.message);
      }
    }

    void loadRating();

    return () => { active = false; };
  }, [song?.id]);

  useEffect(() => {
    if (authStatus !== 'authenticated' || !userId || !song?.id) {
      setIsSaved(false);
      return undefined;
    }

    const controller = new AbortController();
    setIsSaved(false);
    setLibraryError('');

    async function checkSavedStatus() {
      try {
        const savedSongs = await fetchAllLibrarySongs(userId, controller.signal);
        setIsSaved(savedSongs.some((savedSong) => savedSong.id === song.id));
      } catch (error) {
        if (error.name !== 'AbortError') {
          setLibraryError(error.message || 'Unable to check saved-song status.');
        }
      }
    }

    void checkSavedStatus();
    return () => controller.abort();
  }, [authStatus, song?.id, userId]);


async function handleRate(value) {
  if (!song?.id || ratingSaving) return;

  setRatingSaving(true);
  setRatingError('');

  try {
    const response = await fetch(
      `http://localhost:5000/api/ratings/${song.id}`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: value }),
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        response.status === 401
          ? 'Log in to rate songs.'
          : response.status === 404
            ? 'This song is not available in the database.'
            : data.error || 'Could not save rating.'
      );
    }

    setRating(value);
  } catch (error) {
    setRatingError(error.message);
  } finally {
    setRatingSaving(false);
  }
}

  function handleBack() {
    navigate(location.state?.from ? -1 : '/search');
  }

  async function saveSong() {
    if (authStatus !== 'authenticated') {
      setLibraryError('You need to be logged in to save this song.');
      return;
    }
    if (!userId) {
      setLibraryError('Your account could not be loaded. Please retry the session check.');
      return;
    }

    setIsSaving(true);
    setLibraryError('');
    try {
      await addLibrarySong(userId, song.id);
      setIsSaved(true);
    } catch (error) {
      setLibraryError(error.message || 'Unable to save this song.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="individual-song-page">
      <button
        className="individual-song__back"
        type="button"
        aria-label="Back"
        onClick={handleBack}
      >
        ←
      </button>
      {!song ? (
        <p className="home-empty" role="status">Song information is unavailable.</p>
      ) : (
        <article className="individual-song">
          <div className="individual-song__media">
            {coverUrl ? (
              <img
                className="individual-song__cover"
                src={coverUrl}
                alt=""
              />
            ) : (
              <SongArtwork
                song={song}
                className="individual-song__artwork"
              />
            )}
            <section className="song-rating" aria-label="Rate this song">
              <fieldset
                className="rating"
                data-rating={displayedRating}
                onMouseLeave={() => setHoverRating(0)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) {
                    setHoverRating(0);
                  }
                }}
              >
                <legend className="visually-hidden">Your rating</legend>
                {Array.from({ length: 5 }, (_, index) => index + 1).map((value) => (
                  <span className="rating__option" key={value}>
                    <input
                      id={`song-rating-${value}`}
                      type="radio"
                      name={`song-rating-${songId}`}
                      value={value}
                      checked={rating === value}
                      onChange={() => void handleRate(value)}
                      disabled={ratingSaving}
                      onFocus={() => setHoverRating(value)}
                    />
                    <label
                      className={[
                        'rating__star',
                        value <= displayedRating ? 'rating__star--active' : '',
                      ].filter(Boolean).join(' ')}
                      htmlFor={`song-rating-${value}`}
                      onMouseEnter={() => setHoverRating(value)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m12 2.4 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.4Z" />
                      </svg>
                    </label>
                  </span>
                ))}
              </fieldset>
              <div
                className="rating-distribution"
                role="list"
                aria-label="Sample rating distribution"
              >
                {SAMPLE_RATING_DISTRIBUTION.map(({ stars, percentage }) => (
                  <div
                    className="rating-distribution__item"
                    key={stars}
                    role="listitem"
                    aria-label={`${stars} ${stars === 1 ? 'star' : 'stars'}: ${percentage}% sample ratings`}
                  >
                    <span className="rating-distribution__track" aria-hidden="true">
                      <span
                        className="rating-distribution__bar"
                        style={{ height: `${percentage}%` }}
                      />
                    </span>
                    <span className="rating-distribution__percentage">{percentage}%</span>
                  </div>
                ))}
              </div>
              
              <p className="song-rating__status" aria-live="polite">
                {ratingSaving
                  ? 'Saving rating...'
                  : rating
                    ? `Your rating: ${rating} out of 5`
                    : 'Select a star to rate'}
              </p>

              {ratingError && (
                <p role="alert" style={{ color: '#e25555' }}>
                  {ratingError}
                </p>
              )}

            </section>
          </div>
          <button
            className={`search-page__bookmark individual-song__bookmark${isSaved ? ' search-page__bookmark--saved' : ''}`}
            type="button"
            aria-label={isSaved ? `${song.title} is saved` : `Save ${song.title} to your library`}
            aria-pressed={isSaved}
            disabled={isSaved || isSaving}
            onClick={() => void saveSong()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 3.75h12v17l-6-4-6 4v-17z" />
            </svg>
          </button>
          <div className="individual-song__details">
            <p className="individual-song__eyebrow">Song</p>
            <h1>{song.title || 'Untitled song'}</h1>
            {libraryError && (
              <p className="individual-song__library-error" role="alert">
                {libraryError}
                {authStatus === 'guest' && <> <Link to="/login">Log in</Link>.</>}
              </p>
            )}
            <p className="individual-song__artist">
              {song.artist_name ? (
                <Link
                  className="individual-song__artist-link"
                  to={`/artists/by-name/${encodeURIComponent(artistName)}`}
                  state={{
                    from: `${location.pathname}${location.search}`,
                  }}
                >
                  {artistName}
                </Link>
              ) : artistName}
            </p>
            <dl className="individual-song__metadata">
              {album?.title && (
                <div>
                  <dt>Album</dt>
                  <dd>{album.title}</dd>
                </div>
              )}
            </dl>
          </div>
        </article>
      )}
    </main>
  );
}