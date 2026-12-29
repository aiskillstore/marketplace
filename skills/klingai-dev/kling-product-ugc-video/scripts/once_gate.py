"""Hook only for a scoped purchase authorization, immediately before receipt creation."""
from contextvars import ContextVar

before_receipt = ContextVar("before_receipt", default=None)


def commit(path, region, key, route):
    gate = before_receipt.get()
    if gate is not None:
        gate(path, region, key, route)

# Only set while rebuilding a task after a matching, newly verified account quote.
verified_quote = ContextVar("verified_quote", default=None)
