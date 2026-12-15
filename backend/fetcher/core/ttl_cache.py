"""TTLCache: a small bounded in-memory cache whose entries expire."""
import threading
import time
from collections import OrderedDict


class TTLCache:
    """Entries expire ttl_s seconds after they were stored; when full, the oldest entry goes first."""

    def __init__(self, maxsize: int, ttl_s: float, clock=time.monotonic):
        self.maxsize, self.ttl_s, self._clock = maxsize, ttl_s, clock
        self._data: OrderedDict = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key):
        with self._lock:
            hit = self._data.get(key)
            if hit is None:
                return None
            stored, value = hit
            if self._clock() - stored > self.ttl_s:
                del self._data[key]
                return None
            return value

    def put(self, key, value) -> None:
        with self._lock:
            self._data[key] = (self._clock(), value)
            self._data.move_to_end(key)
            while len(self._data) > self.maxsize:
                self._data.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._data.clear()

    def __len__(self) -> int:
        with self._lock:
            return len(self._data)
