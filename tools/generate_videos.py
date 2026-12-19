import math
import random
import shutil
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(r"c:\new Po!\study tracker\starfall-surge\marketing")
COVER_LANDSCAPE = OUT_DIR / "cover-landscape-1920x1080.png"
COVER_PORTRAIT = OUT_DIR / "cover-portrait-800x1200.png"
FONT_BOLD = r"C:\Windows\Fonts\ERASBD.TTF"
FONT_UI = r"C:\Windows\Fonts\bahnschrift.ttf"

FPS = 30
DURATION = 15.0
TOTAL_FRAMES = int(FPS * DURATION)


def find_ffmpeg() -> str:
    exe = shutil.which("ffmpeg")
    if not exe:
        raise RuntimeError("ffmpeg executable not found on PATH")
    return exe


def draw_poly(draw: ImageDraw.ImageDraw, cx: float, cy: float, sides: int, r: float, angle: float, fill, outline=None):
    pts = [
        (cx + math.cos(angle + i * 2 * math.pi / sides) * r,
         cy + math.sin(angle + i * 2 * math.pi / sides) * r)
        for i in range(sides)
    ]
    draw.polygon(pts, fill=fill, outline=outline)


def draw_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, points: int, outer_r: float, inner_r: float, angle: float, fill):
    pts = []
    for i in range(points * 2):
        rad = outer_r if i % 2 == 0 else inner_r
        a = angle + i * math.pi / points
        pts.append((cx + math.cos(a) * rad, cy + math.sin(a) * rad))
    draw.polygon(pts, fill=fill)


def draw_player(draw: ImageDraw.ImageDraw, x: float, y: float, angle: float, scale: float, t: float):
    ca, sa = math.cos(angle), math.sin(angle)

    def rot(px, py):
        return (x + (px * ca - py * sa) * scale, y + (px * sa + py * ca) * scale)

    # Thruster flame
    flame_len = 18 + math.sin(t * 42) * 5
    draw.polygon([rot(-11, -5), rot(-11 - flame_len, 0), rot(-11, 5)], fill=(255, 196, 36))
    draw.polygon([rot(-11, -3), rot(-11 - flame_len * 0.65, 0), rot(-11, 3)], fill=(120, 250, 255))

    # Outer cyan glow halo
    draw.polygon(
        [rot(25, 0), rot(-15, 16), rot(-9, 6), rot(-17, 0), rot(-9, -6), rot(-15, -16)],
        fill=(0, 155, 215),
    )
    # Main cobalt-cyan hull
    draw.polygon(
        [rot(22, 0), rot(-13, 14), rot(-7, 5), rot(-15, 0), rot(-7, -5), rot(-13, -14)],
        fill=(0, 240, 255),
        outline=(225, 252, 255),
    )
    # Gold cockpit visor
    draw.polygon([rot(11, 0), rot(-2, 4.8), rot(-2, -4.8)], fill=(255, 184, 0))


