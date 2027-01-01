import json
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
import torch.nn as nn
from torch.distributions import Categorical

from env import BridgeEnv

AI_DIR = Path(__file__).resolve().parent
MODELS_DIR = AI_DIR / "models"
HTML_PATH = AI_DIR / "dashboard.html"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

VALID_NAME_RE = re.compile(r"^[a-zA-Z0-9_\-]+$")


class DynamicPolicyNet(nn.Module):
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


def inspect_pt_shape(pt_path: Path) -> tuple[int, int, list[int]]:
    state = torch.load(pt_path, map_location="cpu", weights_only=True)
    weight_keys = sorted(
        [k for k in state.keys() if k.endswith(".weight")],
        key=lambda k: int(k.split(".")[1]),
    )
    obs_size = int(state[weight_keys[0]].shape[1])
    num_actions = int(state[weight_keys[-1]].shape[0])
    hidden = [int(state[wk].shape[0]) for wk in weight_keys[:-1]]
    return obs_size, num_actions, hidden


def load_model(name: str) -> DynamicPolicyNet | None:
    if name == "random":
        return None
    if not VALID_NAME_RE.match(name):
        raise ValueError("Invalid model name.")
    pt_path = (MODELS_DIR / f"{name}.pt").resolve()
    if pt_path.parent != MODELS_DIR.resolve() or not pt_path.exists():
        raise FileNotFoundError(f"Model '{name}' not found.")
    state = torch.load(pt_path, map_location="cpu", weights_only=True)
    return DynamicPolicyNet(state)


