
"""
Authentication utility for validating Supabase users
and refreshing expired sessions.
"""

from flask import request, g, after_this_request
from .supabase_client import create_supabase_client


def get_authenticated_user():
    # Reuse authentication already performed during this request.
    if getattr(g, "authenticated_user", None):
        return g.authenticated_user

    token = request.cookies.get("supabase-auth-token")
    refresh_token = request.cookies.get("supabase-refresh-token")

    if not token:
        header = request.headers.get("Authorization", "")
        if header.startswith("Bearer "):
            token = header.split(" ", 1)[1]

    if not token and not refresh_token:
        return None

    # Use a separate client for each request.
    client = create_supabase_client()

    # First, try the existing access token.
    if token:
        try:
            result = client.auth.get_user(token)

            if result and result.user:
                g.authenticated_user = result.user
                g.auth_access_token = token
                return result.user

        except Exception:
            pass

    # If the access token expired, try refreshing the session.
    if not refresh_token:
        return None

    try:
        refreshed = client.auth.refresh_session(refresh_token)

        if not refreshed.user or not refreshed.session:
            return None

        g.authenticated_user = refreshed.user
        g.auth_access_token = refreshed.session.access_token

        # Update both cookies when Flask sends its response.
        @after_this_request
        def update_auth_cookies(response):
            response.set_cookie(
                "supabase-auth-token",
                refreshed.session.access_token,
                httponly=True,
                samesite="Lax"
            )

            response.set_cookie(
                "supabase-refresh-token",
                refreshed.session.refresh_token,
                httponly=True,
                samesite="Lax"
            )

            response.headers["Cache-Control"] = "no-store"
            return response

        return refreshed.user

    except Exception:
        return None
