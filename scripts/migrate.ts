import {openMigratedDb} from '../app/db/migrate.ts';
import {backUpBeforeMigration} from '../app/lib/backup.ts';
import {backupDir, dbFile} from '../app/lib/paths.ts';

const saved = backUpBeforeMigration(dbFile, backupDir);
if (saved) console.log(`Đã sao lưu database trước khi đổi: ${saved}`);
openMigratedDb(dbFile).$client.close();
console.log(`Database đã đúng phiên bản: ${dbFile}`);
