const time = (d) => (d ? new Date(d).getTime() : null);

// Describes what an edit changes, e.g. "Edited: severity high → critical". Returns '' if nothing changed.
// Call it before applying the edit, while the incident still has its old values.
function describeChanges(incident, body) {
  const parts = [];
  if (body.title !== undefined && body.title.trim() !== incident.title) parts.push('title changed');
  if (body.description !== undefined && body.description.trim() !== (incident.description || ''))
    parts.push('description changed');
  if (body.severity !== undefined && body.severity !== incident.severity)
    parts.push(`severity ${incident.severity} → ${body.severity}`);
  if (body.assignee !== undefined && body.assignee.trim() !== (incident.assignee || ''))
    parts.push(`assignee ${incident.assignee || 'nobody'} → ${body.assignee.trim() || 'nobody'}`);
  if (body.dueAt !== undefined && time(body.dueAt) !== time(incident.dueAt))
    parts.push(body.dueAt === null ? 'due date cleared' : 'due date changed');
  return parts.length ? `Edited: ${parts.join('; ')}`.slice(0, 300) : '';
}

module.exports = { describeChanges };