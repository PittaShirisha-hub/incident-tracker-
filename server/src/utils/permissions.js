// Admins can change any incident; reporters only the ones they reported.
function canModify(user, incident) {
  return user.role === 'admin' || (!!incident.reportedBy && String(incident.reportedBy) === String(user._id));
}

module.exports = { canModify };
