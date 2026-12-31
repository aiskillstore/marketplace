"""How assets/hubert-graph.txt was made. You do not need to run this.

The skill listens with Meta's hubert-large-ls960-ft (Apache-2.0). The weights are never repackaged: the skill downloads the
original pytorch_model.bin from Meta's own repository and checks its SHA-256. This script writes only the wiring, an ONNX
graph without weights whose tensors point at byte ranges inside that original file (a zip whose members are not compressed).

  python make-graph.py <pytorch_model.bin> <folder with config.json> <out.txt>
  needs: torch transformers onnx
"""
import base64, collections, gzip, io, pickle, struct, sys, textwrap, zipfile
import onnx, torch
from onnx import TensorProto
from transformers import HubertForCTC

weights, folder, out = sys.argv[1:4]
archive = zipfile.ZipFile(weights)
root = next(n for n in archive.namelist() if n.endswith("/data.pkl")).removesuffix("data.pkl")


def begin(name):
    info = archive.getinfo(name)
    assert info.compress_type == zipfile.ZIP_STORED, name
    with open(weights, "rb") as f:
        f.seek(info.header_offset + 26)
        a, b = struct.unpack("<HH", f.read(4))
    return info.header_offset + 30 + a + b


class Places(pickle.Unpickler):
    """Reads where every tensor lies instead of reading the tensors."""

    def find_class(self, module, name):
        if (module, name) == ("collections", "OrderedDict"):
            return collections.OrderedDict
        if name == "_rebuild_tensor_v2":
            return lambda storage, offset, shape, stride, *_: (storage, offset, list(shape), list(stride))
        return (module, name)

    def persistent_load(self, saved):
        assert saved[1] == ("torch", "FloatStorage"), saved
        return begin(f"{root}data/{saved[2]}")


header = Places(io.BytesIO(archive.read(f"{root}data.pkl"))).load()

# the real weights must be loaded: the exporter merges tensors that are equal, and fresh ones (all zeros, all ones) are
model = HubertForCTC.from_pretrained(folder, attn_implementation="eager", use_safetensors=False).eval()


class Letters(torch.nn.Module):
    def __init__(self, inner):
        super().__init__()
        self.inner = inner

    def forward(self, input_values):
        return self.inner(input_values).logits


torch.onnx.export(
    Letters(model), (torch.randn(1, 32000),), "graph.tmp.onnx", dynamo=False, opset_version=17, do_constant_folding=False,
    input_names=["input_values"], output_names=["logits"], dynamic_axes={"input_values": {1: "samples"}, "logits": {1: "frames"}},
)
graph = onnx.load("graph.tmp.onnx")
rename = {"parametrizations.weight.original0": "weight_g", "parametrizations.weight.original1": "weight_v"}
missing = []
for tensor in graph.graph.initializer:
    name = tensor.name.removeprefix("inner.")
    for new, old in rename.items():
        name = name.replace(new, old)
    if name not in header:
        missing.append(tensor.name)
        continue
    start, offset, shape, stride = header[name]
    flat = 1
    for size, step in zip(reversed(shape), reversed(stride)):
        assert size == 1 or step == flat, (name, shape, stride)
        flat *= size
    assert list(tensor.dims) == shape, (name, shape, list(tensor.dims))
    tensor.ClearField("raw_data")
    tensor.ClearField("float_data")
    tensor.data_location = TensorProto.EXTERNAL
    for key, value in {"location": "weights", "offset": start + offset * 4, "length": flat * 4}.items():
        pair = tensor.external_data.add()
        pair.key, pair.value = key, str(value)
print(len(graph.graph.initializer), "tensors point into", weights, "- kept inline:", missing)
assert not missing, "a tensor has no home in the weight file"
for node in graph.graph.node:
    node.doc_string = ""
text = base64.b64encode(gzip.compress(graph.SerializeToString(), 9, mtime=0)).decode()
with open(out, "w") as f:
    f.write("\n".join(textwrap.wrap(text, 160)) + "\n")
print("graph", graph.ByteSize(), "bytes, as text", len(text))
