import logging

from ..config import settings
from ..dramatiq_broker import broker
from ..emails import (
    SENTRY_DATA_COLLECTION,
    sentry_before_breadcrumb,
    sentry_before_send,
)

__all__ = ["broker"]

if settings.sentry_dsn:
    import sentry_sdk
    from sentry_sdk.integrations.dramatiq import DramatiqIntegration
    from sentry_sdk.integrations.logging import LoggingIntegration

    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment="production",
        data_collection=SENTRY_DATA_COLLECTION,
        integrations=[
            DramatiqIntegration(),
            LoggingIntegration(level=None, event_level=logging.ERROR),
        ],
        before_send=sentry_before_send,
        before_breadcrumb=sentry_before_breadcrumb,
    )
