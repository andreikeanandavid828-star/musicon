
from urllib import response

import pytest
from flask import Flask
from unittest.mock import patch, MagicMock
from routes.tier_list import tier_lists_bp


@pytest.fixture
def client():
    app = Flask(__name__)
    app.config["TESTING"] = True
    app.register_blueprint(tier_lists_bp, url_prefix="/api/tier-lists")
    return app.test_client()


# --------------------------------
# TIER LIST TESTS
# --------------------------------

# Test 1: Successfully save a tier list
def test_save_tier_list(client):
    with patch("routes.tier_list.supabase") as db, \
         patch("routes.tier_list.get_authenticated_user") as auth:

        auth.return_value.id = "user-123"

        result = MagicMock()
        result.data = [{"title": "Favorite Albums"}]

        db.table.return_value.insert.return_value \
            .execute.return_value = result

        response = client.post("/api/tier-lists/", json={
            "title": "Favorite Albums",
            "tiers": {"S": ["album-1"]},
            "tierNames": {"S": "Amazing"},
            "is_public": True
        })

    assert response.status_code == 201
    assert response.json["tier_list"]["title"] == "Favorite Albums"


# Test 2: Unauthorized user attempts to save a tier list
def test_save_unauthorized(client):
    with patch("routes.tier_list.get_authenticated_user") as auth:
        auth.return_value = None

        response = client.post("/api/tier-lists/", json={
            "title": "My Tier List"
        })

    print("HTTP Status:", response.status_code)
    print("Response:", response.json)
    assert response.status_code == 401


# Test 3: Successfully retrieve user's saved tier lists
def test_get_my_tier_lists(client):
    with patch("routes.tier_list.supabase") as db, \
         patch("routes.tier_list.get_authenticated_user") as auth:

        auth.return_value.id = "user-123"

        result = MagicMock()
        result.data = [{"title": "Favorite Albums"}]

        db.table.return_value.select.return_value \
            .eq.return_value.order.return_value \
            .execute.return_value = result

        response = client.get("/api/tier-lists/me")

    assert response.status_code == 200
    assert response.json["tier_lists"][0]["title"] == "Favorite Albums"


# Test 4: Successfully retrieve public tier lists
def test_get_public_tier_lists(client):
    with patch("routes.tier_list.supabase") as db:
        result = MagicMock()
        result.data = [{
            "id": "tier-123",
            "title": "Public Tier List",
            "user_id": "user-123",
            "is_public": True
        }]

        db.table.return_value.select.return_value \
            .eq.return_value.order.return_value \
            .execute.return_value = result

        response = client.get("/api/tier-lists/")

    assert response.status_code == 200
    assert response.json["tier_lists"][0]["title"] == "Public Tier List"


# Test 5: Unauthorized access to a private tier list
def test_private_tier_list(client):
    with patch("routes.tier_list.supabase") as db, \
         patch("routes.tier_list.get_authenticated_user") as auth:

        auth.return_value = None

        result = MagicMock()
        result.data = {
            "id": "tier-1",
            "user_id": "user-123",
            "is_public": False
        }

        db.table.return_value.select.return_value \
            .eq.return_value.single.return_value \
            .execute.return_value = result

        response = client.get("/api/tier-lists/tier-1")

    assert response.status_code == 403


# Test 6: Database error when saving a tier list
def test_tier_list_error(client):
    with patch("routes.tier_list.supabase") as db, \
         patch("routes.tier_list.get_authenticated_user") as auth:

        auth.return_value.id = "user-123"
        db.table.side_effect = Exception("Database error")

        response = client.post("/api/tier-lists/", json={
            "title": "My Tier List"
        })

    assert response.status_code == 500
