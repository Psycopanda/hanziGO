import { MongoClient } from 'mongodb';

let client;
let clientPromise;

async function getCollection() {
  if (!clientPromise) {
    client = new MongoClient(process.env.MONGODB_URI);
    clientPromise = client.connect();
  }
  const connected = await clientPromise;
  return connected
    .db(process.env.MONGODB_DB || 'hanzigo')
    .collection(process.env.MONGODB_COLL || 'state');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-sync-key');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const secret = process.env.SYNC_SECRET || 'hanzigo-sync-secret';
  if ((req.headers['x-sync-key'] || '') !== secret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const userId = String(req.query.id || 'florian').slice(0, 64);

  try {
    const coll = await getCollection();

    if (req.method === 'GET') {
      const doc = await coll.findOne({ _id: userId });
      return res.status(200).json({
        data: doc?.data || null,
        updatedAt: doc?.updatedAt || 0
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
      if (!body || typeof body.data !== 'object') {
        return res.status(400).json({ error: 'Invalid payload' });
      }
      const now = Date.now();
      await coll.updateOne(
        { _id: userId },
        { $set: { data: body.data, updatedAt: now } },
        { upsert: true }
      );
      return res.status(200).json({ ok: true, updatedAt: now });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: String(err.message || err) });
  }
}