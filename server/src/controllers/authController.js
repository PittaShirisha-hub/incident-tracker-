const User = require('../models/User');
const { hashPassword, verifyPassword } = require('../utils/password');
const { sign } = require('../utils/token');
const { createLimiter } = require('../utils/rateLimit');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// 10 failed sign-ins per email + IP per 15 minutes.
const loginLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
// Checked when the email is unknown, so that response time does not reveal which emails have accounts.
const DUMMY_HASH = `scrypt$${'00'.repeat(16)}$${'00'.repeat(64)}`;

const session = (user) => ({ token: sign({ sub: String(user._id), role: user.role }), user: user.toJSON() });

// The very first account becomes the admin; every later account is a reporter until an admin promotes it.
exports.register = wrap(async (req, res) => {
  const { name, email, password } = req.body;
  const role = (await User.countDocuments()) === 0 ? 'admin' : 'reporter';
  try {
    const user = await User.create({ name, email, passwordHash: await hashPassword(password), role });
    res.status(201).json(session(user));
  } catch (err) {
    if (err.code === 11000)
      return res.status(409).json({ message: 'Account already exists', errors: ['An account with that email already exists'] });
    throw err;
  }
});

exports.login = wrap(async (req, res) => {
  const { email, password } = req.body;
  const key = `${req.ip}|${email}`;
  const wait = loginLimiter.retryAfter(key);
  if (wait) {
    res.set('Retry-After', String(wait));
    return res.status(429).json({ message: `Too many failed attempts. Try again in ${Math.ceil(wait / 60)} minute(s).` });
  }

  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await verifyPassword(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) {
    loginLimiter.fail(key);
    return res.status(401).json({ message: 'Incorrect email or password' });
  }
  loginLimiter.reset(key);
  res.json(session(user));
});

exports.me = (req, res) => res.json({ user: req.user.toJSON() });
