# The containment track's samplesTsvLocation table: one row per genome in the
# index, named as samples.tsv names it (Appa_hap1 is Appa_1).
#   traits.py genotypes.tsv
import sys

print("name\tdog\thaplotype\trspo2_3utr_insertion")
print("canFam4\tcanFam4 reference\t-\tno")
rows = [line.rstrip("\n").split("\t") for line in open(sys.argv[1])][1:]
for haplotype, insertion, *_ in rows:
    dog, hap = haplotype.split("_hap")
    print(f"{dog}_{hap}\t{dog}\t{hap}\t{insertion}")
