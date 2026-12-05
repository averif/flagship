# Flagship Node SDK

The SDK reads flag snapshots from the Flagship API and evaluates them locally. It listens for live version updates, keeps polling as a fallback and retains the last valid snapshot during outages.

```typescript
import { FlagshipClient } from '@flagship/sdk-node';

const client = new FlagshipClient({
  url: 'http://localhost:3000',
  sdkKey: process.env.FLAGSHIP_SDK_KEY,
});
await client.start();

const enabled = client.isOn('new-checkout', { id: 'user-42' });
client.close();
```

Keep the client running for your application's lifetime. Call `close()` during shutdown. Set `liveUpdates: false` to use polling alone.

See the [root README](../README.md) to run the API and SDK demo together. The SDK is currently configured for workspace use.
