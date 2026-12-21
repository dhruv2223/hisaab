// Must be the first import: env.js reads process.env when it is evaluated.
import 'dotenv/config';
import env from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import app from './app.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start() {
  try {
    const connection = await connectDB();
    console.log(`MongoDB connected: ${connection.host}`);
  } catch (err) {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    console.log(`Server listening on port ${env.PORT}`);
  });

  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down`);

    setTimeout(() => {
      console.error('Shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    try {
      await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      console.error('Error during shutdown:', err);
      process.exit(1);
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
