// Worker entry point (built to dist/worker.js, the manifest's background.main).
import { startWorker } from './host/sdkWorker';

startWorker();