def list_models() -> list[dict]:
    models = []
    for pt_path in sorted(MODELS_DIR.glob("*.pt"), key=lambda p: p.stat().st_mtime, reverse=True):
        name = pt_path.stem
        meta_path = MODELS_DIR / f"{name}.json"
        meta: dict = {}
        if meta_path.exists():
            try:
                meta = json.loads(meta_path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                meta = {}

        if "obsSize" not in meta or "numActions" not in meta:
            obs_size, num_actions, hidden = inspect_pt_shape(pt_path)
            meta["obsSize"] = obs_size
            meta["numActions"] = num_actions
            meta["hiddenLayers"] = hidden

        models.append(
            {
                "name": name,
                "sizeKb": round(pt_path.stat().st_size / 1024, 1),
                "obsSize": meta.get("obsSize"),
                "numActions": meta.get("numActions"),
                "hiddenLayers": meta.get("hiddenLayers", []),
                "params": meta.get("params", {}),
                "notes": meta.get("notes", ""),
                "elo": round(float(meta.get("elo", 1200))),
                "history": meta.get("history", []),
                "createdAt": meta.get("createdAt"),
            }
        )
    return models


def save_model_meta(name: str, updates: dict) -> dict:
    meta_path = MODELS_DIR / f"{name}.json"
    meta: dict = {}
    if meta_path.exists():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta.update(updates)
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def choose_action(net: DynamicPolicyNet | None, obs: list[float], mask: list[bool], greedy: bool) -> int:
    if net is None:
        import random
        return random.choice([i for i, ok in enumerate(mask) if ok])
    with torch.no_grad():
        obs_t = torch.tensor(obs, dtype=torch.float32)
        mask_t = torch.tensor(mask, dtype=torch.bool)
        logits = net(obs_t).masked_fill(~mask_t, -1e9)
        if greedy:
            return int(torch.argmax(logits).item())
        return int(Categorical(logits=logits).sample().item())


class ArenaRunner:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.env = BridgeEnv()
        init = self.env.send({"cmd": "reset", "mode": "two_player", "keepLog": False})
        self.obs_size = len(init["obs"])
        self.num_actions = len(init["mask"])
        self.bot_towers: list[str] = init["botTowers"]

    def validate_model_shape(self, name: str) -> DynamicPolicyNet | None:
        net = load_model(name)
        if net is None:
            return None
        first_in = net.net[0].in_features
        last_out = net.net[-1].out_features
        if first_in != self.obs_size or last_out != self.num_actions:
            raise ValueError(
                f"Model '{name}' expects ({first_in} -> {last_out}), "
                f"but current engine uses ({self.obs_size} -> {self.num_actions})."
            )
        return net

    def run_matchup(self, p1_name: str, p2_name: str, games: int, greedy: bool, watch_one: bool) -> dict:
        with self.lock:
            p1_net = self.validate_model_shape(p1_name)
            p2_net = self.validate_model_shape(p2_name)

            p1_wins = 0
            p2_wins = 0
            draws = 0
            total_days = 0
            buys = {
                "p1": {t: 0 for t in self.bot_towers},
                "p2": {t: 0 for t in self.bot_towers},
            }
            watch_log: list[str] = []

            for g in range(games):
                keep_log = watch_one and g == 0
                res = self.env.send({"cmd": "reset", "mode": "two_player", "keepLog": keep_log})
                if keep_log:
                    watch_log.extend(res.get("events", []))
                    watch_log.append(f"[Start] P1: {res['board']['p1']}")
                    watch_log.append(f"[Start] P2: {res['board']['p2']}")

                last_day = res["day"]
                while not res["done"]:
                    active = res["activePlayer"]
                    net = p1_net if active == "p1" else p2_net
                    action = choose_action(net, res["obs"], res["mask"], greedy)
                    if action < len(self.bot_towers):
                        buys[active][self.bot_towers[action]] += 1

                    res = self.env.send({"cmd": "step", "action": action})
                    if keep_log:
                        watch_log.extend(res.get("events", []))
                        if res["day"] != last_day or res["done"]:
                            last_day = res["day"]
                            watch_log.append(f"[Day {last_day}] P1: {res['board']['p1']}")
                            watch_log.append(f"[Day {last_day}] P2: {res['board']['p2']}")

                winner = res.get("winner")
                total_days += int(res["day"])
                if winner == "p1":
                    p1_wins += 1
                elif winner == "p2":
                    p2_wins += 1
                else:
                    draws += 1

            def to_pct(counts: dict[str, int]) -> dict[str, float]:
                total = sum(counts.values()) or 1
                return {k: round(v / total * 100, 1) for k, v in counts.items() if v > 0}

            return {
                "p1": p1_name,
                "p2": p2_name,
                "games": games,
                "p1Wins": p1_wins,
                "p2Wins": p2_wins,
                "draws": draws,
                "avgDays": round(total_days / games, 1),
                "p1Buys": to_pct(buys["p1"]),
                "p2Buys": to_pct(buys["p2"]),
                "log": watch_log,
            }

    def run_tournament(self, games_per_pair: int = 20) -> dict:
        models = list_models()
        compatible = [
            m["name"]
            for m in models
            if m["obsSize"] == self.obs_size and m["numActions"] == self.num_actions
        ]
        if not compatible:
            raise ValueError("No compatible models found for current engine shape.")

        ratings: dict[str, float] = {"random": 1000.0}
        for name in compatible:
            ratings[name] = 1200.0

        entrants = ["random"] + compatible
        matrix: dict[str, dict[str, float]] = {a: {} for a in entrants}

        for i in range(len(entrants)):
            for j in range(i + 1, len(entrants)):
                a, b = entrants[i], entrants[j]
                res = self.run_matchup(a, b, games_per_pair, greedy=False, watch_one=False)
                score_a = (res["p1Wins"] + 0.5 * res["draws"]) / games_per_pair
                matrix[a][b] = round(score_a * 100, 1)
                matrix[b][a] = round((1 - score_a) * 100, 1)

                # Update Elo (anchor random at 1000)
                k = 32.0
                expected_a = 1.0 / (1.0 + 10.0 ** ((ratings[b] - ratings[a]) / 400.0))
                delta = k * (score_a - expected_a) * (games_per_pair / 10.0)
                if a != "random":
                    ratings[a] += delta
                if b != "random":
                    ratings[b] -= delta

        for name in compatible:
            save_model_meta(name, {"elo": round(ratings[name])})

        return {
            "ratings": {k: round(v) for k, v in sorted(ratings.items(), key=lambda x: x[1], reverse=True)},
            "matrix": matrix,
        }


ARENA = ArenaRunner()


class DashboardHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, data: dict) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        if self.path == "/":
            html = HTML_PATH.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return

        if self.path == "/api/models":
            self._send_json(
                200,
                {
                    "engine": {"obsSize": ARENA.obs_size, "numActions": ARENA.num_actions},
                    "models": list_models(),
                },
            )
            return

        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        try:
            body = self._read_json()

            if self.path == "/api/fight":
                p1 = str(body.get("p1", "random"))
                p2 = str(body.get("p2", "random"))
                games = max(1, min(10000, int(body.get("games", 30))))
                greedy = bool(body.get("greedy", False))
                watch_one = bool(body.get("watchOne", False))
                result = ARENA.run_matchup(p1, p2, games, greedy, watch_one)
                self._send_json(200, result)
                return

            if self.path == "/api/tournament":
                games = max(4, min(60, int(body.get("games", 20))))
                result = ARENA.run_tournament(games)
                self._send_json(200, result)
                return

            if self.path == "/api/models/update":
                name = str(body.get("name", ""))
                if not VALID_NAME_RE.match(name):
                    self._send_json(400, {"error": "Invalid model name."})
                    return
                new_name = str(body.get("newName", name)).strip()
                notes = str(body.get("notes", ""))
                if not VALID_NAME_RE.match(new_name):
                    self._send_json(400, {"error": "New name must be alphanumeric/underscore/dash."})
                    return

                old_pt = MODELS_DIR / f"{name}.pt"
                old_meta = MODELS_DIR / f"{name}.json"
                if not old_pt.exists():
                    self._send_json(404, {"error": "Model not found."})
                    return

                if new_name != name:
                    new_pt = MODELS_DIR / f"{new_name}.pt"
                    if new_pt.exists():
                        self._send_json(409, {"error": "Target name already exists."})
                        return
                    old_pt.rename(new_pt)
                    if old_meta.exists():
                        old_meta.rename(MODELS_DIR / f"{new_name}.json")
                    name = new_name

                save_model_meta(name, {"name": name, "notes": notes})
                self._send_json(200, {"ok": True})
                return

            if self.path == "/api/models/delete":
                name = str(body.get("name", ""))
                if not VALID_NAME_RE.match(name):
                    self._send_json(400, {"error": "Invalid model name."})
                    return
                pt_path = (MODELS_DIR / f"{name}.pt").resolve()
                meta_path = (MODELS_DIR / f"{name}.json").resolve()
                if pt_path.parent == MODELS_DIR.resolve() and pt_path.exists():
                    pt_path.unlink()
                if meta_path.parent == MODELS_DIR.resolve() and meta_path.exists():
                    meta_path.unlink()
                self._send_json(200, {"ok": True})
                return

            self._send_json(404, {"error": "Not found"})
        except Exception as err:
            self._send_json(400, {"error": str(err)})

    def log_message(self, format: str, *args) -> None:
        pass


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 8060), DashboardHandler)
    print("Bot Studio running at http://localhost:8060")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        ARENA.env.close()