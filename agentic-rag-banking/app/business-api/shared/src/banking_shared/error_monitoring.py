"""Sentry receives error types and locations, never banking data or credentials."""


def scrub_event(event: dict, hint: dict) -> dict:
    for key in ("request", "user", "breadcrumbs", "extra"):
        event.pop(key, None)
    for exception in event.get("exception", {}).get("values", []):
        exception["value"] = "Application error; details withheld"
        for frame in exception.get("stacktrace", {}).get("frames", []):
            frame.pop("vars", None)
    return event
