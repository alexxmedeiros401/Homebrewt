import { initLocalDb } from './lib/db.ts';
import { seedIfEmpty } from './lib/seed.ts';
import { createApp } from './app.ts';

async function main() {
  await initLocalDb();
  seedIfEmpty(false);

  const app = createApp();
  const PORT = Number(process.env.PORT || 3001);
  app.listen(PORT, () => {
    console.log(`🚀 Homebrewt.com server running on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
