import { initLocalDb } from './lib/db.ts';
import { seedIfEmpty } from './lib/seed.ts';

async function main() {
  await initLocalDb();
  seedIfEmpty(true);
  console.log('✅ Homebrewt.com database reset and re-seeded successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
