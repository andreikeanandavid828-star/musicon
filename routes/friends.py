
"""
Module Name: Friends
Date: November 2026

Description:
Handles friend requests, accepting, declining,
canceling, removing friends, and listing friendships
using Flask and Supabase.
"""

import os
from datetime import datetime, timezone
from uuid import UUID

from flask import Blueprint, request, jsonify, g
from supabase import create_client
from utility import get_authenticated_user, supabase

friends_bp = Blueprint("friends", __name__)


def valid_uuid(value):
    """Checks whether a value is a valid UUID."""
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        return None


def get_friend_client():
    """
    Creates a request-scoped Supabase client using
    the authenticated user's JWT so RLS applies.
    """
    token = getattr(g, "auth_access_token", None) or request.cookies.get("supabase-auth-token")

    if not token:
        header = request.headers.get("Authorization", "")
        if header.startswith("Bearer "):
            token = header.split(" ", 1)[1]

    if not token:
        return None

    client = create_client(
        os.environ["SUPABASE_URL"],
        os.environ["SUPABASE_PUBLISHABLE_KEY"]
    )

    client.postgrest.auth(token)
    return client


def current_timestamp():
    """Returns the current UTC timestamp."""
    return datetime.now(timezone.utc).isoformat()


def get_relationship(client, user_id, other_id):
    """
    Finds an existing request or friendship
    between two users in either direction.
    """
    result = (
        client.table("friend_requests")
        .select("*")
        .or_(
            f"and(sender_id.eq.{user_id},"
            f"receiver_id.eq.{other_id}),"
            f"and(sender_id.eq.{other_id},"
            f"receiver_id.eq.{user_id})"
        )
        .execute()
    )

    return result.data[0] if result.data else None


@friends_bp.route("/request", methods=["POST"])
def send_friend_request():
    """
    Sends a friend request to another user.

    Input:
        receiver_id (uuid)

    Output:
        JSON confirmation and request data.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({"error": "Unauthorized"}), 401

        client = get_friend_client()
        if not client:
            return jsonify({"error": "Unauthorized"}), 401

        data = request.get_json(silent=True) or {}
        receiver_id = valid_uuid(data.get("receiver_id"))

        if not receiver_id:
            return jsonify({
                "error": "Valid receiver_id is required"
            }), 400

        sender_id = str(user.id)

        if sender_id == receiver_id:
            return jsonify({
                "error": "Cannot send a request to yourself"
            }), 400

        # Check that the receiver exists
        receiver = (
            client.table("users")
            .select("id")
            .eq("id", receiver_id)
            .limit(1)
            .execute()
        )

        if not receiver.data:
            return jsonify({
                "error": "User not found"
            }), 404

        # Check for existing requests or friendships
        existing = get_relationship(
            client, sender_id, receiver_id
        )

        if existing:
            return jsonify({
                "error": "Friend relationship already exists"
            }), 409

        result = (
            client.table("friend_requests")
            .insert({
                "sender_id": sender_id,
                "receiver_id": receiver_id,
                "status": "pending"
            })
            .execute()
        )

        return jsonify({
            "message": "Friend request sent",
            "request": result.data[0]
        }), 201

    except Exception as error:
        print("SEND FRIEND REQUEST ERROR:", error)
        return jsonify({
            "error": "Failed to send friend request"
        }), 500


@friends_bp.route(
    "/request/<request_id>/accept",
    methods=["PUT"]
)
def accept_friend_request(request_id):
    """
    Accepts a pending friend request.
    Only the receiver can accept.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({"error": "Unauthorized"}), 401

        client = get_friend_client()
        if not client:
            return jsonify({"error": "Unauthorized"}), 401

        request_id = valid_uuid(request_id)

        if not request_id:
            return jsonify({"error": "Invalid request ID"}), 400

        result = (
            client.table("friend_requests")
            .update({
                "status": "accepted",
                "updated_at": current_timestamp()
            })
            .eq("id", request_id)
            .eq("receiver_id", str(user.id))
            .eq("status", "pending")
            .execute()
        )

        if not result.data:
            return jsonify({
                "error": "Pending request not found"
            }), 404

        return jsonify({
            "message": "Friend request accepted"
        }), 200

    except Exception as error:
        print("ACCEPT FRIEND REQUEST ERROR:", error)
        return jsonify({
            "error": "Failed to accept request"
        }), 500


