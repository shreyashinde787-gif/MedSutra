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
  ChevronRight,
  Pill,
  FlaskConical,
  HeartPulse,
  Heart,
  Calendar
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

const SIDEBAR_ITEMS = [
  { id: 'overview', label: 'Overview & Alerts', icon: Activity },
  { id: 'assistant', label: 'Voice & Records AI', icon: Mic },
  { id: 'upload', label: 'Upload & Extract', icon: Upload },
  { id: 'timeline', label: 'Health Timeline', icon: Clock },
  { id: 'doctor', label: 'Doctor Summary & Verify', icon: FileCheck2 },
  { id: 'nutrition', label: 'Daily Diet & Vitamins', icon: Apple }
];

// Logo-harmonized clinical teal/cyan/navy/coral infographic palette
const TIMELINE_PALETTE = [
  { ring: 'border-[#0E8A9D]', dot: 'bg-[#0E8A9D]', text: 'text-[#0B3B5B]', arc: 'border-t-[#0E8A9D] border-r-[#0E8A9D]' },
  { ring: 'border-[#14B8A6]', dot: 'bg-[#14B8A6]', text: 'text-[#0F766E]', arc: 'border-b-[#14B8A6] border-l-[#14B8A6]' },
  { ring: 'border-[#0284C7]', dot: 'bg-[#0284C7]', text: 'text-[#0369A1]', arc: 'border-t-[#0284C7] border-r-[#0284C7]' },
  { ring: 'border-[#0B3B5B]', dot: 'bg-[#0B3B5B]', text: 'text-[#0B3B5B]', arc: 'border-b-[#0B3B5B] border-l-[#0B3B5B]' },
  { ring: 'border-[#059669]', dot: 'bg-[#059669]', text: 'text-[#047857]', arc: 'border-t-[#059669] border-r-[#059669]' },
  { ring: 'border-[#0891B2]', dot: 'bg-[#0891B2]', text: 'text-[#0E7490]', arc: 'border-b-[#0891B2] border-l-[#0891B2]' }
];

