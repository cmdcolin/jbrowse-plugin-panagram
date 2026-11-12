import { ConfigurationSchema } from '@jbrowse/core/configuration'

import type { ConfigSlotDefinition } from '@jbrowse/core/configuration'

function indexLocations(
  root: string,
  anchor: string,
  step: number,
  baseUri: unknown,
) {
  const location = (path: string) => ({
    uri: `${root}/${path}`,
    baseUri,
    locationType: 'UriLocation',
  })
  return {
    bitmapLocation: location(`anchor/${anchor}/bitmap.${step}.gz`),
    gziLocation: location(`anchor/${anchor}/bitmap.${step}.gzi`),
    chrsLocation: location(`anchor/${anchor}/chrs.tsv`),
    samplesLocation: location('samples.tsv'),
  }
}

export function expandIndexUri(snap: Record<string, unknown>) {
  const { uri, baseUri, anchor, step = 100 } = snap
  return typeof uri === 'string' && typeof anchor === 'string' && anchor
    ? {
        ...snap,
        ...indexLocations(
          uri.replace(/\/$/, ''),
          anchor,
          Number(step),
          baseUri,
        ),
      }
    : snap
}

function fileSlot(uri: string, description: string) {
  return {
    type: 'fileLocation',
    defaultValue: { uri, locationType: 'UriLocation' },
    description,
  } satisfies ConfigSlotDefinition
}

/**
 * The slots both Panagram adapters read. Either name each file, or give `uri`
 * (the index directory `panagram index` wrote) and `anchor`, which fill them
 * in: `anchor/<anchor>/bitmap.<step>.gz` and its `.gzi`,
 * `anchor/<anchor>/chrs.tsv` and `samples.tsv`. `step: 1` reads the per-base
 * bitmap.
 */
export function panagramConfigSchema(
  name: string,
  extraSlots: Record<string, ConfigSlotDefinition> = {},
) {
  return ConfigurationSchema(
    name,
    {
      ...extraSlots,
      bitmapLocation: fileSlot(
        '/path/to/index/anchor/GENOME/bitmap.100.gz',
        "the anchor genome's pan-k-mer bitmap, one bit per genome at every `step` bp",
      ),
      gziLocation: fileSlot(
        '/path/to/index/anchor/GENOME/bitmap.100.gzi',
        "the bitmap's BGZF block index",
      ),
      chrsLocation: fileSlot(
        '/path/to/index/anchor/GENOME/chrs.tsv',
        "the anchor's chromosome table, in bitmap order",
      ),
      samplesLocation: fileSlot(
        '/path/to/index/samples.tsv',
        "the index's genome table, whose `id` column numbers the bitmap's bits",
      ),
      anchor: {
        type: 'string',
        defaultValue: '',
        description:
          "the anchor genome's name in samples.tsv; empty takes the first row marked anchor",
      },
      step: {
        type: 'number',
        defaultValue: 100,
        description:
          "bp between bitmap entries: the index's `lowres_step` for bitmap.100.gz, 1 for bitmap.1.gz",
      },
      fetchSizeLimit: {
        type: 'number',
        defaultValue: 20_000_000,
        description:
          'the most uncompressed bitmap bytes one view reads; past it the track asks you to zoom in',
      },
    },
    { explicitlyTyped: true, preProcessSnapshot: expandIndexUri },
  )
}
