import json
import random
import subprocess
from pathlib import Path

import torch
import torch.nn as nn
from torch.distributions import Categorical


class BridgeEnv:
    """Talks to our TypeScript game engine over stdin/stdout JSON lines."""

    def __init__(self) -> None:
        server_dir = Path(__file__).resolve().parent.parent / "server"
        self.proc = subprocess.Popen(
            ["node", "dist/bot/bridge.js"],
            cwd=str(server_dir),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            bufsize=1,
        )

    def send(self, payload: dict) -> dict:
        assert self.proc.stdin is not None and self.proc.stdout is not None
        self.proc.stdin.write(json.dumps(payload) + "\n")
        self.proc.stdin.flush()

        line = self.proc.stdout.readline()
        if not line:
            raise RuntimeError("Node bridge closed unexpectedly.")
        data = json.loads(line)
        if "error" in data:
            raise RuntimeError(f"Bridge error: {data['error']}")
        return data

    def reset_two_player(self, keep_log: bool = False) -> dict:
        return self.send({"cmd": "reset", "mode": "two_player", "keepLog": keep_log})

    def step(self, action: int) -> dict:
        return self.send({"cmd": "step", "action": action})

    def close(self) -> None:
        if self.proc.stdin:
            self.proc.stdin.close()
        self.proc.wait()


class PolicyNet(nn.Module):
    def __init__(self, obs_size: int, num_actions: int) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(obs_size, 256),
            nn.ReLU(),
            nn.Linear(256, 128),
            nn.ReLU(),
            nn.Linear(128, num_actions),
        )

    def forward(self, obs: torch.Tensor) -> torch.Tensor:
        return self.net(obs)


def pick_action(net: nn.Module | None, obs: list[float], mask: list[bool], greedy: bool = False) -> int:
    if net is None:
        legal = [i for i, ok in enumerate(mask) if ok]
        return random.choice(legal)

    with torch.no_grad():
        obs_t = torch.tensor(obs, dtype=torch.float32)
        mask_t = torch.tensor(mask, dtype=torch.bool)
        logits = net(obs_t).masked_fill(~mask_t, -1e9)
        if greedy:
            return int(torch.argmax(logits).item())
        return int(Categorical(logits=logits).sample().item())


def compute_returns(rewards: list[float], gamma: float = 0.99) -> list[float]:
    returns = []
    running = 0.0
    for r in reversed(rewards):
        running = r + gamma * running
        returns.append(running)
    returns.reverse()
    return returns


def evaluate(env: BridgeEnv, p1_net: nn.Module, p2_net: nn.Module | None, games: int = 40) -> tuple[float, float]:
    p1_net.eval()
    wins = 0
    total_days = 0
    for _ in range(games):
        res = env.reset_two_player(keep_log=False)
        while not res["done"]:
            opp = p1_net if res["activePlayer"] == "p1" else p2_net
            action = pick_action(opp, res["obs"], res["mask"], greedy=True)
            res = env.step(action)
        if res.get("winner") == "p1":
            wins += 1
        total_days += int(res["day"])
    p1_net.train()
    return (wins / games) * 100, total_days / games