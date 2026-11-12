# Calls an insertion of 100+ bp at a break between consecutive primary
# alignment blocks inside a reference window, per haplotype.
#   genotype.py <window offset> <start> <end> <haplotype>.paf...
# The PAFs align each haplotype's stretch (query) to the reference window
# (target), whose coordinates start at <window offset> + 1.
import sys

offset, start, end = map(int, sys.argv[1:4])
print("haplotype\tinsertion\tref_start\tref_end\tquery_bp\tref_bp")
for paf in sys.argv[4:]:
    name = paf.removesuffix(".paf")
    blocks = sorted(
        (int(f[7]), int(f[8]), int(f[2]), int(f[3]))
        for f in (line.rstrip("\n").split("\t") for line in open(paf))
        if "tp:A:P" in f[12:]
    )
    calls = [
        (offset + te1, offset + ts2, qs2 - qe1, ts2 - te1)
        for (_, te1, _, qe1), (ts2, _, qs2, _) in zip(blocks, blocks[1:])
        if start <= offset + te1 <= end and (qs2 - qe1) - (ts2 - te1) >= 100
    ]
    for call in calls or [(".", ".", ".", ".")]:
        print(name, "yes" if calls else "no", *call, sep="\t")