def simulate_and_render(width: int, height: int, cover_path: Path, out_mp4: Path, is_portrait: bool):
    rng = random.Random(42)
    cover_raw = Image.open(cover_path).convert("RGB")
    if cover_raw.size != (width, height):
        cover_base = cover_raw.resize((width, height), Image.Resampling.LANCZOS)
    else:
        cover_base = cover_raw

    scale_ui = 1.12 if is_portrait else 1.25
    font_hud = ImageFont.truetype(FONT_UI, round(18 * scale_ui))
    font_big = ImageFont.truetype(FONT_BOLD, round(46 * scale_ui))
    font_dmg = ImageFont.truetype(FONT_UI, round(17 * scale_ui))

    # Pre-generate parallax starfield
    stars = [
        (
            rng.uniform(-2500, 2500),
            rng.uniform(-2500, 2500),
            rng.choice([1.6, 2.4, 3.2]),
            rng.choice([0.22, 0.45, 0.7]),
            rng.choice([(215, 234, 255), (0, 240, 255), (255, 200, 90)]),
        )
        for _ in range(210)
    ]

    # Deterministic gameplay sim for crystal-clear exciting showcase
    dt = 1.0 / FPS
    px, py = 0.0, 0.0
    cam_x, cam_y = 0.0, 0.0
    angle = -math.pi / 2

    enemies = []
    bullets = []
    enemy_bullets = []
    gems = []
    particles = []
    rings = []
    arcs = []
    texts = []
    afterimages = []

    boss = None
    boss_spawned = False
    boss_defeated = False
    score = 1240
    kills = 18
    level = 4
    xp_pct = 0.62
    hp_pct = 0.94
    levelup_flash = 0.0
    boss_clear_flash = 0.0

    def spawn_enemy(kind: str, dist_mul: float = 0.56):
        a = rng.uniform(0, math.pi * 2)
        d = min(width, height) * dist_mul + rng.uniform(40, 130)
        ex = px + math.cos(a) * d
        ey = py + math.sin(a) * d
        cfg = {
            "swarmer": (28, 175, 16, (255, 46, 136)),
            "splitter": (60, 130, 22, (157, 78, 221)),
            "charger": (68, 155, 20, (255, 184, 0)),
        }[kind]
        enemies.append({
            "kind": kind,
            "x": ex,
            "y": ey,
            "hp": cfg[0],
            "max_hp": cfg[0],
            "speed": cfg[1],
            "r": cfg[2] * scale_ui,
            "color": cfg[3],
            "angle": 0.0,
            "flash": 0.0,
            "is_boss": False,
        })

    for _ in range(18):
        spawn_enemy(rng.choice(["swarmer", "swarmer", "splitter", "charger"]), 0.48)

    ffmpeg_cmd = [
        find_ffmpeg(),
        "-y",
        "-loglevel", "error",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24",
        "-s", f"{width}x{height}",
        "-r", str(FPS),
        "-i", "-",
        "-an",
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-preset", "fast",
        "-crf", "20",
        "-movflags", "+faststart",
        str(out_mp4),
    ]

    err_log_path = out_mp4.with_suffix(".ffmpeg.log")
    err_file = open(err_log_path, "wb")
    proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=err_file)

    fire_cd = 0.0
    arc_cd = 0.0
    dash_cd = 1.1
    nova_cd = 3.0
    missile_cd = 1.3
    spawn_cd = 0.2

    try:
        for frame_idx in range(TOTAL_FRAMES):
            if frame_idx % 90 == 0:
                print(f"[{out_mp4.name}] frame {frame_idx}/{TOTAL_FRAMES}", flush=True)
            t = frame_idx / FPS

            # Smooth figure-eight flight path dodging swarms
            vx = math.cos(t * 1.15) * 255 + math.sin(t * 2.4) * 90
            vy = math.sin(t * 1.65) * 215
            px += vx * dt
            py += vy * dt
            cam_x += (px - cam_x) * 0.14
            cam_y += (py - cam_y) * 0.14

            # Dash burst moments
            dash_cd -= dt
            if dash_cd <= 0 and t > 2.2:
                dash_cd = 2.4
                for k in range(5):
                    afterimages.append([px - vx * dt * k * 1.5, py - vy * dt * k * 1.5, angle, 0.32 - k * 0.05])
                rings.append([px, py, 16, 130 * scale_ui, (0, 240, 255), 0.35, 0.35])

            # Target nearest enemy
            nearest = None
            best_d2 = 1e18
            for e in enemies:
                d2 = (e["x"] - px) ** 2 + (e["y"] - py) ** 2
                if d2 < best_d2:
                    best_d2 = d2
                    nearest = e
            if nearest:
                angle = math.atan2(nearest["y"] - py, nearest["x"] - px)
            else:
                angle = math.atan2(vy, vx)

            # Spawn boss at t = 8.4s
            if t >= 8.4 and not boss_spawned:
                boss_spawned = True
                ba = angle + 0.35
                bd = min(width, height) * 0.36
                boss = {
                    "kind": "boss",
                    "x": px + math.cos(ba) * bd,
                    "y": py + math.sin(ba) * bd,
                    "hp": 1900,
                    "max_hp": 1900,
                    "speed": 96,
                    "r": 54 * scale_ui,
                    "color": (255, 46, 136),
                    "angle": 0.0,
                    "flash": 0.0,
                    "is_boss": True,
                    "shot_cd": 0.75,
                }
                enemies.append(boss)
                rings.append([boss["x"], boss["y"], 20, 210 * scale_ui, (255, 46, 136), 0.45, 0.45])

            # Level up burst at t = 5.8s
            if 5.8 <= t < 5.84:
                level = 5
                xp_pct = 0.05
                levelup_flash = 1.25
                rings.append([px, py, 20, 240 * scale_ui, (255, 184, 0), 0.5, 0.5])

            # Spawning waves
            spawn_cd -= dt
            if spawn_cd <= 0 and len(enemies) < 28:
                spawn_cd = 0.24
                spawn_enemy(rng.choice(["swarmer", "swarmer", "splitter", "charger"]))

            # Primary weapon fire (3-barrel after level up, 2-barrel before)
            fire_cd -= dt
            if fire_cd <= 0:
                fire_cd = 0.14 if level >= 5 else 0.18
                count = 3 if level >= 5 else 2
                spread = 0.22 if count == 3 else 0.09
                for i in range(count):
                    off = -spread / 2 + spread * i / max(1, count - 1)
                    a = angle + off
                    is_crit = (frame_idx + i) % 5 == 0
                    bullets.append({
                        "x": px + math.cos(a) * 20,
                        "y": py + math.sin(a) * 20,
                        "vx": math.cos(a) * 860,
                        "vy": math.sin(a) * 860,
                        "a": a,
                        "dmg": 34 if is_crit else 19,
                        "crit": is_crit,
                        "color": (255, 184, 0) if is_crit else (0, 240, 255),
                        "life": 1.2,
                        "homing": False,
                    })

            # Homing missiles after t = 6.0s
            if level >= 5:
                missile_cd -= dt
                if missile_cd <= 0:
                    missile_cd = 0.95
                    for k in (-0.45, 0.45):
                        ma = angle + k
                        bullets.append({
                            "x": px,
                            "y": py,
                            "vx": math.cos(ma) * 520,
                            "vy": math.sin(ma) * 520,
                            "a": ma,
                            "dmg": 36,
                            "crit": True,
                            "color": (255, 184, 0),
                            "life": 1.6,
                            "homing": True,
                        })

            # Tesla Chain Arcs
            arc_cd -= dt
            if arc_cd <= 0 and len(enemies) >= 2:
                arc_cd = 0.95
                prev_x, prev_y = px, py
                used = set()
                for _ in range(min(4, len(enemies))):
                    pick = None
                    pd2 = 1e18
                    for idx_e, e in enumerate(enemies):
                        if idx_e in used:
                            continue
                        d2 = (e["x"] - prev_x) ** 2 + (e["y"] - prev_y) ** 2
                        if d2 < pd2:
                            pd2 = d2
                            pick = (idx_e, e)
                    if not pick:
                        break
                    used.add(pick[0])
                    ee = pick[1]
                    arcs.append([prev_x, prev_y, ee["x"], ee["y"], 0.2])
                    ee["hp"] -= 18
                    ee["flash"] = 0.08
                    prev_x, prev_y = ee["x"], ee["y"]

            # Nova pulse
            nova_cd -= dt
            if nova_cd <= 0 and t > 4.0:
                nova_cd = 3.2
                rings.append([px, py, 20, 220 * scale_ui, (0, 240, 255), 0.45, 0.45])

            # Update bullets
            for i in range(len(bullets) - 1, -1, -1):
                b = bullets[i]
                b["life"] -= dt
                if b["homing"] and enemies:
                    tgt = min(enemies, key=lambda e: (e["x"] - b["x"]) ** 2 + (e["y"] - b["y"]) ** 2)
                    ta = math.atan2(tgt["y"] - b["y"], tgt["x"] - b["x"])
                    b["vx"] = math.cos(ta) * 560
                    b["vy"] = math.sin(ta) * 560
                    b["a"] = ta
                b["x"] += b["vx"] * dt
                b["y"] += b["vy"] * dt
                if b["life"] <= 0:
                    bullets.pop(i)
                    continue
                for j in range(len(enemies) - 1, -1, -1):
                    e = enemies[j]
                    if (b["x"] - e["x"]) ** 2 + (b["y"] - e["y"]) ** 2 <= (e["r"] + 8) ** 2:
                        e["hp"] -= b["dmg"]
                        e["flash"] = 0.08
                        if len(texts) < 16:
                            texts.append([e["x"], e["y"] - e["r"], f"{b['dmg']}!" if b["crit"] else f"{b['dmg']}", (255, 196, 40) if b["crit"] else (255, 255, 255), 0.45])
                        bullets.pop(i)
                        break

            # Update enemies + orbital blade hits
            orbit_r = 86 * scale_ui
            orbit_blades = 3 if level >= 5 else 2
            for b_idx in range(orbit_blades):
                ba = t * 4.2 + b_idx * 2 * math.pi / orbit_blades
                bx = px + math.cos(ba) * orbit_r
                by = py + math.sin(ba) * orbit_r
                for e in enemies:
                    if (bx - e["x"]) ** 2 + (by - e["y"]) ** 2 <= (e["r"] + 18) ** 2:
                        e["hp"] -= 4
                        e["flash"] = 0.06

            for i in range(len(enemies) - 1, -1, -1):
                e = enemies[i]
                if e["flash"] > 0:
                    e["flash"] -= dt
                if e["hp"] <= 0:
                    enemies.pop(i)
                    kills += 1
                    score += 450 if e["is_boss"] else 65
                    xp_pct = min(0.98, xp_pct + 0.06)
                    for _ in range(36 if e["is_boss"] else 10):
                        pa = rng.uniform(0, math.pi * 2)
                        ps = rng.uniform(80, 360 if e["is_boss"] else 210)
                        particles.append([e["x"], e["y"], math.cos(pa) * ps, math.sin(pa) * ps, rng.uniform(0.25, 0.55), e["color"]])
                    gems.append([e["x"], e["y"], (255, 184, 0) if e["is_boss"] else (0, 240, 255)])
                    if e["is_boss"]:
                        boss_defeated = True
                        boss = None
                        boss_clear_flash = 1.4
                        rings.append([e["x"], e["y"], 24, 340 * scale_ui, (255, 184, 0), 0.65, 0.65])
                    continue

                dx, dy = px - e["x"], py - e["y"]
                d = math.hypot(dx, dy) or 1.0
                e["angle"] = t * 1.1 if e["is_boss"] else math.atan2(dy, dx)
                # Keep enemies at readable visual ring without piling right on player center
                spd = e["speed"] if d > 75 else -60
                e["x"] += (dx / d) * spd * dt
                e["y"] += (dy / d) * spd * dt

                if e["is_boss"]:
                    # Boss shoots radial golden plasma orbs
                    e["shot_cd"] -= dt
                    if e["shot_cd"] <= 0:
                        e["shot_cd"] = 0.85
                        for k in range(10):
                            oa = t + k * 2 * math.pi / 10
                            enemy_bullets.append([e["x"], e["y"], math.cos(oa) * 235, math.sin(oa) * 235, 2.5])

            # Ensure boss stays alive for thrilling showdown until t=13.0s
            if boss is not None:
                if t < 13.0 and boss["hp"] < 140:
                    boss["hp"] = 140
                elif t >= 13.0:
                    boss["hp"] = 0

            # Enemy bullets
            for i in range(len(enemy_bullets) - 1, -1, -1):
                eb = enemy_bullets[i]
                eb[4] -= dt
                eb[0] += eb[2] * dt
                eb[1] += eb[3] * dt
                if eb[4] <= 0:
                    enemy_bullets.pop(i)

            # Gems magnetize cleanly
            for i in range(len(gems) - 1, -1, -1):
                g = gems[i]
                dx, dy = px - g[0], py - g[1]
                d = math.hypot(dx, dy) or 1.0
                if d < 280 * scale_ui:
                    g[0] += (dx / d) * 620 * dt
                    g[1] += (dy / d) * 620 * dt
                if d < 28:
                    gems.pop(i)

            # FX decay
            for lst in (particles, rings, arcs, texts, afterimages):
                for idx_f in range(len(lst) - 1, -1, -1):
                    item = lst[idx_f]
                    if lst is particles:
                        item[4] -= dt
                        item[0] += item[2] * dt
                        item[1] += item[3] * dt
                        if item[4] <= 0:
                            lst.pop(idx_f)
                    elif lst is rings:
                        item[5] -= dt
                        if item[5] <= 0:
                            lst.pop(idx_f)
                    elif lst is arcs:
                        item[4] -= dt
                        if item[4] <= 0:
                            lst.pop(idx_f)
                    elif lst is texts:
                        item[4] -= dt
                        item[1] -= 42 * dt
                        if item[4] <= 0:
                            lst.pop(idx_f)
                    elif lst is afterimages:
                        item[3] -= dt
                        if item[3] <= 0:
                            lst.pop(idx_f)

            if levelup_flash > 0:
                levelup_flash -= dt
            if boss_clear_flash > 0:
                boss_clear_flash -= dt

            # ================= COMPOSITE FRAME =================
            if t < 1.85:
                # Opening cover hook with gentle zoom-in
                zoom = 1.0 + (t / 1.85) * 0.08
                cw, ch = round(width * zoom), round(height * zoom)
                zoomed = cover_base.resize((cw, ch), Image.Resampling.BILINEAR)
                lx = (cw - width) // 2
                ly = (ch - height) // 2
                frame = zoomed.crop((lx, ly, lx + width, ly + height))
                proc.stdin.write(frame.tobytes())
                continue

            if t >= 14.2:
                # Clean loop return onto cover art
                alpha = min(1.0, (t - 14.2) / 0.5)
                frame = Image.new("RGB", (width, height), (5, 7, 20))
                if alpha >= 0.99:
                    frame = cover_base
                else:
                    frame = Image.blend(frame, cover_base, alpha)
                proc.stdin.write(frame.tobytes())
                continue

            # Render Arena Canvas Frame
            frame = Image.new("RGB", (width, height), (6, 9, 24))
            draw = ImageDraw.Draw(frame)

            # Parallax Stars
            wrap_w, wrap_h = width + 140, height + 140
            for sx, sy, sz, par, col in stars:
                rx = ((sx - cam_x * par) % wrap_w) - 70
                ry = ((sy - cam_y * par) % wrap_h) - 70
                draw.rectangle([rx, ry, rx + sz, ry + sz], fill=col)

            # World to screen helper
            ox = width * 0.5 - cam_x
            oy = height * 0.5 - cam_y

            # Spatial grid
            step = 150
            gx0 = math.floor((cam_x - width / 2) / step) * step
            gy0 = math.floor((cam_y - height / 2) / step) * step
            for gx in range(int(gx0), int(cam_x + width / 2 + step), step):
                draw.line([(gx + ox, 0), (gx + ox, height)], fill=(12, 26, 54), width=1)
            for gy in range(int(gy0), int(cam_y + height / 2 + step), step):
                draw.line([(0, gy + oy), (width, gy + oy)], fill=(12, 26, 54), width=1)

            # Gems
            for gx, gy, gc in gems:
                draw_poly(draw, gx + ox, gy + oy, 4, 7 * scale_ui, math.pi / 4, gc)

            # Rings
            for rx, ry, r0, r1, rc, life, dur in rings:
                prog = 1.0 - life / dur
                rad = r0 + (r1 - r0) * prog
                draw.ellipse([rx + ox - rad, ry + oy - rad, rx + ox + rad, ry + oy + rad], outline=rc, width=4)

            # Afterimages
            for ax, ay, aa, _ in afterimages:
                draw_poly(draw, ax + ox, ay + oy, 3, 18 * scale_ui, aa, (0, 140, 185))

            # Enemies
            for e in enemies:
                ex, ey = e["x"] + ox, e["y"] + oy
                col = (255, 255, 255) if e["flash"] > 0 else e["color"]
                if e["kind"] == "splitter":
                    draw_poly(draw, ex, ey, 6, e["r"], e["angle"], col)
                elif e["is_boss"]:
                    draw_poly(draw, ex, ey, 8, e["r"], e["angle"], col, outline=(255, 160, 200))
                    cr = e["r"] * 0.42
                    draw.ellipse([ex - cr, ey - cr, ex + cr, ey + cr], fill=(255, 184, 0))
                else:
                    draw_poly(draw, ex, ey, 3, e["r"] * 1.15, e["angle"], col)

            # Player & Orbital Blades
            draw_player(draw, px + ox, py + oy, angle, scale_ui * 1.12, t)
            for b_idx in range(orbit_blades):
                ba = t * 4.2 + b_idx * 2 * math.pi / orbit_blades
                bx = px + math.cos(ba) * orbit_r + ox
                by = py + math.sin(ba) * orbit_r + oy
                draw_star(draw, bx, by, 4, 15 * scale_ui, 6 * scale_ui, t * 12, (0, 240, 255))

            # Player Bullets & Enemy Bullets
            for b in bullets:
                bx, by = b["x"] + ox, b["y"] + oy
                dx = math.cos(b["a"]) * 12 * scale_ui
                dy = math.sin(b["a"]) * 12 * scale_ui
                draw.line([(bx - dx, by - dy), (bx + dx, by + dy)], fill=b["color"], width=round(6 * scale_ui))

            for eb in enemy_bullets:
                ebx, eby = eb[0] + ox, eb[1] + oy
                er = 7 * scale_ui
                draw.ellipse([ebx - er, eby - er, ebx + er, eby + er], fill=(255, 184, 0))

            # Chain Lightning Arcs
            for x1, y1, x2, y2, _ in arcs:
                mx = (x1 + x2) / 2 + rng.uniform(-14, 14)
                my = (y1 + y2) / 2 + rng.uniform(-14, 14)
                draw.line([(x1 + ox, y1 + oy), (mx + ox, my + oy), (x2 + ox, y2 + oy)], fill=(120, 255, 240), width=3)

            # Particles
            for ptx, pty, _, _, _, pc in particles:
                sz = 4 * scale_ui
                draw.rectangle([ptx + ox - sz, pty + oy - sz, ptx + ox + sz, pty + oy + sz], fill=pc)

            # Damage numbers
            for tx, ty, txt, tc, _ in texts:
                draw.text((tx + ox, ty + oy), txt, font=font_dmg, fill=tc, anchor="mm")

            # Clean Top HUD Overlay
            pad = round(22 * scale_ui)
            bar_w = round((275 if is_portrait else 315) * scale_ui)
            hud_h = round(50 * scale_ui)
            draw.rounded_rectangle([pad, pad, pad + bar_w, pad + hud_h], radius=10, fill=(10, 14, 34), outline=(45, 70, 120))
            draw.text((pad + 14, pad + 8), f"LVL {level}  ·  HULL {int(hp_pct * 100)}%", font=font_hud, fill=(235, 245, 255))
            draw.rectangle([pad + 14, pad + round(34 * scale_ui), pad + bar_w - 14, pad + round(41 * scale_ui)], fill=(30, 42, 80))
            draw.rectangle([pad + 14, pad + round(34 * scale_ui), pad + 14 + round((bar_w - 28) * xp_pct), pad + round(41 * scale_ui)], fill=(0, 240, 255))

            score_box_w = round(195 * scale_ui)
            draw.rounded_rectangle([width - pad - score_box_w, pad, width - pad, pad + hud_h], radius=10, fill=(10, 14, 34), outline=(45, 70, 120))
            draw.text((width - pad - 14, pad + hud_h // 2), f"SCORE {score:,}", font=font_hud, fill=(0, 240, 255), anchor="rm")

            if boss is not None:
                bw = round(min(width * 0.56, 480))
                bx0 = (width - bw) // 2
                by0 = pad + (round(64 * scale_ui) if is_portrait else round(4 * scale_ui))
                bh = round(44 * scale_ui)
                draw.rounded_rectangle([bx0, by0, bx0 + bw, by0 + bh], radius=10, fill=(32, 8, 24), outline=(255, 46, 136))
                draw.text((width // 2, by0 + 8), "VOID LEVIATHAN", font=font_hud, fill=(255, 135, 185), anchor="mt")
                fill_w = max(4, round((bw - 24) * max(0.0, boss["hp"] / boss["max_hp"])))
                draw.rectangle([bx0 + 12, by0 + round(31 * scale_ui), bx0 + 12 + fill_w, by0 + round(38 * scale_ui)], fill=(255, 46, 136))

            if levelup_flash > 0:
                draw.text((width // 2, int(height * 0.28)), "LEVEL UP!", font=font_big, fill=(255, 200, 42), anchor="mm", stroke_width=5, stroke_fill=(8, 12, 32))
            if boss_clear_flash > 0:
                draw.text((width // 2, int(height * 0.28)), "BOSS DEFEATED!", font=font_big, fill=(0, 240, 255), anchor="mm", stroke_width=5, stroke_fill=(8, 12, 32))

            # Cover-to-gameplay wipe blend (1.85s..2.25s)
            if t < 2.25:
                blend = (t - 1.85) / 0.4
                frame = Image.blend(cover_base, frame, max(0.0, min(1.0, blend)))

            proc.stdin.write(frame.tobytes())

        proc.stdin.close()
        ret = proc.wait()
        err_file.close()
        if ret != 0:
            err = err_log_path.read_text(errors="ignore")
            raise RuntimeError(f"ffmpeg failed ({ret}): {err}")
    finally:
        if not err_file.closed:
            err_file.close()
        if proc.poll() is None:
            proc.kill()
        if err_log_path.exists():
            err_log_path.unlink(missing_ok=True)

    size_mb = out_mp4.stat().st_size / (1024 * 1024)
    print(f"Rendered {out_mp4} ({width}x{height}, {DURATION}s muted, {size_mb:.2f} MB)")


def main():
    simulate_and_render(1920, 1080, COVER_LANDSCAPE, OUT_DIR / "preview-landscape-1080p.mp4", is_portrait=False)
    simulate_and_render(1080, 1620, COVER_PORTRAIT, OUT_DIR / "preview-portrait-1080p.mp4", is_portrait=True)


if __name__ == "__main__":
    main()
