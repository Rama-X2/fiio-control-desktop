import { parentPort, workerData } from 'node:worker_threads';
import { equalize, fitCurve } from '../domain/optimizer';
try { const result = workerData.mode === 'graphic' ? fitCurve(workerData.curve, workerData.options) : equalize(workerData.measurement, workerData.target, workerData.options, workerData.tuning); parentPort?.postMessage({ ok: true, result }); } catch (error) { parentPort?.postMessage({ ok: false, error: error instanceof Error ? error.message : 'fit-failed' }); }
