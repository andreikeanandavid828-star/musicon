import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import Button from '../../Button.jsx';
import SongArtwork from '../../gather_music/SongArtwork.jsx';
import { getGenreCover } from '../../gather_music/genreCovers.js';

/**
 * @fileoverview Implements the interactive song tier-list editor and public browser.
 * @module TierList
 */

const DEFAULT_TIER_LIST_TITLE = 'Untitled Tier List';
const DEFAULT_TIER_NAMES = {
    S: 'S',
    A: 'A',
    B: 'B',
    C: 'C',
    D: 'D',
};
const TIER_KEYS = Object.keys(DEFAULT_TIER_NAMES);

const emptyTierList = () => ({
    S: [],
    A: [],
    B: [],
    C: [],
    D: [],
    neutral: [],
});

function TierListArtwork({ song, className }) {
    const album = Array.isArray(song.albums) ? song.albums[0] : song.albums;
    const coverUrl = getGenreCover(song) || song.cover_image_url || album?.cover_image_url;

    return coverUrl ? (
        <div className={`song-artwork ${className}`} aria-hidden="true">
            <img src={coverUrl} alt="" />
        </div>
    ) : (
        <SongArtwork song={song} className={className} />
    );
}

export default function TierList({ isAuthenticated = false, userId = null }) {
    const location = useLocation();
    const { tierListId } = useParams();

    // View modes: 'menu' | 'editor' | 'public-feed' | 'public-view'
    const [viewMode, setViewMode] = useState('menu');
    const [feedSource, setFeedSource] = useState('public'); // 'public' | 'favorites'
    const [publicLists, setPublicLists] = useState([]);
    const [selectedPublicList, setSelectedPublicList] = useState(null);
    const [feedError, setFeedError] = useState('');

    const [tiers, setTiers] = useState(emptyTierList);
    const [isSongPickerOpen, setIsSongPickerOpen] = useState(false);
    const [savedSongs, setSavedSongs] = useState([]);
    const [isLoadingSavedSongs, setIsLoadingSavedSongs] = useState(false);
    const [savedSongsError, setSavedSongsError] = useState('');
    const [songSearch, setSongSearch] = useState('');
    const [songSearchPage, setSongSearchPage] = useState(1);
    const [searchResults, setSearchResults] = useState([]);
    const [searchTotalPages, setSearchTotalPages] = useState(0);
    const [hasNextSearchPage, setHasNextSearchPage] = useState(false);
    const [isSearchingSongs, setIsSearchingSongs] = useState(false);
    const [songSearchError, setSongSearchError] = useState('');
    const [listTitle, setListTitle] = useState(DEFAULT_TIER_LIST_TITLE);
    const [titleDraft, setTitleDraft] = useState(DEFAULT_TIER_LIST_TITLE);
    const [isEditingTitle, setIsEditingTitle] = useState(false);
    const [tierNames, setTierNames] = useState(DEFAULT_TIER_NAMES);
    const [tierDraft, setTierDraft] = useState('');
    const [editingTier, setEditingTier] = useState(null);
    const [shareNotice, setShareNotice] = useState('');
    const songPickerRef = useRef(null);
    const canceledTierEditRef = useRef(null);

    useEffect(() => {
        const passedList = location.state?.tierList;
        if (passedList) {
            setListTitle(passedList.title || DEFAULT_TIER_LIST_TITLE);
            setTiers({ ...emptyTierList(), ...(passedList.tiers || {}) });
            setTierNames({
                ...DEFAULT_TIER_NAMES,
                ...(passedList.tier_names || passedList.tierNames || {}),
            });
            setShareNotice('');
            setViewMode('editor');
            return;
        }

        if (!tierListId) return;

        let active = true;
        async function fetchTierListById() {
            try {
                const response = await fetch(`http://localhost:5000/api/tierlists/${tierListId}`, {
                    credentials: 'include',
                });
                const data = await response.json();
                if (!active || !response.ok || !data.tier_list) return;

                const loaded = data.tier_list;
                setListTitle(loaded.title || DEFAULT_TIER_LIST_TITLE);
                setTiers({ ...emptyTierList(), ...(loaded.tiers || {}) });
                setTierNames({
                    ...DEFAULT_TIER_NAMES,
                    ...(loaded.tier_names || loaded.tierNames || {}),
                });
                setShareNotice('');
                setViewMode('editor');
            } catch {
                // Keep current view on network error
            }
        }

        void fetchTierListById();
        return () => { active = false; };
    }, [location.state, tierListId]);

    useEffect(() => {
        const dialog = songPickerRef.current;
        if (!dialog) return;

        if (isSongPickerOpen && !dialog.open) dialog.showModal();
        if (!isSongPickerOpen && dialog.open) dialog.close();
    }, [isSongPickerOpen]);

    useEffect(() => {
        if (!isSongPickerOpen) return undefined;

        if (!isAuthenticated) {
            setSavedSongs([]);
            setSavedSongsError('');
            setIsLoadingSavedSongs(false);
            return undefined;
        }

        if (!userId) {
            setSavedSongs([]);
            setSavedSongsError('Your account could not be loaded. Please retry the session check.');
            setIsLoadingSavedSongs(false);
            return undefined;
        }

        const controller = new AbortController();
        setIsLoadingSavedSongs(true);
        setSavedSongsError('');

        async function fetchSavedSongs() {
            try {
                const loadedSongs = [];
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

                    if (Array.isArray(data.songs)) loadedSongs.push(...data.songs);
                    hasNextPage = typeof data.has_next === 'boolean'
                        ? data.has_next
                        : Number(data.total_pages) > page;
                    page += 1;
                }

                setSavedSongs(loadedSongs);
            } catch (error) {
                if (error.name !== 'AbortError') {
                    setSavedSongs([]);
                    setSavedSongsError(error.message || 'Unable to load saved songs.');
                }
            } finally {
                if (!controller.signal.aborted) setIsLoadingSavedSongs(false);
            }
        }

        void fetchSavedSongs();
        return () => controller.abort();
    }, [isAuthenticated, isSongPickerOpen, userId]);

    useEffect(() => {
        const query = songSearch.trim();
        if (!isSongPickerOpen || !query) {
            setSearchResults([]);
            setSearchTotalPages(0);
            setHasNextSearchPage(false);
            setSongSearchError('');
            setIsSearchingSongs(false);
            return undefined;
        }

        const controller = new AbortController();
        setSearchResults([]);
        setSearchTotalPages(0);
        setHasNextSearchPage(false);
        setSongSearchError('');
        setIsSearchingSongs(true);

        async function searchSongs() {
            try {
                const params = new URLSearchParams({
                    q: query,
                    page: String(songSearchPage),
                });
                const response = await fetch(
                    `http://localhost:5000/api/search/songs?${params.toString()}`,
                    { signal: controller.signal },
                );
                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.error || 'Unable to search songs.');
                }

                setSearchResults(Array.isArray(data.songs) ? data.songs.slice(0, 20) : []);
                setSearchTotalPages(Number.isInteger(data.total_pages) ? data.total_pages : 0);
                setHasNextSearchPage(
                    typeof data.has_next === 'boolean'
                        ? data.has_next
                        : Number(data.total_pages) > songSearchPage,
                );
            } catch (error) {
                if (error.name !== 'AbortError') {
                    setSearchResults([]);
                    setSearchTotalPages(0);
                    setHasNextSearchPage(false);
                    setSongSearchError(error.message || 'Unable to search songs.');
                }
            } finally {
                if (!controller.signal.aborted) setIsSearchingSongs(false);
            }
        }

        void searchSongs();
        return () => controller.abort();
    }, [isSongPickerOpen, songSearch, songSearchPage]);

    async function loadPublicTierLists() {
        setFeedError('');
        setFeedSource('public');
        try {
            const response = await fetch('http://localhost:5000/api/tierlists', {
                credentials: 'include',
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Failed to load public tier lists');
            setPublicLists(data.tier_lists || []);
            setViewMode('public-feed');
        } catch (err) {
            setFeedError(err.message || 'Could not load public tier lists.');
            setViewMode('public-feed');
        }
    }

    async function loadFavoriteTierLists() {
        setFeedError('');
        setFeedSource('favorites');
        try {
            const response = await fetch('http://localhost:5000/api/tierlists/favorites', {
                credentials: 'include',
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Failed to load favorite tier lists');
            setPublicLists(data.tier_lists || []);
            setViewMode('public-feed');
        } catch (err) {
            setFeedError(err.message || 'Could not load favorite tier lists.');
            setViewMode('public-feed');
        }
    }

    async function toggleFavorite(targetId) {
        if (!isAuthenticated) return;
        try {
            const response = await fetch(`http://localhost:5000/api/tierlists/${targetId}/favorite`, {
                method: 'POST',
                credentials: 'include',
            });
            const data = await response.json();
            if (!response.ok) return;

            const nextFavorited = Boolean(data.favorited);

            setPublicLists((current) => {
                if (feedSource === 'favorites' && !nextFavorited) {
                    return current.filter((item) => item.id !== targetId);
                }
                return current.map((item) =>
                    item.id === targetId ? { ...item, is_favorited: nextFavorited } : item,
                );
            });

            setSelectedPublicList((current) =>
                current && current.id === targetId
                    ? { ...current, is_favorited: nextFavorited }
                    : current,
            );
        } catch {
            // Keep existing state on network error
        }
    }

    const addedSongIds = new Set(
        Object.values(tiers).flat().map((song) => song.catalogId),
    );

    function finishTitleEdit() {
        const title = titleDraft.trim();
        if (title) setListTitle(title);
        setIsEditingTitle(false);
    }

    function finishTierEdit(tierKey) {
        if (canceledTierEditRef.current === tierKey) {
            canceledTierEditRef.current = null;
            return;
        }

        const name = tierDraft.trim();
        if (name) {
            setTierNames((currentNames) => ({ ...currentNames, [tierKey]: name }));
        }
        setEditingTier(null);
    }

    async function handleShare() {
        if (listTitle === DEFAULT_TIER_LIST_TITLE) {
            setShareNotice('Name your tier list before sharing.');
            setTitleDraft(listTitle);
            setIsEditingTitle(true);
            return;
        }

        try {
            setShareNotice('Saving and publishing...');
            const response = await fetch('http://localhost:5000/api/tierlists', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: listTitle,
                    tiers: tiers,
                    tierNames: tierNames,
                    is_public: true,
                }),
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Failed to save');

            const shareUrl = `${window.location.origin}/tierlist/${data.tier_list.id}`;
            navigator.clipboard.writeText(shareUrl);
            setShareNotice('Published! Link copied to clipboard.');
        } catch (err) {
            setShareNotice('Could not save tier list. Are you logged in?');
        }
    }

    function renderSongPickerResult(song) {
        const isAdded = addedSongIds.has(song.id);
        const album = Array.isArray(song.albums) ? song.albums[0] : song.albums;
        const coverUrl = getGenreCover(song) || song.cover_image_url || album?.cover_image_url;

        return (
            <li className="search-page__song tierlist-song-picker__result" key={song.id}>
                <div className="tierlist-song-picker__result-main">
                    <div className="song-artwork album-cover search-page__artwork">
                        {coverUrl && <img src={coverUrl} alt="" />}
                    </div>
                    <span className="search-page__song-copy">
                        <span className="album-songs__title">{song.title}</span>
                        <span className="album-songs__artist">
                            {song.artist_name || song.artist || 'Unknown artist'}
                        </span>
                    </span>
                </div>
                <button
                    className="tierlist-song-picker__add"
                    type="button"
                    disabled={isAdded}
                    onClick={() => addSong(song)}
                >
                    {isAdded ? 'Added' : 'Add'}
                </button>
            </li>
        );
    }

    function addSong(song) {
        if (addedSongIds.has(song.id)) return;

        setTiers((currentTiers) => ({
            ...currentTiers,
            neutral: [
                ...currentTiers.neutral,
                {
                    id: `${song.id}-${Date.now()}-${Math.random()}`,
                    catalogId: song.id,
                    title: song.title,
                    src: song.src,
                    genre: song.genre,
                    albums: song.albums,
                    cover_image_url: song.cover_image_url,
                    artist: song.artist,
                    artist_name: song.artist_name,
                },
            ],
        }));
        closeSongPicker();
    }

    function closeSongPicker() {
        setIsSongPickerOpen(false);
        setSongSearch('');
        setSongSearchPage(1);
    }

    function moveSong(event, destination) {
        event.preventDefault();
        const songId = event.dataTransfer.getData('text/plain');
        if (!songId) return;

        setTiers((currentTiers) => {
            let movedSong;
            const nextTiers = Object.fromEntries(
                Object.entries(currentTiers).map(([tierName, songs]) => [
                    tierName,
                    songs.filter((song) => {
                        if (song.id !== songId) return true;
                        movedSong = song;
                        return false;
                    }),
                ]),
            );

            if (movedSong) nextTiers[destination] = [...nextTiers[destination], movedSong];
            return nextTiers;
        });
    }

    function renderStarButton(item) {
        if (!isAuthenticated) return null;

        return (
            <button
                type="button"
                className="tierlist-favorite-star"
                aria-label={item.is_favorited ? 'Remove from favorites' : 'Add to favorites'}
                aria-pressed={Boolean(item.is_favorited)}
                style={{
                    background: 'transparent',
                    border: 'none',
                    fontSize: '1.35rem',
                    cursor: 'pointer',
                    color: item.is_favorited ? '#f5b700' : 'inherit',
                }}
                onClick={(event) => {
                    event.stopPropagation();
                    void toggleFavorite(item.id);
                }}
            >
                {item.is_favorited ? '★' : '☆'}
            </button>
        );
    }

    return (
        <main className="tierlist-page">
            <h1>Tier List</h1>

            {viewMode === 'menu' && (
                <section className="tierlist-start" aria-label="Tier list options">
                    <p>Choose from the available songs and rank your favorites.</p>
                    <div className="tierlist-actions">
                        <Button
                            className="button--primary"
                            onClick={() => {
                                setTiers(emptyTierList());
                                setTierNames(DEFAULT_TIER_NAMES);
                                setListTitle(DEFAULT_TIER_LIST_TITLE);
                                setShareNotice('');
                                setViewMode('editor');
                            }}
                        >
                            New Tier List
                        </Button>
                        <Button onClick={loadPublicTierLists}>Find a Public Tier List</Button>
                        {isAuthenticated && (
                            <Button onClick={loadFavoriteTierLists}>Favorites</Button>
                        )}
                    </div>
                </section>
            )}

            {viewMode === 'public-feed' && (
                <section className="tierlist-feed" aria-label="Tier list feed">
                    <div className="tierlist-titlebar">
                        <h2>
                            {feedSource === 'favorites' ? 'Favorite Tier Lists' : 'Public Tier Lists'}
                        </h2>
                        <Button type="button" onClick={() => setViewMode('menu')}>← Back</Button>
                    </div>

                    {feedError && <p role="alert" className="error-msg">{feedError}</p>}

                    {publicLists.length === 0 ? (
                        <p>
                            {feedSource === 'favorites'
                                ? 'No favorite tier lists yet. Click the star on a public tier list to save it!'
                                : 'No public tier lists yet. Create and share one to be the first!'}
                        </p>
                    ) : (
                        <div className="forum-list">
                            {publicLists.map((item) => (
                                <article
                                    key={item.id}
                                    className="forum-post"
                                    style={{
                                        cursor: 'pointer',
                                        padding: '16px',
                                        marginBottom: '12px',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                    }}
                                    onClick={() => {
                                        setSelectedPublicList(item);
                                        setViewMode('public-view');
                                    }}
                                >
                                    <div>
                                        <h3>{item.title}</h3>
                                        <span className="forum-post-meta">
                                            Created by {item.users?.username || 'Anonymous'}
                                        </span>
                                    </div>
                                    {renderStarButton(item)}
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {viewMode === 'public-view' && selectedPublicList && (
                <section className="tierlist-board" aria-label="Public tier list view">
                    <div className="tierlist-titlebar">
                        <div>
                            <h2>{selectedPublicList.title}</h2>
                            <span className="forum-post-meta">
                                Created by {selectedPublicList.users?.username || 'Anonymous'}
                            </span>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            {renderStarButton(selectedPublicList)}
                            <Button
                                type="button"
                                onClick={
                                    feedSource === 'favorites'
                                        ? loadFavoriteTierLists
                                        : loadPublicTierLists
                                }
                            >
                                ← Back to {feedSource === 'favorites' ? 'Favorites' : 'Public Lists'}
                            </Button>
                        </div>
                    </div>

                    <div className="tierlist-rows">
                        {TIER_KEYS.map((tierKey) => {
                            const labels = selectedPublicList.tier_names || DEFAULT_TIER_NAMES;
                            const rowSongs = selectedPublicList.tiers?.[tierKey] || [];
                            return (
                                <div className={`tierlist-row tierlist-row--${tierKey.toLowerCase()}`} key={tierKey}>
                                    <h3>{labels[tierKey] || tierKey}</h3>
                                    <div className="tierlist-songs">
                                        {rowSongs.map((song) => (
                                            <div
                                                className="tierlist-song tierlist-song--artwork"
                                                title={song.title}
                                                aria-label={song.title}
                                                role="img"
                                                key={song.id}
                                            >
                                                <TierListArtwork song={song} className="tierlist-song__artwork" />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {viewMode === 'editor' && (
                <section className="tierlist-board" aria-label="Tier list editor">
                    <div className="tierlist-titlebar">
                        <h2>
                            {isEditingTitle ? (
                                <input
                                    className="form-input tierlist-title-input"
                                    aria-label="Tier list title"
                                    autoFocus
                                    value={titleDraft}
                                    onChange={(event) => {
                                        setTitleDraft(event.target.value);
                                        setShareNotice('');
                                    }}
                                    onBlur={finishTitleEdit}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter') finishTitleEdit();
                                        if (event.key === 'Escape') {
                                            setTitleDraft(listTitle);
                                            setIsEditingTitle(false);
                                        }
                                    }}
                                />
                            ) : (
                                <button
                                    className="tierlist-title-button"
                                    type="button"
                                    onClick={() => {
                                        setTitleDraft(listTitle);
                                        setIsEditingTitle(true);
                                    }}
                                    aria-label={`Edit tier list title: ${listTitle}`}
                                >
                                    {listTitle}
                                    <svg
                                        className="tierlist-title-pencil"
                                        viewBox="0 0 16 16"
                                        aria-hidden="true"
                                    >
                                        <path d="M11.7 1.3a1 1 0 0 1 1.4 0l1.6 1.6a1 1 0 0 1 0 1.4l-9.2 9.2-3.5.7.7-3.5 9-9.4ZM2.9 11.2l-.3 1.3 1.3-.3 7.7-7.7-1-1-7.7 7.7Z" />
                                    </svg>
                                </button>
                            )}
                        </h2>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <Button type="button" onClick={() => setViewMode('menu')}>← Back</Button>
                            <Button type="button" onClick={handleShare}>Share</Button>
                        </div>
                    </div>
                    {shareNotice && (
                        <p className="tierlist-share-notice" role="status">
                            {shareNotice}
                        </p>
                    )}
                    <div className="tierlist-rows">
                        {TIER_KEYS.map((tierKey) => (
                            <div
                                className={`tierlist-row tierlist-row--${tierKey.toLowerCase()}`}
                                key={tierKey}
                                onDragOver={(event) => event.preventDefault()}
                                onDrop={(event) => moveSong(event, tierKey)}
                            >
                                <h3>
                                    {editingTier === tierKey ? (
                                        <input
                                            className="form-input tierlist-tier-input"
                                            aria-label={`${tierKey} tier name`}
                                            autoFocus
                                            value={tierDraft}
                                            onChange={(event) => setTierDraft(event.target.value)}
                                            onBlur={() => finishTierEdit(tierKey)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter') event.currentTarget.blur();
                                                if (event.key === 'Escape') {
                                                    canceledTierEditRef.current = tierKey;
                                                    setTierDraft(tierNames[tierKey]);
                                                    setEditingTier(null);
                                                }
                                            }}
                                        />
                                    ) : (
                                        <button
                                            className="tierlist-tier-button"
                                            type="button"
                                            aria-label={`Edit ${tierNames[tierKey]} tier name`}
                                            onClick={() => {
                                                canceledTierEditRef.current = null;
                                                setTierDraft(tierNames[tierKey]);
                                                setEditingTier(tierKey);
                                            }}
                                        >
                                            {tierNames[tierKey]}
                                        </button>
                                    )}
                                </h3>
                                <div className="tierlist-songs" aria-label={`${tierNames[tierKey]} tier`}>
                                    {tiers[tierKey].map((song) => (
                                        <div
                                            className="tierlist-song tierlist-song--artwork"
                                            title={song.title}
                                            aria-label={song.title}
                                            role="img"
                                            draggable
                                            key={song.id}
                                            onDragStart={(event) => event.dataTransfer.setData('text/plain', song.id)}
                                        >
                                            <TierListArtwork song={song} className="tierlist-song__artwork" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                    <div
                        className="tierlist-neutral"
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => moveSong(event, 'neutral')}
                    >
                        <div className="tierlist-songs">
                            {tiers.neutral.map((song) => (
                                <div
                                    className="tierlist-song tierlist-song--artwork"
                                    title={song.title}
                                    aria-label={song.title}
                                    role="img"
                                    draggable
                                    key={song.id}
                                    onDragStart={(event) => event.dataTransfer.setData('text/plain', song.id)}
                                >
                                    <TierListArtwork song={song} className="tierlist-song__artwork" />
                                </div>
                            ))}
                        </div>
                        <Button
                            className="button--primary"
                            type="button"
                            onClick={() => setIsSongPickerOpen(true)}
                        >
                            Add new song
                        </Button>
                    </div>
                </section>
            )}

            <dialog
                ref={songPickerRef}
                className="tierlist-song-picker"
                aria-labelledby="tierlist-song-picker-title"
                onClose={closeSongPicker}
            >
                <div className="tierlist-song-picker__header">
                    <div>
                        <h2 id="tierlist-song-picker-title">Choose a song</h2>
                        <p>Choose from your saved songs or search for another song.</p>
                    </div>
                    <Button
                        type="button"
                        aria-label="Close song picker"
                        onClick={closeSongPicker}
                    >
                        Close
                    </Button>
                </div>
                <div className="tierlist-song-picker__body">
                    <label className="tierlist-song-picker__search">
                        <span className="visually-hidden">Search songs</span>
                        <input
                            className="form-input"
                            type="search"
                            value={songSearch}
                            placeholder="Search songs..."
                            onChange={(event) => {
                                setSongSearch(event.target.value);
                                setSongSearchPage(1);
                            }}
                        />
                    </label>
                    <p className="tierlist-song-picker__section-title">
                        {songSearch.trim() ? 'Search results' : 'Your saved songs'}
                    </p>
                    {songSearch.trim() ? (
                        isSearchingSongs ? (
                            <p className="home-empty" role="status">Searching songs…</p>
                        ) : songSearchError ? (
                            <p className="search-page__error" role="alert">{songSearchError}</p>
                        ) : searchResults.length === 0 ? (
                            <p className="home-empty">No songs found.</p>
                        ) : (
                            <ul className="album-songs tierlist-song-picker__results" aria-label="Song search results">
                                {searchResults.map((song) => renderSongPickerResult(song))}
                            </ul>
                        )
                    ) : isLoadingSavedSongs ? (
                        <p className="home-empty" role="status">Loading your saved songs…</p>
                    ) : savedSongsError ? (
                        <p className="search-page__error" role="alert">{savedSongsError}</p>
                    ) : !isAuthenticated ? (
                        <p className="home-empty">
                            Log in to see your saved songs. You can still search for songs above.
                        </p>
                    ) : savedSongs.length === 0 ? (
                        <p className="home-empty">You have no saved songs yet. Search for songs above.</p>
                    ) : (
                        <ul className="album-songs tierlist-song-picker__results" aria-label="Your saved songs">
                            {savedSongs.map((song) => renderSongPickerResult(song))}
                        </ul>
                    )}
                    {songSearch.trim() && searchResults.length > 0 && (
                        <nav className="search-page__pagination" aria-label="Song search pagination">
                            <button
                                className="search-page__pagination-button"
                                type="button"
                                disabled={songSearchPage <= 1 || isSearchingSongs}
                                onClick={() => setSongSearchPage((page) => page - 1)}
                            >
                                Previous
                            </button>
                            <span aria-live="polite">
                                Page {songSearchPage}
                                {searchTotalPages > 0 ? ` of ${searchTotalPages}` : ''}
                            </span>
                            <button
                                className="search-page__pagination-button"
                                type="button"
                                disabled={!hasNextSearchPage || isSearchingSongs}
                                onClick={() => setSongSearchPage((page) => page + 1)}
                            >
                                Next
                            </button>
                        </nav>
                    )}
                </div>
            </dialog>
        </main>
    );
}