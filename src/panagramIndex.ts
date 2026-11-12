export interface ChromEntry {
  name: string
  size: number
  entryOffset: number
  entryCount: number
}

export interface PanagramLayout {
  chroms: Map<string, ChromEntry>
  genomes: string[]
  anchorIndex: number
  nbytes: number
  step: number
}

export interface RawFeatureArrays {
  starts: Int32Array
  ends: Int32Array
  scores: Float32Array
  count: number
}

export interface BinnedBitmap {
  binStarts: Int32Array
  binEnds: Int32Array
  anchorCounts: Uint32Array
  genomeCounts: Uint32Array
  popcountSums: Float64Array
}

function parseTsv(text: string) {
  const [headerLine = '', ...lines] = text
    .split('\n')
    .map(line => line.replace(/\r$/, ''))
    .filter(line => line.length > 0)
  const header = headerLine.split('\t')
  return lines.map(line => {
    const cells = line.split('\t')
    return Object.fromEntries(header.map((key, i) => [key, cells[i] ?? '']))
  })
}

export function parseChroms(text: string, step: number) {
  const chroms = new Map<string, ChromEntry>()
  let entryOffset = 0
  for (const row of parseTsv(text)) {
    const size = Number(row.size)
    const entryCount = Math.ceil(size / step)
    chroms.set(row.name!, { name: row.name!, size, entryOffset, entryCount })
    entryOffset += entryCount
  }
  return chroms
}

export function parseGenomes(text: string, anchor: string) {
  const rows = parseTsv(text)
  const genomes = rows
    .map((row, i) => ({ name: row.name!, id: row.id ? Number(row.id) : i }))
    .sort((a, b) => a.id - b.id)
    .map(row => row.name)
  const anchorName =
    anchor || rows.find(row => row.anchor?.toLowerCase() === 'true')?.name
  const anchorIndex = anchorName ? genomes.indexOf(anchorName) : -1
  if (anchorIndex === -1) {
    throw new Error(
      anchor
        ? `anchor "${anchor}" is not a genome in samples.tsv`
        : 'samples.tsv marks no anchor genome; set the adapter\'s "anchor" slot',
    )
  }
  return { genomes, anchorIndex }
}

export function binWidthFor(bpPerPx: number, step: number) {
  const ratio = Math.max(1, bpPerPx / step)
  return step * 2 ** Math.floor(Math.log2(ratio))
}

export function zoomRangeFor(binWidth: number, step: number) {
  return {
    minBpPerPx: binWidth === step ? 0 : binWidth,
    maxBpPerPx: binWidth * 2,
  }
}

export function entrySpan(
  chrom: ChromEntry,
  start: number,
  end: number,
  binWidth: number,
  step: number,
) {
  const alignedStart = Math.max(0, Math.floor(start / binWidth) * binWidth)
  const alignedEnd = Math.min(chrom.size, Math.ceil(end / binWidth) * binWidth)
  const firstEntry = alignedStart / step
  const lastEntry = Math.min(chrom.entryCount, Math.ceil(alignedEnd / step))
  return lastEntry > firstEntry
    ? { firstEntry, entryCount: lastEntry - firstEntry, alignedStart }
    : undefined
}

const POPCOUNT = Uint8Array.from({ length: 256 }, (_, byte) => {
  let count = 0
  for (let b = byte; b; b >>= 1) {
    count += b & 1
  }
  return count
})

export function binBitmap(
  bytes: Uint8Array,
  layout: PanagramLayout,
  chrom: ChromEntry,
  alignedStart: number,
  binWidth: number,
) {
  const { nbytes, step, anchorIndex, genomes } = layout
  const ngenomes = genomes.length
  const entries = Math.floor(bytes.length / nbytes)
  const perBin = binWidth / step
  const nbins = Math.ceil(entries / perBin)
  const binStarts = new Int32Array(nbins)
  const binEnds = new Int32Array(nbins)
  for (let bin = 0; bin < nbins; bin++) {
    binStarts[bin] = alignedStart + bin * binWidth
    binEnds[bin] = Math.min(chrom.size, binStarts[bin]! + binWidth)
  }
  const anchorCounts = new Uint32Array(nbins)
  const genomeCounts = new Uint32Array(nbins * ngenomes)
  const popcountSums = new Float64Array(nbins)
  const anchorByte = anchorIndex >> 3
  const anchorMask = 1 << (anchorIndex & 7)
  for (let entry = 0; entry < entries; entry++) {
    const at = entry * nbytes
    if (bytes[at + anchorByte]! & anchorMask) {
      const bin = Math.floor(entry / perBin)
      anchorCounts[bin]!++
      const base = bin * ngenomes
      for (let byteIndex = 0; byteIndex < nbytes; byteIndex++) {
        const byte = bytes[at + byteIndex]!
        popcountSums[bin]! += POPCOUNT[byte]!
        for (let bits = byte; bits; bits &= bits - 1) {
          const genome = byteIndex * 8 + Math.log2(bits & -bits)
          if (genome < ngenomes) {
            genomeCounts[base + genome]!++
          }
        }
      }
    }
  }
  return { binStarts, binEnds, anchorCounts, genomeCounts, popcountSums }
}

function measuredBins(
  binned: BinnedBitmap,
  score: (bin: number) => number,
): RawFeatureArrays {
  const { binStarts, binEnds, anchorCounts } = binned
  let count = 0
  for (const anchorCount of anchorCounts) {
    count += anchorCount > 0 ? 1 : 0
  }
  const starts = new Int32Array(count)
  const ends = new Int32Array(count)
  const scores = new Float32Array(count)
  let out = 0
  for (let bin = 0; bin < anchorCounts.length; bin++) {
    if (anchorCounts[bin]! > 0) {
      starts[out] = binStarts[bin]!
      ends[out] = binEnds[bin]!
      scores[out] = score(bin)
      out++
    }
  }
  return { starts, ends, scores, count }
}

export function containmentRaw(
  binned: BinnedBitmap,
  genome: number,
  ngenomes: number,
) {
  return measuredBins(
    binned,
    bin =>
      binned.genomeCounts[bin * ngenomes + genome]! / binned.anchorCounts[bin]!,
  )
}

export function multiplicityRaw(binned: BinnedBitmap) {
  return measuredBins(
    binned,
    bin => binned.popcountSums[bin]! / binned.anchorCounts[bin]!,
  )
}
