const User = require('../models/User');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

exports.list = wrap(async (req, res) => {
  res.json(await User.find().sort({ createdAt: 1 }));
});

exports.setRole = wrap(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'User not found' });

  const { role } = req.body;
  if (user.role === 'admin' && role !== 'admin' && (await User.countDocuments({ role: 'admin' })) <= 1)
    return res.status(400).json({ message: 'Validation failed', errors: ['There must be at least one admin'] });

  user.role = role;
  await user.save();
  res.json(user);
});
