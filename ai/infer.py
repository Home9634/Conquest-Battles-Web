import json
import sys
from pathlib import Path

import torch
import torch.nn as nn
from torch.distributions import Categorical


class LoadedNet(nn.Module):
    def __init__(self, state_dict: dict) -> None:
        super().__init__()
        weight_keys = sorted(
            [k for k in state_dict.keys() if k.endswith(".weight")],
            key=lambda k: int(k.split(".")[1]),
        )
        layers: list[nn.Module] = []
        for idx, wk in enumerate(weight_keys):
            out_f, in_f = state_dict[wk].shape
            layers.append(nn.Linear(in_f, out_f))
            if idx < len(weight_keys) - 1:
                layers.append(nn.ReLU())
        self.net = nn.Sequential(*layers)
        self.load_state_dict(state_dict)
        self.eval()

    def forward(self, obs: torch.Tensor) -> torch.Tensor:
        return self.net(obs)


def main() -> None:
    model_name = sys.argv[1]
    pt_path = Path(__file__).resolve().parent / "models" / f"{model_name}.pt"
    state = torch.load(pt_path, map_location="cpu", weights_only=True)
    net = LoadedNet(state)

    while True:
        line = sys.stdin.readline()
        if not line:
            break
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            obs_t = torch.tensor(req["obs"], dtype=torch.float32)
            mask_t = torch.tensor(req["mask"], dtype=torch.bool)
            greedy = bool(req.get("greedy", False))

            with torch.no_grad():
                logits = net(obs_t).masked_fill(~mask_t, -1e9)
                if greedy:
                    action = int(torch.argmax(logits).item())
                else:
                    action = int(Categorical(logits=logits).sample().item())

            sys.stdout.write(json.dumps({"action": action}) + "\n")
            sys.stdout.flush()
        except Exception as err:
            sys.stdout.write(json.dumps({"error": str(err)}) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()