export default function App() {
  // 4.5-second pumping heart splash screen before dashboard
  const [showSplash, setShowSplash] = useState(true);

  const [activePage, setActivePage] = useState('overview');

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

  // Voice + Multilingual Chat
  const [selectedLang, setSelectedLang] = useState(LANGUAGES[0]);
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [asking, setAsking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  // Upload & Extraction
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [lastUploadSuccess, setLastUploadSuccess] = useState(false);

  // Doctor Summary + Edit/Confirm
  const [doctorSummary, setDoctorSummary] = useState('');
  const [loadingDocSummary, setLoadingDocSummary] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [editForm, setEditForm] = useState({ rawName: '', normalizedSalt: '', valueOrDosage: '', category: '' });

  // Daily Diet & Vitamins
  const [wellnessPlan, setWellnessPlan] = useState('');
  const [loadingWellness, setLoadingWellness] = useState(false);

  const activeAlerts = summary?.alerts || [];
  const hasConflict = activeAlerts.length > 0;

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 4500); // 4.5 seconds (strictly under 5 seconds)
    return () => clearTimeout(timer);
  }, []);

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

  const toggleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setErrorMsg('Voice input is not supported in this browser. Please use Chrome/Edge or type below.');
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

  const handleAskChat = async (e) => {
    e.preventDefault();
    if (!question.trim() || !patientId) return;

    const currentQ = question;
    setQuestion('');
    setChatHistory((prev) => [...prev, { sender: 'user', text: currentQ }]);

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
      if (!res.ok) throw new Error(await parseError(res, 'Document upload & AI extraction failed'));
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

  const resetSession = () => {
    localStorage.removeItem('medsutra_patient_id');
    setPatientId('');
    setSummary(null);
    setChatHistory([]);
    fetchPatients();
  };

  const getCategoryIcon = (category) => {
    const upper = (category || '').toUpperCase();
    if (upper.includes('LAB')) return FlaskConical;
    if (upper.includes('DIAG') || upper.includes('VITAL')) return HeartPulse;
    return Pill;
  };

  // ============================================================================
  // 4.5-SECOND PUMPING HEART SPLASH SCREEN (STRICTLY UNDER 5 SECONDS)
  // ============================================================================
  if (showSplash) {
    return (
      <div className="fixed inset-0 z-50 bg-gradient-to-br from-[#07263B] via-[#0B3B5B] to-[#0E7490] flex flex-col items-center justify-center text-white animate-splash-exit px-6">
        {/* Ambient Teal Pulse Ring */}
        <div className="relative flex items-center justify-center">
          <div className="absolute w-44 h-44 rounded-full bg-teal-400/15 animate-ping" />
          <div className="absolute w-36 h-36 rounded-full border border-cyan-300/30" />

          {/* Pumping Heart Container */}
          <div className="relative w-28 h-28 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-2xl">
            <Heart className="w-16 h-16 text-rose-400 fill-rose-500 animate-heart-pump drop-shadow-[0_0_18px_rgba(244,63,94,0.65)]" />
          </div>
        </div>

        {/* Live ECG Pulse Line */}
        <svg viewBox="0 0 260 48" className="w-64 h-12 mt-6 overflow-visible">
          <path
            d="M0 24 L65 24 L78 10 L92 38 L108 4 L124 44 L138 24 L260 24"
            fill="none"
            stroke="#2DD4BF"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-ecg-line"
          />
        </svg>

        {/* Brand Identity */}
        <div className="mt-3 flex items-center gap-3">
          <img
            src="/medsutra-logo.png"
            alt="MedSutra Logo"
            className="w-10 h-10 object-contain rounded-xl bg-white p-1 shadow-md"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
          <div className="text-left">
            <h1 className="text-2xl font-extrabold tracking-tight text-white">MedSutra</h1>
            <p className="text-xs text-cyan-200 font-medium">Weaving Safe Clinical Intelligence</p>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // ONBOARDING / WELCOME SCREEN
  // ============================================================================
  if (!patientId) {
    return (
      <div className="min-h-screen bg-[#F0F7FA] text-slate-900 font-sans flex flex-col justify-between">
        <header className="max-w-6xl w-full mx-auto px-6 py-6 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <img
              src="/medsutra-logo.png"
              alt="MedSutra Logo"
              className="w-12 h-12 object-contain rounded-2xl bg-white p-1.5 shadow-md border border-teal-100"
            />
            <div>
              <span className="text-xl font-extrabold tracking-tight text-[#0B3B5B]">MedSutra</span>
              <p className="text-xs text-[#0E8A9D] font-semibold">Clinical Intelligence & Patient Safety</p>
            </div>
          </div>
        </header>

        <main className="max-w-6xl w-full mx-auto px-6 py-6 space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-3xl p-7 border border-teal-100/80 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
                  <Sparkles className="w-3.5 h-3.5" /> Discover
                </span>
                <h2 className="text-2xl font-extrabold text-[#0B3B5B] mt-4 leading-snug">
                  Clinical knowledge, structured cleanly.
                </h2>
                <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                  Upload prescriptions and lab reports to build an instant chronological health timeline.
                </p>
              </div>
              <div className="mt-6 h-2 rounded-full bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] w-20" />
            </div>

            <div className="bg-white rounded-3xl p-7 border border-teal-100/80 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-800 bg-cyan-50 px-3 py-1 rounded-full">
                  <Mic className="w-3.5 h-3.5" /> Ask
                </span>
                <h2 className="text-2xl font-extrabold text-[#0B3B5B] mt-4 leading-snug">
                  Speak naturally in your own language.
                </h2>
                <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                  Talk or type in English, Hindi, Marathi, or regional languages to review past records and daily care.
                </p>
              </div>
              <div className="mt-6 h-2 rounded-full bg-gradient-to-r from-[#0E8A9D] to-teal-500 w-20" />
            </div>

            <div className="bg-white rounded-3xl p-7 border border-teal-100/80 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full">
                  <FileCheck2 className="w-3.5 h-3.5" /> Verify
                </span>
                <h2 className="text-2xl font-extrabold text-[#0B3B5B] mt-4 leading-snug">
                  Doctor-verified safety & conflict guard.
                </h2>
                <p className="text-sm text-slate-500 mt-2 leading-relaxed">
                  Doctors confirm and edit AI summaries, while conflicts trigger immediate doctor consultation alerts.
                </p>
              </div>
              <div className="mt-6 h-2 rounded-full bg-gradient-to-r from-teal-500 to-[#0B3B5B] w-20" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-3xl p-7 border border-teal-100/80 shadow-sm">
              <div className="flex items-center gap-2.5 font-bold text-[#0B3B5B] mb-4">
                <Users className="w-5 h-5 text-[#0E8A9D]" />
                <h3>Continue with Existing Patient ({patients.length})</h3>
              </div>
              {patients.length > 0 ? (
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {patients.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => selectPatient(p.id)}
                      className="w-full flex items-center justify-between p-4 rounded-2xl bg-[#F4FAFC] hover:bg-teal-50 border border-teal-100 transition text-left cursor-pointer group"
                    >
                      <div>
                        <p className="font-bold text-[#0B3B5B] text-sm">{p.fullName}</p>
                        <p className="text-xs text-slate-500">{p.email}</p>
                        {p.knownAllergies?.length > 0 && (
                          <p className="text-[11px] font-semibold text-[#0E8A9D] mt-1">
                            Allergies: {p.knownAllergies.join(', ')}
                          </p>
                        )}
                      </div>
                      <span className="w-9 h-9 rounded-full bg-white border border-teal-100 flex items-center justify-center text-[#0E8A9D] group-hover:bg-[#0E8A9D] group-hover:text-white transition">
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

            <div className="bg-white rounded-3xl p-7 border border-teal-100/80 shadow-sm">
              <div className="flex items-center gap-2.5 font-bold text-[#0B3B5B] mb-4">
                <UserPlus className="w-5 h-5 text-[#0E8A9D]" />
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
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F4FAFC] border border-teal-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E8A9D]"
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
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F4FAFC] border border-teal-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E8A9D]"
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
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F4FAFC] border border-teal-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E8A9D]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 rounded-full bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] hover:opacity-95 text-white font-bold text-sm shadow-md shadow-teal-200/60 flex items-center justify-center gap-2 transition cursor-pointer"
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
  // MAIN WORKSPACE WITH VERTICAL LEFT SIDEBAR & LOGO PALETTE
  // ============================================================================
  return (
    <div className="min-h-screen bg-[#F0F7FA] text-slate-900 font-sans flex">
      {/* Vertical Left Sidebar */}
      <aside className="w-64 bg-white border-r border-teal-100 flex flex-col justify-between p-5 shrink-0 sticky top-0 h-screen">
        <div>
          {/* Official Brand Logo */}
          <div className="flex items-center gap-3 px-2 pb-6 border-b border-teal-100">
            <img
              src="/medsutra-logo.png"
              alt="MedSutra Logo"
              className="w-11 h-11 object-contain rounded-2xl bg-[#F4FAFC] p-1 border border-teal-100 shadow-xs"
            />
            <div>
              <h1 className="font-extrabold text-base text-[#0B3B5B] leading-tight">MedSutra</h1>
              <p className="text-[11px] text-[#0E8A9D] font-semibold">Clinical Workspace</p>
            </div>
          </div>

          {/* Vertical Navigation Options */}
          <nav className="mt-6 space-y-1.5">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-xs font-bold transition cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] text-white shadow-md shadow-teal-200/60'
                      : 'text-slate-600 hover:bg-teal-50 hover:text-[#0B3B5B]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'overview' && hasConflict && (
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Patient Card & Switch Button */}
        <div className="bg-[#F4FAFC] border border-teal-100 rounded-2xl p-4">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E8A9D]">Active Patient</p>
          <p className="text-sm font-extrabold text-[#0B3B5B] truncate mt-0.5">
            {summary?.patient?.fullName || 'Loading...'}
          </p>
          {summary?.patient?.knownAllergies?.length > 0 && (
            <p className="text-[11px] text-rose-600 font-semibold truncate mt-1">
              Allergies: {summary.patient.knownAllergies.join(', ')}
            </p>
          )}
          <button
            onClick={resetSession}
            className="mt-3 w-full py-2 rounded-xl bg-white hover:bg-teal-50 text-[#0B3B5B] border border-teal-200 text-xs font-bold transition cursor-pointer"
          >
            Switch Patient
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Header */}
        <header className="bg-white/85 backdrop-blur-md border-b border-teal-100 px-8 py-4 flex items-center justify-between sticky top-0 z-10">
          <div>
            <h2 className="text-lg font-extrabold text-[#0B3B5B]">
              {SIDEBAR_ITEMS.find((i) => i.id === activePage)?.label}
            </h2>
            <p className="text-xs text-slate-500">
              Your medical resources, timeline & safety guard in one location
            </p>
          </div>
          {loading && (
            <span className="text-xs font-semibold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
              Syncing Records...
            </span>
          )}
        </header>

        <main className="p-8 max-w-6xl w-full mx-auto flex-1">
          {errorMsg && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-2xl text-xs font-medium flex items-center justify-between">
              <span>{errorMsg}</span>
              <button onClick={() => setErrorMsg('')} className="text-red-500 hover:text-red-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* CRITICAL CONFLICT BANNER */}
          {hasConflict && (
            <div className="mb-6 rounded-3xl bg-gradient-to-r from-red-600 to-rose-700 text-white p-6 shadow-lg shadow-red-200">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-2xl bg-white/15 shrink-0">
                  <AlertOctagon className="w-7 h-7 text-white" />
                </div>
                <div className="flex-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                    Critical Medical Conflict Detected
                  </span>
                  <h3 className="text-lg font-extrabold mt-1.5">
                    AI Commentary Disabled — Please Consult Your Doctor Immediately
                  </h3>
                  <p className="text-xs text-red-100 mt-1 leading-relaxed">
                    MedSutra detected a medication or allergy conflict in your records. Automated AI commentary is paused. Please consult your doctor immediately.
                  </p>
                  <div className="mt-3 space-y-2">
                    {activeAlerts.map((a) => (
                      <div
                        key={a.id}
                        className="bg-white/10 border border-white/20 rounded-2xl px-4 py-2.5 text-xs flex items-center justify-between gap-4"
                      >
                        <span>
                          <strong>{a.alertType}:</strong> {a.message || a.description}
                        </span>
                        <button
                          onClick={() => handleResolveAlert(a.id)}
                          className="bg-white text-red-700 font-bold px-3 py-1 rounded-full text-[11px] shrink-0 hover:bg-red-50 cursor-pointer"
                        >
                          Doctor Cleared Conflict
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ====================================================================
              PAGE 1: OVERVIEW & ALERTS
             ==================================================================== */}
          {activePage === 'overview' && (
            <div className="space-y-6">
              <div className="rounded-3xl bg-gradient-to-br from-[#07263B] via-[#0B3B5B] to-[#0E8A9D] text-white p-8 shadow-xl shadow-teal-200/50">
                <div className="flex flex-wrap items-center justify-between gap-6">
                  <div className="max-w-xl">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 px-3 py-1 rounded-full text-cyan-100">
                      <Sparkles className="w-3.5 h-3.5" /> Greetings, {summary?.patient?.fullName}
                    </span>
                    <h2 className="text-3xl font-extrabold mt-3 tracking-tight">How can I assist your health today?</h2>
                    <p className="text-sm text-cyan-100 mt-2">
                      Speak naturally in any language, scan prescriptions, or view your visual health timeline.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        onClick={() => setActivePage('assistant')}
                        className="bg-white text-[#0B3B5B] hover:bg-teal-50 font-bold text-xs px-5 py-3 rounded-full shadow-sm flex items-center gap-2 transition cursor-pointer"
                      >
                        <Mic className="w-4 h-4 text-[#0E8A9D]" /> Ask Clinical Assistant
                      </button>
                      <button
                        onClick={() => setActivePage('upload')}
                        className="bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs px-5 py-3 rounded-full flex items-center gap-2 transition cursor-pointer"
                      >
                        <Upload className="w-4 h-4" /> Upload Document
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-white/15 backdrop-blur-xs rounded-2xl p-4 text-center min-w-[96px]">
                      <p className="text-2xl font-extrabold">{summary?.timeline?.length || 0}</p>
                      <p className="text-[11px] text-cyan-100 mt-0.5">Timeline Events</p>
                    </div>
                    <div className="bg-white/15 backdrop-blur-xs rounded-2xl p-4 text-center min-w-[96px]">
                      <p className="text-2xl font-extrabold">{summary?.documents?.length || 0}</p>
                      <p className="text-[11px] text-cyan-100 mt-0.5">Documents</p>
                    </div>
                    <div className="bg-white/15 backdrop-blur-xs rounded-2xl p-4 text-center min-w-[96px]">
                      <p className="text-2xl font-extrabold">{activeAlerts.length}</p>
                      <p className="text-[11px] text-cyan-100 mt-0.5">Conflicts</p>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-extrabold text-[#0B3B5B] mb-3">Healthcare Tools</h3>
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
                      title: 'Visual Health Timeline',
                      desc: 'Infographic view of medications, vitals, and diagnoses.',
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
                    }
                  ].map((tool) => {
                    const Icon = tool.icon;
                    return (
                      <button
                        key={tool.page}
                        onClick={() => setActivePage(tool.page)}
                        className="bg-white hover:border-[#0E8A9D] border border-teal-100 rounded-3xl p-5 text-left shadow-xs transition flex items-start justify-between gap-3 cursor-pointer group"
                      >
                        <div className="flex items-start gap-3.5">
                          <div className="w-11 h-11 rounded-2xl bg-teal-50 text-[#0E8A9D] flex items-center justify-center shrink-0 group-hover:bg-gradient-to-br group-hover:from-[#0B3B5B] group-hover:to-[#0E8A9D] group-hover:text-white transition">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="font-bold text-sm text-[#0B3B5B]">{tool.title}</h4>
                            <p className="text-xs text-slate-500 mt-1 leading-relaxed">{tool.desc}</p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0E8A9D] shrink-0 mt-1" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ====================================================================
              PAGE 2: MULTILINGUAL VOICE & RECORDS AI
             ==================================================================== */}
          {activePage === 'assistant' && (
            <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-teal-100 shadow-sm p-6 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-teal-100">
                <div>
                  <span className="text-[11px] font-bold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
                    Multilingual Natural Speech & Record Q&A
                  </span>
                  <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-2">Ask Anything in Your Own Words</h2>
                  <p className="text-xs text-slate-500">
                    Speak naturally or type in any language — MedSutra understands your symptoms and explains past records.
                  </p>
                </div>

                <div className="flex items-center gap-2 bg-[#F4FAFC] px-3.5 py-2 rounded-full border border-teal-100">
                  <Globe className="w-4 h-4 text-[#0E8A9D]" />
                  <select
                    value={selectedLang.code}
                    onChange={(e) => setSelectedLang(LANGUAGES.find((l) => l.code === e.target.value))}
                    className="text-xs font-bold text-[#0B3B5B] bg-transparent focus:outline-none"
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 my-4">
                {[
                  'Describe my previous prescription and lab records',
                  'What medicines am I currently taking?',
                  'Explain my last diagnosis in simple words'
                ].map((sample) => (
                  <button
                    key={sample}
                    onClick={() => setQuestion(sample)}
                    className="text-xs bg-[#F4FAFC] hover:bg-teal-50 text-[#0B3B5B] border border-teal-100 px-3 py-1.5 rounded-full transition cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <div className="h-[380px] overflow-y-auto bg-[#F4FAFC] rounded-3xl p-5 space-y-3 border border-teal-100/70">
                {chatHistory.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center text-slate-400">
                    <div className="w-12 h-12 rounded-2xl bg-teal-100/70 text-[#0E8A9D] flex items-center justify-center mb-3">
                      <Mic className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-semibold text-[#0B3B5B]">Tap the microphone or type below</p>
                    <p className="text-xs max-w-sm mt-1">
                      Speak in Hindi, Marathi, English, or any supported language. MedSutra searches your personal timeline to answer.
                    </p>
                  </div>
                )}

                {chatHistory.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`max-w-[82%] p-4 rounded-2xl text-xs leading-relaxed whitespace-pre-line ${
                      msg.sender === 'user'
                        ? 'ml-auto bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] text-white font-medium'
                        : msg.sender === 'conflict'
                        ? 'bg-red-50 border-2 border-red-300 text-red-900 font-bold'
                        : 'bg-white border border-teal-100 text-slate-800 shadow-2xs'
                    }`}
                  >
                    {msg.text}
                  </div>
                ))}
                {asking && <p className="text-xs text-[#0E8A9D] font-semibold animate-pulse">Understanding your records...</p>}
              </div>

              <form onSubmit={handleAskChat} className="mt-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  title="Speak in your language"
                  className={`p-3.5 rounded-full transition cursor-pointer shrink-0 ${
                    isListening
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'bg-teal-100/80 hover:bg-teal-200 text-[#0B3B5B]'
                  }`}
                >
                  {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>

                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={isListening ? 'Listening... speak now' : `Ask in ${selectedLang.label}...`}
                  className="flex-1 px-5 py-3.5 rounded-full bg-[#F4FAFC] border border-teal-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E8A9D]"
                />

                <button
                  type="submit"
                  disabled={asking || !question.trim()}
                  className="px-6 py-3.5 rounded-full bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] hover:opacity-95 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-teal-200/60 cursor-pointer"
                >
                  <span>Send</span>
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {/* ====================================================================
              PAGE 3: UPLOAD & AI EXTRACTION
             ==================================================================== */}
          {activePage === 'upload' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-3xl border border-teal-100 p-7 shadow-sm">
                <span className="text-[11px] font-bold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
                  Smart Clinical OCR & Extraction
                </span>
                <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-3">Upload Medical Document</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Upload a prescription, pharmacy bill, or lab report (Image or PDF up to 25MB). Gemini extracts medicines, chemical salts, dosages, and vitals automatically.
                </p>

                <form onSubmit={handleUpload} className="mt-6 space-y-4">
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-teal-200 hover:border-[#0E8A9D] bg-[#F4FAFC] rounded-3xl p-10 text-center cursor-pointer transition">
                    <div className="w-14 h-14 rounded-2xl bg-teal-100/80 text-[#0B3B5B] flex items-center justify-center mb-3">
                      <Upload className="w-7 h-7" />
                    </div>
                    <p className="text-sm font-bold text-[#0B3B5B]">
                      {selectedFile ? selectedFile.name : 'Click to select prescription or lab report'}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">Supports JPG, PNG, WEBP, and PDF (up to 25MB)</p>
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
                    className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] hover:opacity-95 disabled:opacity-50 text-white font-bold text-sm shadow-md shadow-teal-200/60 transition cursor-pointer"
                  >
                    {uploading ? 'Extracting Clinical Information...' : 'Extract & Add to Timeline'}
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

              <div className="bg-white rounded-3xl border border-teal-100 p-7 shadow-sm">
                <h3 className="text-lg font-extrabold text-[#0B3B5B] mb-4">
                  Processed Documents ({summary?.documents?.length || 0})
                </h3>
                {summary?.documents?.length > 0 ? (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {summary.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="p-4 rounded-2xl bg-[#F4FAFC] border border-teal-100 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-teal-100/70 text-[#0B3B5B] flex items-center justify-center">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-[#0B3B5B]">{doc.fileName || 'Clinical Record'}</p>
                            <p className="text-xs text-slate-500">{doc.documentType || 'Extracted via Gemini'}</p>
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
              PAGE 4: INFOGRAPHIC WINDING S-CURVE HEALTH TIMELINE
             ==================================================================== */}
          {activePage === 'timeline' && (
            <div className="bg-white rounded-3xl border border-teal-100 p-8 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-8 border-b border-slate-100">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl border-2 border-teal-200 bg-[#F4FAFC] flex flex-col items-center justify-center text-[#0B3B5B]">
                    <Calendar className="w-4 h-4 text-[#0E8A9D] mb-0.5" />
                    <span className="text-base font-extrabold leading-none">
                      {summary?.timeline?.length || 0}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-2xl font-light tracking-widest uppercase text-slate-700">
                      TIMELINE <span className="font-extrabold text-[#0B3B5B]">INFOGRAPHICS</span>
                    </h2>
                    <p className="text-xs text-slate-400">
                      Chronological clinical milestones for {summary?.patient?.fullName}
                    </p>
                  </div>
                </div>
              </div>

              {summary?.timeline?.length > 0 ? (
                <div className="max-w-4xl mx-auto py-10">
                  {summary.timeline.map((ev, idx) => {
                    const color = TIMELINE_PALETTE[idx % TIMELINE_PALETTE.length];
                    const isEven = idx % 2 === 0;
                    const Icon = getCategoryIcon(ev.category);

                    return (
                      <div key={ev.id} className="relative grid grid-cols-1 md:grid-cols-11 items-center gap-4 mb-2">
                        <div className={`md:col-span-4 ${isEven ? 'md:text-right order-2 md:order-1' : 'order-2 md:order-1'}`}>
                          {!isEven ? (
                            <div className="md:text-right p-4 rounded-2xl bg-[#F4FAFC] border border-teal-100/80 hover:shadow-sm transition">
                              <span className={`text-xs font-extrabold uppercase tracking-wide ${color.text}`}>
                                {ev.rawName}
                              </span>
                              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                {ev.normalizedSalt ? `Salt: ${ev.normalizedSalt} • ` : ''}
                                {ev.valueOrDosage || ev.category}
                              </p>
                              <div className="mt-2 flex md:justify-end">
                                {ev.verifiedByDoctor ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                                    <CheckCircle2 className="w-3 h-3" /> Verified
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-semibold text-slate-400">Pending Review</span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="hidden md:flex justify-end pr-4">
                              <div className="w-12 h-12 rounded-full border border-teal-100 bg-[#F4FAFC] flex items-center justify-center text-[#0E8A9D]">
                                <Icon className="w-5 h-5" />
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="md:col-span-3 flex flex-col items-center justify-center relative py-4 order-1 md:order-2">
                          <div
                            className={`w-28 h-24 rounded-full border-[10px] border-transparent ${color.arc} flex items-center justify-center relative`}
                          >
                            <span className="text-sm font-extrabold text-[#0B3B5B]">
                              {ev.eventDate || 'Recent'}
                            </span>
                            <div
                              className={`w-8 h-8 rounded-full bg-white border-4 ${color.ring} shadow-md flex items-center justify-center absolute ${
                                isEven ? '-top-3 -left-1' : '-top-3 -right-1'
                              }`}
                            >
                              <div className={`w-2.5 h-2.5 rounded-full ${color.dot}`} />
                            </div>
                          </div>
                        </div>

                        <div className="md:col-span-4 order-3">
                          {isEven ? (
                            <div className="p-4 rounded-2xl bg-[#F4FAFC] border border-teal-100/80 hover:shadow-sm transition">
                              <span className={`text-xs font-extrabold uppercase tracking-wide ${color.text}`}>
                                {ev.rawName}
                              </span>
                              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                {ev.normalizedSalt ? `Salt: ${ev.normalizedSalt} • ` : ''}
                                {ev.valueOrDosage || ev.category}
                              </p>
                              <div className="mt-2">
                                {ev.verifiedByDoctor ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                                    <CheckCircle2 className="w-3 h-3" /> Verified
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-semibold text-slate-400">Pending Review</span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="hidden md:flex justify-start pl-4">
                              <div className="w-12 h-12 rounded-full border border-teal-100 bg-[#F4FAFC] flex items-center justify-center text-[#0E8A9D]">
                                <Icon className="w-5 h-5" />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-16">
                  <p className="text-sm text-slate-500">No timeline entries yet.</p>
                  <button
                    onClick={() => setActivePage('upload')}
                    className="mt-3 text-xs font-bold text-[#0E8A9D] underline cursor-pointer"
                  >
                    Upload a prescription or lab report to build your timeline →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ====================================================================
              PAGE 5: DOCTOR-READY SUMMARY & VERIFY / CONFIRM / EDIT
             ==================================================================== */}
          {activePage === 'doctor' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white rounded-3xl border border-teal-100 p-7 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#0B3B5B] bg-teal-50 px-3 py-1 rounded-full">
                      AI Clinical Brief
                    </span>
                    <button
                      onClick={fetchDoctorSummary}
                      disabled={loadingDocSummary}
                      className="text-xs font-bold text-[#0E8A9D] hover:underline cursor-pointer"
                    >
                      {loadingDocSummary ? 'Generating...' : 'Regenerate'}
                    </button>
                  </div>
                  <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-3">Doctor-Ready Summary</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Structured clinical overview prepared for physician review.
                  </p>

                  <div className="mt-5 bg-[#F4FAFC] border border-teal-100 rounded-2xl p-5 text-xs text-slate-800 leading-relaxed whitespace-pre-line min-h-[280px]">
                    {loadingDocSummary
                      ? 'Synthesizing timeline, active salts, and lab findings...'
                      : doctorSummary || 'Click Regenerate to build the doctor-ready clinical brief.'}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white rounded-3xl border border-teal-100 p-7 shadow-sm">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <span className="text-[11px] font-bold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
                      Physician Sign-Off
                    </span>
                    <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-2">Verify, Confirm & Edit Records</h2>
                  </div>
                  <Stethoscope className="w-6 h-6 text-[#0E8A9D]" />
                </div>

                {summary?.timeline?.length > 0 ? (
                  <div className="space-y-3.5 max-h-[540px] overflow-y-auto pr-1">
                    {summary.timeline.map((ev) => (
                      <div key={ev.id} className="p-4 rounded-2xl bg-[#F4FAFC] border border-teal-100">
                        {editingEventId === ev.id ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="text-[11px] font-bold text-slate-600">Medicine / Test Name</label>
                                <input
                                  type="text"
                                  value={editForm.rawName}
                                  onChange={(e) => setEditForm({ ...editForm, rawName: e.target.value })}
                                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border border-teal-200 text-xs"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] font-bold text-slate-600">Normalized Salt</label>
                                <input
                                  type="text"
                                  value={editForm.normalizedSalt}
                                  onChange={(e) => setEditForm({ ...editForm, normalizedSalt: e.target.value })}
                                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border border-teal-200 text-xs"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] font-bold text-slate-600">Dosage / Lab Value</label>
                                <input
                                  type="text"
                                  value={editForm.valueOrDosage}
                                  onChange={(e) => setEditForm({ ...editForm, valueOrDosage: e.target.value })}
                                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border border-teal-200 text-xs"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] font-bold text-slate-600">Category</label>
                                <input
                                  type="text"
                                  value={editForm.category}
                                  onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                                  className="w-full mt-1 px-3 py-2 rounded-xl bg-white border border-teal-200 text-xs"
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
                                className="px-4 py-1.5 rounded-full text-xs font-bold text-white bg-[#0B3B5B] hover:bg-[#0E8A9D] flex items-center gap-1.5 cursor-pointer"
                              >
                                <Save className="w-3.5 h-3.5" /> Save & Confirm
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-extrabold uppercase bg-teal-100/80 text-[#0B3B5B] px-2 py-0.5 rounded-full">
                                  {ev.category}
                                </span>
                                <h4 className="font-bold text-sm text-[#0B3B5B]">{ev.rawName}</h4>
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
                                  className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] text-white hover:opacity-95 cursor-pointer"
                                >
                                  Verify & Confirm
                                </button>
                              )}

                              <button
                                onClick={() => startEditing(ev)}
                                className="p-2 rounded-full bg-white hover:bg-teal-50 border border-teal-200 text-[#0B3B5B] cursor-pointer"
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
              PAGE 6: DAILY DIET & VITAMINS
             ==================================================================== */}
          {activePage === 'nutrition' && (
            <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-teal-100 p-7 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-teal-100">
                <div>
                  <span className="text-[11px] font-bold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
                    Timeline-Driven Nutrition & Recovery
                  </span>
                  <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-2">
                    Daily Diet, Fatigue Recovery & Vitamin Needs
                  </h2>
                  <p className="text-xs text-slate-500">
                    Personalized dietary support and essential vitamins tailored to your recent diagnoses and timeline.
                  </p>
                </div>

                <button
                  onClick={fetchWellnessPlan}
                  disabled={loadingWellness}
                  className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] text-white font-bold text-xs shadow-sm cursor-pointer"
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
                <div className="mt-6 bg-[#F4FAFC] border border-teal-100 rounded-3xl p-6 text-xs text-slate-800 leading-relaxed whitespace-pre-line min-h-[260px]">
                  {loadingWellness
                    ? 'Analyzing your health timeline to recommend daily diet and vitamins...'
                    : wellnessPlan || 'Click Refresh Plan to generate your daily diet and vitamin recommendations.'}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}