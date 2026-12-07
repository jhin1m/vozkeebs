import {openMigratedDb} from '../app/db/migrate.ts';
import {dbFile} from '../app/lib/paths.ts';

openMigratedDb(dbFile).$client.close();
console.log(`Database đã đúng phiên bản: ${dbFile}`);
