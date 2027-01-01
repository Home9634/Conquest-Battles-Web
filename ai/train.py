import argparse
import copy
import json
import random
import time
from datetime import datetime, timezone
from pathlib import Path

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.distributions import Categorical

from env import BridgeEnv, PolicyNet, compute_returns, evaluate, pick_action


class ValueNet(nn.Module):
    """Critic coach (only used when --algo actor_critic)."""

    def __init__(self, obs_size: int) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(obs_size, 256),
            nn.ReLU(),
            nn.Linear(256, 128),
            nn.ReLU(),
            nn.Linear(128, 1),
        )

    def forward(self, obs: torch.Tensor) -> torch.Tensor:
        return self.net(obs).squeeze(-1)


def play_batch(
    env: BridgeEnv,
    actor: PolicyNet,
    opponent_pool: list[nn.Module],
    games: int,
    gamma: float,
    num_towers: int,
):
    """Shared rollout: plays `games` self-play matches and returns batched training data."""
    batch_obs: list[list[float]] = []
    batch_masks: list[list[bool]] = []
    batch_actions: list[int] = []
    batch_returns: list[float] = []
    buy_counts = [0] * num_towers

    for _ in range(games):
        res = env.reset_two_player(keep_log=False)

        roll = random.random()
        if roll < 0.25 or not opponent_pool:
            p2_mode = "random" if roll < 0.35 else "mirror"
        elif roll < 0.70:
            p2_mode = "mirror"
        else:
            p2_mode = "snapshot"

        p2_snap = random.choice(opponent_pool) if p2_mode == "snapshot" else None

        traj = {
            "p1": {"obs": [], "masks": [], "actions": [], "rewards": [], "last_hp": None},
            "p2": {"obs": [], "masks": [], "actions": [], "rewards": [], "last_hp": None},
        }

        while not res["done"]:
            active = res["activePlayer"]
            other = "p2" if active == "p1" else "p1"
            hp = res["hp"]

            if traj[active]["last_hp"] is not None:
                prev = traj[active]["last_hp"]
                traj[active]["rewards"].append(
                    (prev[other] - hp[other] - (prev[active] - hp[active])) * 0.0003
                )

            if active == "p1" or p2_mode == "mirror":
                action = pick_action(actor, res["obs"], res["mask"])
                traj[active]["obs"].append(res["obs"])
                traj[active]["masks"].append(res["mask"])
                traj[active]["actions"].append(action)
                traj[active]["last_hp"] = dict(hp)
                if action < num_towers:
                    buy_counts[action] += 1
            elif p2_mode == "snapshot":
                action = pick_action(p2_snap, res["obs"], res["mask"])
            else:
                action = pick_action(None, res["obs"], res["mask"])

            res = env.step(action)

        final_hp = res["hp"]
        winner = res.get("winner")
        for pid in ("p1", "p2"):
            if not traj[pid]["actions"]:
                continue
            other = "p2" if pid == "p1" else "p1"
            prev = traj[pid]["last_hp"]
            r = (prev[other] - final_hp[other] - (prev[pid] - final_hp[pid])) * 0.0003
            if winner == pid:
                r += 1.0
            elif winner == other:
                r -= 1.0
            traj[pid]["rewards"].append(r)

            batch_obs.extend(traj[pid]["obs"])
            batch_masks.extend(traj[pid]["masks"])
            batch_actions.extend(traj[pid]["actions"])
            batch_returns.extend(compute_returns(traj[pid]["rewards"], gamma=gamma))

    return batch_obs, batch_masks, batch_actions, batch_returns, buy_counts


