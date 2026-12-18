// Fills the database with demo users and ~30 days of realistic incidents.
//   npm run seed          adds demo data (keeps what is already there)
//   npm run seed:reset    deletes ALL incidents and the demo users first
require('dotenv').config();
const mongoose = require('mongoose');
const Incident = require('./models/Incident');
const User = require('./models/User');
const { hashPassword } = require('./utils/password');
const { defaultDueAt } = require('./utils/sla');

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

// Small seeded random generator, so the demo data is the same every run.
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEMO_USERS = [
  { name: 'Asha Admin', email: 'admin@example.com', password: 'Admin123!', role: 'admin' },
  { name: 'Ravi Reporter', email: 'reporter@example.com', password: 'Reporter123!', role: 'reporter' },
];
const PEOPLE = ['Asha', 'Ravi', 'Priya', 'Rahul', 'Shirisha', 'Neha', 'Karthik', ''];
const INCIDENTS = [
  ['Checkout API returning 500 errors', 'About 40% of checkout requests fail after the orders service deploy.'],
  ['Search results loading slowly', 'Product search takes 6-8 seconds instead of under 1 second.'],
  ['Login emails not delivered', 'Password reset and verification emails are delayed by more than an hour.'],
  ['Database replica lagging', 'Read replica is 90 seconds behind the primary.'],
  ['Mobile app crashes on launch (Android 14)', 'Crash reports spike after the latest release.'],
  ['Payment webhooks failing', 'The payment provider reports repeated 502 responses from our endpoint.'],
  ['CDN serving stale images', 'Updated product photos do not appear for some regions.'],
  ['Admin dashboard timeout', 'Reports page times out for accounts with more than 10k orders.'],
  ['SSL certificate expiring soon', 'The certificate for the API domain expires in 5 days.'],
  ['Disk usage at 92% on logging server', 'Log rotation stopped working after the last config change.'],
  ['Typo on the pricing page', 'The "Enterprise" plan heading is misspelled.'],
  ['Background jobs stuck in queue', 'Invoice generation jobs have not run since midnight.'],
  ['Memory leak in notification service', 'Memory grows steadily and the pod restarts every 6 hours.'],
  ['Wrong currency shown for EU users', 'Prices show USD instead of EUR for some visitors.'],
  ['VPN connection drops every hour', 'Remote staff are disconnected roughly every 60 minutes.'],
  ['Broken link in onboarding email', 'The "Get started" button leads to a 404 page.'],
  ['Elevated 404 rate on /api/v2/orders', 'A client integration is calling a removed endpoint.'],
  ['CI pipeline taking 40 minutes', 'Builds were around 12 minutes last week.'],
  ['Two-factor codes rejected', 'Some users cannot sign in because codes are marked invalid.'],
  ['Data export produces empty files', 'CSV export from the reports page returns only headers.'],
];
const INVESTIGATING = ['Looking at logs', 'Reproduced the issue', 'Checking recent deploys', 'Escalated to the platform team', 'Contacting the vendor'];
const RESOLVED = ['Rolled back the deploy', 'Fix deployed and verified', 'Restarted the service', 'Configuration corrected', 'Vendor fixed their side'];

function buildIncidents(users, now = Date.now(), count = 30) {
  const rand = rng(42);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const severities = ['critical', 'high', 'high', 'medium', 'medium', 'medium', 'low', 'low'];

  return Array.from({ length: count }, (_, i) => {
    const [title, description] = INCIDENTS[i % INCIDENTS.length];
    const severity = pick(severities);
    const createdAt = new Date(now - Math.floor(rand() * 30 * DAY) - 20 * MINUTE);
    const reporter = pick(users);
    const age = now - createdAt.getTime();

    const timeline = [{ status: 'open', note: 'Incident created', by: reporter.name, at: createdAt }];
    let status = 'open';
    // Older incidents are more likely to be finished; some recent ones stay open so a few are overdue.
    if (rand() < 0.55 + Math.min(age / (40 * DAY), 0.35)) {
      const t1 = new Date(createdAt.getTime() + (10 + Math.floor(rand() * 110)) * MINUTE);
      if (t1.getTime() < now) {
        timeline.push({ status: 'investigating', note: pick(INVESTIGATING), by: pick(PEOPLE) || reporter.name, at: t1 });
        status = 'investigating';
        if (rand() < 0.75) {
          const t2 = new Date(t1.getTime() + (1 + Math.floor(rand() * 60)) * HOUR);
          if (t2.getTime() < now) {
            timeline.push({ status: 'resolved', note: pick(RESOLVED), by: pick(PEOPLE) || reporter.name, at: t2 });
            status = 'resolved';
          }
        }
      }
    }
    const last = timeline[timeline.length - 1].at;
    return {
      _id: new mongoose.Types.ObjectId(),
      title: i < INCIDENTS.length ? title : `${title} (#${i + 1})`,
      description,
      severity,
      status,
      assignee: pick(PEOPLE),
      dueAt: defaultDueAt(severity, createdAt),
      reportedBy: reporter._id,
      reportedByName: reporter.name,
      timeline,
      createdAt,
      updatedAt: last,
      __v: 0,
    };
  });
}

async function run() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed demo data in production.');
  const reset = process.argv.includes('--reset');
  await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/incident-tracker');

  if (reset) {
    await Incident.deleteMany({});
    await User.deleteMany({ email: { $in: DEMO_USERS.map((u) => u.email) } });
    console.log('Removed all incidents and the demo users.');
  }

  const users = [];
  for (const u of DEMO_USERS) {
    let user = await User.findOne({ email: u.email });
    if (!user) {
      user = await User.create({ name: u.name, email: u.email, role: u.role, passwordHash: await hashPassword(u.password) });
      console.log(`Created ${u.role}: ${u.email} / ${u.password}`);
    }
    users.push(user);
  }

  // Raw insert keeps the backdated createdAt/updatedAt values (Mongoose would overwrite updatedAt).
  const docs = buildIncidents(users);
  await Incident.collection.insertMany(docs);
  console.log(`Inserted ${docs.length} incidents.`);
  await mongoose.disconnect();
}

if (require.main === module) {
  run().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
}

module.exports = { buildIncidents, DEMO_USERS };
