# Writes test/data/oracle.json from Panagram's own reader, so the adapter tests
# compare against Panagram rather than against this plugin's arithmetic.
#
# Run in the index directory `panagram index` + snakemake built from the
# example_data.zip bacteria (http://data.schatz-lab.org/panagram/), anchored on
# ecoli_k12, with Panagram installed:
#   python oracle.py > oracle.json
import json

from panagram.index import Index

WIDTH = 800
LO, HI = 99_200, 110_400
GENOME, CHROM = "ecoli_k12", "NC_000913.3"

idx = Index(".")
frame = idx.query_bitmap(GENOME, CHROM, LO, HI, step=100)
bits = frame.values.astype(int)
per = WIDTH // 100
bins = []
for b in range(len(bits) // per):
    block = bits[b * per : (b + 1) * per]
    present = block[block[:, 0] == 1]
    bins.append(
        {
            "start": LO + b * WIDTH,
            "end": LO + (b + 1) * WIDTH,
            "anchorPositions": int(len(present)),
            "containment": present.mean(axis=0).round(6).tolist(),
            "multiplicity": round(float(present.sum(axis=1).mean()), 6),
        }
    )
print(json.dumps({"genomes": list(frame.columns), "binWidth": WIDTH, "bins": bins}))
