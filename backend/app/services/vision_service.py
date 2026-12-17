"""
Video vision service for non-verbal analysis.
Uses OpenCV and MediaPipe when available, reports unavailability when frames cannot be processed.
"""
import os
import logging
import math
from typing import Dict, Any

logger = logging.getLogger(__name__)

USE_OPENCV = False
USE_MEDIAPIPE = False

try:
    import cv2
    cv2.setNumThreads(1)
    USE_OPENCV = True
except ImportError:
    logger.info("OpenCV not available for video analysis")

try:
    import mediapipe as mp
    USE_MEDIAPIPE = hasattr(mp, "solutions") and hasattr(mp.solutions, "face_detection")
except ImportError:
    logger.info("MediaPipe not available for face/pose analysis")


def analyze_video_nonverbal(video_path: str, duration: float) -> Dict[str, Any]:
    """
    Analyze non-verbal aspects from video.
    Returns observable video indicators only.
    """
    if not USE_OPENCV or not os.path.exists(video_path):
        return _default_result()
    try:
        cap = cv2.VideoCapture(video_path, cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 1])
        try:
            if cap.isOpened():
                return _sample(cap, duration)
        finally:
            cap.release()
    except Exception:
        logger.exception("Video sampling failed")
    return _default_result()


def detector_ready():
    return USE_OPENCV and not cv2.CascadeClassifier(
        cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    ).empty()


def _sample(cap, duration):
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    if width <= 0 or height <= 0 or fps <= 0:
        return _default_result()

    sample_interval = max(1, round(fps * 2))  # Sample every 2 seconds
    frames_analyzed = 0
    face_detected_count = 0
    face_sizes = []
    head_positions = []
    scale = min(1, 640 / max(width, height))
    original_width, original_height = width, height
    width, height = max(1, round(width * scale)), max(1, round(height * scale))
    face_cascade = None

    if USE_MEDIAPIPE:
        mp_face_detection = mp.solutions.face_detection
    else:
        cascade_path = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        face_cascade = cv2.CascadeClassifier(cascade_path)

    frame_idx = 0
    limit = max(1, math.ceil(fps * min(duration or 60, 60)))
    max_frames_to_check = min(total_frames, limit) if total_frames > 0 else limit

    while frame_idx < max_frames_to_check and frames_analyzed < 30:
        if frame_idx and not cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx):
            break
        ret, frame = cap.read()
        if not ret:
            break

        if scale < 1:
            frame = cv2.resize(frame, (width, height), interpolation=cv2.INTER_AREA)
        frames_analyzed += 1
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

        faces = []
        if USE_MEDIAPIPE:
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            with mp_face_detection.FaceDetection(
                model_selection=1, min_detection_confidence=0.5
            ) as face_detection:
                results = face_detection.process(rgb)
                if results.detections:
                    for detection in results.detections:
                        bbox = detection.location_data.relative_bounding_box
                        fx = int(bbox.xmin * width)
                        fy = int(bbox.ymin * height)
                        fw = int(bbox.width * width)
                        fh = int(bbox.height * height)
                        faces.append((fx, fy, fw, fh))
        elif face_cascade is not None:
            detected = face_cascade.detectMultiScale(cv2.equalizeHist(gray), 1.1, 5, minSize=(24, 24))
            faces = detected.tolist() if len(detected) > 0 else []

        if faces:
            face_detected_count += 1
            largest = max(faces, key=lambda f: f[2] * f[3] if len(f) >= 4 else 0)
            if len(largest) >= 4:
                fx, fy, fw, fh = largest
                face_sizes.append((fw * fh) / (width * height))
                head_positions.append((fx + fw / 2, fy + fh / 2))

        frame_idx += sample_interval

    if not frames_analyzed:
        return _default_result()

    # Compute scores
    face_visibility = (face_detected_count / max(frames_analyzed, 1)) * 100

    # Face size consistency
    if face_sizes:
        mean_size = sum(face_sizes) / len(face_sizes)
        size_variance = sum((s - mean_size) ** 2 for s in face_sizes) / len(face_sizes)
        face_size_score = max(0, min(100, 100 - size_variance * 5000))
    else:
        face_size_score = 0

    # Stability of the largest detected face, not gaze or identity
    if head_positions and len(head_positions) >= 2:
        x_positions = [p[0] for p in head_positions]
        y_positions = [p[1] for p in head_positions]
        x_var = sum((x - sum(x_positions) / len(x_positions)) ** 2 for x in x_positions) / len(x_positions)
        y_var = sum((y - sum(y_positions) / len(y_positions)) ** 2 for y in y_positions) / len(y_positions)
        center_deviation = math.sqrt(x_var + y_var) / max(width, height)
        camera_presence = max(40, min(100, 100 - center_deviation * 200))
    else:
        camera_presence = face_visibility

    # Head movement score
    if head_positions and len(head_positions) >= 3:
        movements = []
        for i in range(1, len(head_positions)):
            dx = head_positions[i][0] - head_positions[i - 1][0]
            dy = head_positions[i][1] - head_positions[i - 1][1]
            movements.append(math.sqrt(dx * dx + dy * dy))
        avg_movement = sum(movements) / len(movements)
        excessive = avg_movement > width * 0.1
        head_movement_score = max(30, min(100, 100 - avg_movement / width * 100))
    else:
        excessive = False
        head_movement_score = None

    # Framing score based on video dimensions
    if width > 0 and height > 0:
        aspect_ratio = width / height
        if 0.9 <= aspect_ratio <= 1.2:
            framing_score = 90
        elif 0.7 <= aspect_ratio <= 1.5:
            framing_score = 75
        else:
            framing_score = 60

        if original_width >= 1280:
            framing_score += 5
    else:
        framing_score = 65

    # Overall camera presence
    camera_presence = round(
        (face_visibility * 0.3 + face_size_score * 0.25 + camera_presence * 0.25 + framing_score * 0.2),
        1
    )

    return {
        "face_visibility": round(min(100, face_visibility), 1),
        "camera_presence": round(min(100, camera_presence), 1),
        **({"head_movement_score": round(head_movement_score, 1)} if head_movement_score is not None else {}),
        "framing_score": round(min(100, framing_score), 1),
        "excessive_movement": excessive,
        "face_detection_rate": round(face_visibility, 1),
        "analyzed_frames": frames_analyzed,
        "frames_with_face": face_detected_count,
        "method": "mediapipe" if USE_MEDIAPIPE else "opencv",
        "video_info": {
            "width": original_width,
            "height": original_height,
            "fps": round(fps, 2),
        },
    }


def _default_result() -> Dict[str, Any]:
    return {"method": "unavailable", "analyzed_frames": 0}
