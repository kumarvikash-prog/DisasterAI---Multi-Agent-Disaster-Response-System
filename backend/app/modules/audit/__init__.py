"""Audit module public API."""

from app.modules.audit.service import record, record_audit

__all__ = ["record", "record_audit"]
