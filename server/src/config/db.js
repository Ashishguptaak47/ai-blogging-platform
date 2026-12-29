import mongoose from 'mongoose';
import env from './env.js';

export async function connectDB(uri = env.MONGODB_URI) {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => console.log('MongoDB connected'));
  mongoose.connection.on('error', (err) => console.error('MongoDB error:', err.message));
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));

  await mongoose.connect(uri, {
    maxPoolSize: 10, // connection pool shared by all requests
    serverSelectionTimeoutMS: 10_000,
  });

  // Build indexes defined in the schemas (text index, unique slug/email).
  // In large production systems you would build indexes via migrations instead.
  if (!env.isProd) await mongoose.connection.syncIndexes();
}

export async function disconnectDB() {
  await mongoose.connection.close();
}
