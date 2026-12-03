from flask import Blueprint, request, jsonify
from utility import supabase, get_authenticated_user

tier_lists_bp = Blueprint('tier_lists', __name__)


# 1. Save or Create a Tier List
@tier_lists_bp.route('/', methods=['POST', 'OPTIONS'], strict_slashes=False)
def save_tier_list():
    if request.method == 'OPTIONS':
        return '', 200

    user = get_authenticated_user()
    if not user:
        return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json() or {}
    title = data.get('title', 'Untitled Tier List')
    tiers = data.get('tiers', {})
    tier_names = data.get('tierNames', {})
    is_public = data.get('is_public', False)

    try:
        response = supabase.table('tier_lists').insert({
            'user_id': str(user.id),
            'title': title,
            'tiers': tiers,
            'tier_names': tier_names,
            'is_public': is_public
        }).execute()

        return jsonify({'message': 'Tier list saved successfully', 'tier_list': response.data[0]}), 201
    except Exception as e:
        print("save_tier_list error:", repr(e), flush=True)
        return jsonify({'error': str(e)}), 500


# 2. Get User's Saved Tier Lists (for Profile)
@tier_lists_bp.route('/me', methods=['GET', 'OPTIONS'], strict_slashes=False)
def get_my_tier_lists():
    if request.method == 'OPTIONS':
        return '', 200

    user = get_authenticated_user()
    if not user:
        return jsonify({'error': 'Unauthorized'}), 401

    try:
        response = (
            supabase.table('tier_lists')
            .select('*')
            .eq('user_id', str(user.id))
            .order('created_at', desc=True)
            .execute()
        )
        return jsonify({'tier_lists': response.data}), 200
    except Exception as e:
        print("get_my_tier_lists error:", repr(e), flush=True)
        return jsonify({'error': str(e)}), 500


# 3. Get Logged-In User's Favorited Tier Lists (must be before /<tier_list_id>)
@tier_lists_bp.route('/favorites', methods=['GET', 'OPTIONS'], strict_slashes=False)
def get_favorite_tier_lists():
    if request.method == 'OPTIONS':
        return '', 200

    user = get_authenticated_user()
    if not user:
        return jsonify({'error': 'Unauthorized'}), 401

    try:
        fav_res = (
            supabase.table('tier_list_favorites')
            .select('tier_list_id, created_at')
            .eq('user_id', str(user.id))
            .order('created_at', desc=True)
            .execute()
        )
        fav_ids = [row['tier_list_id'] for row in (fav_res.data or [])]

        if not fav_ids:
            return jsonify({'tier_lists': []}), 200

        lists_res = (
            supabase.table('tier_lists')
            .select('*, users!tier_lists_user_id_fkey(username)')
            .in_('id', fav_ids)
            .execute()
        )
        by_id = {row['id']: {**row, 'is_favorited': True} for row in (lists_res.data or [])}
        ordered_lists = [by_id[tid] for tid in fav_ids if tid in by_id]

        return jsonify({'tier_lists': ordered_lists}), 200
    except Exception as e:
        print("get_favorite_tier_lists error:", repr(e), flush=True)
        return jsonify({'error': str(e)}), 500


# 4. Toggle Favorite on a Tier List (Account Required)
@tier_lists_bp.route('/<tier_list_id>/favorite', methods=['POST', 'OPTIONS'], strict_slashes=False)
def toggle_favorite_tier_list(tier_list_id):
    if request.method == 'OPTIONS':
        return '', 200

    user = get_authenticated_user()
    if not user:
        return jsonify({'error': 'Unauthorized'}), 401

    user_id = str(user.id)

    try:
        existing = (
            supabase.table('tier_list_favorites')
            .select('tier_list_id')
            .eq('user_id', user_id)
            .eq('tier_list_id', tier_list_id)
            .execute()
        )

        if existing.data:
            (
                supabase.table('tier_list_favorites')
                .delete()
                .eq('user_id', user_id)
                .eq('tier_list_id', tier_list_id)
                .execute()
            )
            return jsonify({'favorited': False, 'tier_list_id': tier_list_id}), 200

        supabase.table('tier_list_favorites').insert({
            'user_id': user_id,
            'tier_list_id': tier_list_id,
        }).execute()
        return jsonify({'favorited': True, 'tier_list_id': tier_list_id}), 201
    except Exception as e:
        print("toggle_favorite error:", repr(e), flush=True)
        return jsonify({'error': str(e)}), 500


# 5. Get Single Tier List (Public or Owned)
@tier_lists_bp.route('/<tier_list_id>', methods=['GET', 'OPTIONS'], strict_slashes=False)
def get_tier_list_detail(tier_list_id):
    if request.method == 'OPTIONS':
        return '', 200

    try:
        response = (
            supabase.table('tier_lists')
            .select('*, users!tier_lists_user_id_fkey(username)')
            .eq('id', tier_list_id)
            .single()
            .execute()
        )

        if not response.data:
            return jsonify({'error': 'Tier list not found'}), 404

        tier_list = response.data
        user = get_authenticated_user()

        if not tier_list['is_public'] and (not user or str(user.id) != tier_list['user_id']):
            return jsonify({'error': 'Forbidden'}), 403

        return jsonify({'tier_list': tier_list}), 200
    except Exception as e:
        print("get_tier_list_detail error:", repr(e), flush=True)
        return jsonify({'error': str(e)}), 500


# 6. Fetch All Public Tier Lists (Public Feed)
@tier_lists_bp.route('/', methods=['GET', 'OPTIONS'], strict_slashes=False)
def get_public_tier_lists():
    if request.method == 'OPTIONS':
        return '', 200

    try:
        response = (
            supabase.table('tier_lists')
            .select('*, users!tier_lists_user_id_fkey(username)')
            .eq('is_public', True)
            .order('created_at', desc=True)
            .execute()
        )
        lists = response.data or []

        user = get_authenticated_user()
        favorited_ids = set()
        if user:
            fav_res = (
                supabase.table('tier_list_favorites')
                .select('tier_list_id')
                .eq('user_id', str(user.id))
                .execute()
            )
            favorited_ids = {row['tier_list_id'] for row in (fav_res.data or [])}

        enriched = [{**item, 'is_favorited': item['id'] in favorited_ids} for item in lists]
        return jsonify({'tier_lists': enriched}), 200
    except Exception as e:
        print("get_public_tier_lists error:", repr(e), flush=True)
        return jsonify({'error': str(e)}), 500