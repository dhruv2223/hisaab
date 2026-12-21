import mongoose from 'mongoose';
import env from './env.js';

export async function connectDB() {
  await mongoose.connect(env.MONGODB_URI);
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
