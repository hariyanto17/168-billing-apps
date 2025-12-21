import { initializeFirebase, getDb } from '../src/config/firebase.js';

const ok = initializeFirebase();
if (!ok) {
  console.error('Firebase not initialized (missing serviceAccountKey or error).');
  process.exit(1);
}

const db = getDb();

(async () => {
  try {
    const snapshot = await db.collection('transactions').orderBy('createdAt','desc').limit(10).get();
    if (snapshot.empty) {
      console.log('No transactions found.');
      return;
    }
    const rows = [];
    snapshot.forEach(doc => {
      const d = doc.data();
      rows.push({id: doc.id, relay: d.relay, totalAmount: d.totalAmount, startTime: d.startTime, endTime: d.endTime, durationSeconds: d.durationSeconds});
    });
    console.log(JSON.stringify(rows, null, 2));
  } catch (err) {
    console.error('Error fetching transactions:', err.message);
    process.exit(1);
  }
})();
