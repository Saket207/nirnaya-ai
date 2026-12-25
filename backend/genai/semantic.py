"""Meaning-based search for the policy helper.

A small local model (BAAI/bge-small-en-v1.5, about 67 MB, ONNX on the CPU) turns
text into vectors, so "answer emails late at night" can find "Right to Disconnect"
even with no shared words. No API key and no data leaves the server.

The model downloads once, on first use, into POLICY_EMBED_CACHE. If it can't load,
the helper keeps working with keyword search alone. POLICY_SEMANTIC=off turns it off.
"""

from __future__ import annotations

import logging
import os
import threading

import numpy as np

log = logging.getLogger("nirnaya.semantic")

MODEL_NAME = os.getenv("POLICY_EMBED_MODEL", "BAAI/bge-small-en-v1.5")
CACHE_DIR = os.getenv(
    "POLICY_EMBED_CACHE",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".cache", "embeddings")),
)
ENABLED = os.getenv("POLICY_SEMANTIC", "on").lower() not in ("off", "0", "false", "no")

_model = None
_failed = False
_lock = threading.Lock()


def _load():
    global _model, _failed
    if _model is not None or _failed or not ENABLED:
        return _model
    with _lock:
        if _model is None and not _failed:
            try:
                os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
                from fastembed import TextEmbedding

                _model = TextEmbedding(MODEL_NAME, cache_dir=CACHE_DIR)
            except Exception as exc:  # no internet, no disk space, library missing...
                _failed = True
                log.warning("Meaning-based search is off (%s). Keyword search still works.", exc)
    return _model


def available() -> bool:
    return _load() is not None


def status() -> dict:
    return {"model": MODEL_NAME if available() else None, "mode": "keywords + meaning" if available() else "keywords only"}


def embed_passages(texts: list[str]) -> np.ndarray | None:
    m = _load()
    if m is None or not texts:
        return None
    return np.array(list(m.embed(texts)), dtype=np.float32)


def embed_query(text: str) -> np.ndarray | None:
    m = _load()
    if m is None:
        return None
    return np.array(list(m.query_embed([text]))[0], dtype=np.float32)


def warm_up() -> None:
    """Loads the model in the background at start-up, so the first question is fast."""
    threading.Thread(target=_load, daemon=True).start()
