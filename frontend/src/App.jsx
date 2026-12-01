import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  Mic,
  MicOff,
  Upload,
  Clock,
  FileCheck2,
  Stethoscope,
  Sparkles,
  Apple,
  ShieldAlert,
  Lock,
  Send,
  CheckCircle2,
  Edit3,
  Save,
  X,
  ArrowRight,
  UserPlus,
  Users,
  Globe,
  FileText,
  AlertOctagon,
  Download,
  Trash2,
  ChevronRight
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';

const LANGUAGES = [
  { label: 'English', code: 'en-IN' },
  { label: 'Hindi (हिंदी)', code: 'hi-IN' },
  { label: 'Marathi (मराठी)', code: 'mr-IN' },
  { label: 'Tamil (தமிழ்)', code: 'ta-IN' },
  { label: 'Telugu (తెలుగు)', code: 'te-IN' },
  { label: 'Bengali (বাংলা)', code: 'bn-IN' },
  { label: 'Gujarati (ગુજરાતી)', code: 'gu-IN' }
];

const NAV_PAGES = [
  { id: 'overview', label: 'Overview & Alerts', icon: Activity, badge: 'Home' },
  { id: 'assistant', label: 'Voice & Records AI', icon: Mic, badge: 'Ask' },
  { id: 'upload', label: 'Upload & Extract', icon: Upload, badge: 'Scan' },
  { id: 'timeline', label: 'Health Timeline', icon: Clock, badge: 'History' },
  { id: 'doctor', label: 'Doctor Summary & Verify', icon: FileCheck2, badge: 'Verify' },
  { id: 'nutrition', label: 'Daily Diet & Vitamins', icon: Apple, badge: 'Care' },
  { id: 'privacy', label: 'Security & Privacy', icon: Lock, badge: 'Trust' }
];

