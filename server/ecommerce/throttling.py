"""Rate-limit classes for endpoints that are worth abusing.

The global `anon`/`user` rates in settings are deliberately generous — a single
storefront page fans out to several API calls, so a tight global ceiling would
shape normal traffic rather than stop abuse. The scopes here are the opposite:
narrow limits on the handful of endpoints where one request sends mail, costs
money, or is worth guessing at repeatedly.

Each scope is a subclass with a fixed `scope` attribute rather than DRF's
`ScopedRateThrottle`, because `@api_view` function views have no clean place to
hang a `throttle_scope` attribute.
"""

from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class PasswordResetRateThrottle(AnonRateThrottle):
    """Throttle password-reset requests by client IP.

    Each call sends a real email, so an unthrottled endpoint is both a
    mail-bombing tool aimed at any address the caller knows and a way to burn
    the SMTP quota. Keyed by IP because the caller is not signed in.
    """

    scope = 'password_reset'


class CouponRateThrottle(UserRateThrottle):
    """Throttle coupon lookups per account.

    Coupon codes are short and guessable, and the preview endpoint reports
    whether a code is real and what it is worth — that is an oracle for
    enumerating codes unless the number of attempts is capped.
    """

    scope = 'coupon'
