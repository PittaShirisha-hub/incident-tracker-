import { request, download } from './client';
import { timeZone } from '../lib/format';

const toQuery = (params = {}) => {
  const entries = Object.entries(params).filter(([, v]) => v !== '' && v !== false && v != null);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
};

export const listIncidents = (query) => request(`/incidents${toQuery(query)}`);
export const getStats = () => request('/incidents/stats');
export const getTrends = (days) => request(`/incidents/trends${toQuery({ days, tz: timeZone() })}`);
export const createIncident = (body) => request('/incidents', { method: 'POST', body: JSON.stringify(body) });
export const updateIncident = (id, body) => request(`/incidents/${id}`, { method: 'PUT', body: JSON.stringify(body) });
export const changeStatus = (id, status, note) =>
  request(`/incidents/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, note }) });
export const deleteIncident = (id) => request(`/incidents/${id}`, { method: 'DELETE' });

// Exports what the filters match (not just the current page).
export const downloadCsv = ({ q, severity, status, overdue, mine } = {}) =>
  download(`/incidents/export.csv${toQuery({ q, severity, status, overdue, mine })}`, 'incidents.csv');