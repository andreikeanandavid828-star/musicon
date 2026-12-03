
"""
Module Name: Song Ratings
Date: December 2026
Programmer: Andrei David

Description:
Handles creating, updating, retrieving, and deleting
song ratings using Flask and Supabase.
"""

from datetime import datetime, timezone
from flask import Blueprint, request, jsonify

from utility.supabase_client import create_supabase_client
from utility.auth_helpers import get_authenticated_user


ratings_bp = Blueprint("ratings", __name__)

PAGE_SIZE = 20


def get_rating_client():
    """
    Creates a Supabase client for the current request.

    Inputs:
        None. Reads the authentication token from
        cookies or the Authorization header.

    Output:
        Supabase client with the user's token attached
        when the user is authenticated.
    """
    client = create_supabase_client()

    token = request.cookies.get("supabase-auth-token")

    if not token:
        auth_header = request.headers.get("Authorization", "")

        if auth_header.startswith("Bearer "):
            token = auth_header.split(" ", 1)[1]

    if token:
        client.postgrest.auth(token)

    return client


def song_exists(client, song_id):
    """
    Checks whether a song exists in the database.

    Inputs:
        client: Supabase client.
        song_id (uuid): Song identifier.

    Output:
        bool: True if the song exists.
    """
    result = (
        client.table("songs")
        .select("id")
        .eq("id", song_id)
        .limit(1)
        .execute()
    )

    return bool(result.data)


@ratings_bp.route("/<uuid:song_id>", methods=["POST"])
def rate_song(song_id):
    """
    Creates or updates a user's song rating.

    Inputs:
        song_id (uuid): Song being rated.
        rating (int): Rating between 1 and 5.

    Output:
        JSON response containing the saved rating.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({
                "error": "Authentication required"
            }), 401

        data = request.get_json(silent=True)

        if not isinstance(data, dict):
            return jsonify({
                "error": "Invalid request body"
            }), 400

        rating = data.get("rating")

        if type(rating) is not int or not 1 <= rating <= 5:
            return jsonify({
                "error": "Rating must be an integer between 1 and 5"
            }), 400

        client = get_rating_client()
        song_id = str(song_id)

        if not song_exists(client, song_id):
            return jsonify({
                "error": "Song not found"
            }), 404

        result = (
            client.table("song_ratings")
            .upsert(
                {
                    "user_id": str(user.id),
                    "song_id": song_id,
                    "rating": rating,
                    "updated_at": datetime.now(
                        timezone.utc
                    ).isoformat()
                },
                on_conflict="user_id,song_id"
            )
            .execute()
        )

        return jsonify({
            "message": "Song rating saved",
            "data": result.data
        }), 200

    except Exception as error:
        print("RATE SONG ERROR:", error)

        return jsonify({
            "error": "Failed to rate song"
        }), 500


@ratings_bp.route("/<uuid:song_id>", methods=["GET"])
def get_song_rating(song_id):
    """
    Retrieves rating information for a song.

    Inputs:
        song_id (uuid): Song identifier.

    Output:
        JSON response containing the average rating,
        total rating count, and current user's rating.
    """
    try:
        user = get_authenticated_user()

        if user:
            client = get_rating_client()
        else:
            client = create_supabase_client()

        song_id = str(song_id)

        if not song_exists(client, song_id):
            return jsonify({
                "error": "Song not found"
            }), 404

        result = (
            client.rpc(
                "get_song_rating_stats",
                {"p_song_id": song_id}
            )
            .execute()
        )

        stats = result.data[0]

        user_rating = None

        if user:
            personal_result = (
                client.table("song_ratings")
                .select("rating")
                .eq("song_id", song_id)
                .eq("user_id", str(user.id))
                .limit(1)
                .execute()
            )

            if personal_result.data:
                user_rating = personal_result.data[0]["rating"]

        return jsonify({
            "song_id": song_id,
            "average_rating": stats["average_rating"],
            "rating_count": stats["rating_count"],
            "user_rating": user_rating
        }), 200

    except Exception as error:
        print("GET SONG RATING ERROR:", error)

        return jsonify({
            "error": "Failed to retrieve song rating"
        }), 500


@ratings_bp.route("/<uuid:song_id>", methods=["DELETE"])
def remove_song_rating(song_id):
    """
    Removes the authenticated user's rating for a song.

    Inputs:
        song_id (uuid): Song identifier.

    Output:
        JSON response confirming removal or errors.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({
                "error": "Authentication required"
            }), 401

        client = get_rating_client()

        result = (
            client.table("song_ratings")
            .delete()
            .eq("user_id", str(user.id))
            .eq("song_id", str(song_id))
            .execute()
        )

        if not result.data:
            return jsonify({
                "error": "Rating not found"
            }), 404

        return jsonify({
            "message": "Song rating removed"
        }), 200

    except Exception as error:
        print("REMOVE SONG RATING ERROR:", error)

        return jsonify({
            "error": "Failed to remove song rating"
        }), 500