@friends_bp.route(
    "/request/<request_id>/decline",
    methods=["DELETE"]
)
def decline_friend_request(request_id):
    """
    Declines and deletes a pending request.
    The sender can immediately try again.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({"error": "Unauthorized"}), 401

        client = get_friend_client()
        if not client:
            return jsonify({"error": "Unauthorized"}), 401

        request_id = valid_uuid(request_id)

        if not request_id:
            return jsonify({"error": "Invalid request ID"}), 400

        result = (
            client.table("friend_requests")
            .delete()
            .eq("id", request_id)
            .eq("receiver_id", str(user.id))
            .eq("status", "pending")
            .execute()
        )

        if not result.data:
            return jsonify({
                "error": "Pending request not found"
            }), 404

        return jsonify({
            "message": "Friend request declined"
        }), 200

    except Exception as error:
        print("DECLINE FRIEND REQUEST ERROR:", error)
        return jsonify({
            "error": "Failed to decline request"
        }), 500


@friends_bp.route(
    "/request/<request_id>/cancel",
    methods=["DELETE"]
)
def cancel_friend_request(request_id):
    """
    Cancels a pending request.
    Only the sender can cancel.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({"error": "Unauthorized"}), 401

        client = get_friend_client()
        if not client:
            return jsonify({"error": "Unauthorized"}), 401

        request_id = valid_uuid(request_id)

        if not request_id:
            return jsonify({"error": "Invalid request ID"}), 400

        result = (
            client.table("friend_requests")
            .delete()
            .eq("id", request_id)
            .eq("sender_id", str(user.id))
            .eq("status", "pending")
            .execute()
        )

        if not result.data:
            return jsonify({
                "error": "Pending request not found"
            }), 404

        return jsonify({
            "message": "Friend request canceled"
        }), 200

    except Exception as error:
        print("CANCEL FRIEND REQUEST ERROR:", error)
        return jsonify({
            "error": "Failed to cancel request"
        }), 500


@friends_bp.route("/requests", methods=["GET"])
def get_friend_requests():
    """
    Returns incoming and outgoing pending requests.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({"error": "Unauthorized"}), 401

        client = get_friend_client()
        if not client:
            return jsonify({"error": "Unauthorized"}), 401

        user_id = str(user.id)

        incoming = (
            client.table("friend_requests")
            .select("id, sender_id, receiver_id, status, created_at")
            .eq("receiver_id", user_id)
            .eq("status", "pending")
            .order("created_at", desc=True)
            .execute()
        )

        outgoing = (
            client.table("friend_requests")
            .select("id, sender_id, receiver_id, status, created_at")
            .eq("sender_id", user_id)
            .eq("status", "pending")
            .order("created_at", desc=True)
            .execute()
        )

        
        # Accepted requests sent by this user.
        accepted = (
            client.table("friend_requests")
            .select("id, sender_id, receiver_id, status, updated_at")
            .eq("sender_id", user_id)
            .eq("status", "accepted")
            .order("updated_at", desc=True)
            .execute()
        )

        return jsonify({
            "incoming": incoming.data or [],
            "outgoing": outgoing.data or [],
            "accepted": accepted.data or []
        }), 200


    except Exception as error:
        print("GET FRIEND REQUESTS ERROR:", error)
        return jsonify({
            "error": "Failed to retrieve requests"
        }), 500


@friends_bp.route("/", methods=["GET"])
def get_friends():
    """
    Retrieves all accepted friends for the user.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({"error": "Unauthorized"}), 401

        client = get_friend_client()
        if not client:
            return jsonify({"error": "Unauthorized"}), 401

        user_id = str(user.id)

        result = (
            client.table("friend_requests")
            .select("sender_id, receiver_id")
            .eq("status", "accepted")
            .or_(
                f"sender_id.eq.{user_id},"
                f"receiver_id.eq.{user_id}"
            )
            .execute()
        )

        friend_ids = [
            row["receiver_id"]
            if row["sender_id"] == user_id
            else row["sender_id"]
            for row in (result.data or [])
        ]

        if not friend_ids:
            return jsonify({"friends": []}), 200

        friends = (
            client.table("users")
            .select("id, username")
            .in_("id", friend_ids)
            .execute()
        )

        return jsonify({
            "friends": friends.data or []
        }), 200

    except Exception as error:
        print("GET FRIENDS ERROR:", error)
        return jsonify({
            "error": "Failed to retrieve friends"
        }), 500


