import dotenv
dotenv.load_dotenv() #Load environment variables first

from flask import Flask
from flask_cors import CORS
from routes.auth import auth 
from routes.profile import profile
from routes.forum import posts_bp
from routes.albums import albums_bp
from routes.spotify import spotify_bp
from routes.search import search_bp
from routes.library import library_bp
from routes.tier_list import tier_lists_bp
from routes.ratings import ratings_bp
from routes.friends import friends_bp

app = Flask(__name__)

CORS(
    app,
    origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175"
    ],
    supports_credentials=True
)

app.register_blueprint(auth, url_prefix="/api/auth")
app.register_blueprint(profile, url_prefix="/profile") 
app.register_blueprint(posts_bp, url_prefix="/api/posts")
app.register_blueprint(albums_bp, url_prefix="/api/albums")
app.register_blueprint(spotify_bp, url_prefix="/api/spotify")
app.register_blueprint(search_bp, url_prefix="/api/search")
app.register_blueprint(library_bp, url_prefix="/api/library")
app.register_blueprint(tier_lists_bp, url_prefix='/api/tierlists')
app.register_blueprint(ratings_bp, url_prefix="/api/ratings")
app.register_blueprint(friends_bp, url_prefix="/api/friends")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)

    