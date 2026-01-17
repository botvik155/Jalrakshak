import json
import os
import shutil
import subprocess
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import List, Optional, Dict, Any

import cv2
import numpy as np

from models import CCTVFlowData


@dataclass
class CameraMeta:
    camera_id: str
    latitude: float
    longitude: float
    heading: float
    video_path: str


def _load_camera_metadata(path: str) -> List[CameraMeta]:
    if not os.path.exists(path):
        return []
    with open(path, 'r', encoding='utf-8') as file:
        raw = json.load(file)
    repo_root = Path(__file__).resolve().parents[2]
    cameras = []
    for item in raw:
        raw_path = item["video_path"]
        video_path = raw_path
        if not os.path.isabs(raw_path):
            video_path = str(repo_root / raw_path)
        cameras.append(
            CameraMeta(
                camera_id=item["camera_id"],
                latitude=item["latitude"],
                longitude=item["longitude"],
                heading=item.get("heading", 0),
                video_path=video_path,
            )
        )
    return cameras


def _haversine_m(lat1, lon1, lat2, lon2) -> float:
    r = 6371000
    phi1 = np.radians(lat1)
    phi2 = np.radians(lat2)
    dphi = np.radians(lat2 - lat1)
    dlambda = np.radians(lon2 - lon1)
    a = np.sin(dphi / 2) ** 2 + np.cos(phi1) * np.cos(phi2) * np.sin(dlambda / 2) ** 2
    return 2 * r * np.arctan2(np.sqrt(a), np.sqrt(1 - a))


def enhance_night(frame):
    lab = cv2.cvtColor(frame, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    l = clahe.apply(l)
    merged = cv2.merge((l, a, b))
    return cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)


def water_mask(frame):
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    lower = np.array([90, 30, 30])
    upper = np.array([140, 255, 255])
    mask = cv2.inRange(hsv, lower, upper)
    mask = cv2.medianBlur(mask, 5)
    return cv2.dilate(mask, None, iterations=2)


def get_compass_bearing(camera_heading, flow_angle_cv):
    global_angle = (camera_heading + (flow_angle_cv - 270)) % 360
    return global_angle


def compute_flow(prev, curr):
    flow = cv2.calcOpticalFlowFarneback(
        prev, curr, None, 0.5, 3, 15, 3, 5, 1.2, 0
    )
    mag, ang = cv2.cartToPolar(flow[..., 0], flow[..., 1], angleInDegrees=True)
    valid_mask = mag > 2.0
    if np.sum(valid_mask) == 0:
        return 0.0, 0.0, 0.0, flow
    avg_mag = float(np.mean(mag[valid_mask]))
    avg_ang = float(np.mean(ang[valid_mask]))
    confidence = min(1.0, avg_mag / 10.0)
    return avg_mag, avg_ang, confidence, flow


def draw_flow(frame, flow):
    h, w = frame.shape[:2]
    step = 32

    y, x = np.mgrid[step/2:h:step, step/2:w:step].reshape(2, -1).astype(int)
    fx, fy = flow[y, x].T

    lines = np.vstack([x, y, x + fx, y + fy]).T.reshape(-1, 2, 2)
    lines = np.int32(lines + 0.5)

    vis = frame.copy()
    cv2.polylines(vis, lines, 0, (0, 255, 0))
    for (x1, y1), (_x2, _y2) in zip(lines[:, 0], lines[:, 1]):
        cv2.circle(vis, (x1, y1), 1, (0, 255, 0), -1)

    return vis


def analyze_video_flow(
    video_path: str,
    camera_heading: float,
    max_frames: int = 80,
    frame_stride: int = 2,
    output_path: Optional[str] = None,
) -> Optional[dict]:
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return None

    ret, prev = cap.read()
    if not ret:
        cap.release()
        return None

    prev = enhance_night(prev)
    prev_gray = cv2.cvtColor(prev, cv2.COLOR_BGR2GRAY)

    writer = None
    output_written_path = None
    if output_path:
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        writer = cv2.VideoWriter(output_path, fourcc, 20.0, (prev.shape[1], prev.shape[0]))
        if not writer.isOpened():
            writer.release()
            fallback_path = os.path.splitext(output_path)[0] + ".avi"
            fourcc = cv2.VideoWriter_fourcc(*'XVID')
            writer = cv2.VideoWriter(fallback_path, fourcc, 20.0, (prev.shape[1], prev.shape[0]))
            if writer.isOpened():
                output_written_path = fallback_path
            else:
                writer.release()
                writer = None
        else:
            output_written_path = output_path

    all_angles = []
    all_mags = []
    all_confs = []

    frame_id = 0
    while True:
        ret, frame = cap.read()
        if not ret or frame_id >= max_frames:
            break

        if frame_stride > 1 and (frame_id % frame_stride) != 0:
            frame_id += 1
            continue

        frame = enhance_night(frame)
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        _ = water_mask(frame)

        mag, direction, conf, flow = compute_flow(prev_gray, gray)
        if conf > 0.1:
            global_angle = get_compass_bearing(camera_heading, direction)
            all_angles.append(global_angle)
            all_mags.append(mag)
            all_confs.append(conf)

        if writer is not None:
            vis = draw_flow(frame, flow)
            writer.write(vis)

        prev_gray = gray.copy()
        frame_id += 1

    cap.release()
    if writer is not None:
        writer.release()

    if not all_angles:
        return None

    rads = np.deg2rad(all_angles)
    avg_sin = np.mean(np.sin(rads))
    avg_cos = np.mean(np.cos(rads))
    final_avg_angle = float(np.rad2deg(np.arctan2(avg_sin, avg_cos)) % 360)
    final_avg_mag = float(np.mean(all_mags))
    final_conf = float(np.mean(all_confs)) if all_confs else 0.0

    return {
        "direction": final_avg_angle,
        "magnitude": final_avg_mag,
        "confidence": final_conf,
        "output_path": output_written_path,
    }


