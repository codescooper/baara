import { resolve, join } from 'node:path';
import { LocalDatabase } from './sqlite.ts';
import { LocalBucket } from './storage.ts';

let database: LocalDatabase | undefined;
let bucket: LocalBucket | undefined;
const dataRoot = () => resolve(/* turbopackIgnore: true */ process.env.BAARA_DATA_DIR || './data');
export const env = {
  get DB() { return database ??= new LocalDatabase(join(dataRoot(), 'barafort.sqlite')); },
  get BUCKET() { return bucket ??= new LocalBucket(join(dataRoot(), 'objects')); },
};

