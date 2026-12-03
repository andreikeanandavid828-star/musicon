
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

const API = 'http://localhost:5000';

export default function Notifications() {
  const { pathname, hash } = useLocation();
  const [incoming, setIncoming] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadNotifications() {
      try {
        const response = await fetch(`${API}/api/friends/requests`, {
          credentials: 'include',
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data.error || 'Could not load notifications.');
        }

        const requests = await Promise.all(
          (data.incoming || []).map(async (request) => {
            if (request.sender?.username) {
              return { ...request, username: request.sender.username };
            }

            try {
              const result = await fetch(
                `${API}/profile/users/${encodeURIComponent(request.sender_id)}`
              );

              if (!result.ok) {
                throw new Error('Profile unavailable');
              }

              const user = await result.json();

              return {
                ...request,
                username: user.profile?.username || 'Someone',
              };
            } catch {
              return { ...request, username: 'Someone' };
            }
          })
        );

        if (active) {
          setIncoming(requests);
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

  return (
    <div style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        className="button button--secondary"
        onClick={() => setOpen((current) => !current)}
        aria-label={`Notifications, ${incoming.length} pending`}
        aria-expanded={open}
        title="Notifications"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '7px',
        }}
      >
        <span aria-hidden="true">🔔</span>

        {incoming.length > 0 && (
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
            {incoming.length}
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
          <h3
            style={{
              margin: '0 0 14px',
              color: 'var(--heading)',
            }}
          >
            Notifications
          </h3>

          {loading && <p>Loading notifications...</p>}

          {error && <p role="alert">{error}</p>}

          {!loading && !error && incoming.length === 0 && (
            <p style={{ color: 'var(--muted)' }}>
              No new notifications.
            </p>
          )}

          {!loading && incoming.length > 0 && (
            <section>
              <h4 style={{ margin: '0 0 10px' }}>
                Friend Requests
              </h4>

              {incoming.map((request) => (
                <Link
                  key={request.id}
                  to="/profile#friends"
                  onClick={() => setOpen(false)}
                  style={{
                    display: 'block',
                    padding: '12px 0',
                    borderTop: '1px solid var(--border)',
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
                      marginTop: '4px',
                    }}
                  >
                    View in Friends
                  </div>
                </Link>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
