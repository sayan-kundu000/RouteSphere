import asyncio
import base64
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import edge_tts
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont
import websockets

CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
FFMPEG_EXE = imageio_ffmpeg.get_ffmpeg_exe()
VOICE = "en-US-AndrewNeural"

CHAPTERS = [
    {
        "id": "01_intro",
        "title": "Welcome to RouteSphere: Fleet, Shipment & Delivery Platform",
        "subtitle": "Project Overview, 5 Business Roles & 12 Logistics Modules",
        "screenshot": None,
        "bullets": [
            "Connects Dispatchers, Drivers, Warehouses, Admins, and Customers in one place",
            "Twelve modules: Orders, Fleet, Drivers, Warehouses, Routes, GPS, ETA, Dispatch, POD, Maintenance, Alerts, Analytics",
            "Replaces messy spreadsheets with verified workflows and transparent live tracking",
        ],
        "narration": (
            "Hello and welcome to the RouteSphere website tour. "
            "RouteSphere is a full-stack fleet, shipment, dispatch, and real-time delivery tracking platform. "
            "In super simple words, think of it like an air traffic control tower built for ground trucks, cargo vans, and warehouse docks. "
            "It brings together five everyday business roles: dispatchers, drivers, warehouse operators, fleet administrators, and waiting customers. "
            "Across twelve core modules, teams create orders, plan smart multi-stop routes, track live GPS updates, capture digital proof of delivery, and monitor fleet health."
        ),
    },
    {
        "id": "02_techstack",
        "title": "Clean Modular Technology Stack",
        "subtitle": "NextJS 16 • Express 5 • Python FastAPI • PostgreSQL • Redis • Docker",
        "screenshot": None,
        "bullets": [
            "Frontend: React 19, NextJS 16 App Router, TypeScript, Tailwind CSS, TanStack Query, Zod",
            "Core API & Worker: NodeJS 22, Express 5 REST APIs, JWT Auth, Idempotent Retry Queue",
            "Spatial & Optimization: Python 3 FastAPI, Pydantic v2, Haversine + 2-Opt Route Planner",
            "Data & DevOps: PostgreSQL 16 Schema, Redis 7, Docker Compose, GitHub Actions CI, Netlify HTTPS",
        ],
        "narration": (
            "Let us look quickly at the technology stack powering RouteSphere. "
            "The user interface is built with React nineteen, NextJS sixteen App Router, TypeScript, Tailwind CSS, and TanStack Query for fast automatic refreshes. "
            "Behind the scenes, a modular NodeJS and Express five backend enforces role security, dispatch conflicts, and shipping label APIs. "
            "A dedicated Python three FastAPI microservice handles heavy coordinate math, route stop optimization, and dynamic arrival estimates. "
            "PostgreSQL sixteen stores relational orders and audit logs, Redis seven powers safe background retries, and Docker Compose plus GitHub Actions keep builds verified and portable."
        ),
    },
    {
        "id": "03_dispatcher",
        "title": "Live Tour: Dispatcher Console & Route Optimizer",
        "subtitle": "Corridor Telemetry Map, Order Creation, Dispatch Guards & 2-Opt Planner",
        "screenshot": "01_dispatcher.png",
        "bullets": [
            "Interactive SVG telemetry map tracks Newark, Philadelphia, and Boston hubs in real time",
            "Dispatch checks block grounded maintenance trucks and prevent concurrent double booking",
            "One-click Nearest-Neighbor and Two-Opt optimizer sequences stops under vehicle weight limits",
        ],
        "narration": (
            "Now we are looking directly at the live RouteSphere website on localhost three thousand, starting in the Dispatcher Console. "
            "At the top, five summary cards give instant visibility into active shipments, on-time SLA rates, delayed alerts, and dead-letter notifications. "
            "The live corridor map shows warehouse hubs in Newark, Philadelphia, and Boston alongside moving vehicle pins. "
            "Dispatchers can create new shipment orders with idempotency protection, assign available drivers and healthy vehicles, and run the capacitated route optimizer to arrange stops in the shortest valid order."
        ),
    },
    {
        "id": "04_driver",
        "title": "Live Tour: Driver Task Queue, GPS Safety & Proof of Delivery",
        "subtitle": "Driver-Scoped Access, Out-of-Order GPS Protection & Digital POD",
        "screenshot": "02_driver.png",
        "bullets": [
            "Drivers only view and update shipments assigned specifically to their driver ID",
            "Built-in Capstone GPS Guard preserves out-of-order late pings without moving trucks backward",
            "Impossible speed spikes over 180 km/h quarantine cleanly; POD captures signature and OTP",
        ],
        "narration": (
            "Next, switching to the Driver Tasks and GPS tab shows a distraction-free queue scoped strictly to the active driver. "
            "Drivers update delivery milestones step by step along an enforced status state machine that stops invalid status jumps. "
            "Right here, you can even test the Capstone GPS engine live: valid pings advance ETA, late out-of-order pings record safely in audit history without pushing the truck pin backward, and impossible teleport spikes are quarantined cleanly. "
            "At the doorstep, the driver records a recipient name, digital signature, and four-digit confirmation code to seal Proof of Delivery."
        ),
    },
    {
        "id": "05_warehouse_customer",
        "title": "Live Tour: Warehouse Bays, ZPL Labels & Customer Tracking",
        "subtitle": "Dock Staging, Thermal Carrier Labels & Privacy-Redacted Public Lookup",
        "screenshot": "03_warehouse.png",
        "bullets": [
            "Warehouse staff monitor dock bay utilization and generate ZPL barcode shipping labels",
            "Public Customer Tracker shows live milestones, ETA, and POD verification cleanly",
            "Raw sensitive GPS history and driver personal details stay redacted from public pages",
        ],
        "narration": (
            "In the Warehouse and Labels workspace, operators monitor dock bay occupancy across regional hubs, stage outbound batches, and generate ZPL thermal barcode shipping labels in one click. "
            "Meanwhile, customers open the Customer Tracking portal to enter a tracking code such as RS two zero two six nine zero zero one. "
            "They immediately see clean status milestones, arrival estimates, and Proof of Delivery verification, while RouteSphere automatically rounds corridor coordinates and hides raw driver GPS trails to protect location privacy."
        ),
    },
    {
        "id": "06_fleet_ops",
        "title": "Live Tour: Fleet Maintenance, DLQ Replay, API Docs & Use Cases",
        "subtitle": "Automated Vehicle Grounding, OpenAPI 3.1 Probe & Real-World Logistics",
        "screenshot": "04_fleet_ops.png",
        "bullets": [
            "Logging high or critical maintenance automatically grounds the vehicle from dispatch",
            "Failed partner webhooks route to a Dead-Letter Queue with one-click safe replay",
            "Use Cases: Cold-Chain Biopharma, Same-Day EV Urban Retail, and Hub Cross-Docking",
        ],
        "narration": (
            "Finally, the Fleet Admin and API Operations tabs connect maintenance safety, partner alert recovery, and live OpenAPI testing. "
            "Recording a high or critical repair ticket automatically locks a truck in maintenance status so no dispatcher accidentally books it. "
            "When an external partner webhook drops, alerts move safely into the dead-letter queue for one-click replay once systems recover. "
            "This makes RouteSphere ready for real-world use cases including cold-chain medical delivery, same-day electric van urban retail, and regional cross-docking, deployed securely on Netlify with HTTPS and backed by comprehensive automated tests. Thank you for watching!"
        ),
    },
]


