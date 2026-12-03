from unittest.mock import MagicMock, patch

import pytest
from flask import Flask
from routes.library import library_bp


@pytest.fixture
def client():
    app = Flask(__name__)
    app.config["TESTING"] = True
    app.register_blueprint(library_bp, url_prefix="/api/library")
    return app.test_client()


def test_add_library_song_uses_user_id_from_request(client):
    with patch("routes.library.supabase") as db:
        db.table.return_value.upsert.return_value.execute.return_value.data = []

        response = client.post(
            "/api/library/userSongs",
            json={"user_id": "user-1", "song_id": "song-1"},
        )

    assert response.status_code == 200
    db.table.return_value.upsert.assert_called_once_with(
        {"user_id": "user-1", "song_id": "song-1"},
        on_conflict="user_id,song_id",
        ignore_duplicates=True,
    )


def test_get_library_songs_returns_requested_page(client):
    result = MagicMock()
    result.data = [{
        "added_at": "2026-12-01T00:00:00Z",
        "songs": {"id": "song-1", "title": "Saved song"},
    }]
    result.count = 21

    with patch("routes.library.supabase") as db:
        query = (
            db.table.return_value.select.return_value
            .eq.return_value.order.return_value.order.return_value
        )
        query.range.return_value.execute.return_value = result

        response = client.get(
            "/api/library/userSongs",
            query_string={"user_id": "user-1", "page": "2"},
        )

    assert response.status_code == 200
    assert response.json["songs"][0]["id"] == "song-1"
    assert response.json["has_next"] is False
    query.range.assert_called_once_with(20, 39)


def test_remove_library_song_scopes_to_request_user(client):
    with patch("routes.library.supabase") as db:
        db.table.return_value.delete.return_value.eq.return_value.eq.return_value.execute.return_value.data = [
            {"song_id": "song-1"}
        ]

        response = client.delete(
            "/api/library/userSongs/song-1",
            json={"user_id": "user-1"},
        )

    assert response.status_code == 200
    scoped_query = db.table.return_value.delete.return_value
    scoped_query.eq.assert_called_once_with("user_id", "user-1")
    scoped_query.eq.return_value.eq.assert_called_once_with("song_id", "song-1")


def test_library_endpoints_require_user_id(client):
    add_response = client.post("/api/library/userSongs", json={"song_id": "song-1"})
    list_response = client.get("/api/library/userSongs")
    remove_response = client.delete("/api/library/userSongs/song-1")

    assert add_response.status_code == 400
    assert list_response.status_code == 400
    assert remove_response.status_code == 400