def main() -> None:
    parser = argparse.ArgumentParser(description="Central Conquest Battles RL Trainer")
    parser.add_argument("--algo", choices=["reinforce", "actor_critic"], default="actor_critic")
    parser.add_argument("--name", default=f"bot_{datetime.now().strftime('%Y%m%d_%H%M')}")
    parser.add_argument("--batches", type=int, default=400)
    parser.add_argument("--games-per-batch", type=int, default=24)
    parser.add_argument("--lr", type=float, default=5e-4)
    parser.add_argument("--gamma", type=float, default=0.99)
    parser.add_argument("--entropy", type=float, default=0.015)
    parser.add_argument("--notes", default="")
    args = parser.parse_args()

    models_dir = Path(__file__).resolve().parent / "models"
    models_dir.mkdir(parents=True, exist_ok=True)
    save_path = models_dir / f"{args.name}.pt"
    meta_path = models_dir / f"{args.name}.json"

    env = BridgeEnv()
    init_res = env.reset_two_player(keep_log=False)
    obs_size = len(init_res["obs"])
    num_actions = len(init_res["mask"])
    bot_towers: list[str] = init_res["botTowers"]

    actor = PolicyNet(obs_size, num_actions)
    actor_opt = torch.optim.Adam(actor.parameters(), lr=args.lr)

    critic = ValueNet(obs_size) if args.algo == "actor_critic" else None
    critic_opt = torch.optim.Adam(critic.parameters(), lr=args.lr) if critic else None

    opponent_pool: list[nn.Module] = []
    v1_snapshot: nn.Module | None = None
    history: list[dict] = []

    try:
        for batch in range(1, args.batches + 1):
            t0 = time.time()
            batch_obs, batch_masks, batch_actions, batch_returns, buy_counts = play_batch(
                env, actor, opponent_pool, args.games_per_batch, args.gamma, len(bot_towers)
            )

            obs_t = torch.tensor(batch_obs, dtype=torch.float32)
            mask_t = torch.tensor(batch_masks, dtype=torch.bool)
            actions_t = torch.tensor(batch_actions, dtype=torch.long)
            returns_t = torch.tensor(batch_returns, dtype=torch.float32)

            # --- THE ONLY PART THAT DIFFERS BY ALGORITHM ---
            if critic and critic_opt:
                predicted = critic(obs_t)
                critic_loss = F.mse_loss(predicted, returns_t)
                critic_opt.zero_grad()
                critic_loss.backward()
                critic_opt.step()
                advantages = returns_t - predicted.detach()
            else:
                advantages = returns_t

            advantages = (advantages - advantages.mean()) / (advantages.std() + 1e-8)

            logits = actor(obs_t).masked_fill(~mask_t, -1e9)
            dist = Categorical(logits=logits)
            actor_loss = -(dist.log_prob(actions_t) * advantages).mean() - args.entropy * dist.entropy().mean()

            actor_opt.zero_grad()
            actor_loss.backward()
            actor_opt.step()
            # ------------------------------------------------

            print(f"  batch {batch:3d} | steps: {len(batch_actions):5d} | {time.time() - t0:.2f}s", flush=True)

            if batch % 25 == 0:
                snap = copy.deepcopy(actor)
                snap.eval()
                if v1_snapshot is None:
                    v1_snapshot = snap
                opponent_pool.append(snap)
                if len(opponent_pool) > 6:
                    opponent_pool.pop(0)

            if batch % 20 == 0:
                vs_rand, avg_days = evaluate(env, actor, None, games=40)
                vs_v1 = evaluate(env, actor, v1_snapshot, games=40)[0] if v1_snapshot else None

                total_buys = sum(buy_counts) or 1
                buys_pct = {
                    bot_towers[i]: round(buy_counts[i] / total_buys * 100, 1)
                    for i in range(len(bot_towers))
                    if buy_counts[i] > 0
                }
                top = sorted(buys_pct.items(), key=lambda x: x[1], reverse=True)[:5]
                buy_str = " ".join(f"{n}:{p:.0f}%" for n, p in top if p >= 1)
                v1_str = f" | vs v1: {vs_v1:5.1f}%" if vs_v1 is not None else ""

                print(f"Batch {batch:3d}/{args.batches} | vs Random: {vs_rand:5.1f}%{v1_str} | Days: {avg_days:4.1f} | Buys: [{buy_str}]")

                history.append({
                    "batch": batch,
                    "vsRandom": round(vs_rand, 1),
                    "vsV1": round(vs_v1, 1) if vs_v1 is not None else None,
                    "avgDays": round(avg_days, 1),
                    "buys": buys_pct,
                })
                torch.save(actor.state_dict(), save_path)
                meta_path.write_text(
                    json.dumps(
                        {
                            "name": args.name,
                            "createdAt": datetime.now(timezone.utc).isoformat(),
                            "obsSize": obs_size,
                            "numActions": num_actions,
                            "hiddenLayers": [256, 128],
                            "params": {
                                "algo": args.algo,
                                "batches": batch,
                                "gamesPerBatch": args.games_per_batch,
                                "lr": args.lr,
                                "gamma": args.gamma,
                                "entropy": args.entropy,
                            },
                            "notes": args.notes,
                            "elo": 1200,
                            "history": history,
                        },
                        indent=2,
                    ),
                    encoding="utf-8",
                )
    finally:
        env.close()


if __name__ == "__main__":
    main()