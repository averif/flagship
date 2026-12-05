import { FlagshipClient } from '../src/index.js';

const url = process.env.FLAGSHIP_URL ?? 'http://localhost:3000';
const flagKey = process.argv[2] ?? 'new-checkout';

const client = new FlagshipClient({
  url,
  sdkKey: process.env.FLAGSHIP_SDK_KEY,
  pollIntervalMs: 1000,
  onChange: (snapshot) => {
    console.log(`[sdk] new snapshot: version ${snapshot.version}, ${Object.keys(snapshot.flags).length} flag(s)`);
  },
  onError: (error) => {
    console.log(`[sdk] problem talking to the server: ${error instanceof Error ? error.message : String(error)}`);
  },
});

await client.start();

const user = { id: 'demo-user', attributes: { plan: 'pro' } };
const timer = setInterval(() => {
  console.log(`${flagKey} for ${user.id} ->`, client.get(flagKey, user, 'DEFAULT (flag not found)'));
}, 1000);

process.on('SIGINT', () => {
  clearInterval(timer);
  client.close();
  console.log('\nbye');
});
