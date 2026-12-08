#!/usr/bin/env python3
import argparse
import base64
import hashlib
import hmac
import json
import math
import os
import random
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def sign_jwt(secret: str, driver_id: int, college_id: int, device_id: str) -> str:
    secret_bytes = secret.encode("utf-8")
    if len(secret_bytes) >= 64:
        alg, digest = "HS512", hashlib.sha512
    elif len(secret_bytes) >= 48:
        alg, digest = "HS384", hashlib.sha384
    else:
        alg, digest = "HS256", hashlib.sha256

    now = int(time.time())
    header = b64url(json.dumps({"alg": alg, "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    payload = b64url(
        json.dumps(
            {
                "sub": str(driver_id),
                "role": "DRIVER",
                "collegeId": college_id,
                "deviceId": device_id,
                "iat": now,
                "exp": now + 3600,
            },
            separators=(",", ":"),
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = b64url(hmac.new(secret_bytes, signing_input, digest).digest())
    return f"{header}.{payload}.{sig}"


def http_json(method: str, url: str, token: str | None = None, body: dict | None = None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, (json.loads(raw) if raw.strip() else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {e.code} from {method} {url}: {raw}") from None


def decode_polyline(encoded: str) -> list[tuple[float, float]]:
    points = []
    idx = 0
    lat = 0
    lon = 0
    length = len(encoded)
    while idx < length:
        for is_lon in (False, True):
            shift = 0
            result = 0
            while idx < length:
                b = ord(encoded[idx]) - 63
                idx += 1
                result |= (b & 0x1F) << shift
                shift += 5
                if b < 0x20:
                    break
            delta = ~(result >> 1) if (result & 1) else (result >> 1)
            if is_lon:
                lon += delta
            else:
                lat += delta
        points.append((lat / 1e5, lon / 1e5))
    return points


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6_371_000.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def interpolate_along_path(
    points: list[tuple[float, float]], cum_dists: list[float], target_m: float
) -> tuple[float, float]:
    if target_m <= 0:
        return points[0]
    if target_m >= cum_dists[-1]:
        return points[-1]
    for i in range(len(cum_dists) - 1):
        if cum_dists[i] <= target_m <= cum_dists[i + 1]:
            seg = cum_dists[i + 1] - cum_dists[i]
            t = (target_m - cum_dists[i]) / seg if seg > 0 else 0.0
            lat = points[i][0] + t * (points[i + 1][0] - points[i][0])
            lon = points[i][1] + t * (points[i + 1][1] - points[i][1])
            return lat, lon
    return points[-1]


def add_gps_noise(lat: float, lon: float, meters_sd: float) -> tuple[float, float]:
    d_lat = random.gauss(0, meters_sd) / 111_320.0
    cos_lat = max(0.2, math.cos(math.radians(lat)))
    d_lon = random.gauss(0, meters_sd) / (111_320.0 * cos_lat)
    return lat + d_lat, lon + d_lon


def retime_demo_on_server(start_arg: str) -> None:
    compose_file = os.path.abspath("docker-compose.prod.yml")
    if not os.path.exists(compose_file) or not shutil.which("docker"):
        raise SystemExit(
            "--retime must be run on the Lightsail server inside ~/Project-Success.\n"
            "Run this one-liner on the server before starting the simulator from your laptop:\n\n"
            f"  docker compose -f docker-compose.prod.yml run --rm --no-deps "
            f"-e SPRING_PROFILES_ACTIVE=prod,seed backend --retime-demo --start={start_arg}"
        )

    cmd = [
        "docker", "compose", "-f", compose_file,
        "run", "--rm", "--no-deps",
        "-e", "SPRING_PROFILES_ACTIVE=prod,seed",
        "backend", "--retime-demo", f"--start={start_arg}",
    ]
    print(f"Running server retime (--start={start_arg})...")
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    assert proc.stdout is not None
    retimed = False
    for line in proc.stdout:
        if "Retimed DEMO" in line or "Retime complete" in line:
            print(line.rstrip())
        if "Retime complete" in line:
            retimed = True
            proc.terminate()
            break
    proc.wait(timeout=15)
    if not retimed:
        raise SystemExit("Server retime did not complete cleanly. Check backend seed logs.")


def authenticate(base_url: str, device_id: str) -> str:
    login_id = os.environ.get("DEMO_DRIVER_LOGIN_ID", "demodriver")
    driver_password = os.environ.get("DEMO_DRIVER_PASSWORD")
    if driver_password:
        _, res = http_json(
            "POST",
            f"{base_url}/api/v1/auth/driver/login",
            body={"loginId": login_id, "password": driver_password, "deviceId": device_id},
        )
        return res["token"]

    jwt_secret = os.environ.get("JWT_SECRET")
    driver_id = os.environ.get("DEMO_DRIVER_ID")
    college_id = os.environ.get("DEMO_COLLEGE_ID")
    if jwt_secret and driver_id and college_id:
        return sign_jwt(jwt_secret, int(driver_id), int(college_id), device_id)

    raise SystemExit(
        "Missing auth env vars. Set DEMO_DRIVER_PASSWORD (uses /api/v1/auth/driver/login) "
        "OR set JWT_SECRET, DEMO_DRIVER_ID, and DEMO_COLLEGE_ID for local token signing."
    )


def verify_demo_route(base_url: str, token: str, route_id: int) -> None:
    _, colleges = http_json("GET", f"{base_url}/api/v1/colleges")
    demo = next((c for c in (colleges or []) if c.get("name") == "Demo College"), None)
    if not demo:
        raise SystemExit("Refusing to run: 'Demo College' not found on server.")

    _, routes = http_json("GET", f"{base_url}/api/v1/routes?collegeId={demo['id']}", token=token)
    if not any(r.get("id") == route_id for r in (routes or [])):
        raise SystemExit(f"Refusing to run: route {route_id} does not belong to Demo College.")


def main() -> None:
    parser = argparse.ArgumentParser(description="MyBus Demo Driver Simulator")
    parser.add_argument("--base-url", default=os.environ.get("SIM_BASE_URL", "https://api.16.4.153.101.sslip.io"))
    parser.add_argument("--route-id", type=int, required=True)
    parser.add_argument("--trip", choices=["MORNING", "EVENING"], default=None)
    parser.add_argument("--speed-multiplier", type=int, choices=[1, 2, 5, 10], default=1)
    parser.add_argument(
        "--scenario",
        choices=["ontime", "late", "stall", "gps-drop", "weak-gps", "no-end"],
        default="ontime",
    )
    parser.add_argument("--device-id", default="sim-device-1")
    parser.add_argument("--retime", action="store_true", help="Retime DEMO routes on the server before starting")
    parser.add_argument("--start", default="now+2m", help="Start time for --retime (HH:mm or now+Nm)")
    args = parser.parse_args()

    if args.retime:
        retime_demo_on_server(args.start)

    base_url = args.base_url.rstrip("/")
    trip_type = args.trip or ("MORNING" if datetime.now().hour < 12 else "EVENING")

    token = authenticate(base_url, args.device_id)
    verify_demo_route(base_url, token, args.route_id)

    _, stops = http_json(
        "GET", f"{base_url}/api/v1/routes/{args.route_id}/stops?trip={trip_type}", token=token
    )
    _, path_data = http_json(
        "GET", f"{base_url}/api/v1/routes/{args.route_id}/path?trip={trip_type}", token=token
    )

    points = decode_polyline(path_data["polyline"])
    if len(points) < 2:
        raise SystemExit("Route path has fewer than 2 points.")

    cum_dists = [0.0]
    for i in range(len(points) - 1):
        cum_dists.append(cum_dists[-1] + haversine_m(*points[i], *points[i + 1]))
    total_m = cum_dists[-1]

    stop_dist_map = {s["stopId"]: (s.get("distanceAlongM") or 0) for s in path_data.get("stops", [])}
    ordered_stops = [
        {"name": s["stopName"], "dist": stop_dist_map.get(s["stopId"], 0)} for s in (stops or [])
    ]

    print(f"Starting simulation: route={args.route_id} trip={trip_type} scenario={args.scenario} x{args.speed_multiplier}")

    if args.scenario == "late":
        late_wait = 600.0 / args.speed_multiplier
        print(f"[{datetime.now().strftime('%H:%M:%S')}] scenario=late waiting {late_wait:.1f}s (simulating 10m late start)...")
        time.sleep(late_wait)

    _, trip_resp = http_json(
        "POST",
        f"{base_url}/api/v1/trips/start",
        token=token,
        body={"routeId": args.route_id, "deviceId": args.device_id},
    )
    trip_id = trip_resp["id"]
    print(f"[{datetime.now().strftime('%H:%M:%S')}] Trip started: tripId={trip_id} tripType={trip_resp.get('tripType')}")

    pos_m = 0.0
    ping_interval_real = 3.0 / args.speed_multiplier
    sim_dt = 3.0
    stalled_done = False
    drop_done = False
    stall_remaining_sim = 0.0
    drop_remaining_sim = 0.0

    while pos_m < total_m:
        if args.scenario == "stall" and not stalled_done and pos_m >= total_m * 0.4:
            stalled_done = True
            stall_remaining_sim = 120.0
        if args.scenario == "gps-drop" and not drop_done and pos_m >= total_m * 0.5:
            drop_done = True
            drop_remaining_sim = 90.0

        next_stop = next((s for s in ordered_stops if s["dist"] > pos_m + 5), ordered_stops[-1] if ordered_stops else {"name": "End", "dist": total_m})
        near_stop = any(abs(pos_m - s["dist"]) < 80 for s in ordered_stops)

        if stall_remaining_sim > 0:
            speed_kmh = 0.0
            state = "STALLED"
            stall_remaining_sim -= sim_dt
        elif drop_remaining_sim > 0:
            speed_kmh = random.uniform(25.0, 35.0)
            pos_m = min(total_m, pos_m + (speed_kmh / 3.6) * sim_dt)
            state = "GPS_DROP (skipping ping)"
            drop_remaining_sim -= sim_dt
            print(f"[{datetime.now().strftime('%H:%M:%S')}] pos={int(pos_m)}/{int(total_m)}m | speed={speed_kmh:.1f} km/h | next={next_stop['name']} | state={state}")
            time.sleep(ping_interval_real)
            continue
        else:
            speed_kmh = random.uniform(10.0, 15.0) if near_stop else random.uniform(25.0, 35.0)
            pos_m = min(total_m, pos_m + (speed_kmh / 3.6) * sim_dt)
            state = "SLOW_AT_STOP" if near_stop else "MOVING"

        lat, lon = interpolate_along_path(points, cum_dists, pos_m)
        if args.scenario == "weak-gps":
            accuracy = random.uniform(115.0, 180.0)
            lat, lon = add_gps_noise(lat, lon, 35.0)
            state = f"{state} (WEAK_GPS)"
        else:
            accuracy = random.uniform(5.0, 15.0)
            lat, lon = add_gps_noise(lat, lon, 3.0)

        http_json(
            "POST",
            f"{base_url}/api/v1/locations/driver-ping",
            token=token,
            body={
                "tripId": trip_id,
                "latitude": round(lat, 6),
                "longitude": round(lon, 6),
                "speedMps": round(speed_kmh / 3.6, 2),
                "accuracy": round(accuracy, 1),
                "clientTimeMs": int(time.time() * 1000),
            },
        )
        print(
            f"[{datetime.now().strftime('%H:%M:%S')}] pos={int(pos_m)}/{int(total_m)}m "
            f"| speed={speed_kmh:.1f} km/h | acc={accuracy:.1f}m | next={next_stop['name']} | state={state} ({args.scenario})"
        )
        time.sleep(ping_interval_real)

    if args.scenario == "no-end":
        print(f"[{datetime.now().strftime('%H:%M:%S')}] Reached last stop; skipping /end (scenario=no-end).")
        return

    http_json("POST", f"{base_url}/api/v1/trips/{trip_id}/end", token=token)
    print(f"[{datetime.now().strftime('%H:%M:%S')}] Trip {trip_id} ended cleanly.")


if __name__ == "__main__":
    main()