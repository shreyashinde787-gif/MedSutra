import { useState } from 'react';
import App from './App.jsx';
import { API_BASE, getSession, signOut } from './api.js';

const field = 'mt-1 w-full rounded-lg border border-slate-400 px-3 py-3 text-base focus:outline-2 focus:outline-[#0E7490]';

export default function AuthGate() {
  const [session, setSession] = useState(getSession);
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingSession, setPendingSession] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(e.target));
    if (isNew) {
      data.knownAllergies = data.allergies.split(',').map((a) => a.trim()).filter(Boolean);
    }
    delete data.allergies;

    try {
      const res = await fetch(`${API_BASE}/auth/${isNew ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || body.detail || body.message || 'Check your details and try again.');

      sessionStorage.setItem('medsutra_session', JSON.stringify(body));
      if (body.role === 'PATIENT') localStorage.setItem('medsutra_patient_id', body.userId);
      else localStorage.removeItem('medsutra_patient_id');

      // Show the newly assigned 5-digit Patient ID once after registration
      if (isNew && body.role === 'PATIENT' && body.patientCode) {
        setPendingSession(body);
      } else {
        setSession(body);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (session) {
    return (
      <>
        <App />
        <button onClick={signOut} className="fixed bottom-4 right-4 z-40 rounded-lg bg-[#0B3B5B] px-4 py-2 text-sm text-white">
          Sign out
        </button>
      </>
    );
  }

  const input = (name, label, type = 'text', extra = {}) => (
    <label className="block text-sm font-medium">
      {label}
      <input name={name} type={type} required className={field} {...extra} />
    </label>
  );

  return (
    <main className="min-h-screen grid md:grid-cols-2 bg-white text-slate-900">
      <section className="bg-[#0B3B5B] text-white p-8 md:p-16 flex flex-col justify-center">
        <h1 className="text-4xl md:text-6xl font-bold">MedSutra</h1>
        <p className="mt-4 max-w-md text-lg">Your prescriptions and reports in one timeline, ready for your doctor.</p>
      </section>

      {pendingSession ? (
        <div className="w-full max-w-sm m-auto p-6 space-y-4 text-center">
          <h2 className="text-2xl font-bold text-[#0B3B5B]">Account Created!</h2>
          <p className="text-sm text-slate-600">
            Save your 5-digit Patient ID. You can use it instead of your email next time you sign in:
          </p>
          <div className="rounded-xl bg-[#F0F7FA] border-2 border-[#0E7490] py-4 text-4xl font-extrabold tracking-widest text-[#0B3B5B]">
            {pendingSession.patientCode}
          </div>
          <button
            onClick={() => setSession(pendingSession)}
            className="w-full rounded-lg bg-[#0E7490] py-3 font-semibold text-white cursor-pointer"
          >
            Continue to Dashboard
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="w-full max-w-sm m-auto p-6 space-y-4">
          <h2 className="text-2xl font-bold">{isNew ? 'Create your account' : 'Sign in'}</h2>
          {isNew && input('fullName', 'Full name')}
          {isNew ? (
            <div>
              {input('email', 'Email', 'email')}
              <p className="mt-1 text-xs text-slate-500">Doctors: use your @medsutra.in email.</p>
            </div>
          ) : (
            input('identifier', 'Email or 5-Digit Patient ID', 'text', { placeholder: 'name@example.com or 48291' })
          )}
          {input('password', 'Password', 'password', { minLength: 8, maxLength: 64 })}
          {isNew && input('allergies', 'Allergies, separated by commas', 'text', { required: false })}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-[#0E7490] py-3 font-semibold text-white disabled:opacity-50">
            {busy ? 'Please wait…' : isNew ? 'Create account' : 'Sign in'}
          </button>
          <button type="button" onClick={() => { setIsNew(!isNew); setError(''); }} className="text-sm underline">
            {isNew ? 'I already have an account' : 'Create a patient account'}
          </button>
        </form>
      )}
    </main>
  );
}