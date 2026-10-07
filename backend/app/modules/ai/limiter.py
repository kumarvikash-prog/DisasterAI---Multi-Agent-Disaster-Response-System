"""In-process protection for outbound LLM calls."""

from __future__ import annotations

import threading
import time
from collections.abc import Callable, Generator
from contextlib import contextmanager


class CircuitOpenError(RuntimeError):
    """Raised when the provider circuit is open and no call may be made."""

    code = "CIRCUIT_OPEN"


class CircuitBreaker:
    """Open after consecutive provider failures and recover after a cooldown."""

    def __init__(
        self,
        *,
        failure_threshold: int = 5,
        cooldown_seconds: float = 300,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self._clock = clock
        self._consecutive_failures = 0
        self._opened_at: float | None = None
        self._lock = threading.Lock()

    def allow_request(self) -> bool:
        with self._lock:
            if self._opened_at is None:
                return True
            if self._clock() - self._opened_at >= self.cooldown_seconds:
                self._opened_at = None
                self._consecutive_failures = 0
                return True
            return False

    def record_success(self) -> None:
        with self._lock:
            self._consecutive_failures = 0
            self._opened_at = None

    def record_failure(self) -> None:
        with self._lock:
            self._consecutive_failures += 1
            if self._consecutive_failures >= self.failure_threshold:
                self._opened_at = self._clock()

    @property
    def is_open(self) -> bool:
        return not self.allow_request()


class LLMLimiter:
    """Token bucket plus semaphore; callers wait instead of overloading a provider."""

    def __init__(
        self,
        *,
        rpm: int,
        max_concurrency: int,
        clock: Callable[[], float] = time.monotonic,
        sleeper: Callable[[float], None] = time.sleep,
    ) -> None:
        if rpm < 1 or max_concurrency < 1:
            raise ValueError("rpm and max_concurrency must both be positive")
        self.rpm = rpm
        self.max_concurrency = max_concurrency
        self._clock = clock
        self._sleeper = sleeper
        self._tokens = float(rpm)
        self._updated_at = clock()
        self._token_lock = threading.Lock()
        self._semaphore = threading.BoundedSemaphore(max_concurrency)

    def acquire_token(self) -> None:
        """Wait until one request token is available."""
        refill_rate = self.rpm / 60.0
        while True:
            with self._token_lock:
                now = self._clock()
                elapsed = max(0.0, now - self._updated_at)
                self._tokens = min(float(self.rpm), self._tokens + elapsed * refill_rate)
                self._updated_at = now
                if self._tokens >= 1:
                    self._tokens -= 1
                    return
                wait_seconds = (1 - self._tokens) / refill_rate
            self._sleeper(wait_seconds)

    @contextmanager
    def slot(self) -> Generator[None, None, None]:
        """Reserve a rate token and an exclusive provider concurrency slot."""
        self.acquire_token()
        self._semaphore.acquire()
        try:
            yield
        finally:
            self._semaphore.release()
