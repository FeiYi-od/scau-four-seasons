# SPDX-License-Identifier: MIT
"""Match an approved portable collection to a fresh, source-pinned selection."""
from copy import deepcopy

# Version 1 includes the first portable libraries, which predate this field.
# Increment on changes to pivot conventions, material translation or export.
BAKE_VERSION = 1


def matches(recipe, receipt):
    # Subset tests would miss a deleted child or a removed pivot. Strip only
    # measured outputs and compare the entire recipe including transforms,
    # the native SHA or each GLB's placement, material and geometry hashes.
    source = deepcopy(receipt)
    for key in ('finish', 'originalNames', 'nativeMatrices', 'fromLocalToSource', 'bounds'):
        if source.pop(key, None) is None:
            return False
    for p in source.get('parts', []):
        p.pop('omittedRepeatedIndices', None)
    return source == recipe


def eligible(book, recipes, read):
    if not book.get('previews') or book.get('bakeVersion', 1) != BAKE_VERSION:
        raise ValueError('Supply an approved packaged library with the current bake format')
    cache = {r['key']: r for r in book['items']}
    retained = {}
    unavailable = []
    for recipe in recipes:
        key = recipe['key']
        if key not in cache:
            continue
        row = cache[key]
        if matches(recipe, read(row['receipt'])):
            retained[key] = row
        else:
            unavailable.append(key)
    return retained, unavailable
