import os
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAME_DIR = ROOT / "game"
ZIP_PATH = ROOT / "submission" / "starfall-surge-crazygames-build.zip"

def main():
    ZIP_PATH.parent.mkdir(parents=True, exist_ok=True)
    files = [p for p in sorted(GAME_DIR.rglob("*")) if p.is_file()]
    if not files:
        raise RuntimeError(f"No files found in {GAME_DIR}")

    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file_path in files:
            rel = file_path.relative_to(GAME_DIR).as_posix()
            zf.write(file_path, arcname=rel)

    total_uncompressed = sum(f.stat().st_size for f in files)
    zip_size = ZIP_PATH.stat().st_size

    print(f"Packaged {len(files)} files into {ZIP_PATH}")
    print(f"Uncompressed size: {total_uncompressed / 1024:.1f} KB")
    print(f"Compressed zip size: {zip_size / 1024:.1f} KB")
    assert (GAME_DIR / "index.html").exists(), "index.html missing at game root!"
    assert len(files) <= 1500, "Exceeds CrazyGames 1500 file limit!"
    assert total_uncompressed <= 20 * 1024 * 1024, "Exceeds CrazyGames 20MB mobile initial size limit!"
    print("CrazyGames bundle checks PASSED.")

if __name__ == "__main__":
    main()
