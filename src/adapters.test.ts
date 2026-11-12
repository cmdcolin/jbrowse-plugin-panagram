import { readFileSync } from 'node:fs'
import path from 'node:path'

import { samplesTsvAdapterConfigSchemaFields } from '@jbrowse/core/util/samplesTsv'
import { firstValueFrom, toArray } from 'rxjs'

import PanagramContainmentAdapter from './PanagramContainmentAdapter/PanagramContainmentAdapter'
import PanagramMultiplicityAdapter from './PanagramMultiplicityAdapter/PanagramMultiplicityAdapter'
import { panagramConfigSchema } from './configSchema'

const DATA = path.join(import.meta.dirname, '../test/data')

interface OracleBin {
  start: number
  end: number
  anchorPositions: number
  containment: number[]
  multiplicity: number
}

const oracle = JSON.parse(
  readFileSync(path.join(DATA, 'oracle.json'), 'utf8'),
) as {
  genomes: string[]
  bins: OracleBin[]
}

function local(file: string) {
  return { localPath: path.join(DATA, file), locationType: 'LocalPathLocation' }
}

function config(name: string, extra: Record<string, unknown> = {}) {
  return panagramConfigSchema(name, samplesTsvAdapterConfigSchemaFields).create(
    {
      bitmapLocation: local('bitmap.100.gz'),
      gziLocation: local('bitmap.100.gzi'),
      chrsLocation: local('chrs.tsv'),
      samplesLocation: local('samples.tsv'),
      ...extra,
    },
  )
}

const REF = 'NC_000913.3'
const region = {
  refName: REF,
  start: 100_000,
  end: 110_000,
  assemblyName: 'k12',
}
const overlapping = oracle.bins.filter(
  b => b.end > region.start && b.start < region.end,
)

test("containment per 800 bp bin matches Panagram's own reader", async () => {
  const adapter = new PanagramContainmentAdapter(
    config('PanagramContainmentAdapter'),
  )
  const perSource = await adapter.getMultiSourceFeatureArraysMulti([region], {
    bpPerPx: 1000,
  })
  expect(perSource.map(s => s.source)).toEqual(oracle.genomes)
  for (const [genome, { raws }] of perSource.entries()) {
    const raw = raws[0]!
    expect([...raw.starts]).toEqual(overlapping.map(b => b.start))
    expect([...raw.ends]).toEqual(overlapping.map(b => b.end))
    for (const [i, bin] of overlapping.entries()) {
      expect(raw.scores[i]).toBeCloseTo(bin.containment[genome]!, 5)
    }
  }
})

test("multiplicity per 800 bp bin matches Panagram's own reader", async () => {
  const adapter = new PanagramMultiplicityAdapter(
    config('PanagramMultiplicityAdapter'),
  )
  const [raw] = await adapter.getFeatureArrays([region], { bpPerPx: 1000 })
  expect([...raw!.starts]).toEqual(overlapping.map(b => b.start))
  for (const [i, bin] of overlapping.entries()) {
    expect(raw!.scores[i]).toBeCloseTo(bin.multiplicity, 5)
  }
})

test('the anchor contains itself everywhere it has a k-mer', async () => {
  const adapter = new PanagramContainmentAdapter(
    config('PanagramContainmentAdapter'),
  )
  const features = await firstValueFrom(
    adapter
      .getFeatures(
        { refName: REF, start: 0, end: 4_641_652, assemblyName: 'k12' },
        { bpPerPx: 5000, sources: [{ name: 'ecoli_k12' }] },
      )
      .pipe(toArray()),
  )
  expect(features.length).toBeGreaterThan(500)
  expect(features.every(f => f.get('score') === 1)).toBe(true)
  expect(features.at(-1)!.get('end')).toBe(4_641_632)
})

test('a view over fetchSizeLimit asks to zoom in rather than reading', async () => {
  const adapter = new PanagramContainmentAdapter(
    config('PanagramContainmentAdapter', { fetchSizeLimit: 50 }),
  )
  await expect(
    adapter.getMultiSourceFeatureArraysMulti([region], { bpPerPx: 100 }),
  ).rejects.toThrow(/Zoom in/)
})

test('uri and anchor fill in every file location', () => {
  const conf = panagramConfigSchema('PanagramContainmentAdapter').create({
    uri: 'https://example.org/idx/',
    anchor: 'ecoli_k12',
  })
  const snap = JSON.stringify(conf)
  expect(snap).toContain(
    'https://example.org/idx/anchor/ecoli_k12/bitmap.100.gz',
  )
  expect(snap).toContain(
    'https://example.org/idx/anchor/ecoli_k12/bitmap.100.gzi',
  )
  expect(snap).toContain('https://example.org/idx/anchor/ecoli_k12/chrs.tsv')
  expect(snap).toContain('https://example.org/idx/samples.tsv')
})

test('samplesTsvLocation attaches traits and keeps the genomes it lists', async () => {
  const adapter = new PanagramContainmentAdapter(
    config('PanagramContainmentAdapter', {
      samplesTsvLocation: local('traits.tsv'),
    }),
  )
  const { sources, warnings } = await adapter.getSourcesAndWarnings()
  expect(sources.map(s => [s.name, s.genus])).toEqual([
    ['ecoli_k12', 'Escherichia'],
    ['ecoli', 'Escherichia'],
    ['shigella', 'Shigella'],
    ['salmonella', 'Salmonella'],
  ])
  expect(warnings.join()).toContain('klebsiella')
  const perSource = await adapter.getMultiSourceFeatureArraysMulti([region], {
    bpPerPx: 1000,
  })
  expect(perSource.map(s => s.source).sort()).toEqual([
    'ecoli',
    'ecoli_k12',
    'salmonella',
    'shigella',
  ])
})

test('step 1 points the uri shorthand at the per-base bitmap', () => {
  const snap = JSON.stringify(
    panagramConfigSchema('PanagramContainmentAdapter').create({
      uri: 'https://example.org/idx',
      anchor: 'canFam4',
      step: 1,
    }),
  )
  expect(snap).toContain('https://example.org/idx/anchor/canFam4/bitmap.1.gz')
  expect(snap).toContain('https://example.org/idx/anchor/canFam4/bitmap.1.gzi')
})

test('the per-base bitmap at step 1 matches Panagram per 64 bp bin', async () => {
  const step1 = JSON.parse(
    readFileSync(path.join(DATA, 'oracle.step1.json'), 'utf8'),
  ) as { bins: OracleBin[] }
  const adapter = new PanagramContainmentAdapter(
    config('PanagramContainmentAdapter', {
      bitmapLocation: local('bitmap.1.gz'),
      gziLocation: local('bitmap.1.gzi'),
      step: 1,
    }),
  )
  const perSource = await adapter.getMultiSourceFeatureArraysMulti(
    [{ refName: REF, start: 100_032, end: 100_992, assemblyName: 'k12' }],
    { bpPerPx: 64 },
  )
  for (const [genome, { raws }] of perSource.entries()) {
    const raw = raws[0]!
    expect([...raw.starts]).toEqual(step1.bins.map(b => b.start))
    for (const [i, bin] of step1.bins.entries()) {
      expect(raw.scores[i]).toBeCloseTo(bin.containment[genome]!, 5)
    }
  }
})
