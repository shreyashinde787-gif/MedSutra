export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';

export const getSession = () => JSON.parse(sessionStorage.getItem('medsutra_session') || 'null');

export function signOut() {
  sessionStorage.removeItem('medsutra_session');
  localStorage.removeItem('medsutra_patient_id');
  window.location.reload();
}

export async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${getSession()?.token}` },
  });
  if (res.status === 401) signOut();
  return res;
}
