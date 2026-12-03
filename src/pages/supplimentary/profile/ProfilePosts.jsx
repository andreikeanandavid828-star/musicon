
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const API = 'http://localhost:5000/api/posts';

export default function ProfilePosts({
  posts = [],
  loading = false,
  error = '',
  title = 'Posts',
  emptyMessage = 'No posts yet.',
}) {
  const [likeCounts, setLikeCounts] = useState({});
  const [commentsById, setCommentsById] = useState({});
  const [openComments, setOpenComments] = useState(null);

  // Load like counts (read-only).
  useEffect(() => {
    let active = true;

    async function loadLikes() {
      try {
        const response = await fetch(`${API}/likes/status`, {
          credentials: 'include',
        });

        if (!response.ok) throw new Error('Could not load likes.');

        const data = await response.json();

        if (active) setLikeCounts(data.counts || {});
      } catch {
        if (active) setLikeCounts({});
      }
    }

    void loadLikes();

    return () => { active = false; };
  }, [posts]);

  // Load comments and counts (read-only).
  useEffect(() => {
    let active = true;

    setCommentsById({});

    async function loadComments() {
      const entries = await Promise.all(
        posts.map(async (post) => {
          try {
            const response = await fetch(`${API}/${post.id}`, {
              credentials: 'include',
            });

            if (!response.ok) throw new Error('Comments unavailable');

            const data = await response.json();

            return [post.id, data.comments || []];
          } catch {
            return [post.id, null];
          }
        })
      );

      if (active) {
        setCommentsById(Object.fromEntries(entries));
      }
    }

    void loadComments();

    return () => { active = false; };
  }, [posts]);

  return (
    <div
      style={{
        maxWidth: '700px',
        margin: '0 auto',
        textAlign: 'left',
      }}
    >
      <h2
        style={{
          textAlign: 'center',
          marginBottom: '24px',
          color: 'var(--heading)',
        }}
      >
        {title}
      </h2>

      {loading && <p>Loading posts...</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && !error && posts.length === 0 && (
        <p>{emptyMessage}</p>
      )}

      {!loading && !error && posts.map((post) => {
        const comments = commentsById[post.id];
        const expanded = openComments === post.id;

        return (
          <article
            key={post.id}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '20px',
              marginBottom: '16px',
              color: 'var(--text)',
            }}
          >
            {/* Post title */}
            <Link
              to={`/forum/posts/${post.id}`}
              style={{
                color: 'var(--heading)',
                textDecoration: 'none',
              }}
            >
              <h3
                style={{
                  margin: '0 0 10px',
                  overflowWrap: 'anywhere',
                }}
              >
                {post.title}
              </h3>
            </Link>

            {/* Post content */}
            <p
              style={{
                margin: '0 0 14px',
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
              }}
            >
              {post.body}
            </p>

            {/* Post details */}
            <div
              style={{
                fontSize: '0.83rem',
                color: 'var(--muted)',
                marginBottom: '16px',
              }}
            >
              {post.created_at &&
                `Posted ${new Date(post.created_at).toLocaleDateString()}`}

              {post.albums?.title &&
                ` · Album: ${post.albums.title}`}
            </div>

            {/* Read-only likes and comments */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: 'var(--text)',
                  fontSize: '0.9rem',
                }}
              >
                ♥ {likeCounts[post.id] ?? '—'} Likes
              </span>

              <button
                type="button"
                className="button button--secondary"
                aria-expanded={expanded}
                onClick={() =>
                  setOpenComments(expanded ? null : post.id)
                }
              >
                💬 Comments{' '}
                {Array.isArray(comments)
                  ? `(${comments.length})`
                  : ''}
                {' '}{expanded ? '▴' : '▾'}
              </button>

              <Link
                to={`/forum/posts/${post.id}`}
                style={{
                  color: 'var(--accent)',
                  fontSize: '0.9rem',
                }}
              >
                View Discussion
              </Link>
            </div>

            {/* Read-only comment display */}
            {expanded && (
              <div
                style={{
                  marginTop: '18px',
                  paddingTop: '14px',
                  borderTop: '1px solid var(--border)',
                }}
              >
                <h4 style={{ margin: '0 0 14px' }}>
                  Comments
                </h4>

                {comments === undefined && (
                  <p>Loading comments...</p>
                )}

                {comments === null && (
                  <p>Comments unavailable.</p>
                )}

                {Array.isArray(comments) && comments.length === 0 && (
                  <p style={{ color: 'var(--muted)' }}>
                    No comments yet.
                  </p>
                )}

                {Array.isArray(comments) && comments.map((comment) => (
                  <div
                    key={comment.id}
                    style={{
                      padding: '12px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <strong style={{ color: 'var(--heading)' }}>
                      {comment.users?.username || 'Anonymous'}
                    </strong>

                    <p
                      style={{
                        margin: '6px 0 0',
                        whiteSpace: 'pre-wrap',
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {comment.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