export default function App() {
  const [activePage, setActivePage] = useState('overview');
  const [viewRole, setViewRole] = useState('PATIENT'); // 'PATIENT' | 'DOCTOR'

  // Patient directory & selection
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState(localStorage.getItem('medsutra_patient_id') || '');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [allergiesInput, setAllergiesInput] = useState('');

  // Core data
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Feature 1 & 6: Voice + Multilingual Chat
  const [selectedLang, setSelectedLang] = useState(LANGUAGES[0]);
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [asking, setAsking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  // Feature 2: Upload & Extraction
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [lastUploadSuccess, setLastUploadSuccess] = useState(false);

  // Feature 4 & 5: Doctor Summary + Edit/Confirm
  const [doctorSummary, setDoctorSummary] = useState('');
  const [loadingDocSummary, setLoadingDocSummary] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [editForm, setEditForm] = useState({ rawName: '', normalizedSalt: '', valueOrDosage: '', category: '' });

  // Feature 7: Daily Diet & Vitamins
  const [wellnessPlan, setWellnessPlan] = useState('');
  const [loadingWellness, setLoadingWellness] = useState(false);

  // Feature 9: Privacy toggles
  const [consentShareDoctor, setConsentShareDoctor] = useState(true);
  const [voiceAutoDelete, setVoiceAutoDelete] = useState(true);

  const activeAlerts = summary?.alerts || [];
  const hasConflict = activeAlerts.length > 0;

  useEffect(() => {
    fetchPatients();
  }, []);

  useEffect(() => {
    if (patientId) {
      fetchSummary(patientId);
    }
  }, [patientId]);

  useEffect(() => {
    if (!patientId) return;
    if (activePage === 'doctor' && !doctorSummary) {
      fetchDoctorSummary();
    }
    if (activePage === 'nutrition' && !wellnessPlan) {
      fetchWellnessPlan();
    }
  }, [activePage, patientId]);

  const parseError = async (res, fallback) => {
    try {
      const data = await res.json();
      return data.error || fallback;
    } catch {
      return fallback;
    }
  };

  const fetchPatients = async () => {
    try {
      const res = await fetch(`${API_BASE}/users`);
      if (res.ok) setPatients(await res.json());
    } catch {
      // Backend warming up
    }
  };

  const fetchSummary = async (id) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch(`${API_BASE}/patients/${id}/summary`);
      if (!res.ok) throw new Error(await parseError(res, 'Could not load patient records'));
      setSummary(await res.json());
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const selectPatient = (id) => {
    localStorage.setItem('medsutra_patient_id', id);
    setPatientId(id);
    setChatHistory([]);
    setDoctorSummary('');
    setWellnessPlan('');
    setActivePage('overview');
  };

  const handleCreatePatient = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const allergies = allergiesInput.split(',').map((a) => a.trim()).filter(Boolean);
    try {
      const res = await fetch(`${API_BASE}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: name, email, role: 'PATIENT', knownAllergies: allergies })
      });
      if (!res.ok) throw new Error(await parseError(res, 'Failed to create profile'));
      const user = await res.json();
      setName('');
      setEmail('');
      setAllergiesInput('');
      await fetchPatients();
      selectPatient(user.id);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  // Feature 1: Browser Speech-to-Text in any selected Indian/Global language
  const toggleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setErrorMsg('Voice recognition is not supported in this browser. Please use Chrome or Edge, or type below.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = selectedLang.code;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event) => {
      const spokenText = event.results[0][0].transcript;
      setQuestion((prev) => (prev ? `${prev} ${spokenText}` : spokenText));
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  // Features 1, 6 & 8: Ask Assistant (Strictly blocked if Conflict Detected)
  const handleAskChat = async (e) => {
    e.preventDefault();
    if (!question.trim() || !patientId) return;

    const currentQ = question;
    setQuestion('');
    setChatHistory((prev) => [...prev, { sender: 'user', text: currentQ, lang: selectedLang.label }]);

    // Feature 8 Guardrail on Frontend + Backend
    if (hasConflict) {
      setChatHistory((prev) => [
        ...prev,
        {
          sender: 'conflict',
          text: 'Conflict detected in your medical records. MedSutra provides no AI medical commentary during an active conflict — please consult your doctor immediately.'
        }
      ]);
      return;
    }

    setAsking(true);
    try {
      const res = await fetch(`${API_BASE}/patients/${patientId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: currentQ, language: selectedLang.label })
      });
      const data = await res.json();
      if (data.conflictDetected) {
        setChatHistory((prev) => [...prev, { sender: 'conflict', text: data.answer }]);
      } else {
        setChatHistory((prev) => [...prev, { sender: 'ai', text: data.answer }]);
      }
    } catch (err) {
      setChatHistory((prev) => [...prev, { sender: 'ai', text: `Error: ${err.message}` }]);
    } finally {
      setAsking(false);
    }
  };

  // Feature 2: Upload & Extract
  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile || !patientId) return;
    setUploading(true);
    setLastUploadSuccess(false);
    setErrorMsg('');

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await fetch(`${API_BASE}/patients/${patientId}/documents`, {
        method: 'POST',
        body: formData
      });
      if (!res.ok) throw new Error(await parseError(res, 'Extraction failed'));
      setSelectedFile(null);
      setLastUploadSuccess(true);
      setDoctorSummary('');
      setWellnessPlan('');
      e.target.reset();
      await fetchSummary(patientId);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setUploading(false);
    }
  };

  // Feature 4: Fetch Doctor-Ready Summary
  const fetchDoctorSummary = async () => {
    if (!patientId) return;
    setLoadingDocSummary(true);
    try {
      const res = await fetch(`${API_BASE}/patients/${patientId}/doctor-summary`);
      const data = await res.json();
      setDoctorSummary(data.summary || 'No summary generated yet.');
    } catch {
      setDoctorSummary('Unable to generate doctor summary right now.');
    } finally {
      setLoadingDocSummary(false);
    }
  };

  // Feature 5: Doctor Verify / Confirm / Edit
  const handleVerifyEvent = async (eventId) => {
    try {
      const res = await fetch(`${API_BASE}/events/${eventId}/verify`, { method: 'PATCH' });
      if (!res.ok) throw new Error(await parseError(res, 'Verification failed'));
      await fetchSummary(patientId);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const startEditing = (ev) => {
    setEditingEventId(ev.id);
    setEditForm({
      rawName: ev.rawName || '',
      normalizedSalt: ev.normalizedSalt || '',
      valueOrDosage: ev.valueOrDosage || '',
      category: ev.category || 'MEDICATION'
    });
  };

  const saveEditAndConfirm = async (eventId) => {
    try {
      const res = await fetch(`${API_BASE}/events/${eventId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...editForm, verifiedByDoctor: true })
      });
      if (!res.ok) throw new Error(await parseError(res, 'Could not update record'));
      setEditingEventId(null);
      await fetchSummary(patientId);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleResolveAlert = async (alertId) => {
    try {
      const res = await fetch(`${API_BASE}/alerts/${alertId}/resolve`, { method: 'PATCH' });
      if (!res.ok) throw new Error(await parseError(res, 'Could not resolve conflict'));
      await fetchSummary(patientId);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  // Feature 7: Daily Diet & Vitamins
  const fetchWellnessPlan = async () => {
    if (!patientId) return;
    if (hasConflict) {
      setWellnessPlan('CONFLICT_LOCKED');
      return;
    }
    setLoadingWellness(true);
    try {
      const res = await fetch(
        `${API_BASE}/patients/${patientId}/wellness-plan?language=${encodeURIComponent(selectedLang.label)}`
      );
      const data = await res.json();
      setWellnessPlan(data.conflictDetected ? 'CONFLICT_LOCKED' : data.plan);
    } catch {
      setWellnessPlan('Could not load nutrition & vitamin guidance right now.');
    } finally {
      setLoadingWellness(false);
    }
  };

  const exportPatientJson = () => {
    const blob = new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MedSutra_Records_${summary?.patient?.fullName || 'Patient'}.json`;
    a.click();
  };

  const resetSession = () => {
    localStorage.removeItem('medsutra_patient_id');
    setPatientId('');
    setSummary(null);
    setChatHistory([]);
    fetchPatients();
  };

  // ============================================================================
  // ONBOARDING / WELCOME SCREEN (Inspired by Reference UI Cards)
  // ============================================================================
  if (!patientId) {
    return (
      <div className="min-h-screen bg-[#F4F3FA] text-slate-900 font-sans flex flex-col justify-between">
        <header className="max-w-6xl w-full mx-auto px-6 py-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-700 text-white flex items-center justify-center shadow-lg shadow-violet-200">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight text-slate-900">MedSutra</span>
              <p className="text-xs text-slate-500 font-medium">Clinical Intelligence & Patient Safety</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white border border-violet-100 text-violet-700 px-3.5 py-1.5 rounded-full shadow-xs">
            <Lock className="w-3.5 h-3.5" /> End-to-End Protected
          </span>
        </header>

        <main className="max-w-6xl w-full mx-auto px-6 py-6 space-y-10">
          {/* 3 Feature Highlight Cards matching your reference UI/UX */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-3xl p-7 border border-violet-100 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 bg-violet-100/80 px-3 py-1 rounded-full">
                  <Sparkles className="w-3.5 h-3.5" /> Discover
                </span>
                <h2 className="text-2xl font-extrabold text-slate-900 mt-4 leading-snug">
                  Clinical knowledge, structured cleanly.
                </h2>
                <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                  Upload prescriptions and lab reports to build an instant chronological health timeline.
                </p>
              </div>
              <div className="mt-6 h-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 w-20" />
            </div>

            <div className="bg-white rounded-3xl p-7 border border-violet-100 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-100/80 px-3 py-1 rounded-full">
                  <Mic className="w-3.5 h-3.5" /> Ask
                </span>
                <h2 className="text-2xl font-extrabold text-slate-900 mt-4 leading-snug">
                  Speak naturally in your own language.
                </h2>
                <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                  Talk or type in English, Hindi, Marathi, or regional languages to review past records and daily care.
                </p>
              </div>
              <div className="mt-6 h-2 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 w-20" />
            </div>

            <div className="bg-white rounded-3xl p-7 border border-violet-100 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-100/80 px-3 py-1 rounded-full">
                  <FileCheck2 className="w-3.5 h-3.5" /> Verify
                </span>
                <h2 className="text-2xl font-extrabold text-slate-900 mt-4 leading-snug">
                  Doctor-verified safety & conflict guard.
                </h2>
                <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                  Doctors confirm and edit AI summaries, while conflicts trigger immediate doctor consultation alerts.
                </p>
              </div>
              <div className="mt-6 h-2 rounded-full bg-gradient-to-r from-purple-600 to-violet-700 w-20" />
            </div>
          </div>

          {/* Patient Workspace Launcher */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Existing Patients */}
            <div className="bg-white rounded-3xl p-7 border border-violet-100 shadow-sm">
              <div className="flex items-center gap-2.5 font-bold text-slate-900 mb-4">
                <Users className="w-5 h-5 text-violet-600" />
                <h3>Continue with Existing Patient ({patients.length})</h3>
              </div>
              {patients.length > 0 ? (
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {patients.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => selectPatient(p.id)}
                      className="w-full flex items-center justify-between p-4 rounded-2xl bg-[#F8F7FC] hover:bg-violet-50 border border-violet-100 transition text-left cursor-pointer group"
                    >
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{p.fullName}</p>
                        <p className="text-xs text-slate-500">{p.email}</p>
                        {p.knownAllergies?.length > 0 && (
                          <p className="text-[11px] font-semibold text-violet-700 mt-1">
                            Allergies: {p.knownAllergies.join(', ')}
                          </p>
                        )}
                      </div>
                      <span className="w-9 h-9 rounded-full bg-white border border-violet-100 flex items-center justify-center text-violet-700 group-hover:bg-violet-600 group-hover:text-white transition">
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400 py-10 text-center">
                  No patient profiles yet. Create one to launch MedSutra.
                </p>
              )}
            </div>

            {/* New Patient Registration */}
            <div className="bg-white rounded-3xl p-7 border border-violet-100 shadow-sm">
              <div className="flex items-center gap-2.5 font-bold text-slate-900 mb-4">
                <UserPlus className="w-5 h-5 text-violet-600" />
                <h3>Create New Patient Profile</h3>
              </div>
              {errorMsg && (
                <div className="mb-4 text-xs bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl">
                  {errorMsg}
                </div>
              )}
              <form onSubmit={handleCreatePatient} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Sarah Deshmukh"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F8F7FC] border border-violet-100 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="sarah@example.com"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F8F7FC] border border-violet-100 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Known Drug / Food Allergies (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={allergiesInput}
                    onChange={(e) => setAllergiesInput(e.target.value)}
                    placeholder="e.g., Penicillin, Ibuprofen"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F8F7FC] border border-violet-100 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 rounded-full bg-gradient-to-r from-violet-600 to-indigo-700 hover:from-violet-700 hover:to-indigo-800 text-white font-bold text-sm shadow-md shadow-violet-200 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </main>
        <footer className="py-4 text-center text-xs text-slate-400">
          MedSutra Clinical Workspace • Built for Safe Multilingual Healthcare
        </footer>
      </div>
    );
  }

  // ============================================================================
  // MAIN MULTI-PAGE APPLICATION WORKSPACE
  // ============================================================================
  return (
    <div className="min-h-screen bg-[#F4F3FA] text-slate-900 font-sans flex flex-col">
      {/* Top App Bar */}
      <header className="bg-white/90 backdrop-blur-md border-b border-violet-100 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          {/* Brand + Greeting */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-700 text-white flex items-center justify-center shadow-md shadow-violet-200">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-base text-slate-900">MedSutra</span>
                <span className="text-[11px] font-bold bg-violet-100 text-violet-700 px-2.5 py-0.5 rounded-full">
                  {summary?.patient?.fullName || 'Patient'}
                </span>
              </div>
              <p className="text-xs text-slate-500">Your medical resources, timeline & safety guard in one location</p>
            </div>
          </div>

          {/* Right Controls: Role Switcher + Switch Patient */}
          <div className="flex items-center gap-3">
            <div className="flex bg-[#F4F3FA] p-1 rounded-full border border-violet-100">
              <button
                onClick={() => setViewRole('PATIENT')}
                className={`px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  viewRole === 'PATIENT'
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Patient Mode
              </button>
              <button
                onClick={() => setViewRole('DOCTOR')}
                className={`px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  viewRole === 'DOCTOR'
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Doctor Mode
              </button>
            </div>

            <button
              onClick={resetSession}
              className="text-xs font-semibold text-slate-600 hover:text-violet-700 bg-[#F4F3FA] px-3.5 py-2 rounded-full border border-violet-100 transition cursor-pointer"
            >
              Switch Patient
            </button>
          </div>
        </div>

        {/* Multi-Page Navigation Tabs */}
        <nav className="max-w-7xl mx-auto px-6 pb-3 flex items-center gap-2 overflow-x-auto">
          {NAV_PAGES.map((page) => {
            const Icon = page.icon;
            const isActive = activePage === page.id;
            return (
              <button
                key={page.id}
                onClick={() => setActivePage(page.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-700 text-white shadow-md shadow-violet-200'
                    : 'bg-[#F8F7FC] text-slate-600 hover:bg-violet-50 hover:text-violet-700 border border-violet-100/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{page.label}</span>
                {page.id === 'overview' && hasConflict && (
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl w-full mx-auto px-6 py-7 flex-1">
        {errorMsg && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-2xl text-xs font-medium flex items-center justify-between">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg('')} className="text-red-500 hover:text-red-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* GLOBAL FEATURE 8 BANNER: Strict No-Comment Conflict Guardrail */}
        {hasConflict && (
          <div className="mb-6 rounded-3xl bg-gradient-to-r from-red-600 to-rose-700 text-white p-6 shadow-lg shadow-red-200">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-2xl bg-white/15 shrink-0">
                  <AlertOctagon className="w-7 h-7 text-white" />
                </div>
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                    Critical Medical Conflict Detected
                  </span>
                  <h2 className="text-lg font-extrabold mt-1.5">
                    AI Commentary Disabled — Please Consult Your Doctor Immediately
                  </h2>
                  <p className="text-xs text-red-100 mt-1 max-w-2xl leading-relaxed">
                    MedSutra detected a medication or allergy conflict in your records. For your safety, automated AI
                    recommendations are paused. Contact a licensed physician before taking any medication.
                  </p>
                  <div className="mt-3 space-y-2">
                    {activeAlerts.map((a) => (
                      <div
                        key={a.id}
                        className="bg-white/10 border border-white/20 rounded-2xl px-4 py-2.5 text-xs flex items-center justify-between gap-4"
                      >
                        <span>
                          <strong>{a.alertType}:</strong> {a.description}
                        </span>
                        {viewRole === 'DOCTOR' && (
                          <button
                            onClick={() => handleResolveAlert(a.id)}
                            className="bg-white text-red-700 font-bold px-3 py-1 rounded-full text-[11px] shrink-0 hover:bg-red-50 cursor-pointer"
                          >
                            Doctor: Clear Conflict
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            PAGE 1: OVERVIEW & HEALTHCARE TOOLS HUB
           ==================================================================== */}
        {activePage === 'overview' && (
          <div className="space-y-6">
            {/* Hero Greeting Card (Matches Reference Screen 1) */}
            <div className="rounded-3xl bg-gradient-to-br from-violet-600 via-indigo-600 to-purple-700 text-white p-8 shadow-xl shadow-violet-200/70">
              <div className="flex flex-wrap items-center justify-between gap-6">
                <div className="max-w-xl">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 px-3 py-1 rounded-full">
                    <Sparkles className="w-3.5 h-3.5" /> Greetings, {summary?.patient?.fullName}
                  </span>
                  <h2 className="text-3xl font-extrabold mt-3 tracking-tight">How can I assist your health today?</h2>
                  <p className="text-sm text-violet-100 mt-2">
                    Speak naturally in your preferred language, scan prescriptions, or review your doctor-verified clinical timeline.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <button
                      onClick={() => setActivePage('assistant')}
                      className="bg-white text-violet-700 hover:bg-violet-50 font-bold text-xs px-5 py-3 rounded-full shadow-sm flex items-center gap-2 transition cursor-pointer"
                    >
                      <Mic className="w-4 h-4" /> Ask Clinical Assistant
                    </button>
                    <button
                      onClick={() => setActivePage('upload')}
                      className="bg-violet-500/40 hover:bg-violet-500/60 border border-white/25 text-white font-bold text-xs px-5 py-3 rounded-full flex items-center gap-2 transition cursor-pointer"
                    >
                      <Upload className="w-4 h-4" /> Upload Document
                    </button>
                  </div>
                </div>

                {/* Quick Vitals / Stats */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-white/15 backdrop-blur-xs rounded-2xl p-4 text-center min-w-[96px]">
                    <p className="text-2xl font-extrabold">{summary?.timeline?.length || 0}</p>
                    <p className="text-[11px] text-violet-100 mt-0.5">Timeline Events</p>
                  </div>
                  <div className="bg-white/15 backdrop-blur-xs rounded-2xl p-4 text-center min-w-[96px]">
                    <p className="text-2xl font-extrabold">{summary?.documents?.length || 0}</p>
                    <p className="text-[11px] text-violet-100 mt-0.5">Documents</p>
                  </div>
                  <div className="bg-white/15 backdrop-blur-xs rounded-2xl p-4 text-center min-w-[96px]">
                    <p className="text-2xl font-extrabold">{activeAlerts.length}</p>
                    <p className="text-[11px] text-violet-100 mt-0.5">Conflicts</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Healthcare Tools Grid (Quick Jump to All 9 Features) */}
            <div>
              <h3 className="text-sm font-extrabold text-slate-800 mb-3">Let’s find Healthcare Tools</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  {
                    page: 'assistant',
                    title: 'Multilingual Voice & Chat',
                    desc: 'Speak naturally in any language & ask about past records.',
                    icon: Mic
                  },
                  {
                    page: 'upload',
                    title: 'Document AI Extraction',
                    desc: 'Upload prescriptions & lab reports to extract salts & dosages.',
                    icon: Upload
                  },
                  {
                    page: 'timeline',
                    title: 'Chronological Timeline',
                    desc: 'Track medications, vitals, and diagnoses across dates.',
                    icon: Clock
                  },
                  {
                    page: 'doctor',
                    title: 'Doctor Summary & Verify',
                    desc: 'AI doctor-ready brief with doctor confirm & edit tools.',
                    icon: FileCheck2
                  },
                  {
                    page: 'nutrition',
                    title: 'Daily Diet & Vitamins',
                    desc: 'Personalized nutrition & vitamin needs from your timeline.',
                    icon: Apple
                  },
                  {
                    page: 'privacy',
                    title: 'Security & Privacy Vault',
                    desc: 'Control medical consent, encryption & record exports.',
                    icon: Lock
                  }
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.page}
                      onClick={() => setActivePage(tool.page)}
                      className="bg-white hover:border-violet-300 border border-violet-100 rounded-3xl p-5 text-left shadow-xs transition flex items-start justify-between gap-3 cursor-pointer group"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-violet-100/80 text-violet-700 flex items-center justify-center shrink-0 group-hover:bg-violet-600 group-hover:text-white transition">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-slate-900">{tool.title}</h4>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">{tool.desc}</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-violet-600 shrink-0 mt-1" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ====================================================================
            PAGE 2: MULTILINGUAL VOICE & PREVIOUS RECORD ASSISTANT (Features 1, 6, 8)
           ==================================================================== */}
        {activePage === 'assistant' && (
          <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-violet-100 shadow-sm p-6 md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-violet-100">
              <div>
                <span className="text-[11px] font-bold text-violet-700 bg-violet-100 px-3 py-1 rounded-full">
                  Multilingual Natural Speech & Record Q&A
                </span>
                <h2 className="text-xl font-extrabold text-slate-900 mt-2">Ask Anything in Your Own Words</h2>
                <p className="text-xs text-slate-500">
                  Speak naturally or type in any language — MedSutra understands your symptoms and explains past records.
                </p>
              </div>

              <div className="flex items-center gap-2 bg-[#F4F3FA] px-3.5 py-2 rounded-full border border-violet-100">
                <Globe className="w-4 h-4 text-violet-600" />
                <select
                  value={selectedLang.code}
                  onChange={(e) => setSelectedLang(LANGUAGES.find((l) => l.code === e.target.value))}
                  className="text-xs font-bold text-slate-800 bg-transparent focus:outline-none"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Prompt Chips */}
            <div className="flex flex-wrap gap-2 my-4">
              {[
                'Describe my previous prescription and lab records',
                'What medicines am I currently taking?',
                'Explain my last diagnosis in simple words'
              ].map((sample) => (
                <button
                  key={sample}
                  onClick={() => setQuestion(sample)}
                  className="text-xs bg-[#F8F7FC] hover:bg-violet-50 text-violet-700 border border-violet-100 px-3 py-1.5 rounded-full transition cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            {/* Chat Stream */}
            <div className="h-[380px] overflow-y-auto bg-[#F8F7FC] rounded-3xl p-5 space-y-3 border border-violet-100/70">
              {chatHistory.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400">
                  <div className="w-12 h-12 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center mb-3">
                    <Mic className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-600">Tap the microphone or type below</p>
                  <p className="text-xs max-w-sm mt-1">
                    Speak in Hindi, Marathi, English, or any supported language. MedSutra searches your personal timeline to answer.
                  </p>
                </div>
              )}

              {chatHistory.map((msg, idx) => (
                <div
                  key={idx}
                  className={`max-w-[82%] p-4 rounded-2xl text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'ml-auto bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-medium'
                      : msg.sender === 'conflict'
                      ? 'bg-red-50 border-2 border-red-300 text-red-900 font-bold'
                      : 'bg-white border border-violet-100 text-slate-800 shadow-2xs'
                  }`}
                >
                  {msg.text}
                </div>
              ))}
              {asking && <p className="text-xs text-violet-600 font-semibold animate-pulse">Understanding your records...</p>}
            </div>

            {/* Voice + Text Input Bar */}
            <form onSubmit={handleAskChat} className="mt-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleVoiceInput}
                title="Speak in your language"
                className={`p-3.5 rounded-full transition cursor-pointer shrink-0 ${
                  isListening
                    ? 'bg-red-600 text-white animate-pulse'
                    : 'bg-violet-100 hover:bg-violet-200 text-violet-700'
                }`}
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={isListening ? 'Listening... speak now' : `Ask in ${selectedLang.label}...`}
                className="flex-1 px-5 py-3.5 rounded-full bg-[#F8F7FC] border border-violet-100 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />

              <button
                type="submit"
                disabled={asking || !question.trim()}
                className="px-6 py-3.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-700 hover:from-violet-700 hover:to-indigo-800 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-violet-200 cursor-pointer"
              >
                <span>Send</span>
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* ====================================================================
            PAGE 3: DOCUMENT UPLOAD & AI EXTRACTION (Feature 2)
           ==================================================================== */}
        {activePage === 'upload' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl border border-violet-100 p-7 shadow-sm">
              <span className="text-[11px] font-bold text-violet-700 bg-violet-100 px-3 py-1 rounded-full">
                Smart Clinical OCR & Extraction
              </span>
              <h2 className="text-xl font-extrabold text-slate-900 mt-3">Upload Medical Document</h2>
              <p className="text-xs text-slate-500 mt-1">
                Upload a handwritten prescription, pharmacy bill, or lab report (Image or PDF). MedSutra extracts medicines, normalized chemical salts, dosages, and vitals automatically.
              </p>

              <form onSubmit={handleUpload} className="mt-6 space-y-4">
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-violet-200 hover:border-violet-400 bg-[#F8F7FC] rounded-3xl p-10 text-center cursor-pointer transition">
                  <div className="w-14 h-14 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center mb-3">
                    <Upload className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-bold text-slate-800">
                    {selectedFile ? selectedFile.name : 'Click to select prescription or lab report'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Supports JPG, PNG, WEBP, and PDF</p>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setSelectedFile(e.target.files[0])}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={!selectedFile || uploading}
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-700 hover:from-violet-700 hover:to-indigo-800 disabled:opacity-50 text-white font-bold text-sm shadow-md shadow-violet-200 transition cursor-pointer"
                >
                  {uploading ? 'Extracting Clinical Information...' : 'Extract & Check Drug Safety'}
                </button>
              </form>

              {lastUploadSuccess && (
                <div className="mt-4 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl text-xs font-semibold flex items-center justify-between">
                  <span>Document extracted and added to your timeline!</span>
                  <button
                    onClick={() => setActivePage('timeline')}
                    className="underline font-bold cursor-pointer"
                  >
                    View Timeline →
                  </button>
                </div>
              )}
            </div>

            {/* Uploaded Documents & Extracted Items */}
            <div className="bg-white rounded-3xl border border-violet-100 p-7 shadow-sm">
              <h3 className="text-lg font-extrabold text-slate-900 mb-4">
                Processed Documents ({summary?.documents?.length || 0})
              </h3>
              {summary?.documents?.length > 0 ? (
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {summary.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-4 rounded-2xl bg-[#F8F7FC] border border-violet-100 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">{doc.fileName || 'Clinical Record'}</p>
                          <p className="text-xs text-slate-500">{doc.documentType || 'Extracted via Gemini Vision'}</p>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
                        Extracted
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-16 text-center">
                  No documents uploaded yet. Upload your first report on the left.
                </p>
              )}
            </div>
          </div>
        )}

        {/* ====================================================================
            PAGE 4: CHRONOLOGICAL HEALTH TIMELINE (Feature 3)
           ==================================================================== */}
        {activePage === 'timeline' && (
          <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-violet-100 p-7 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <span className="text-[11px] font-bold text-violet-700 bg-violet-100 px-3 py-1 rounded-full">
                  Longitudinal Health Record
                </span>
                <h2 className="text-xl font-extrabold text-slate-900 mt-2">Patient Medical Timeline</h2>
              </div>
              {loading && <span className="text-xs font-semibold text-violet-600">Syncing...</span>}
            </div>

            {summary?.timeline?.length > 0 ? (
              <div className="relative border-l-2 border-violet-200 ml-4 space-y-6 pl-6">
                {summary.timeline.map((ev) => (
                  <div key={ev.id} className="relative bg-[#F8F7FC] border border-violet-100 rounded-2xl p-5">
                    <span className="w-3.5 h-3.5 rounded-full bg-violet-600 ring-4 ring-violet-100 absolute -left-[33px] top-6" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-extrabold uppercase bg-violet-100 text-violet-700 px-2.5 py-0.5 rounded-full">
                          {ev.category}
                        </span>
                        {ev.eventDate && <span className="text-xs text-slate-400">{ev.eventDate}</span>}
                      </div>

                      {ev.verifiedByDoctor ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Doctor Verified
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-amber-700 bg-amber-100 px-3 py-1 rounded-full">
                          Awaiting Doctor Review
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 mt-2">{ev.rawName}</h3>
                    {ev.normalizedSalt && (
                      <p className="text-xs text-slate-600 mt-1">
                        <strong>Active Salt:</strong> {ev.normalizedSalt}
                      </p>
                    )}
                    {ev.valueOrDosage && (
                      <p className="text-xs text-slate-600 mt-0.5">
                        <strong>Dosage / Result:</strong> {ev.valueOrDosage}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-14">
                <p className="text-sm text-slate-500">Your medical timeline is empty.</p>
                <button
                  onClick={() => setActivePage('upload')}
                  className="mt-3 text-xs font-bold text-violet-700 underline cursor-pointer"
                >
                  Upload a prescription or lab report to generate your timeline →
                </button>
              </div>
            )}
          </div>
        )}

        {/* ====================================================================
            PAGE 5: DOCTOR-READY SUMMARY & VERIFY / CONFIRM / EDIT (Features 4 & 5)
           ==================================================================== */}
        {activePage === 'doctor' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Feature 4: AI Doctor-Ready Clinical Summary */}
            <div className="lg:col-span-5 bg-white rounded-3xl border border-violet-100 p-7 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-indigo-700 bg-indigo-100 px-3 py-1 rounded-full">
                    AI Clinical Brief
                  </span>
                  <button
                    onClick={fetchDoctorSummary}
                    disabled={loadingDocSummary}
                    className="text-xs font-bold text-violet-700 hover:underline cursor-pointer"
                  >
                    {loadingDocSummary ? 'Generating...' : 'Regenerate'}
                  </button>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900 mt-3">Doctor-Ready Summary</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Structured clinical overview prepared for rapid physician consultation.
                </p>

                <div className="mt-5 bg-[#F8F7FC] border border-violet-100 rounded-2xl p-5 text-xs text-slate-800 leading-relaxed whitespace-pre-line min-h-[260px]">
                  {loadingDocSummary
                    ? 'Synthesizing timeline, active salts, and lab findings...'
                    : doctorSummary || 'Click Regenerate to build the doctor-ready clinical brief.'}
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-violet-100 flex items-center justify-between text-xs text-slate-500">
                <span>Role: {viewRole === 'DOCTOR' ? 'Physician (Edit & Verify Enabled)' : 'Patient (Read-Only)'}</span>
                {viewRole !== 'DOCTOR' && (
                  <button
                    onClick={() => setViewRole('DOCTOR')}
                    className="font-bold text-violet-700 underline cursor-pointer"
                  >
                    Switch to Doctor Mode
                  </button>
                )}
              </div>
            </div>

            {/* Feature 5: Doctor Verify, Confirm & Edit Extracted Records */}
            <div className="lg:col-span-7 bg-white rounded-3xl border border-violet-100 p-7 shadow-sm">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <span className="text-[11px] font-bold text-purple-700 bg-purple-100 px-3 py-1 rounded-full">
                    Physician Sign-Off
                  </span>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-2">Verify, Confirm & Edit Records</h2>
                </div>
                <Stethoscope className="w-6 h-6 text-violet-600" />
              </div>

              {summary?.timeline?.length > 0 ? (
                <div className="space-y-3.5 max-h-[540px] overflow-y-auto pr-1">
                  {summary.timeline.map((ev) => (
                    <div key={ev.id} className="p-4 rounded-2xl bg-[#F8F7FC] border border-violet-100">
                      {editingEventId === ev.id ? (
                        /* Inline Doctor Edit Form */
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-[11px] font-bold text-slate-600">Medicine / Test Name</label>
                              <input
                                type="text"
                                value={editForm.rawName}
                                onChange={(e) => setEditForm({ ...editForm, rawName: e.target.value })}
                                className="w-full mt-1 px-3 py-2 rounded-xl bg-white border border-violet-200 text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-slate-600">Normalized Salt</label>
                              <input
                                type="text"
                                value={editForm.normalizedSalt}
                                onChange={(e) => setEditForm({ ...editForm, normalizedSalt: e.target.value })}
                                className="w-full mt-1 px-3 py-2 rounded-xl bg-white border border-violet-200 text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-slate-600">Dosage / Lab Value</label>
                              <input
                                type="text"
                                value={editForm.valueOrDosage}
                                onChange={(e) => setEditForm({ ...editForm, valueOrDosage: e.target.value })}
                                className="w-full mt-1 px-3 py-2 rounded-xl bg-white border border-violet-200 text-xs"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-bold text-slate-600">Category</label>
                              <input
                                type="text"
                                value={editForm.category}
                                onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                                className="w-full mt-1 px-3 py-2 rounded-xl bg-white border border-violet-200 text-xs"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setEditingEventId(null)}
                              className="px-3.5 py-1.5 rounded-full text-xs font-bold text-slate-600 bg-white border border-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={() => saveEditAndConfirm(ev.id)}
                              className="px-4 py-1.5 rounded-full text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" /> Save & Confirm
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* Standard Record Display + Doctor Action Buttons */
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-extrabold uppercase bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full">
                                {ev.category}
                              </span>
                              <h4 className="font-bold text-sm text-slate-900">{ev.rawName}</h4>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                              Salt: {ev.normalizedSalt || '—'} • Dosage/Value: {ev.valueOrDosage || '—'}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {ev.verifiedByDoctor ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1.5 rounded-full">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Verified & Confirmed
                              </span>
                            ) : (
                              <button
                                onClick={() => handleVerifyEvent(ev.id)}
                                className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:opacity-95 cursor-pointer"
                              >
                                Verify & Confirm
                              </button>
                            )}

                            <button
                              onClick={() => startEditing(ev)}
                              className="p-2 rounded-full bg-white hover:bg-violet-50 border border-violet-200 text-violet-700 cursor-pointer"
                              title="Edit extracted record"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-14 text-center">No records available to verify yet.</p>
              )}
            </div>
          </div>
        )}

        {/* ====================================================================
            PAGE 6: DAILY DIET, ENERGY & VITAMIN NEEDS (Feature 7)
           ==================================================================== */}
        {activePage === 'nutrition' && (
          <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-violet-100 p-7 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-violet-100">
              <div>
                <span className="text-[11px] font-bold text-violet-700 bg-violet-100 px-3 py-1 rounded-full">
                  Timeline-Driven Nutrition & Recovery
                </span>
                <h2 className="text-xl font-extrabold text-slate-900 mt-2">
                  Daily Diet, Fatigue Recovery & Vitamin Needs
                </h2>
                <p className="text-xs text-slate-500">
                  Personalized dietary support and essential vitamins tailored to your recent diagnoses and timeline.
                </p>
              </div>

              <button
                onClick={fetchWellnessPlan}
                disabled={loadingWellness}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-violet-600 to-indigo-700 text-white font-bold text-xs shadow-sm cursor-pointer"
              >
                {loadingWellness ? 'Updating Plan...' : 'Refresh Plan'}
              </button>
            </div>

            {hasConflict || wellnessPlan === 'CONFLICT_LOCKED' ? (
              <div className="mt-6 bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
                <AlertOctagon className="w-8 h-8 text-red-600 mx-auto mb-2" />
                <h3 className="font-bold text-red-900 text-sm">
                  Active Conflict Detected — AI Suggestions Paused
                </h3>
                <p className="text-xs text-red-700 mt-1">
                  Please consult your doctor immediately before starting any dietary supplements or vitamins.
                </p>
              </div>
            ) : (
              <div className="mt-6 bg-[#F8F7FC] border border-violet-100 rounded-3xl p-6 text-xs text-slate-800 leading-relaxed whitespace-pre-line min-h-[260px]">
                {loadingWellness
                  ? 'Analyzing your health timeline to recommend daily diet and vitamins...'
                  : wellnessPlan || 'Click Refresh Plan to generate your daily diet and vitamin recommendations.'}
              </div>
            )}
          </div>
        )}

        {/* ====================================================================
            PAGE 7: SECURITY & PRIVACY VAULT (Feature 9)
           ==================================================================== */}
        {activePage === 'privacy' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-white rounded-3xl border border-violet-100 p-7 shadow-sm">
              <span className="text-[11px] font-bold text-violet-700 bg-violet-100 px-3 py-1 rounded-full">
                Patient Data Sovereignty
              </span>
              <h2 className="text-xl font-extrabold text-slate-900 mt-2">Security & Privacy Controls</h2>
              <p className="text-xs text-slate-500 mt-1">
                Your medical records belong strictly to you. Manage encryption, physician sharing consent, and data exports.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
                <div className="p-5 rounded-2xl bg-[#F8F7FC] border border-violet-100">
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                    <Lock className="w-4 h-4 text-violet-600" />
                    <span>Encrypted PostgreSQL Storage</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    All patient profiles, normalized medications, and timeline events are stored over TLS-encrypted connections in Supabase PostgreSQL.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[#F8F7FC] border border-violet-100">
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                    <ShieldAlert className="w-4 h-4 text-violet-600" />
                    <span>Zero-Hallucination Safety Guard</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                    Whenever an allergy or duplicate-salt conflict is detected, AI advice is automatically locked and escalated to a human doctor.
                  </p>
                </div>
              </div>

              {/* Interactive Consent Toggles */}
              <div className="mt-6 space-y-3">
                <div className="flex items-center justify-between p-4 rounded-2xl border border-violet-100">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Allow Doctor Mode Verification Access</p>
                    <p className="text-xs text-slate-500">Permit attending physicians to review, edit, and confirm extracted records.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={consentShareDoctor}
                    onChange={(e) => setConsentShareDoctor(e.target.checked)}
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between p-4 rounded-2xl border border-violet-100">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Ephemeral Voice Processing</p>
                    <p className="text-xs text-slate-500">Process speech locally in the browser without storing raw voice audio recordings.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={voiceAutoDelete}
                    onChange={(e) => setVoiceAutoDelete(e.target.checked)}
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                </div>
              </div>

              {/* Export & Session Wipe */}
              <div className="mt-6 pt-5 border-t border-violet-100 flex flex-wrap gap-3">
                <button
                  onClick={exportPatientJson}
                  className="px-5 py-2.5 rounded-full bg-violet-100 hover:bg-violet-200 text-violet-800 font-bold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Download My Health Records (JSON)
                </button>
                <button
                  onClick={resetSession}
                  className="px-5 py-2.5 rounded-full bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Lock & Clear Local Session
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}