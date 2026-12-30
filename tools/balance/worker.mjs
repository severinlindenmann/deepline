import { parentPort } from 'node:worker_threads';
import { runJob } from './play.mjs';
parentPort.on('message', (jobs) => parentPort.postMessage(jobs.map(runJob)));
