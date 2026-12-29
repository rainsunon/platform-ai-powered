import logging
from banking_shared.privacy import redact_user_text


class PrivacyFormatter(logging.Formatter):
    def format(self, record):
        safe = logging.makeLogRecord(record.__dict__.copy())
        safe.msg = redact_user_text(record.getMessage())
        safe.args = ()
        if safe.exc_info:
            safe.msg += " [exception=" + safe.exc_info[0].__name__ + "]"
        safe.exc_info = safe.exc_text = None
        return super().format(safe)


def configure_logging(level: str = "INFO"):
    root = logging.getLogger()
    if not root.handlers:
        root.addHandler(logging.StreamHandler())
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    for handler in root.handlers:
        handler.setFormatter(
            PrivacyFormatter("%(asctime)s | %(levelname)s | %(name)s | %(message)s")
        )
