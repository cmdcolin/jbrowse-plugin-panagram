# The demo's config: the hosted canFam4 assembly, gene search and RefSeq genes,
# with every relative uri made absolute, plus the Panagram tracks.
#   config.py canFam4.hub.json
import json
import sys

BASE = "https://jbrowse.org/ucsc/canFam4/"


def absolute(node):
    if isinstance(node, dict):
        return {
            k: BASE + v
            if k in ("uri", "chromSizes")
            and isinstance(v, str)
            and not v.startswith("http")
            else absolute(v)
            for k, v in node.items()
        }
    if isinstance(node, list):
        return [absolute(x) for x in node]
    return node


def panagram(track_id, name, adapter_type, step, track_type, extra=None):
    adapter = {"type": adapter_type, "uri": "dogs", "anchor": "canFam4", "step": step}
    adapter.update(extra or {})
    track = {
        "type": track_type,
        "trackId": track_id,
        "name": name,
        "assemblyNames": ["canFam4"],
        "adapter": adapter,
    }
    if track_type == "MultiQuantitativeTrack":
        track["displays"] = [
            {
                "type": "LinearWiggleDisplay",
                "displayId": f"{track_id}-heatmap",
                "mark": {"type": "rect"},
            }
        ]
    return track


hub = absolute(json.load(open(sys.argv[1])))
traits = {"samplesTsvLocation": {"uri": "dogs/traits.tsv", "locationType": "UriLocation"}}
config = {
    "plugins": [
        {"name": "Panagram", "esmLoc": {"uri": "plugin/dist/jbrowse-plugin-panagram.esm.js"}}
    ],
    "assemblies": hub["assemblies"],
    "aggregateTextSearchAdapters": hub.get("aggregateTextSearchAdapters", []),
    "tracks": [t for t in hub["tracks"] if t["trackId"] == "canFam4-ncbiRefSeq"]
    + [
        panagram("dog_containment", "Pan-k-mer containment (100 bp)",
                 "PanagramContainmentAdapter", 100, "MultiQuantitativeTrack", traits),
        panagram("dog_containment_1bp", "Pan-k-mer containment (per base)",
                 "PanagramContainmentAdapter", 1, "MultiQuantitativeTrack", traits),
        panagram("dog_multiplicity", "Pan-k-mer multiplicity",
                 "PanagramMultiplicityAdapter", 100, "QuantitativeTrack"),
    ],
}
print(json.dumps(config, indent=1))
