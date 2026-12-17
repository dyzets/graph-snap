import { expose } from "comlink";
import { runAlgorithm } from "./run-algorithm.ts";

const api = { run: runAlgorithm };
export type AlgorithmWorkerApi = typeof api;

expose(api);
