const LIBRARY_SONGS_URL = 'http://localhost:5000/api/library/userSongs';

export async function addLibrarySong(userId, songId) {
  const response = await fetch(LIBRARY_SONGS_URL, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: userId, song_id: songId }),
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Unable to save this song.');
  }
}

export async function fetchAllLibrarySongs(userId, signal) {
  const songs = [];
  let page = 1;
  let hasNextPage = true;

  while (hasNextPage) {
    const params = new URLSearchParams({
      user_id: userId,
      page: String(page),
    });
    const response = await fetch(`${LIBRARY_SONGS_URL}?${params.toString()}`, {
      credentials: 'include',
      signal,
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Unable to load saved songs.');
    }
    if (!Array.isArray(data.songs) || typeof data.has_next !== 'boolean') {
      throw new Error('The server returned an invalid library response.');
    }

    songs.push(...data.songs);
    hasNextPage = data.has_next;
    page += 1;
  }

  return songs;
}
