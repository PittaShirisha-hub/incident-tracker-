const mongoose = require('mongoose');

const SEVERITIES = ['low', 'medium', 'high', 'critical'];
const STATUSES = ['open', 'investigating', 'resolved'];

const timelineSchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES, required: true },
    // 'status' = the incident moved to this status; 'edit' = fields were changed (not a status change).
    kind: { type: String, enum: ['status', 'edit'], default: 'status' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    by: { type: String, trim: true, maxlength: 50, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, minlength: 3, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    severity: { type: String, enum: SEVERITIES, default: 'medium' },
    status: { type: String, enum: STATUSES, default: 'open' },
    assignee: { type: String, trim: true, maxlength: 50, default: '' },
    dueAt: { type: Date, default: null },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reportedByName: { type: String, trim: true, maxlength: 50, default: '' },
    timeline: { type: [timelineSchema], default: [] },
  },
  { timestamps: true }
);

const Incident = mongoose.model('Incident', incidentSchema);
Incident.SEVERITIES = SEVERITIES;
Incident.STATUSES = STATUSES;

module.exports = Incident;