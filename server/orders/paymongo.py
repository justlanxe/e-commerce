"""
PayMongo API helper module.

Uses the Checkout Session flow:
1. Backend creates a checkout session with line items + success/cancel URLs.
2. Frontend redirects customer to the PayMongo-hosted payment page.
3. After payment, PayMongo fires a webhook → backend marks order as paid.
4. Customer is redirected back to the success URL.

Docs: https://developers.paymongo.com/reference/checkout-session
"""

import base64
import hashlib
import hmac
import json
import logging
import time
import urllib.request
import urllib.error
from decimal import Decimal

from django.conf import settings

logger = logging.getLogger(__name__)

PAYMONGO_API_BASE = 'https://api.paymongo.com/v1'

# How far a webhook's own timestamp may be from our clock before we treat it as
# a replay. Wide enough to absorb ordinary network delay and clock skew.
WEBHOOK_TOLERANCE_SECONDS = 300

# All payment types supported by PayMongo Checkout Sessions in the Philippines
PAYMENT_METHOD_TYPES = [
    'card',        # Visa, Mastercard, JCB
    'gcash',       # GCash e-wallet
    'grab_pay',    # GrabPay
    'paymaya',     # Maya (formerly PayMaya)
    'dob',         # Direct Online Banking (BPI)
    'dob_ubp',     # UnionBank online banking
]


def _auth_header():
    """Return the HTTP Basic auth header value for PayMongo secret key."""
    secret_key = settings.PAYMONGO_SECRET_KEY
    if not secret_key:
        raise ValueError('PAYMONGO_SECRET_KEY is not configured.')
    credentials = base64.b64encode(f'{secret_key}:'.encode()).decode()
    return f'Basic {credentials}'


def _api_request(method, path, payload=None):
    """
    Make a request to the PayMongo API.
    Returns the parsed JSON response dict.
    Raises ValueError on configuration errors, RuntimeError on API errors.
    """
    url = f'{PAYMONGO_API_BASE}{path}'
    headers = {
        'Authorization': _auth_header(),
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }

    body = json.dumps(payload).encode() if payload else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)

    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode() if exc.fp else ''
        logger.error(
            'PayMongo API error %s %s → %s: %s',
            method, path, exc.code, error_body,
        )
        raise RuntimeError(
            f'PayMongo API returned {exc.code}: {error_body}'
        ) from exc
    except urllib.error.URLError as exc:
        logger.error('PayMongo API connection error: %s', exc.reason)
        raise RuntimeError(f'PayMongo API connection error: {exc.reason}') from exc


def to_centavos(amount):
    """Convert a Decimal/float peso amount to integer centavos for PayMongo."""
    return int(Decimal(str(amount)).quantize(Decimal('1.00')) * 100)


def create_checkout_session(order, line_items, success_url, cancel_url):
    """
    Create a PayMongo Checkout Session for the given order.

    Parameters
    ----------
    order : Order
        The Django Order instance (must have id, order_number, total).
    line_items : list[dict]
        Each dict: {"name": str, "quantity": int, "amount": int (centavos), "currency": "PHP"}
    success_url : str
        URL to redirect to after successful payment.
    cancel_url : str
        URL to redirect to if customer cancels.

    Returns
    -------
    dict with keys: checkout_session_id, checkout_url
    """
    payload = {
        'data': {
            'attributes': {
                'send_email_receipt': True,
                'show_description': True,
                'show_line_items': True,
                'description': f'Order {order.order_number}',
                'line_items': line_items,
                'payment_method_types': PAYMENT_METHOD_TYPES,
                'success_url': success_url,
                'cancel_url': cancel_url,
                'metadata': {
                    'order_id': str(order.id),
                    'order_number': order.order_number,
                },
            }
        }
    }

    response = _api_request('POST', '/checkout_sessions', payload)
    session_data = response.get('data', {})
    session_id = session_data.get('id', '')
    checkout_url = session_data.get('attributes', {}).get('checkout_url', '')

    logger.info(
        'Created PayMongo checkout session %s for order %s',
        session_id, order.order_number,
    )

    return {
        'checkout_session_id': session_id,
        'checkout_url': checkout_url,
    }


def retrieve_checkout_session(session_id):
    """Retrieve a checkout session by its ID."""
    return _api_request('GET', f'/checkout_sessions/{session_id}')


def verify_webhook_signature(
    raw_body,
    signature_header,
    webhook_secret=None,
    tolerance_seconds=WEBHOOK_TOLERANCE_SECONDS,
):
    """
    Verify a PayMongo webhook signature.

    The Paymongo-Signature header format:
        t=<unix_timestamp>,te=<test_signature>,li=<live_signature>

    Returns True only when the signature matches AND the timestamp is recent.

    This **never** returns True for an unverifiable request. The endpoint it
    guards can mark an order paid, and order IDs are sequential integers, so
    treating "no secret configured" as "trusted" would let anyone who finds
    the URL settle arbitrary orders for free. Callers are expected to check
    ``settings.PAYMONGO_WEBHOOK_SECRET`` themselves and report a
    misconfiguration distinctly from a rejected signature.
    """
    secret = webhook_secret or settings.PAYMONGO_WEBHOOK_SECRET
    if not secret:
        logger.error(
            'PAYMONGO_WEBHOOK_SECRET is not configured; rejecting webhook. '
            'Set it to the signing secret from the PayMongo dashboard.'
        )
        return False

    if not signature_header:
        return False

    parts = {}
    for segment in signature_header.split(','):
        if '=' in segment:
            key, value = segment.split('=', 1)
            parts[key] = value

    timestamp = parts.get('t', '')
    # Use test signature in test mode, live signature in production
    test_sig = parts.get('te', '')
    live_sig = parts.get('li', '')

    if not timestamp:
        return False

    # Reject stale payloads. Without this, a single captured webhook stays
    # replayable forever; the already-paid guard in the view limits the damage
    # but should not be the only thing standing in the way.
    try:
        sent_at = int(timestamp)
    except (TypeError, ValueError):
        logger.warning('PayMongo webhook: non-numeric timestamp %r.', timestamp)
        return False

    age = abs(time.time() - sent_at)
    if age > tolerance_seconds:
        logger.warning(
            'PayMongo webhook: timestamp is %.0fs off (tolerance %ss); rejecting.',
            age, tolerance_seconds,
        )
        return False

    # Construct the signed payload
    signed_payload = f'{timestamp}.{raw_body}'
    expected_sig = hmac.new(
        secret.encode(),
        signed_payload.encode(),
        hashlib.sha256,
    ).hexdigest()

    # Check against both test and live signatures
    if test_sig and hmac.compare_digest(expected_sig, test_sig):
        return True
    if live_sig and hmac.compare_digest(expected_sig, live_sig):
        return True

    return False
