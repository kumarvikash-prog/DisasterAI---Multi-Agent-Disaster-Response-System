"""Incident state machine domain module.

Enforces valid incident lifecycle transitions and transition ownership.
"""

from __future__ import annotations

from app.core.errors import ConflictError
from app.shared.enums import ActorType, IncidentStatus


class InvalidStateTransitionError(ConflictError):
    """Raised when an illegal incident state transition is attempted."""

    def __init__(self, message: str) -> None:
        super().__init__(code="INVALID_STATE_TRANSITION", message=message)


_VALID_TRANSITIONS: frozenset[tuple[IncidentStatus, IncidentStatus]] = frozenset(
    {
        (IncidentStatus.SUBMITTED, IncidentStatus.ANALYZING),
        (IncidentStatus.ANALYZING, IncidentStatus.PENDING_REVIEW),
        (IncidentStatus.ANALYZING, IncidentStatus.SUBMITTED),
        (IncidentStatus.SUBMITTED, IncidentStatus.SUBMITTED),
        (IncidentStatus.PENDING_REVIEW, IncidentStatus.DISPATCHED),
        (IncidentStatus.PENDING_REVIEW, IncidentStatus.REJECTED),
        (IncidentStatus.DISPATCHED, IncidentStatus.RESOLVED),
    }
)

_TERMINAL_STATES: frozenset[IncidentStatus] = frozenset(
    {
        IncidentStatus.RESOLVED,
        IncidentStatus.REJECTED,
    }
)

_TRANSITION_ACTORS: dict[tuple[IncidentStatus, IncidentStatus], frozenset[ActorType]] = {
    (IncidentStatus.SUBMITTED, IncidentStatus.ANALYZING): frozenset({ActorType.SYSTEM}),
    (IncidentStatus.ANALYZING, IncidentStatus.PENDING_REVIEW): frozenset({ActorType.SYSTEM}),
    (IncidentStatus.ANALYZING, IncidentStatus.SUBMITTED): frozenset({ActorType.SYSTEM}),
    (IncidentStatus.SUBMITTED, IncidentStatus.SUBMITTED): frozenset({ActorType.SYSTEM}),
    (IncidentStatus.PENDING_REVIEW, IncidentStatus.DISPATCHED): frozenset({ActorType.USER}),
    (IncidentStatus.PENDING_REVIEW, IncidentStatus.REJECTED): frozenset({ActorType.USER}),
    (IncidentStatus.DISPATCHED, IncidentStatus.RESOLVED): frozenset({ActorType.USER}),
}


def can_transition(
    current: IncidentStatus,
    target: IncidentStatus,
    actor_type: ActorType | None = None,
) -> bool:
    """Return True if the transition is allowed."""
    if current in _TERMINAL_STATES:
        return False
    if (current, target) not in _VALID_TRANSITIONS:
        return False
    if actor_type is not None:
        allowed_actors = _TRANSITION_ACTORS.get((current, target), frozenset())
        if actor_type not in allowed_actors:
            return False
    return True


def assert_transition(
    current: IncidentStatus,
    target: IncidentStatus,
    actor_type: ActorType | None = None,
) -> None:
    """Validate transition and raise InvalidStateTransitionError if illegal."""
    if current in _TERMINAL_STATES:
        raise InvalidStateTransitionError(
            f"Incident is in terminal state {current.value!r} and cannot be transitioned."
        )

    if (current, target) not in _VALID_TRANSITIONS:
        allowed = sorted(t.value for f, t in _VALID_TRANSITIONS if f == current)
        raise InvalidStateTransitionError(
            f"Cannot transition from {current.value!r} to {target.value!r}. Allowed: {allowed}"
        )

    if actor_type is not None:
        allowed_actors = _TRANSITION_ACTORS.get((current, target), frozenset())
        if actor_type not in allowed_actors:
            raise InvalidStateTransitionError(
                f"Actor {actor_type.value!r} is not permitted to trigger transition "
                f"from {current.value!r} to {target.value!r}. "
                f"Allowed actors: {sorted(a.value for a in allowed_actors)}"
            )


def transition(
    current: IncidentStatus,
    target: IncidentStatus,
    actor_type: ActorType | None = None,
) -> IncidentStatus:
    """Validate and return the new target state."""
    assert_transition(current, target, actor_type=actor_type)
    return target