_CACHE_TTL = timedelta(minutes=20)
_CCTV_CACHE: Dict[str, Dict[str, Any]] = {}


def analyze_cctv_flows(
    center_lat: float,
    center_lng: float,
    radius_km: float,
    cameras_path: str
) -> List[CCTVFlowData]:
    cameras = _load_camera_metadata(cameras_path)
    if not cameras:
        print("[cctv] no cameras loaded")
        return []

    radius_m = radius_km * 1000
    near_cameras = [
        cam for cam in cameras
        if _haversine_m(center_lat, center_lng, cam.latitude, cam.longitude) <= radius_m
    ]
    print(f"[cctv] total_cameras={len(cameras)} near_cameras={len(near_cameras)} radius_m={radius_m}")

    flows: List[CCTVFlowData] = []
    base_url = os.getenv("BACKEND_BASE_URL", "http://localhost:8000").rstrip("/")
    now = datetime.utcnow().isoformat()

    for cam in near_cameras:
        if not os.path.exists(cam.video_path):
            print(f"[cctv] missing_video camera_id={cam.camera_id} path={cam.video_path}")
            continue
        cache_entry = _CCTV_CACHE.get(cam.camera_id)
        video_mtime = datetime.utcfromtimestamp(os.path.getmtime(cam.video_path))
        if (
            cache_entry
            and (datetime.utcnow() - cache_entry["timestamp"]) < _CACHE_TTL
            and cache_entry.get("video_mtime") == video_mtime
        ):
            result = cache_entry["flow"]
            video_url = cache_entry.get("videoUrl")
            print(f"[cctv] cache_hit camera_id={cam.camera_id}")
        else:
            output_dir = Path(__file__).resolve().parent.parent / "data" / "outputs"
            output_dir.mkdir(parents=True, exist_ok=True)
            output_path = str(output_dir / f"{cam.camera_id}_flow.mp4")
            result = analyze_video_flow(
                cam.video_path, cam.heading, output_path=output_path
            )
            if not result:
                print(f"[cctv] no_flow camera_id={cam.camera_id}")
                continue
            output_written_path = result.get("output_path")
            video_url = None
            if output_written_path and os.path.exists(output_written_path):
                ffmpeg = shutil.which("ffmpeg")
                if ffmpeg:
                    h264_path = os.path.splitext(output_written_path)[0] + "_h264.mp4"
                    try:
                        subprocess.run(
                            [
                                ffmpeg,
                                "-y",
                                "-i",
                                output_written_path,
                                "-c:v",
                                "libx264",
                                "-preset",
                                "veryfast",
                                "-movflags",
                                "faststart",
                                h264_path,
                            ],
                            check=True,
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                        )
                        output_written_path = h264_path
                    except Exception:
                        print(f"[cctv] ffmpeg_convert_failed camera_id={cam.camera_id}")
                        output_written_path = None
                else:
                    print("[cctv] ffmpeg_not_found video conversion skipped")
                    output_written_path = None

                if output_written_path and os.path.exists(output_written_path):
                    filename = os.path.basename(output_written_path)
                    video_url = f"{base_url}/static/outputs/{filename}"
                else:
                    print(f"[cctv] output_missing camera_id={cam.camera_id}")

            _CCTV_CACHE[cam.camera_id] = {
                "timestamp": datetime.utcnow(),
                "flow": result,
                "videoUrl": video_url,
                "video_mtime": video_mtime,
            }

        flows.append(
            CCTVFlowData(
                id=f"cctv-{cam.camera_id}",
                latitude=cam.latitude,
                longitude=cam.longitude,
                cctvLocation=cam.camera_id,
                direction=result["direction"],
                magnitude=result["magnitude"],
                timestamp=now,
                confidence=result["confidence"],
                videoUrl=video_url,
            )
        )

    return flows
