import { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import ProfilePosts from './ProfilePosts.jsx';

const FRIENDS_API = 'http://localhost:5000/api/friends';

/** Displays another user's public profile. */
export default function ProfileViewer() {
  const { userId } = useParams();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('Overview');

  const [viewerPosts, setViewerPosts] = useState([]);
  const [viewerPostsLoading, setViewerPostsLoading] = useState(false);
  const [viewerPostsError, setViewerPostsError] = useState('');
  const [viewerRatings, setViewerRatings] = useState([]);
  const [viewerRatingsLoading, setViewerRatingsLoading] = useState(false);
  const [viewerRatingsError, setViewerRatingsError] = useState('');
  const [ratingsPage, setRatingsPage] = useState(1);
  const [ratingsTotalPages, setRatingsTotalPages] = useState(1);

  const [friendship, setFriendship] = useState({ status: 'loading', requestId: null });
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendError, setFriendError] = useState('');
  const [friendsSummary, setFriendsSummary] = useState({
    count: null,
    canView: false,
    friends: [],
  });
  const [friendsListError, setFriendsListError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      setLoading(true);
      setError('');
      setProfile(null);
      setActiveTab('Overview');

      try {
        const response = await fetch(
          `http://localhost:5000/profile/users/${encodeURIComponent(userId)}`,
          { signal: controller.signal }
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.error || 'Could not load profile.');
        }

        if (!data.profile) {
          throw new Error('Profile information is unavailable.');
        }

        if (!controller.signal.aborted) {
          setProfile(data.profile);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || 'Could not load profile.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadProfile();

    return () => controller.abort();
  }, [userId]);


  // Load public posts belonging to this profile.
  useEffect(() => {
    if (activeTab !== 'Posts') return;

    let active = true;

    setViewerPostsLoading(true);
    setViewerPostsError('');

    async function loadViewerPosts() {
      try {
        const response = await fetch(
          'http://localhost:5000/api/posts/'
        );

        if (!response.ok) {
          throw new Error('Could not load posts.');
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error('Unexpected posts response.');
        }

        // Display only posts created by this user.
        if (active) {
          setViewerPosts(
            data.filter((post) => post.user_id === userId)
          );
        }
      } catch (err) {
        if (active) {
          setViewerPostsError(err.message);
        }
      } finally {
        if (active) {
          setViewerPostsLoading(false);
        }
      }
    }

    void loadViewerPosts();

    return () => { active = false; };
  }, [activeTab, userId]);

  
  useEffect(() => {
    if (activeTab !== 'Ratings') return;

    const controller = new AbortController();

    async function loadRatings() {
      setViewerRatingsLoading(true);
      setViewerRatingsError('');
      setViewerRatings([]);

      try {
        const response = await fetch(
          `http://localhost:5000/api/ratings/user/${userId}?page=${ratingsPage}`,
          {
            credentials: 'include',
            signal: controller.signal,
          }
        );

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.error || 'Could not load ratings.');
        }

        if (!controller.signal.aborted) {
          setViewerRatings(data.songs || []);
          setRatingsTotalPages(data.total_pages || 1);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setViewerRatingsError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setViewerRatingsLoading(false);
        }
      }
    }

    void loadRatings();

    return () => controller.abort();
  }, [activeTab, userId, ratingsPage]);


  // Find whether the visitor and this profile have an existing relationship.
  useEffect(() => {
    if (!profile) return;

    const controller = new AbortController();
    setFriendship({ status: 'loading', requestId: null });
    setFriendError('');

    async function loadFriendship() {
      try {
        const options = { credentials: 'include', signal: controller.signal };
        const [requestsResponse, friendsResponse, meResponse] = await Promise.all([
          fetch(`${FRIENDS_API}/requests`, options),
          fetch(`${FRIENDS_API}/`, options),
          fetch('http://localhost:5000/profile/me', options),
        ]);

        if (requestsResponse.status === 401 || friendsResponse.status === 401) {
          if (!controller.signal.aborted) {
            setFriendship({ status: 'guest', requestId: null });
          }
          return;
        }

        if (!requestsResponse.ok || !friendsResponse.ok) {
          throw new Error('Could not load friendship status.');
        }

        const [requests, friends] = await Promise.all([
          requestsResponse.json(),
          friendsResponse.json(),
        ]);
        const myProfile = meResponse.ok
          ? await meResponse.json().catch(() => ({}))
          : {};

        let next = { status: 'none', requestId: null };

        if (myProfile.profile?.username === profile.username) {
          if (!controller.signal.aborted) {
            navigate('/profile', { replace: true });
          }
          return;
        } else if (Array.isArray(friends.friends) &&
                   friends.friends.some((friend) => friend.id === userId)) {
          next = { status: 'friends', requestId: null };
        } else {
          const outgoing = (requests.outgoing || []).find(
            (item) => item.receiver_id === userId
          );
          const incoming = (requests.incoming || []).find(
            (item) => item.sender_id === userId
          );

          if (outgoing) {
            next = { status: 'outgoing', requestId: outgoing.id };
          } else if (incoming) {
            next = { status: 'incoming', requestId: incoming.id };
          }
        }

        if (!controller.signal.aborted) setFriendship(next);
      } catch (err) {
        if (!controller.signal.aborted) {
          setFriendship({ status: 'unavailable', requestId: null });
          setFriendError(err.message || 'Could not load friendship status.');
        }
      }
    }

    void loadFriendship();
    return () => controller.abort();
  }, [userId, profile?.username, navigate]);

  

  useEffect(() => {
    if (!profile) return;

    const controller = new AbortController();

    async function loadPublicFriends() {
      setFriendsListError('');

      try {
        const response = await fetch(
          `${FRIENDS_API}/user/${encodeURIComponent(userId)}`,
          {
            credentials: 'include',
            signal: controller.signal,
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Could not load friends.');
        }

        const friendsWithPictures = await Promise.all(
          (data.friends || []).map(async (friend) => {
            try {
              const pictureResponse = await fetch(
                `http://localhost:5000/profile/users/${encodeURIComponent(friend.id)}`,
                { signal: controller.signal }
              );

              if (!pictureResponse.ok) return friend;

              const pictureData = await pictureResponse.json();

              return {
                ...friend,
                profilePicture: pictureData.profile?.profilePicture || null,
              };
            } catch {
              return friend;
            }
          })
        );

        if (!controller.signal.aborted) {
          setFriendsSummary({
            ...data,
            friends: friendsWithPictures,
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setFriendsListError(error.message);
        }
      }
    }

    void loadPublicFriends();
    return () => controller.abort();
  }, [userId, profile?.username, friendship.status]);

  async function handleFriendAction(action) {
    const requestId = friendship.requestId;
    const actions = {
      send: {
        method: 'POST',
        url: `${FRIENDS_API}/request`,
        body: JSON.stringify({ receiver_id: userId }),
      },
      accept: { method: 'PUT', url: `${FRIENDS_API}/request/${requestId}/accept` },
      decline: { method: 'DELETE', url: `${FRIENDS_API}/request/${requestId}/decline` },
      cancel: { method: 'DELETE', url: `${FRIENDS_API}/request/${requestId}/cancel` },
      remove: { method: 'DELETE', url: `${FRIENDS_API}/${userId}` },
    };

    const selected = actions[action];
    if (!selected) return;

    setFriendBusy(true);
    setFriendError('');

    try {
      const response = await fetch(selected.url, {
        method: selected.method,
        credentials: 'include',
        ...(selected.body && {
          headers: { 'Content-Type': 'application/json' },
          body: selected.body,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || 'Could not update friendship.');
      }

      if (action === 'send') {
        setFriendship({ status: 'outgoing', requestId: data.request?.id });
      } else if (action === 'accept') {
        setFriendship({ status: 'friends', requestId: null });
      } else {
        setFriendship({ status: 'none', requestId: null });
      }
    } catch (err) {
      setFriendError(err.message || 'Could not update friendship.');
    } finally {
      setFriendBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="profile-page">
        <p role="status">Loading profile...</p>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="profile-page">
        <h1>Profile unavailable</h1>
        <p role="alert">{error || 'Profile not found.'}</p>
        <Link to="/">Return home</Link>
      </main>
    );
  }

  const tabs = ['Overview', 'Friends', 'Ratings', 'Tier Lists', 'Posts', 'Playlists'];

  if (profile.isArtist) {
    tabs.push('Music');
  }

  const stats = [
    ['Followers', profile.followers],
    ['Following', profile.following],
    ['Friends', friendsListError ? '—' : (friendsSummary.count ?? profile.friends)],
    ['Ratings', profile.ratings],
    ['Tier Lists', profile.tierLists],
    ['Posts', profile.posts],
  ];

  const sectionDescriptions = {
    Overview: 'Public activity will appear here in a future update.',
    Ratings: 'Public music ratings are not connected yet.',
    'Tier Lists': 'Public tier lists are not connected yet.',
    Posts: 'This user’s forum posts are not connected to this view yet.',
    Playlists: 'Public playlists are not connected yet.',
    Music: 'Uploaded music will appear here in a future update.',
  };

  
return (
  <main className="profile-page">
    <button
      type="button"
      className="profile-back-link"
      onClick={() => navigate(-1)}
      style={{
        background: 'none',
        border: 'none',
        padding: 0,
        cursor: 'pointer',
        font: 'inherit',
        color: 'var(--accent)',
      }}
    >
      ← Go Back
    </button>

    <section className="profile-hero">

        <div className="profile-banner">
          {profile.bannerPicture && (
            <img src={profile.bannerPicture} alt="" />
          )}
        </div>

        <div className="profile-avatar">
          {profile.profilePicture ? (
            <img
              src={profile.profilePicture}
              alt={`${profile.username}'s profile`}
            />
          ) : (
            <span>
              {profile.username.charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        <div className="profile-identity">
          <h1 className="profile-username">
            {profile.username}
          </h1>

          {profile.isArtist && (
            <span className="artist-badge">
              Verified Artist
            </span>
          )}

          {profile.location && (
            <p className="profile-location-display">
              <span aria-hidden="true">📍</span> {profile.location}
            </p>
          )}

          <p className="profile-bio">{profile.bio}</p>

          <div className="profile-actions">
            {friendship.status === 'guest' && (
              <Link className="button button--secondary" to="/login">
                Log in to add friend
              </Link>
            )}
            {friendship.status === 'none' && (
              <button
                type="button"
                className="button button--primary"
                disabled={friendBusy}
                onClick={() => handleFriendAction('send')}
              >
                Add Friend
              </button>
            )}
            {friendship.status === 'outgoing' && (
              <>
                <span>Request Sent</span>
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={friendBusy}
                  onClick={() => handleFriendAction('cancel')}
                >
                  Cancel Request
                </button>
              </>
            )}
            {friendship.status === 'incoming' && (
              <>
                <button
                  type="button"
                  className="button button--primary"
                  disabled={friendBusy}
                  onClick={() => handleFriendAction('accept')}
                >
                  Accept Request
                </button>
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={friendBusy}
                  onClick={() => handleFriendAction('decline')}
                >
                  Decline
                </button>
              </>
            )}
            {friendship.status === 'friends' && (
              <button
                type="button"
                className="button button--secondary"
                disabled={friendBusy}
                onClick={() => handleFriendAction('remove')}
              >
                Remove Friend
              </button>
            )}
          </div>
          {friendError && <p role="alert">{friendError}</p>}
        </div>

        <section className="profile-stats">
          {stats.map(([label, value]) => (
            <div className="profile-stat" key={label}>
              <strong>{value ?? 0}</strong>
              <span>{label}</span>
            </div>
          ))}
        </section>
      </section>

      <nav className="profile-tabs" aria-label="Profile sections">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            className={
              activeTab === tab
                ? 'profile-tab profile-tab--active'
                : 'profile-tab'
            }
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>

      
      <section className="profile-content">
        {activeTab === 'Friends' ? (
          <div className="profile-section">
            <h2>Friends</h2>

            {friendsListError ? (
              <p role="alert">{friendsListError}</p>
            ) : !friendsSummary.canView ? (
              <p>This user's friends list is private.</p>
            ) : friendsSummary.friends.length === 0 ? (
              <p>No friends yet.</p>
            ) : (
              <div className="profile-actions">
                {friendsSummary.friends.map((friend) => (
                  <Link
                    key={friend.id}
                    to={`/users/${friend.id}`}
                    className="button button--secondary"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    {friend.profilePicture ? (
                      <img
                        src={friend.profilePicture}
                        alt=""
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          objectFit: 'cover',
                        }}
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        style={{
                          display: 'inline-grid',
                          placeItems: 'center',
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          background: 'var(--accent)',
                          color: 'var(--accent-on)',
                          fontWeight: 'bold',
                        }}
                      >
                        {friend.username?.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span>{friend.username}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        
        
        ) : activeTab === 'Ratings' ? (
          <div style={{ maxWidth: '700px', margin: '0 auto' }}>
            <h2 style={{ textAlign: 'center', marginBottom: '24px' }}>
              {profile.username}'s Rated Songs
            </h2>

            {viewerRatingsLoading && <p>Loading ratings...</p>}
            {viewerRatingsError && (
              <p role="alert">{viewerRatingsError}</p>
            )}

            {!viewerRatingsLoading && !viewerRatingsError &&
              viewerRatings.length === 0 && (
                <p>No rated songs yet.</p>
              )}

            {!viewerRatingsLoading && !viewerRatingsError &&
              viewerRatings.map((song) => (
                <div
                  key={song.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px',
                    padding: '16px',
                    marginBottom: '12px',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '12px',
                    textAlign: 'left',
                  }}
                >
                  {song.albums?.cover_image_url ? (
                    <img
                      src={song.albums.cover_image_url}
                      alt=""
                      style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: '8px',
                        objectFit: 'cover',
                      }}
                    />
                  ) : (
                    <div style={{
                      width: '64px',
                      height: '64px',
                      borderRadius: '8px',
                      background: 'var(--control-bg)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}>
                      ♪
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Link
                      to={`/songs/${song.id}`}
                      state={{ song }}
                      style={{
                        color: 'var(--heading)',
                        fontWeight: '600',
                        textDecoration: 'none',
                      }}
                    >
                      {song.title}
                    </Link>

                    <div style={{
                      color: 'var(--muted)',
                      fontSize: '0.85rem',
                    }}>
                      {song.artist_name || 'Unknown artist'}
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div
                      aria-label={`${song.rating} out of 5 stars`}
                      style={{
                        color: 'var(--accent)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {'★'.repeat(song.rating)}
                      {'☆'.repeat(5 - song.rating)}
                    </div>
                    <small>{song.rating}/5</small>
                  </div>
                </div>
              ))}

            {!viewerRatingsLoading && !viewerRatingsError &&
              ratingsTotalPages > 1 && (
                <div style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '12px',
                  marginTop: '20px',
                }}>
                  <button
                    type="button"
                    className="button button--secondary"
                    disabled={ratingsPage === 1}
                    onClick={() => setRatingsPage(p => p - 1)}
                  >
                    Previous
                  </button>

                  <span>
                    Page {ratingsPage} of {ratingsTotalPages}
                  </span>

                  <button
                    type="button"
                    className="button button--secondary"
                    disabled={ratingsPage >= ratingsTotalPages}
                    onClick={() => setRatingsPage(p => p + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
          </div>
        ) : activeTab === 'Posts' ? (

          <ProfilePosts
            title={`${profile.username}'s Posts`}
            posts={viewerPosts}
            loading={viewerPostsLoading}
            error={viewerPostsError}
            emptyMessage="This user hasn't posted anything yet."
          />
        ) : (
          <div className="profile-section">
            <h2>{activeTab === 'Music' ? 'Uploaded Music' : activeTab}</h2>
            <p>{sectionDescriptions[activeTab]}</p>
          </div>
        )}

      </section>

    </main>
  );
}
