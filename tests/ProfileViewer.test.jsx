/**
 * @vitest-environment jsdom
 *
 * Automated tests for ProfileViewer.jsx.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProfileViewer from "../src/pages/supplimentary/profile/ProfileViewer.jsx";

const exampleProfile = {
  username: 'testuser',
  bio: 'I love music!',
  location: 'Los Angeles',
  profilePicture: null,
  bannerPicture: null,
  isArtist: false,
  followers: 3,
  following: 2,
  friends: 1,
  ratings: 0,
  tierLists: 0,
  posts: 4,
};

function mockResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function renderViewer(userId = 'user-123') {
  return render(
    <MemoryRouter initialEntries={[`/users/${userId}`]}>
      <Routes>
        <Route path="/users/:userId" element={<ProfileViewer />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('ProfileViewer.jsx', () => {
  // Test 1: A valid public profile loads and displays correctly.
  it('displays a public profile with its username, bio and location', async () => {
    fetch.mockResolvedValue(mockResponse({ profile: exampleProfile }));

    renderViewer();

    await screen.findByRole('heading', { name: 'testuser' });
    expect(screen.getByText('I love music!')).toBeTruthy();
    expect(screen.getByText(/Los Angeles/)).toBeTruthy();
    expect(fetch.mock.calls[0][0]).toBe(
      'http://localhost:5000/profile/users/user-123'
    );
    expect(fetch.mock.calls[0][1].signal).toBeDefined();
  });

  // Test 2: A pending request shows loading feedback.
  it('shows a loading message while the request is pending', () => {
    fetch.mockReturnValue(new Promise(() => {}));

    renderViewer();

    expect(screen.getByRole('status').textContent).toBe('Loading profile...');
  });

  // Test 3: A nonexistent profile shows the server's error.
  it('shows an error for a profile that does not exist', async () => {
    fetch.mockResolvedValue(mockResponse({ error: 'User not found' }, 404));

    renderViewer();

    expect((await screen.findByRole('alert')).textContent).toBe('User not found');
    expect(screen.getByRole('heading', { name: 'Profile unavailable' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Return home' }).getAttribute('href')).toBe('/');
  });

  // Test 4: A successful response without profile data is rejected.
  it('handles a response with no profile data', async () => {
    fetch.mockResolvedValue(mockResponse({}));

    renderViewer();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Profile information is unavailable.'
    );
  });

  // Test 5: A failed network request shows an error instead of crashing.
  it('handles a network error', async () => {
    fetch.mockRejectedValue(new Error('Network unavailable'));

    renderViewer();

    expect((await screen.findByRole('alert')).textContent).toBe('Network unavailable');
  });

  // Test 6: A location omitted by the public API is not displayed.
  it('does not display a location when the API omits it', async () => {
    fetch.mockResolvedValue(mockResponse({
      profile: { ...exampleProfile, location: '' },
    }));

    const { container } = renderViewer();

    await screen.findByRole('heading', { name: 'testuser' });
    expect(container.querySelector('.profile-location-display')).toBeNull();
  });

  // Test 7: Verified artists receive the artist badge and Music tab.
  it('shows artist-only information for a verified artist', async () => {
    fetch.mockResolvedValueOnce(mockResponse({
      profile: { ...exampleProfile, isArtist: true },
    }))
    .mockResolvedValue(mockResponse({ error: 'Unauthorized' }, 401));

    renderViewer();

    await screen.findByRole('heading', { name: 'testuser' });
    expect(screen.getByText('Verified Artist')).toBeTruthy();

    const nav = screen.getByRole('navigation', { name: 'Profile sections' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Music' }));

    expect(screen.getByRole('heading', { name: 'Uploaded Music' })).toBeTruthy();
  });

  // Test 8: Normal users can switch tabs but have no Music tab.
  it('switches tabs and hides artist-only options for normal users', async () => {
    fetch
      .mockResolvedValueOnce(mockResponse({ profile: exampleProfile }))
      .mockResolvedValue(mockResponse({ error: 'Unauthorized' }, 401));

    renderViewer();

    await screen.findByRole('heading', { name: 'testuser' });

    const nav = screen.getByRole('navigation', { name: 'Profile sections' });
    expect(within(nav).queryByRole('button', { name: 'Music' })).toBeNull();
    expect(screen.queryByText('Verified Artist')).toBeNull();

    fireEvent.click(within(nav).getByRole('button', { name: 'Posts' }));

    expect(screen.getByRole('heading', { name: /Posts/i })).toBeTruthy();
    expect(
      within(nav).getByRole('button', { name: 'Posts' }).className
    ).toContain('profile-tab--active');
  });
});
