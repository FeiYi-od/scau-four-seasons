# SPDX-License-Identifier: MIT
"""Validate west stand trial inputs before generating or copying anything."""

SOURCES = ('public', 'content', 'src')
LAYER = 'campus/qilinstand.bin.gz'
RELIEF = 'campus/relief.bin.gz'


def check_destination(root, out):
    target = out.resolve()
    if target == root or any(target.is_relative_to((root / name).resolve()) for name in SOURCES):
        raise ValueError('Use a separate trial directory outside public, content and src')


def checked_layers(atlas, survey):
    refs = atlas['layers']
    layers = {r['path']: r['sha256'] for r in refs}
    if not refs or len(layers) != len(refs) or LAYER in layers or refs[-1]['path'] != RELIEF:
        raise ValueError('Expected the unmodified campus with its final relief layer')
    if (survey.get('geometry') != atlas['geometry']['sha256'] or
            survey.get('contact') != atlas['contact']['sha256'] or
            survey.get('road') != layers['campus/roadbed.bin.gz'] or
            survey.get('relief') != layers[RELIEF]):
        raise ValueError('Stale west stand survey. Re-run grade.ts on this campus with a new output path')
    return layers
