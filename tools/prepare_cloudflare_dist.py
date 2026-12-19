import base64
import hashlib
import json
import mimetypes
import shutil
from pathlib import Path
from PIL import Image

ROOT = Path(r"c:\new Po!\study tracker\starfall-surge")
GAME_DIR = ROOT / "game"
CF_DIR = ROOT / "cloudflare"
DIST_DIR = CF_DIR / "dist"
COVER_SRC = ROOT / "marketing" / "cover-landscape-1920x1080.png"
PUBLIC_URL = "https://starfall-surge.ahsan-arcade.workers.dev"

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".svg": "image/svg+xml",
}


def main():
    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    shutil.copytree(GAME_DIR, DIST_DIR)

    # Copy leaderboard module into dist/src/
    shutil.copy2(CF_DIR / "leaderboard.js", DIST_DIR / "src" / "leaderboard.js")

    # Create optimized 600x315 OpenGraph cover image (standard summary_large_image min size)
    with Image.open(COVER_SRC) as img:
        og = img.convert("RGB").resize((600, 315), Image.Resampling.LANCZOS)
        og.save(DIST_DIR / "og-cover.jpg", format="JPEG", quality=60, optimize=True)

    # Inject OG image + leaderboard.js into dist/index.html (keeping game/index.html pure for CrazyGames!)
    index_path = DIST_DIR / "index.html"
    html = index_path.read_text(encoding="utf-8")
    og_tags = (
        f'  <meta property="og:url" content="{PUBLIC_URL}/" />\n'
        f'  <meta property="og:image" content="{PUBLIC_URL}/og-cover.jpg" />\n'
        f'  <meta name="twitter:card" content="summary_large_image" />\n'
        f'  <meta name="twitter:title" content="Starfall Surge — Cosmic Arena Action" />\n'
        f'  <meta name="twitter:image" content="{PUBLIC_URL}/og-cover.jpg" />\n'
    )
    html = html.replace('  <meta property="og:type" content="website" />', '  <meta property="og:type" content="website" />\n' + og_tags)
    html = html.replace(
        '  <script type="module" src="src/game.js"></script>',
        '  <script type="module" src="src/game.js"></script>\n  <script defer src="src/leaderboard.js"></script>'
    )
    index_path.write_text(html, encoding="utf-8")

    # Build Cloudflare Workers Direct Upload manifest & base64 payload
    manifest = {}
    files_payload = {}
    for p in sorted(DIST_DIR.rglob("*")):
        if not p.is_file():
            continue
        rel = "/" + p.relative_to(DIST_DIR).as_posix()
        raw = p.read_bytes()
        b64 = base64.b64encode(raw).decode("ascii")
        ext = p.suffix.lstrip(".")
        # Per Cloudflare Workers Static Assets Direct Upload docs:
        # sha256(base64(bytes) + extension).slice(0, 32)
        digest = hashlib.sha256((b64 + ext).encode("utf-8")).hexdigest()[:32]
        ctype = CONTENT_TYPES.get(p.suffix.lower()) or mimetypes.guess_type(str(p))[0] or "application/octet-stream"
        manifest[rel] = {"hash": digest, "size": len(raw)}
        files_payload[digest] = {"path": rel, "base64": b64, "contentType": ctype}

    bundle = {"manifest": manifest, "files": files_payload}
    out_bundle = CF_DIR / "upload_bundle.json"
    out_bundle.write_text(json.dumps(bundle), encoding="utf-8")
    print(f"Prepared {len(manifest)} static assets for Cloudflare Workers ({out_bundle.stat().st_size / 1024:.1f} KB JSON)")


if __name__ == "__main__":
    main()
