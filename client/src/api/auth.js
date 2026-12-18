import { request } from './client';

export const login = (email, password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
export const register = (name, email, password) =>
  request('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) });
export const me = () => request('/auth/me');
export const listUsers = () => request('/users');
export const setUserRole = (id, role) => request(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) });
