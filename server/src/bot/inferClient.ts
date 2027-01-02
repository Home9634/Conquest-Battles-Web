import { ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const AI_DIR = path.resolve(import.meta.dirname, '..', '..', '..', 'ai');

function getPythonCommand(): string {
  const winVenv = path.join(AI_DIR, '.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winVenv)) return winVenv;
  const unixVenv = path.join(AI_DIR, '.venv', 'bin', 'python');
  if (fs.existsSync(unixVenv)) return unixVenv;
  return 'python';
}

export function listAvailableBotModels(): string[] {
  const modelsDir = path.join(AI_DIR, 'models');
  if (!fs.existsSync(modelsDir)) return ['random'];
  const names = new Set<string>();
  for (const f of fs.readdirSync(modelsDir)) {
    if (f.endsWith('.weights.json')) names.add(f.slice(0, -'.weights.json'.length));
    else if (f.endsWith('.pt')) names.add(f.slice(0, -'.pt'.length));
  }
  return ['random', ...Array.from(names).sort()];
}

interface DenseLayer {
  weight: number[][];
  bias: number[];
}

interface ExportedWeights {
  layers: DenseLayer[];
}

const jsonModels = new Map<string, ExportedWeights>();

function runJsonInference(
  model: ExportedWeights,
  obs: number[],
  mask: boolean[],
  greedy: boolean
): number {
  const expectedIn = model.layers[0]?.weight[0]?.length;
  const expectedOut = model.layers[model.layers.length - 1]?.weight.length;
  if (obs.length !== expectedIn || mask.length !== expectedOut) {
    throw new Error(
      `Model shape mismatch: expected (${expectedIn} -> ${expectedOut}), got (${obs.length} -> ${mask.length}).`
    );
  }

  let x = obs;
  for (let l = 0; l < model.layers.length; l++) {
    const { weight, bias } = model.layers[l];
    const isLast = l === model.layers.length - 1;
    const out = new Array<number>(weight.length);

    for (let i = 0; i < weight.length; i++) {
      const row = weight[i];
      let sum = bias[i];
      for (let j = 0; j < row.length; j++) {
        sum += row[j] * x[j];
      }
      out[i] = isLast ? sum : sum > 0 ? sum : 0; // ReLU on hidden layers
    }
    x = out;
  }

  if (greedy) {
    let bestIdx = -1;
    let bestVal = -Infinity;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] && x[i] > bestVal) {
        bestVal = x[i];
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  let maxLogit = -Infinity;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] && x[i] > maxLogit) maxLogit = x[i];
  }

  const probs = new Array<number>(mask.length).fill(0);
  let sumExp = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const e = Math.exp(x[i] - maxLogit);
    probs[i] = e;
    sumExp += e;
  }

  let r = Math.random() * sumExp;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    r -= probs[i];
    if (r <= 0) return i;
  }
  return mask.findIndex(Boolean);
}

class PythonInferWorker {
  private proc: ChildProcessWithoutNullStreams;
  private queue: Array<{ resolve: (line: string) => void; reject: (err: Error) => void }> = [];
  private chain: Promise<void> = Promise.resolve();
  private dead = false;

  constructor(private readonly modelName: string) {
    this.proc = spawn(getPythonCommand(), ['-u', path.join(AI_DIR, 'infer.py'), modelName], {
      cwd: AI_DIR,
    });

    const rl = readline.createInterface({ input: this.proc.stdout });
    rl.on('line', (line) => {
      const next = this.queue.shift();
      if (next) next.resolve(line);
    });

    this.proc.stderr.on('data', (chunk) => {
      console.error(`[infer:${modelName}]`, String(chunk).trim());
    });

    const failAll = (err: Error) => {
      this.dead = true;
      workers.delete(this.modelName);
      while (this.queue.length > 0) {
        this.queue.shift()?.reject(err);
      }
    };

    this.proc.on('error', (err) => failAll(err));
    this.proc.on('exit', (code) => failAll(new Error(`infer.py exited with code ${code}`)));
  }

  predict(obs: number[], mask: boolean[], greedy: boolean): Promise<number> {
    const run = async () => {
      if (this.dead) throw new Error(`Worker for '${this.modelName}' is closed.`);
      const line = await new Promise<string>((resolve, reject) => {
        this.queue.push({ resolve, reject });
        this.proc.stdin.write(JSON.stringify({ obs, mask, greedy }) + '\n');
      });
      const parsed = JSON.parse(line);
      if (parsed.error) throw new Error(parsed.error);
      return parsed.action as number;
    };

    const next = this.chain.then(run, run);
    this.chain = next.then(() => undefined, () => undefined);
    return next;
  }
}

const workers = new Map<string, PythonInferWorker>();

export async function chooseBotAction(
  modelName: string,
  obs: number[],
  mask: boolean[],
  greedy = false
): Promise<number> {
  const weightsPath = path.join(AI_DIR, 'models', `${modelName}.weights.json`);
  if (fs.existsSync(weightsPath)) {
    let model = jsonModels.get(modelName);
    if (!model) {
      model = JSON.parse(fs.readFileSync(weightsPath, 'utf-8')) as ExportedWeights;
      jsonModels.set(modelName, model);
    }
    return runJsonInference(model, obs, mask, greedy);
  }
  
  if (modelName === 'random') {
    const legal = mask.map((ok, i) => (ok ? i : -1)).filter((i) => i !== -1);
    return legal[Math.floor(Math.random() * legal.length)];
  }

  let worker = workers.get(modelName);
  if (!worker) {
    worker = new PythonInferWorker(modelName);
    workers.set(modelName, worker);
  }
  return worker.predict(obs, mask, greedy);
}