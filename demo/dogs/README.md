# RSPO2 in six dogs

A Panagram index of chromosome 13 from the six dogs assembled for the Panagram
paper (12 haplotypes, from http://data.schatz-lab.org/panagram/dogs/), anchored
on canFam4, shown over JBrowse's hosted canFam4 assembly and RefSeq genes.

```sh
demo/dogs/build.sh <work dir> <panagram venv>
```

It downloads the haplotypes (about 8 GB, MD5-checked), cuts out each one's
`chr13_RagTag` (RagTag scaffolded them on canFam4), builds the index at k = 31,
genotypes the RSPO2 3' UTR insertion, and writes `<work dir>/site`. Copy the
plugin's `dist/` to `site/plugin/dist`, serve `site`, and open `dogs.json`.

- `rspo2_3utr_insertion` is a genotype read from the assemblies, not the
  furnishings phenotype. Each haplotype's RSPO2 window is aligned to canFam4,
  and a carrier's alignment breaks at chr13:8,823,200, where it has 166 bp in
  place of canFam4's 25. That is inside the 3' UTR and near the size of the 167
  bp furnishings insertion (Cadieu et al. 2009); the net gain read from block
  edges, 141 bp, is not an exact size, and no sequence comparison with the
  published allele has been made. Appa and Zeke carry it on both haplotypes. No
  other haplotype does.
- The per-base containment track shows the same thing without an alignment: the
  four carrier haplotypes lack the anchor's k-mers over
  chr13:8,823,171–8,823,227, the 25 replaced bases plus k − 1 positions of
  k-mers spanning the junction.
- Only chromosome 13 is indexed, so a k-mer a dog carries on another chromosome
  counts as absent here.

## Hosted

https://jbrowse.org/code/jb2/v5.0.0-beta.21/#config=https%3A%2F%2Fjbrowse.org%2Fdemos%2Fpanagram_rspo2%2Fconfig.json

The hosted config is jbrowse-components' `demos/panagram_rspo2/config.json`,
deployed with its `scripts/deploy-demo.sh`. It is `config.py`'s output with
`DATA_URL=https://jbrowse.org/demos/panagram_rspo2/data` and the plugin pinned
to a `pnpm betabuild` hash, plus a default session and each containment
display's `rows` (the order and tree of a cluster run, colored by genotype). The
data under `demos/panagram_rspo2/data` is `site/dogs` with `samples.tsv` cut to
its `name`, `id` and `anchor` columns.
