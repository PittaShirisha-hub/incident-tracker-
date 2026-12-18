const User = require('../models/User');
const { verify } = require('../utils/token');

// Requires a valid "Authorization: Bearer <token>" header and loads the current user from the database,
// so a deleted user or a changed role takes effect immediately.
async function authenticate(req, res, next) {
  try {
    const [scheme, token] = (req.get('Authorization') || '').split(' ');
    const payload = scheme === 'Bearer' ? verify(token) : null;
    const user = payload && (await User.findById(payload.sub));
    if (!user) return res.status(401).json({ message: 'Please sign in' });
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'You do not have permission to do that' });

module.exports = { authenticate, requireRole };
