import json
import shutil
import subprocess
import zipfile
from pathlib import Path
from PIL import Image

ROOT = Path(r"c:\new Po!\study tracker\starfall-surge")
MKT = ROOT / "marketing"
ZIP_PATH = ROOT / "submission" / "starfall-surge-crazygames-build.zip"


def check_cover(name: str, expected_size: tuple[int, int]):
    path = MKT / name
    assert path.exists(), f"Missing {path}"
    with Image.open(path) as img:
        assert img.size == expected_size, f"{name} size {img.size} != {expected_size}"
    print(f"[PASS] {name}: {expected_size[0]}x{expected_size[1]} ({path.stat().st_size / 1024:.1f} KB)")


def check_video(name: str, expected_w: int, expected_h: int):
    path = MKT / name
    assert path.exists(), f"Missing {path}"
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        raise RuntimeError("ffprobe not found")
    res = subprocess.run(
        [ffprobe, "-v", "quiet", "-print_format", "json", "-show_streams", "-show_format", str(path)],
        capture_output=True,
        text=True,
        check=True,
    )
    info = json.loads(res.stdout)
    streams = info["streams"]
    v_streams = [s for s in streams if s["codec_type"] == "video"]
    a_streams = [s for s in streams if s["codec_type"] == "audio"]
    assert len(v_streams) == 1, f"{name} expected 1 video stream, got {len(v_streams)}"
    assert len(a_streams) == 0, f"{name} must have NO audio stream, found {len(a_streams)}"
    vs = v_streams[0]
    w, h = int(vs["width"]), int(vs["height"])
    dur = float(info["format"]["duration"])
    size_mb = path.stat().st_size / (1024 * 1024)
    assert (w, h) == (expected_w, expected_h), f"{name} dimensions {(w, h)} != {(expected_w, expected_h)}"
    assert dur <= 20.0, f"{name} duration {dur:.2f}s > 20s"
    assert size_mb <= 50.0, f"{name} size {size_mb:.2f} MB > 50 MB"
    print(f"[PASS] {name}: {w}x{h}, {dur:.2f}s, muted (0 audio), {size_mb:.2f} MB")


def check_zip():
    assert ZIP_PATH.exists(), f"Missing {ZIP_PATH}"
    with zipfile.ZipFile(ZIP_PATH, "r") as zf:
        names = zf.namelist()
    assert "index.html" in names, "index.html must be at root of submission zip!"
    assert len(names) <= 1500, f"File count {len(names)} > 1500"
    size_kb = ZIP_PATH.stat().st_size / 1024
    print(f"[PASS] {ZIP_PATH.name}: {len(names)} files, index.html at root, {size_kb:.1f} KB")


def main():
    check_cover("cover-landscape-1920x1080.png", (1920, 1080))
    check_cover("cover-portrait-800x1200.png", (800, 1200))
    check_cover("cover-square-800x800.png", (800, 800))
    check_video("preview-landscape-1080p.mp4", 1920, 1080)
    check_video("preview-portrait-1080p.mp4", 1080, 1620)
    check_zip()
    print("ALL CRAZYGAMES SUBMISSION ASSET CHECKS PASSED.")


if __name__ == "__main__":
    main()