@ratings_bp.route("/me", methods=["GET"])
def get_user_ratings():
    """
    Retrieves songs rated by the authenticated user.

    Inputs:
        page (int): Page number for pagination.

    Output:
        JSON response containing rated songs,
        personal ratings, and pagination information.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({
                "error": "Authentication required"
            }), 401

        try:
            page = int(request.args.get("page", "1"))
        except ValueError:
            return jsonify({
                "error": "Page must be a positive integer"
            }), 400

        if page < 1:
            return jsonify({
                "error": "Page must be a positive integer"
            }), 400

        client = get_rating_client()

        start = (page - 1) * PAGE_SIZE
        end = start + PAGE_SIZE - 1

        result = (
            client.table("song_ratings")
            .select(
                "rating, created_at, updated_at, "
                "songs("
                "id, title, artist_name, album_id, "
                "duration_ms, explicit, year, genre, popularity, "
                "albums(id, title, cover_image_url)"
                ")",
                count="exact"
            )
            .eq("user_id", str(user.id))
            .order("updated_at", desc=True)
            .order("song_id")
            .range(start, end)
            .execute()
        )

        entries = result.data or []
        total = result.count or 0

        songs = [
            {
                **entry["songs"],
                "rating": entry["rating"],
                "rated_at": entry["created_at"],
                "updated_at": entry["updated_at"]
            }
            for entry in entries
            if entry.get("songs")
        ]

        total_pages = (total + PAGE_SIZE - 1) // PAGE_SIZE

        return jsonify({
            "songs": songs,
            "total": total,
            "page": page,
            "total_pages": total_pages,
            "has_next": page < total_pages
        }), 200

    except Exception as error:
        print("GET USER RATINGS ERROR:", error)

        return jsonify({
            "error": "Failed to retrieve user ratings"
        }), 500

# for public ratings

@ratings_bp.route("/user/<uuid:target_user_id>", methods=["GET"])
def get_public_user_ratings(target_user_id):
    """Retrieve another user's rated songs for their public profile."""
    try:
        page = int(request.args.get("page", "1"))
        if page < 1:
            raise ValueError()
    except ValueError:
        return jsonify({"error": "Invalid page number"}), 400

    try:
        client = get_rating_client()
        start = (page - 1) * PAGE_SIZE

        result = (
            client.table("song_ratings")
            .select(
                "rating, updated_at, "
                "songs(id, title, artist_name, "
                "albums(id, title, cover_image_url))",
                count="exact"
            )
            .eq("user_id", str(target_user_id))
            .order("updated_at", desc=True)
            .range(start, start + PAGE_SIZE - 1)
            .execute()
        )

        songs = [
            {
                **entry["songs"],
                "rating": entry["rating"],
                "updated_at": entry["updated_at"]
            }
            for entry in (result.data or [])
            if entry.get("songs")
        ]

        total = result.count or 0

        return jsonify({
            "songs": songs,
            "total": total,
            "page": page,
            "total_pages": (total + PAGE_SIZE - 1) // PAGE_SIZE
        }), 200

    except Exception as error:
        print("GET PUBLIC RATINGS ERROR:", error)
        return jsonify({
            "error": "Failed to retrieve public ratings"
        }), 500
