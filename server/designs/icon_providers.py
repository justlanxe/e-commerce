"""Icon/graphic provider registry for the admin Design Element library.

Iconify is the only active provider today: it's a public, keyless,
CORS-enabled API called directly from the browser, with no billing or
signup involved.

To add a new provider later: add an entry to PROVIDER_CHOICES, add a
`configured` check in is_provider_configured(), and register a
search_<provider>() function in SEARCH_FUNCTIONS (only needed if the
provider requires a secret key that can't be called from the browser -
if it's public like Iconify, it can be called client-side instead).
No other code needs to change - the admin UI reads the list from
/design-elements/providers/ and only shows configured providers as usable.
"""

PROVIDER_CHOICES = [
	('iconify', 'Iconify'),
]

# Providers the browser can call directly with no secret involved.
CLIENT_SIDE_PROVIDERS = {'iconify'}

# Providers whose icons can be recolored after import (via a color query param
# or by editing the fetched SVG). Raster-only providers cannot be.
RECOLORABLE_PROVIDERS = {'iconify'}


class ProviderError(Exception):
	"""Raised for any expected provider failure (missing config, upstream error)."""


def is_provider_configured(key):
	return key == 'iconify'


def list_providers():
	return [
		{
			'key': key,
			'label': label,
			'client_side': key in CLIENT_SIDE_PROVIDERS,
			'configured': is_provider_configured(key),
			'recolorable': key in RECOLORABLE_PROVIDERS,
		}
		for key, label in PROVIDER_CHOICES
	]


SEARCH_FUNCTIONS = {}


def search_provider(provider_key, query, limit=48):
	search_fn = SEARCH_FUNCTIONS.get(provider_key)
	if not search_fn:
		raise ProviderError(f'Provider "{provider_key}" does not support server-side search.')
	return search_fn(query, limit=limit)
