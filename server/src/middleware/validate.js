const mongoose = require('mongoose');
const Incident = require('../models/Incident');
const User = require('../models/User');

const bad = (res, errors) => res.status(400).json({ message: 'Validation failed', errors });

// Rejects malformed ids before they reach the database.
function validateId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) return bad(res, ['Invalid id']);
  next();
}

// Validates create/update bodies and keeps only the allowed fields
// (so clients cannot set status/timeline through POST or PUT).
function validateIncident(req, res, next) {
  const { title, description, severity, assignee } = req.body || {};
  let { dueAt } = req.body || {};
  const errors = [];

  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 100)
    errors.push('Title is required (3-100 characters)');
  if (description !== undefined && (typeof description !== 'string' || description.length > 1000))
    errors.push('Description must be text up to 1000 characters');
  if (severity !== undefined && !Incident.SEVERITIES.includes(severity))
    errors.push(`Severity must be one of: ${Incident.SEVERITIES.join(', ')}`);
  if (assignee !== undefined && (typeof assignee !== 'string' || assignee.length > 50))
    errors.push('Assignee must be text up to 50 characters');

  // dueAt: an ISO date string sets it; null or '' clears it; leaving it out keeps the current value.
  if (dueAt === '') dueAt = null;
  if (dueAt !== undefined && dueAt !== null) {
    const parsed = typeof dueAt === 'string' ? new Date(dueAt) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) errors.push('Due date must be a valid date');
    else dueAt = parsed;
  }

  if (errors.length) return bad(res, errors);

  // Drop undefined keys so PUT does not blank out fields that were not sent.
  req.body = Object.fromEntries(
    Object.entries({ title, description, severity, assignee, dueAt }).filter(([, v]) => v !== undefined)
  );
  next();
}

function validateStatus(req, res, next) {
  const { status, note } = req.body || {};
  const errors = [];
  if (!Incident.STATUSES.includes(status))
    errors.push(`Status must be one of: ${Incident.STATUSES.join(', ')}`);
  if (note !== undefined && (typeof note !== 'string' || note.length > 300))
    errors.push('Note must be text up to 300 characters');
  if (errors.length) return bad(res, errors);
  next();
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegister(req, res, next) {
  const { name, email, password } = req.body || {};
  const errors = [];
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 50)
    errors.push('Name is required (2-50 characters)');
  if (typeof email !== 'string' || email.length > 100 || !EMAIL.test(email.trim()))
    errors.push('Enter a valid email address');
  if (typeof password !== 'string' || password.length < 8 || password.length > 100)
    errors.push('Password must be 8-100 characters');
  if (errors.length) return bad(res, errors);
  req.body = { name: name.trim(), email: email.trim().toLowerCase(), password };
  next();
}

function validateLogin(req, res, next) {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password)
    return bad(res, ['Email and password are required']);
  req.body = { email: email.trim().toLowerCase(), password };
  next();
}

function validateRole(req, res, next) {
  if (!User.ROLES.includes((req.body || {}).role)) return bad(res, [`Role must be one of: ${User.ROLES.join(', ')}`]);
  next();
}

module.exports = { validateId, validateIncident, validateStatus, validateRegister, validateLogin, validateRole };
