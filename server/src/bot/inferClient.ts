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
  const files = fs
    .readdirSync(modelsDir)
    .filter((f) => f.endsWith('.pt'))
    .map((f) => f.slice(0, -3))
    .sort();
  return ['random', ...files];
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