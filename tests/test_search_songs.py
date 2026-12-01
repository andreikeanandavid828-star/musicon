
import pytest
from flask import Flask
from unittest.mock import patch, MagicMock
from routes.search import search_bp


@pytest.fixture
def client():
    app = Flask(__name__)
    app.config["TESTING"] = True
    app.register_blueprint(search_bp, url_prefix="/api/search")
    return app.test_client()


# --------------------------------
# SEARCH SONGS TESTS
# --------------------------------

# Test 1: Successful song search
def test_search_song(client):
    with patch("routes.search.supabase") as db:
        result = MagicMock()
        result.data = [{"title": "Hello"}]
        result.count = 1

        db.table.return_value.select.return_value \
            .ilike.return_value.order.return_value \
            .order.return_value.range.return_value \
            .execute.return_value = result

        response = client.get("/api/search/songs?q=Hello")

    assert response.status_code == 200
    assert response.json["songs"][0]["title"] == "Hello"


# Test 2: Empty song search
def test_empty_song(client):
    response = client.get("/api/search/songs?q=")

    assert response.status_code == 200
    assert response.json["songs"] == []


# Test 3: Invalid song page
def test_song_page(client):
    response = client.get("/api/search/songs?q=Hello&page=0")

    assert response.status_code == 400


# Test 4: Song query too long
def test_song_long_query(client):
    response = client.get(
        "/api/search/songs",
        query_string={"q": "a" * 101}
    )

    assert response.status_code == 400


# Test 5: Song database error
def test_song_error(client):
    with patch("routes.search.supabase") as db:
        db.table.side_effect = Exception("Database error")

        response = client.get("/api/search/songs?q=Hello")

    assert response.status_code == 500
