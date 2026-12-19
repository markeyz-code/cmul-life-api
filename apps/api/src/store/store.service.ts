import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { MongoClient, Db, Collection } from 'mongodb';
import { config } from '../config';
import type { CollectionName } from './records';

type Stored = { id: string; [key: string]: unknown };

/**
 * Small repository abstraction over two interchangeable stores:
 * - JSON file store for zero-install development / single-node demos.
 * - MongoDB for deployments that need horizontal scale.
 * Documents use a string `id`; Mongo's `_id` is mapped transparently.
 */
@Injectable()
export class StoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StoreService.name);
  private memory = new Map<string, Map<string, Stored>>();
  private mongoClient: MongoClient | null = null;
  private mongoDb: Db | null = null;
  private filePath = '';
  private writeChain: Promise<void> = Promise.resolve();

  get driver(): 'mongo' | 'json' {
    return this.mongoDb ? 'mongo' : 'json';
  }

  async onModuleInit(): Promise<void> {
    if (config.mongoUri) {
      try {
        this.mongoClient = new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
        await this.mongoClient.connect();
        this.mongoDb = this.mongoClient.db(config.mongoDb);
        await this.ensureIndexes(this.mongoDb);
        this.logger.log(`Connected to MongoDB database "${config.mongoDb}"`);
        return;
      } catch (error) {
        this.logger.error(`MongoDB unavailable; falling back to JSON store: ${(error as Error).message}`);
      }
    }
    this.filePath = path.join(config.dataDir, 'cmul-life.json');
    fs.mkdirSync(config.dataDir, { recursive: true });
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Record<string, Stored[]>;
        for (const [collection, docs] of Object.entries(raw)) {
          this.memory.set(collection, new Map(docs.map((doc) => [doc.id, doc])));
        }
        this.logger.log(`Loaded JSON store (${this.filePath})`);
      } catch (error) {
        this.logger.error(`Could not parse JSON store; starting fresh: ${(error as Error).message}`);
      }
    }
    this.memory.set('meta', this.memory.get('meta') ?? new Map());
  }

  private async ensureIndexes(db: Db): Promise<void> {
    await Promise.all([
      db.collection('users').createIndex({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } }),
      db.collection('users').createIndex({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } }),
      db.collection('sessions').createIndex({ jti: 1 }, { unique: true }),
      db.collection('sessions').createIndex({ userId: 1 }),
      db.collection('profiles').createIndex({ userId: 1 }, { unique: true }),
      db.collection('profiles').createIndex({ weeklyXp: -1 }),
      db.collection('profiles').createIndex({ xp: -1 }),
      db.collection('quiz').createIndex({ courseCode: 1, difficulty: 1 }),
      db.collection('journey_runs').createIndex({ userId: 1, startedAt: -1 }),
      db.collection('quiz_attempts').createIndex({ userId: 1, startedAt: -1 }),
      db.collection('analytics').createIndex({ createdAt: -1 }),
      db.collection('analytics').createIndex({ event: 1, createdAt: -1 }),
      db.collection('chat_messages').createIndex({ createdAt: -1 }),
      db.collection('survey_responses').createIndex({ createdAt: -1 }),
      db.collection('survey_responses').createIndex({ audience: 1, createdAt: -1 }),
    ]);
  }

  async onModuleDestroy(): Promise<void> {
    await this.flush();
    await this.mongoClient?.close();
  }

  private collection(name: CollectionName): Collection<Stored> {
    if (!this.mongoDb) throw new Error('MongoDB is not connected');
    return this.mongoDb.collection<Stored>(name);
  }

  private jsonCollection(name: string): Map<string, Stored> {
    if (!this.memory.has(name)) this.memory.set(name, new Map());
    return this.memory.get(name)!;
  }

  async list<T = any>(collection: CollectionName, where: Partial<NoInfer<T>> = {}): Promise<T[]> {
    const entries = Object.entries(where as Record<string, unknown>);
    if (this.mongoDb) {
      const docs = await this.collection(collection).find(Object.fromEntries(entries) as never).toArray();
      return docs.map((doc) => ({ ...doc, id: String(doc.id) }) as unknown as T);
    }
    return Array.from(this.jsonCollection(collection).values())
      .filter((doc) => entries.every(([key, value]) => doc[key] === value))
      .map((doc) => structuredClone(doc) as unknown as T);
  }

  async findOne<T = any>(collection: CollectionName, where: Partial<NoInfer<T>>): Promise<T | null> {
    const docs = await this.list<T>(collection, where);
    return docs[0] ?? null;
  }

  async get<T = any>(collection: CollectionName, id: string): Promise<T | null> {
    if (this.mongoDb) {
      const doc = await this.collection(collection).findOne({ id } as never);
      return doc ? ({ ...doc, id: String(doc.id) } as unknown as T) : null;
    }
    const doc = this.jsonCollection(collection).get(id);
    return doc ? (structuredClone(doc) as unknown as T) : null;
  }

  async insert<T extends { id: string } = any>(collection: CollectionName, doc: T): Promise<T> {
    if (this.mongoDb) {
      const { id, ...rest } = doc as unknown as Stored;
      await this.collection(collection).findOneAndReplace(
        { id } as never,
        { id, ...rest } as never,
        { upsert: true, returnDocument: 'after' },
      );
      return structuredClone(doc);
    }
    this.jsonCollection(collection).set(doc.id, structuredClone(doc) as unknown as Stored);
    this.queueWrite();
    return structuredClone(doc);
  }

  async update<T extends { id: string } = any>(collection: CollectionName, id: string, patch: Partial<NoInfer<T>>): Promise<T | null> {
    if (this.mongoDb) {
      const doc = await this.collection(collection).findOneAndUpdate(
        { id } as never,
        { $set: patch as Record<string, unknown> } as never,
        { returnDocument: 'after' },
      );
      return doc ? ({ ...doc, id: String(doc.id) } as unknown as T) : null;
    }
    const existing = this.jsonCollection(collection).get(id);
    if (!existing) return null;
    const next = { ...existing, ...structuredClone(patch as Stored), id };
    this.jsonCollection(collection).set(id, next);
    this.queueWrite();
    return structuredClone(next) as unknown as T;
  }

  async upsert<T extends { id: string } = any>(collection: CollectionName, id: string, patch: Partial<NoInfer<T>>): Promise<T> {
    const existing = await this.get<T>(collection, id);
    if (existing) return (await this.update<T>(collection, id, patch))!;
    return this.insert<T>(collection, { id, ...patch } as T);
  }

  async delete(collection: CollectionName, id: string): Promise<boolean> {
    if (this.mongoDb) {
      const result = await this.collection(collection).deleteOne({ id } as never);
      return (result.deletedCount ?? 0) > 0;
    }
    const deleted = this.jsonCollection(collection).delete(id);
    if (deleted) this.queueWrite();
    return deleted;
  }

  async deleteWhere<T = any>(collection: CollectionName, where: Partial<NoInfer<T>>): Promise<number> {
    if (this.mongoDb) {
      const result = await this.collection(collection).deleteMany(where as never);
      return result.deletedCount ?? 0;
    }
    const entries = Object.entries(where as Record<string, unknown>);
    let count = 0;
    for (const [id, doc] of this.jsonCollection(collection)) {
      if (entries.every(([key, value]) => doc[key] === value)) {
        this.jsonCollection(collection).delete(id);
        count += 1;
      }
    }
    if (count) this.queueWrite();
    return count;
  }

  async count<T = any>(collection: CollectionName, where: Partial<NoInfer<T>> = {}): Promise<number> {
    if (this.mongoDb) return this.collection(collection).countDocuments(where as never);
    return (await this.list<T>(collection, where)).length;
  }

  async flush(): Promise<void> {
    if (this.mongoDb || !this.filePath) return;
    await this.writeChain;
  }

  private async persistNow(): Promise<void> {
    if (this.mongoDb || !this.filePath) return;
    const serialised: Record<string, Stored[]> = {};
    for (const [collection, docs] of this.memory) serialised[collection] = Array.from(docs.values());
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    const temp = `${this.filePath}.tmp`;
    await fs.promises.writeFile(temp, JSON.stringify(serialised, null, 2));
    await fs.promises.rename(temp, this.filePath);
  }

  private queueWrite(): void {
    if (this.mongoDb || !this.filePath) return;
    this.writeChain = this.writeChain
      .then(() => this.persistNow())
      .catch((error) => this.logger.error(`JSON store write failed: ${(error as Error).message}`));
  }
}
