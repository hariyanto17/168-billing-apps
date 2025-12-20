import { initializeFirebase, getDb } from '../src/config/firebase.js';

const ok = initializeFirebase();
if (!ok) {
  console.error('Firebase not initialized (missing serviceAccountKey or error).');
  process.exit(1);
}

const db = getDb();

(async () => {
  try {
    console.log('Searching transactions with epoch endTime or null/absent duration...');
    const epoch = new Date(0);

    const q1 = await db.collection('transactions').where('endTime','==', epoch).limit(50).get();
    const q2 = await db.collection('transactions').where('durationSeconds','==', null).limit(50).get();

    const out = { epochCount: q1.size, nullDurationCount: q2.size, epochDocs: [], nullDurationDocs: [] };

    q1.forEach(doc => out.epochDocs.push({id: doc.id, data: doc.data()}));
    q2.forEach(doc => out.nullDurationDocs.push({id: doc.id, data: doc.data()}));

    console.log(JSON.stringify(out, null, 2));
  } catch (err) {
    console.error('Error querying transactions:', err.message);
    process.exit(1);
  }
})();
