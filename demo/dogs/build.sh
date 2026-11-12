#!/usr/bin/env bash
# The RSPO2 dog demo: a Panagram index of chromosome 13 from the six dogs
# assembled for the Panagram paper (12 haplotypes), anchored on canFam4, plus
# each haplotype's RSPO2 3' UTR insertion genotype and a JBrowse config over
# the hosted canFam4 assembly.
#
#   demo/dogs/build.sh <work dir> <panagram venv>
#
# Needs curl, python3, samtools, minimap2 and Panagram (with its KMC binding
# built for the venv's Python). Writes <work dir>/site: serve that directory
# with the plugin's dist/ copied to site/plugin/dist and open dogs.json.
set -euo pipefail
WORK=$(realpath "$1")
VENV=$(realpath "$2")
HERE=$(dirname "$(realpath "$0")")
mkdir -p "$WORK"/chr13 "$WORK"/rspo2
cd "$WORK"

curl -sSf -m 60 http://data.schatz-lab.org/panagram/dogs/ -o dogs.html
python3 -c '
import json, re
rows = json.loads(re.search(r"(\[\s*\{\s*\"name\".*?\}\s*\])", open("dogs.html").read(), re.S).group(1))
for r in rows: print(r["fileName"], r["md5"], r["url"], sep="\t")
' > urls.tsv
while IFS=$'\t' read -r file md5 url; do
  [ -f "$file" ] && [ "$(md5sum "$file" | cut -d' ' -f1)" = "$md5" ] ||
    curl -sSL --retry 5 -o "$file" "$url"
  [ "$(md5sum "$file" | cut -d' ' -f1)" = "$md5" ] || { echo "MD5 mismatch: $file"; exit 1; }
done < urls.tsv

command -v twoBitToFa >/dev/null || {
  curl -sSfL -o twoBitToFa https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/twoBitToFa
  chmod +x twoBitToFa
  PATH=$WORK:$PATH
}
[ -s chr13/canFam4.fa ] ||
  twoBitToFa -seq=chr13 https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.2bit chr13/canFam4.fa

# RagTag scaffolded these haplotypes on canFam4, so chr13_RagTag is chr13
for file in *_hap?_ragtag.fasta.gz; do
  out=chr13/$(basename "$file" _ragtag.fasta.gz).fa
  [ -s "$out" ] || zcat "$file" |
    awk '/^>/{keep=($1==">chr13_RagTag"); if(keep) print ">chr13"; next} keep' > "$out"
done

rm -rf idx && mkdir idx
{
  printf 'name\tfasta\tgff\n'
  printf 'canFam4\t%s\t\n' "$WORK/chr13/canFam4.fa"
  for fa in "$WORK"/chr13/*_hap?.fa; do
    name=$(basename "$fa" .fa)
    printf '%s\t%s\t\n' "${name/_hap/_}" "$fa"
  done
} > idx/samples.tsv
(
  cd idx
  # shellcheck disable=SC1091
  . "$VENV/bin/activate"
  panagram index samples.tsv -k 31 --prepare --anchor_genomes canFam4
  snakemake --cores 16 all > snake.log 2>&1
)

# An insertion in RSPO2's 3' UTR, where the furnishings allele lies (Cadieu et al. 2009):
# minimap2 splits each carrier's alignment around it, so it is called from the
# gap between consecutive alignment blocks, not from a cs insertion
cd rspo2
samtools faidx ../chr13/canFam4.fa chr13:8780000-9010000 > ref.fa
for fa in ../chr13/*_hap?.fa; do
  name=$(basename "$fa" .fa)
  samtools faidx "$fa"
  read -r start end < <(minimap2 -x asm5 -t 4 "$fa" ref.fa 2>/dev/null |
    sort -k10,10nr | head -1 | cut -f8,9)
  samtools faidx "$fa" "chr13:$((start + 1))-$end" > "$name.fa"
  minimap2 -cx asm5 -t 4 ref.fa "$name.fa" 2>/dev/null > "$name.paf"
done
python3 "$HERE/genotype.py" 8779999 8823007 8824733 *_hap?.paf > ../genotypes.tsv
cd ..
cat genotypes.tsv

mkdir -p site/dogs/anchor
rm -rf site/dogs/anchor/canFam4
cp -r idx/anchor/canFam4 site/dogs/anchor/
cp idx/samples.tsv site/dogs/
python3 "$HERE/traits.py" genotypes.tsv > site/dogs/traits.tsv
curl -sSf -m 60 https://jbrowse.org/ucsc/canFam4/config.json -o canFam4.hub.json
python3 "$HERE/config.py" canFam4.hub.json "${DATA_URL:-dogs}" "${PLUGIN_URL:-plugin/dist/jbrowse-plugin-panagram.esm.js}" > site/dogs.json
echo "built $WORK/site"
