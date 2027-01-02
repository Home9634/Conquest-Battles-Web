import json
import sys
from pathlib import Path

import torch

MODELS_DIR = Path(__file__).resolve().parent / "models"


def round_nested(obj, decimals: int = 6):
    if isinstance(obj, list):
        return [round_nested(x, decimals) for x in obj]
    return round(float(obj), decimals)


def export_model(name: str) -> None:
    pt_path = MODELS_DIR / f"{name}.pt"
    if not pt_path.exists():
        raise FileNotFoundError(f"Not found: {pt_path}")

    state = torch.load(pt_path, map_location="cpu", weights_only=True)
    weight_keys = sorted(
        [k for k in state.keys() if k.endswith(".weight")],
        key=lambda k: int(k.split(".")[1]),
    )

    layers = []
    for wk in weight_keys:
        idx = wk.split(".")[1]
        bk = f"net.{idx}.bias"
        layers.append({
            "weight": round_nested(state[wk].tolist()),
            "bias": round_nested(state[bk].tolist()),
        })

    out_path = MODELS_DIR / f"{name}.weights.json"
    out_path.write_text(json.dumps({"layers": layers}), encoding="utf-8")
    size_kb = out_path.stat().st_size / 1024
    print(f"Exported {name}.pt -> {out_path.name} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    targets = sys.argv[1:] or [p.stem for p in sorted(MODELS_DIR.glob("*.pt"))]
    for name in targets:
        export_model(name)