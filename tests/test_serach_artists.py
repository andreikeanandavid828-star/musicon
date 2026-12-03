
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
# SEARCH ARTISTS TESTS
# --------------------------------

# Test 1: Successful artist search
def test_search_artist(client):
    with patch("routes.search.supabase") as db:
        result = MagicMock()
        result.data = [{"name": "Adele"}]
        result.count = 1

        db.table.return_value.select.return_value \
            .ilike.return_value.order.return_value \
            .order.return_value.range.return_value \
            .execute.return_value = result

        response = client.get("/api/search/artists?q=Adele")

    assert response.status_code == 200
    assert response.json["artists"][0]["name"] == "Adele"


# Test 2: Empty artist search
def test_empty_artist(client):
    response = client.get("/api/search/artists?q=")

    assert response.status_code == 200
    assert response.json["artists"] == []


# Test 3: Invalid artist page
def test_artist_page(client):
    response = client.get("/api/search/artists?q=Adele&page=0")

    assert response.status_code == 400


# Test 4: Artist query too long
def test_artist_long_query(client):
    response = client.get(
        "/api/search/artists",
        query_string={"q": "a" * 101}
    )

    assert response.status_code == 400


# Test 5: Artist database error
def test_artist_error(client):
    with patch("routes.search.supabase") as db:
        db.table.side_effect = Exception("Database error")

        response = client.get("/api/search/artists?q=Adele")

    assert response.status_code == 500
