# jbrowse-plugin-panagram

JBrowse 2 tracks read straight from a
[Panagram](https://github.com/kjenike/panagram) index, with no conversion step:

- `PanagramContainmentAdapter`: one row per genome, the share of the anchor's
  k-mers in each bin that the genome also has (0–1). Drawn by the
  multi-quantitative track, so rows cluster and reorder like any other.
- `PanagramMultiplicityAdapter`: the mean number of genomes sharing each of the
  anchor's k-mers in a bin.

Both read the anchor's `bitmap.100.gz` through its `.gzi`, one bit per genome
every 100 bp, and bin it to the zoom. Bins are 100 bp times a power of two,
aligned to the chromosome, so a bin's value does not depend on where the view
starts.

## Config

Give the index directory and the anchor genome:

```json
{
  "type": "MultiQuantitativeTrack",
  "trackId": "containment",
  "name": "Pan-k-mer containment",
  "assemblyNames": ["ecoli_k12"],
  "adapter": {
    "type": "PanagramContainmentAdapter",
    "uri": "https://example.org/panagram_index",
    "anchor": "ecoli_k12"
  },
  "displays": [
    {
      "type": "LinearWiggleDisplay",
      "displayId": "containment-heatmap",
      "mark": { "type": "rect" }
    }
  ]
}
```

`PanagramMultiplicityAdapter` takes the same adapter config in a
`QuantitativeTrack`. Each file also has its own slot (`bitmapLocation`,
`gziLocation`, `chrsLocation`, `samplesLocation`) for an index whose files are
not laid out as `panagram index` writes them. The assembly's refNames must be
the anchor FASTA's sequence names, as `chrs.tsv` lists them.

The introgression caller's BED output loads as an ordinary BED track. The
index's `gene.bed.gz` is not BED past its fourth column: its fifth and sixth are
k-mer counts, which a BED reader would take as score and strand.

## Traits per genome

`PanagramContainmentAdapter` takes the same `samplesTsvLocation` as a VCF or
multi-wiggle track: a tab-separated table whose first column is the genome name
as `samples.tsv` spells it, and whose other columns (`furnishings`, `elevation`,
...) become attributes of that genome's row. The rows can then be colored,
sorted and filtered by them, beside the cluster tree. The table also narrows the
track to the genomes it lists, with a warning naming the ones it leaves out.

## Limits

- A view reads at most `fetchSizeLimit` bytes of uncompressed bitmap (20 MB by
  default), and asks you to zoom in past it. At 100 bp per entry that is 2 Gb of
  a 5-genome index, or 26 Mb of a 605-genome one.
- Containment counts exact k-mer matches, so it falls in repeats and in
  assemblies with residual errors, and it cannot see copy number: a bit says a
  genome has the k-mer, not how many times.

## Development

```sh
pnpm install
pnpm test        # adapters against test/data, a 5-genome bacterial index
pnpm start       # serves dist/ on :9000 for an esmUrl plugin entry
```

`test/data/oracle.json` comes from Panagram's own reader (`scripts/oracle.py`),
so the tests check this plugin against Panagram.