@friends_bp.route("/<friend_id>", methods=["DELETE"])
def remove_friend(friend_id):
    """
    Removes an accepted friendship.
    """
    try:
        user = get_authenticated_user()

        if not user:
            return jsonify({"error": "Unauthorized"}), 401

        client = get_friend_client()
        if not client:
            return jsonify({"error": "Unauthorized"}), 401

        friend_id = valid_uuid(friend_id)

        if not friend_id:
            return jsonify({"error": "Invalid friend ID"}), 400

        user_id = str(user.id)

        relationship = get_relationship(
            client, user_id, friend_id
        )

        if not relationship or relationship["status"] != "accepted":
            return jsonify({
                "error": "Friendship not found"
            }), 404

        result = (
            client.table("friend_requests")
            .delete()
            .eq("id", relationship["id"])
            .eq("status", "accepted")
            .execute()
        )

        if not result.data:
            return jsonify({
                "error": "Friendship not found"
            }), 404

        return jsonify({
            "message": "Friend removed"
        }), 200

    except Exception as error:
        print("REMOVE FRIEND ERROR:", error)
        return jsonify({
            "error": "Failed to remove friend"
        }), 500


# Retrieve another user's friends based on their privacy settings.
@friends_bp.route("/user/<user_id>", methods=["GET"])
def get_user_friends(user_id):
    user_id = valid_uuid(user_id)

    if not user_id:
        return jsonify({"error": "Invalid user ID"}), 400

    try:
        client = get_friend_client()

        if not client:
            client = create_client(
                os.environ["SUPABASE_URL"],
                os.environ["SUPABASE_PUBLISHABLE_KEY"]
            )

        result = client.rpc(
            "get_friend_summary",
            {"target_user": user_id}
        ).execute()

        return jsonify(result.data), 200

    except Exception as error:
        print("GET USER FRIENDS ERROR:", error)
        return jsonify({"error": "Could not load friends"}), 500


# Read or update the logged-in user's friends-list visibility.
@friends_bp.route("/privacy", methods=["GET", "PATCH"])
def friends_privacy():
    user = get_authenticated_user()

    if not user:
        return jsonify({"error": "Unauthorized"}), 401

    try:
        if request.method == "GET":
            result = (
                supabase.table("profiles")
                .select("show_friends")
                .eq("user_id", str(user.id))
                .maybe_single()
                .execute()
            )

            if not result.data:
                return jsonify({"error": "Profile not found"}), 404

            return jsonify({
                "show_friends": result.data["show_friends"]
            }), 200

        data = request.get_json(silent=True) or {}
        visible = data.get("show_friends")

        if not isinstance(visible, bool):
            return jsonify({"error": "Expected true or false"}), 400

        result = (
            supabase.table("profiles")
            .update({"show_friends": visible})
            .eq("user_id", str(user.id))
            .execute()
        )

        if not result.data:
            return jsonify({"error": "Profile not found"}), 404

        return jsonify({"show_friends": visible}), 200

    except Exception as error:
        print("FRIENDS PRIVACY ERROR:", error)
        return jsonify({"error": "Could not update friends privacy"}), 500
