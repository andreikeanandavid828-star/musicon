
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

const API = 'http://localhost:5000';

export default function Notifications() {
  const { pathname, hash } = useLocation();

  const [incoming, setIncoming] = useState([]);
  const [accepted, setAccepted] = useState([]);
  const [readAccepted, setReadAccepted] = useState([]);
  const [storageKey, setStorageKey] = useState('');

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const unreadAccepted = accepted.filter(
    (request) => !readAccepted.includes(request.id)
  );

  const notificationCount = incoming.length + unreadAccepted.length;

  useEffect(() => {
    let active = true;

    async function getUsername(request, userId) {
      try {
        const response = await fetch(
          `${API}/profile/users/${encodeURIComponent(userId)}`
        );

        if (!response.ok) throw new Error('Profile unavailable');

        const data = await response.json();

        return {
          ...request,
          username: data.profile?.username || 'Someone',
        };
      } catch {
        return { ...request, username: 'Someone' };
      }
    }

    async function loadNotifications() {
      try {
        const response = await fetch(`${API}/api/friends/requests`, {
          credentials: 'include',
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.error || 'Could not load notifications.');
        }

        const acceptedData = data.accepted || [];

        const [incomingRequests, acceptedRequests] = await Promise.all([
          Promise.all(
            (data.incoming || []).map((request) =>
              getUsername(request, request.sender_id)
            )
          ),
          Promise.all(
            acceptedData.map((request) =>
              getUsername(request, request.receiver_id)
            )
          ),
        ]);

        // Remember which acceptance notifications have been read.
        const accountId = acceptedData[0]?.sender_id;
        const key = accountId
          ? `musicon-read-acceptances-${accountId}`
          : '';

        let savedRead = [];

        if (key) {
          try {
            const saved = JSON.parse(localStorage.getItem(key) || '[]');
            if (Array.isArray(saved)) savedRead = saved;
          } catch {
            savedRead = [];
          }
        }

        if (active) {
          setIncoming(incomingRequests);
          setAccepted(acceptedRequests);
          setReadAccepted(savedRead);
          setStorageKey(key);
          setError('');
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Could not load notifications.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadNotifications();

    const interval = setInterval(loadNotifications, 30000);
    window.addEventListener('friend-requests-updated', loadNotifications);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('friend-requests-updated', loadNotifications);
    };
  }, [pathname, hash]);

  function markAcceptedRead(requestId) {
    setReadAccepted((current) => {
      if (current.includes(requestId)) return current;

      const updated = [...current, requestId];

      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(updated));
        } catch {
          // The notification still updates in this session.
        }
      }

      return updated;
    });
  }

  const cardStyle = {
    padding: '12px',
    marginBottom: '8px',
    border: '1px solid var(--border)',
    borderRadius: '10px',
    background: 'var(--control-bg)',
  };

  return (
    <div style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        className="button button--secondary"
        onClick={() => setOpen((current) => !current)}
        aria-label={`Notifications, ${notificationCount} new`}
        aria-expanded={open}
        title="Notifications"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '7px',
        }}
      >
        <span aria-hidden="true">🔔</span>

        {notificationCount > 0 && (
          <span
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-on)',
              borderRadius: '999px',
              padding: '1px 7px',
              fontSize: '12px',
              fontWeight: 'bold',
            }}
          >
            {notificationCount}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            right: 0,
            zIndex: 30,
            width: '340px',
            maxWidth: 'calc(100vw - 24px)',
            maxHeight: '420px',
            overflowY: 'auto',
            padding: '16px',
            border: '1px solid var(--border)',
            borderRadius: '12px',
            background: 'var(--surface)',
            color: 'var(--text)',
            boxShadow: 'var(--shadow)',
            textAlign: 'left',
          }}
        >
          <h3 style={{ margin: '0 0 14px', color: 'var(--heading)' }}>
            Notifications
          </h3>

          {loading && <p>Loading notifications...</p>}
          {error && <p role="alert">{error}</p>}

          {!loading && !error && notificationCount === 0 && (
            <p style={{ color: 'var(--muted)' }}>
              No new notifications.
            </p>
          )}

          {/* Incoming friend requests */}
          {incoming.length > 0 && (
            <section style={{ marginBottom: '16px' }}>
              <h4 style={{ margin: '0 0 10px' }}>
                Friend Requests
              </h4>

              {incoming.map((request) => (
                <Link
                  key={request.id}
                  to="/profile#friends"
                  onClick={() => setOpen(false)}
                  style={{
                    ...cardStyle,
                    display: 'block',
                    color: 'var(--text)',
                    textDecoration: 'none',
                  }}
                >
                  <strong style={{ color: 'var(--accent)' }}>
                    {request.username}
                  </strong>
                  {' sent you a friend request.'}

                  <div
                    style={{
                      fontSize: '12px',
                      color: 'var(--muted)',
                      marginTop: '5px',
                    }}
                  >
                    View in Friends
                  </div>
                </Link>
              ))}
            </section>
          )}

          {/* Accepted friend requests */}
          {unreadAccepted.length > 0 && (
            <section>
              <h4 style={{ margin: '0 0 10px' }}>
                Friend Request Accepted 🎉
              </h4>

              {unreadAccepted.map((request) => (
                <div key={request.id} style={cardStyle}>
                  <Link
                    to={`/users/${request.receiver_id}`}
                    onClick={() => {
                      markAcceptedRead(request.id);
                      setOpen(false);
                    }}
                    style={{
                      display: 'block',
                      color: 'var(--text)',
                      textDecoration: 'none',
                    }}
                  >
                    <strong style={{ color: 'var(--accent)' }}>
                      {request.username}
                    </strong>
                    {' accepted your friend request!'}

                    <div
                      style={{
                        fontSize: '12px',
                        color: 'var(--muted)',
                        marginTop: '5px',
                      }}
                    >
                      View their profile
                    </div>
                  </Link>

                  <button
                    type="button"
                    onClick={() => markAcceptedRead(request.id)}
                    style={{
                      marginTop: '10px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--accent)',
                      cursor: 'pointer',
                      padding: 0,
                      fontSize: '12px',
                    }}
                  >
                    Mark as read
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