def load_font(size: int, bold: bool = False):
    candidates = [
        r"C:\Windows\Fonts\segoeui.ttf" if not bold else r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arial.ttf" if not bold else r"C:\Windows\Fonts\arialbd.ttf",
    ]
    for c in candidates:
        if os.path.exists(c):
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


async def cdp_send(ws, msg_id, method, params=None):
    await ws.send(json.dumps({"id": msg_id, "method": method, "params": params or {}}))
    while True:
        raw = await ws.recv()
        data = json.loads(raw)
        if data.get("id") == msg_id:
            if "error" in data:
                raise RuntimeError(f"CDP error {method}: {data['error']}")
            return data.get("result", {})


async def capture_live_screenshots(shots_dir: Path):
    shots_dir.mkdir(parents=True, exist_ok=True)
    user_data = Path(os.environ.get("TEMP", str(shots_dir))) / "rs_chrome_cdp"
    user_data.mkdir(exist_ok=True)
    port = 9231
    no_proxy_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    chrome = subprocess.Popen(
        [
            CHROME_EXE,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--remote-allow-origins=*",
            "--window-size=1440,900",
            f"--remote-debugging-port={port}",
            f"--user-data-dir={user_data}",
            "about:blank",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        ws_url = None
        for _ in range(30):
            try:
                with no_proxy_opener.open(f"http://127.0.0.1:{port}/json/list", timeout=1) as resp:
                    tabs = json.loads(resp.read().decode())
                    if tabs:
                        ws_url = tabs[0]["webSocketDebuggerUrl"]
                        break
            except Exception:
                if chrome.poll() is not None:
                    err = (chrome.stderr.read() or b"").decode(errors="ignore")
                    raise RuntimeError(f"Chrome exited early ({chrome.returncode}): {err[:400]}")
                time.sleep(0.3)
        if not ws_url:
            raise RuntimeError("Could not connect to headless Chrome CDP")

        async with websockets.connect(ws_url, max_size=20 * 1024 * 1024, proxy=None) as ws:
            mid = 1
            await cdp_send(ws, mid, "Page.enable"); mid += 1
            await cdp_send(ws, mid, "Emulation.setDeviceMetricsOverride", {
                "width": 1440, "height": 900, "deviceScaleFactor": 1, "mobile": False
            }); mid += 1
            await cdp_send(ws, mid, "Page.navigate", {"url": "http://127.0.0.1:3055"}); mid += 1

            # Wait until RouteSphere UI and overview cards finish hydrating
            for _ in range(30):
                chk = await cdp_send(ws, mid, "Runtime.evaluate", {
                    "expression": "document.body.innerText.includes('RouteSphere') && document.body.innerText.includes('Live Corridor Telemetry Map')",
                    "returnByValue": True,
                }); mid += 1
                if chk.get("result", {}).get("value") is True:
                    break
                await asyncio.sleep(0.4)
            await asyncio.sleep(0.6)

            async def click_tab_and_snap(tab_label: str, filename: str, extra_js: str = ""):
                nonlocal mid
                js = f"""
                (() => {{
                  const btns = [...document.querySelectorAll('nav button')];
                  const t = btns.find(b => b.textContent.includes({json.dumps(tab_label)}));
                  if (t) t.click();
                  return Boolean(t);
                }})()
                """
                await cdp_send(ws, mid, "Runtime.evaluate", {"expression": js}); mid += 1
                await asyncio.sleep(0.9)
                if extra_js:
                    await cdp_send(ws, mid, "Runtime.evaluate", {"expression": extra_js}); mid += 1
                    await asyncio.sleep(1.0)
                res = await cdp_send(ws, mid, "Page.captureScreenshot", {"format": "png"}); mid += 1
                (shots_dir / filename).write_bytes(base64.b64decode(res["data"]))

            await click_tab_and_snap(
                "Dispatcher Console",
                "01_dispatcher.png",
                "[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Run Route Optimizer'))?.click();",
            )
            await click_tab_and_snap("Driver Tasks & GPS", "02_driver.png")
            await click_tab_and_snap(
                "Customer Tracking",
                "03_warehouse.png",
                "[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Track Shipment'))?.click();",
            )
            await click_tab_and_snap("Fleet & Maintenance", "04_fleet_ops.png")
    finally:
        chrome.terminate()
        try:
            chrome.wait(timeout=3)
        except Exception:
            chrome.kill()


def wrap_lines(draw, text: str, font, max_width: int) -> list[str]:
    words = text.split()
    lines, cur = [], ""
    for w in words:
        test = (cur + " " + w).strip()
        if draw.textlength(test, font=font) <= max_width:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def render_slide_image(chapter: dict, shots_dir: Path, out_img: Path):
    W, H = 1920, 1080
    img = Image.new("RGB", (W, H), (15, 23, 42))
    draw = ImageDraw.Draw(img)

    f_badge = load_font(22, bold=True)
    f_title = load_font(44, bold=True)
    f_sub = load_font(24, bold=False)
    f_bullet = load_font(24, bold=False)

    # Top header band
    draw.rectangle([0, 0, W, 136], fill=(15, 23, 42))
    draw.rounded_rectangle([54, 24, 300, 60], radius=14, fill=(37, 99, 235))
    draw.text((74, 28), "ROUTESPHERE TOUR", fill=(255, 255, 255), font=f_badge)
    draw.text((322, 26), chapter["subtitle"], fill=(148, 163, 184), font=f_sub)
    draw.text((54, 72), chapter["title"], fill=(248, 250, 252), font=f_title)

    if chapter["screenshot"]:
        shot_path = shots_dir / chapter["screenshot"]
        shot = Image.open(shot_path).convert("RGB")
        # Fit live app screenshot on upper/left main canvas (1340 x 836)
        target_w, target_h = 1320, 825
        shot_resized = shot.resize((target_w, target_h), Image.Resampling.LANCZOS)
        draw.rounded_rectangle([48, 152, 48 + target_w + 12, 152 + target_h + 12], radius=16, fill=(30, 41, 59), outline=(56, 189, 248), width=3)
        img.paste(shot_resized, (54, 158))

        # Right side explanation panel
        panel_x = 1404
        draw.rounded_rectangle([panel_x, 152, 1866, 989], radius=18, fill=(30, 41, 59), outline=(51, 65, 85), width=2)
        draw.text((panel_x + 28, 180), "Key Highlights", fill=(96, 165, 250), font=load_font(30, bold=True))
        y = 240
        for idx, b in enumerate(chapter["bullets"], start=1):
            draw.ellipse([panel_x + 28, y + 8, panel_x + 42, y + 22], fill=(16, 185, 129))
            for line in wrap_lines(draw, b, f_bullet, 370):
                draw.text((panel_x + 56, y), line, fill=(226, 232, 240), font=f_bullet)
                y += 34
            y += 28
        draw.text((panel_x + 28, 920), "Live App: localhost:3000", fill=(148, 163, 184), font=load_font(22, bold=True))
    else:
        # Full-screen structured architecture / intro / tech stack slide
        draw.rounded_rectangle([54, 162, 1866, 996], radius=22, fill=(30, 41, 59), outline=(51, 65, 85), width=2)
        y = 225
        for idx, b in enumerate(chapter["bullets"], start=1):
            draw.rounded_rectangle([96, y, 1824, y + 145], radius=14, fill=(15, 23, 42), outline=(37, 99, 235), width=2)
            draw.rounded_rectangle([120, y + 48, 168, y + 96], radius=10, fill=(16, 185, 129))
            draw.text((137, y + 56), str(idx), fill=(255, 255, 255), font=load_font(28, bold=True))
            lines = wrap_lines(draw, b, load_font(30, bold=False), 1580)
            ty = y + (48 if len(lines) == 1 else 28)
            for ln in lines:
                draw.text((196, ty), ln, fill=(241, 245, 249), font=load_font(30, bold=False))
                ty += 42
            y += 182

    img.save(out_img)


async def generate_tts_audio(chapters: list[dict], work_dir: Path):
    async def synth(ch):
        mp3_path = work_dir / f"{ch['id']}.mp3"
        comm = edge_tts.Communicate(ch["narration"], VOICE, rate="+4%")
        await comm.save(str(mp3_path))
        return mp3_path

    return await asyncio.gather(*(synth(ch) for ch in chapters))


def build_video(work_dir: Path, out_mp4: Path):
    segment_files = []
    for ch in CHAPTERS:
        img_path = work_dir / f"{ch['id']}.png"
        mp3_path = work_dir / f"{ch['id']}.mp3"
        seg_mp4 = work_dir / f"{ch['id']}.mp4"
        cmd = [
            FFMPEG_EXE, "-y",
            "-loop", "1", "-framerate", "24", "-i", str(img_path),
            "-i", str(mp3_path),
            "-c:v", "libx264", "-preset", "ultrafast", "-tune", "stillimage", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "128k", "-shortest",
            str(seg_mp4),
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        segment_files.append(seg_mp4)

    concat_list = work_dir / "concat.txt"
    concat_list.write_text("\n".join(f"file '{p.resolve().as_posix()}'" for p in segment_files), encoding="utf-8")
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [FFMPEG_EXE, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(out_mp4)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


async def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    work_dir = Path("scripts/_video_work")
    shots_dir = work_dir / "shots"
    work_dir.mkdir(parents=True, exist_ok=True)

    if mode in ("all", "tts"):
        print("[TTS] Generating male voiceover tracks (en-US-AndrewNeural)...")
        await generate_tts_audio(CHAPTERS, work_dir)
        if mode == "tts":
            return

    if mode in ("all", "render"):
        # Start local Next.js production server on isolated capture port 3055
        env = os.environ.copy()
        env["PORT"] = "3055"
        no_proxy_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        server = subprocess.Popen(
            ["cmd", "/c", "node", "./node_modules/next/dist/bin/next", "start", "-p", "3055"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            env=env,
        )
        try:
            for _ in range(30):
                try:
                    with no_proxy_opener.open("http://127.0.0.1:3055/api/health", timeout=1) as resp:
                        body = resp.read().decode(errors="ignore")
                        if resp.status == 200 and "routesphere-web" in body:
                            break
                except Exception:
                    time.sleep(0.4)

            print("[1/3] Capturing live RouteSphere screenshots from localhost:3000...")
            await capture_live_screenshots(shots_dir)
        finally:
            server.terminate()
            try:
                server.wait(timeout=4)
            except Exception:
                server.kill()

        print("[2/3] Rendering annotated tour frames...")
        for ch in CHAPTERS:
            render_slide_image(ch, shots_dir, work_dir / f"{ch['id']}.png")

        out_mp4 = Path("docs/RouteSphere_Website_Tour.mp4")
        print("[3/3] Encoding final MP4 website tour video...")
        build_video(work_dir, out_mp4)
        print(f"VIDEO READY: {out_mp4} ({out_mp4.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    asyncio.run(main())
