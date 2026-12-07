/// <reference lib="webworker" />
/** FR-34: combinations are generated off the main thread; the page cancels by terminating the worker. */

import { generate, type GenerateInput } from "../core/generate";
import { generateSmart } from "../core/smart";
import type { CriterionScore, Features, ScoreParts } from "../core/score";
export type PlanningMode = "arrange" | "smart";
export type WorkerInput = Omit<GenerateInput,"shouldCancel"> & {mode?: PlanningMode};

export interface WorkerResult {
  mode: PlanningMode;
  total: number;
  truncated: boolean;
  complete: boolean;
  nodes: number;
  ms: number;
  bestUnits: number;
  explanation: ReturnType<typeof generate>["explanation"];
  /** Group codes per result, best first, with the score and its parts. */
  results: { codes: string[]; units: number; score: number; parts: ScoreParts; criteria: CriterionScore[]; metrics: Features }[];
}

self.onmessage = (e: MessageEvent<WorkerInput>) => {
  const t0 = performance.now();
  const mode=e.data.mode ?? "arrange";
  const r = mode === "smart" ? generateSmart(e.data) : generate(e.data);
  const out: WorkerResult = {
    mode,
    total: r.total,
    truncated: r.truncated,
    complete: r.complete,
    nodes: r.nodes,
    bestUnits: r.bestUnits,
    ms: performance.now() - t0,
    explanation: r.explanation,
    results: r.results.map((x) => ({ codes: x.groups.map((g) => g.code), units: x.units, score: x.score, parts: x.parts, criteria:x.criteria,metrics:x.metrics })),
  };
  (self as unknown as Worker).postMessage(out);
};
