import React, { useState, useEffect, useRef } from 'react';
import { apiFetch, getSession } from './api.js';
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
  Users,
  Globe,
  FileText,
  AlertOctagon,
  AlertTriangle,
  ChevronRight,
  Heart,
  Calendar,
  LogOut,
  Plus,
  Trash2,
  Eye
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
const BACKEND_ORIGIN = API_BASE.replace(/\/api\/?$/, '');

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

export default function App({ onLogout }) {
  const session = getSession();
  const isDoctor = session?.role === 'DOCTOR';

  const [showSplash, setShowSplash] = useState(true);
  const [activePage, setActivePage] = useState('overview');

  // Patient directory & selection
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState(() => {
    const saved = localStorage.getItem('medsutra_patient_id');
    if (saved) return saved;
    if (session?.role === 'PATIENT' && (session?.userId || session?.id)) {
      return session.userId || session.id;
    }
    return '';
  });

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
  const [lastUploadStatus, setLastUploadStatus] = useState(null); // 'ACCEPTED' | 'NEEDS_REVIEW'

  // Screen 1: Doctor Draft Correction (Documents with status === 'NEEDS_REVIEW')
  const [reviewingDocId, setReviewingDocId] = useState(null);
  const [draftForm, setDraftForm] = useState({ documentType: 'PRESCRIPTION', items: [] });
  const [submittingDraft, setSubmittingDraft] = useState(false);

  // Screen 2: Editable Clinical Summary Notes
  const [summaryNotes, setSummaryNotes] = useState([]);
  const [editingSummaryId, setEditingSummaryId] = useState(null);
  const [summaryEditText, setSummaryEditText] = useState('');
  const [generatingSummaryDraft, setGeneratingSummaryDraft] = useState(false);

  // Screen 3: Saved Voice Notes Verification
  const [voiceNotes, setVoiceNotes] = useState([]);
  const [editingVoiceId, setEditingVoiceId] = useState(null);
  const [voiceEditText, setVoiceEditText] = useState('');

  // Existing Event Edit/Confirm
  const [editingEventId, setEditingEventId] = useState(null);
  const [editForm, setEditForm] = useState({ rawName: '', normalizedSalt: '', valueOrDosage: '', category: '' });

  // Daily Diet & Vitamins
  const [wellnessPlan, setWellnessPlan] = useState('');
  const [loadingWellness, setLoadingWellness] = useState(false);

  const activeAlerts = summary?.alerts || [];
  const hasConflict = activeAlerts.some((a) => a.severity === 'CRITICAL');
  const reviewDocs = (summary?.documents || []).filter((d) => d.status === 'NEEDS_REVIEW');

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 4500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    fetchPatients();
  }, []);

  useEffect(() => {
    if (patientId) {
      fetchSummary(patientId);
      fetchClinicalNotes(patientId);
    }
  }, [patientId]);

  useEffect(() => {
    if (!patientId) return;
    if (activePage === 'doctor') {
      fetchClinicalNotes(patientId);
    }
    if (activePage === 'nutrition' && !wellnessPlan) {
      fetchWellnessPlan();
    }
  }, [activePage, patientId]);

  const parseError = async (res, fallback) => {
    try {
      const data = await res.json();
      return data.error || data.message || fallback;
    } catch {
      return fallback;
    }
  };
const handleSignOut = () => {
  localStorage.removeItem('medsutra_patient_id');
  localStorage.removeItem('medsutra_token');
  localStorage.removeItem('medsutra_session');
  if (typeof onLogout === 'function') {
    onLogout();
  } else {
    window.location.reload();
  }
};

  const fetchPatients = async () => {
    try {
      const res = await apiFetch(`${API_BASE}/users`);
      if (res.ok) {
        const list = await res.json();
        setPatients(list);
        if (!patientId && !isDoctor && list.length > 0) {
          const matched = list.find((u) => u.email === session?.email) || list[0];
          if (matched?.id) {
            selectPatient(matched.id);
          }
        }
      }
    } catch {
      // Backend warming up
    }
  };

  const fetchSummary = async (id) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch(`${API_BASE}/patients/${id}/summary`);
      if (!res.ok) throw new Error(await parseError(res, 'Could not load patient records'));
      setSummary(await res.json());
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchClinicalNotes = async (id) => {
    try {
      const [voiceRes, sumRes] = await Promise.all([
        apiFetch(`${API_BASE}/patients/${id}/notes/VOICE`),
        apiFetch(`${API_BASE}/patients/${id}/notes/SUMMARY`)
      ]);
      if (voiceRes.ok) setVoiceNotes(await voiceRes.json());
      if (sumRes.ok) setSummaryNotes(await sumRes.json());
    } catch {
      // Notes endpoint optional if empty
    }
  };

  const selectPatient = (id) => {
    localStorage.setItem('medsutra_patient_id', id);
    setPatientId(id);
    setChatHistory([]);
    setWellnessPlan('');
    setReviewingDocId(null);
    setActivePage('overview');
  };

  // ============================================================================
  // VOICE INPUT: AUTO-SEND & EXPLICIT ERROR REPORTING
  // ============================================================================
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
    recognition.onerror = (e) => {
      setIsListening(false);
      setErrorMsg(`Voice error: ${e.error}`);
    };
    recognition.onresult = (e) => sendNote(e.results[0][0].transcript);

    recognitionRef.current = recognition;
    recognition.start();
  };

  const sendNote = async (text) => {
    if (!text.trim() || !patientId) return;
    setQuestion('');
    setAsking(true);
    setChatHistory((h) => [...h, { sender: 'user', text }]);
    try {
      const res = await apiFetch(`${API_BASE}/patients/${patientId}/voice-notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, language: selectedLang.label })
      });
      if (!res.ok) throw new Error(await parseError(res, 'Could not save note'));
      const n = await res.json();
      setChatHistory((h) => [...h, { sender: 'ai', text: `${n.answer}\n\nStatus: not yet verified by doctor` }]);
      await fetchClinicalNotes(patientId);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setAsking(false);
    }
  };

  const handleAskChat = async (e) => {
    e.preventDefault();
    await sendNote(question);
  };

  // ============================================================================
  // UPLOAD & DUAL-READ EXTRACTION
  // ============================================================================
  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile || !patientId) return;
    setUploading(true);
    setLastUploadStatus(null);
    setErrorMsg('');

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await apiFetch(`${API_BASE}/patients/${patientId}/documents`, {
        method: 'POST',
        body: formData
      });
      if (!res.ok) throw new Error(await parseError(res, 'Document upload & AI extraction failed'));

      const result = await res.json();
      setSelectedFile(null);
      e.target.reset();
      setWellnessPlan('');
      await fetchSummary(patientId);

      setLastUploadStatus(result.accepted ? 'ACCEPTED' : 'NEEDS_REVIEW');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setUploading(false);
    }
  };

  // ============================================================================
  // SCREEN 1 HANDLERS: DOCTOR DRAFT CORRECTION & CONFIRMATION
  // ============================================================================
  const openDraftReview = (doc) => {
    setReviewingDocId(doc.id);
    try {
      const parsed = doc.draftJson ? JSON.parse(doc.draftJson) : {};
      setDraftForm({
        documentType: parsed.documentType || doc.documentType || 'PRESCRIPTION',
        items: Array.isArray(parsed.items) && parsed.items.length > 0
          ? parsed.items.map((it) => ({
              category: it.category || 'MEDICATION',
              rawName: it.rawName || '',
              normalizedSalt: it.normalizedSalt || '',
              valueOrDosage: it.valueOrDosage || '',
              isUnclear: Boolean(it.isUnclear),
              unclearReason: it.unclearReason || ''
            }))
          : [{ category: 'MEDICATION', rawName: '', normalizedSalt: '', valueOrDosage: '', isUnclear: false, unclearReason: '' }]
      });
    } catch {
      setDraftForm({
        documentType: doc.documentType || 'PRESCRIPTION',
        items: [{ category: 'MEDICATION', rawName: '', normalizedSalt: '', valueOrDosage: '', isUnclear: false, unclearReason: '' }]
      });
    }
  };

  const updateDraftItem = (idx, field, value) => {
    setDraftForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, items: next };
    });
  };

  const addDraftItem = () => {
    setDraftForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { category: 'MEDICATION', rawName: '', normalizedSalt: '', valueOrDosage: '', isUnclear: false, unclearReason: '' }
      ]
    }));
  };

  const removeDraftItem = (idx) => {
    setDraftForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx)
    }));
  };

  const handleConfirmDraft = async (docId) => {
    setSubmittingDraft(true);
    setErrorMsg('');
    try {
      const payload = {
        documentType: draftForm.documentType,
        items: draftForm.items.map((it) => ({
          ...it,
          isUnclear: false,
          unclearReason: null
        }))
      };
      const res = await apiFetch(`${API_BASE}/documents/${docId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(await parseError(res, 'Could not confirm draft'));
      setReviewingDocId(null);
      await fetchSummary(patientId);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmittingDraft(false);
    }
  };

  // ============================================================================
  // SCREEN 2 & 3 HANDLERS: SUMMARY DRAFT & VOICE NOTE VERIFICATION
  // ============================================================================
  const handleGenerateSummaryDraft = async () => {
    if (!patientId) return;
    setGeneratingSummaryDraft(true);
    setErrorMsg('');
    try {
      const res = await apiFetch(`${API_BASE}/patients/${patientId}/summary-draft`, {
        method: 'POST'
      });
      if (!res.ok) throw new Error(await parseError(res, 'Could not generate summary draft'));
      const created = await res.json();
      await fetchClinicalNotes(patientId);
      if (isDoctor && created?.id) {
        setEditingSummaryId(created.id);
        setSummaryEditText(created.text || '');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setGeneratingSummaryDraft(false);
    }
  };

  const handleSaveAndVerifyNote = async (noteId, updatedText) => {
    setErrorMsg('');
    try {
      const body = updatedText !== undefined ? { text: updatedText } : {};
      const res = await apiFetch(`${API_BASE}/notes/${noteId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw new Error(await parseError(res, 'Could not verify note'));
      setEditingSummaryId(null);
      setEditingVoiceId(null);
      await fetchClinicalNotes(patientId);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleVerifyEvent = async (eventId) => {
    try {
      const res = await apiFetch(`${API_BASE}/events/${eventId}/verify`, { method: 'PATCH' });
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
      const res = await apiFetch(`${API_BASE}/events/${eventId}`, {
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
      const res = await apiFetch(`${API_BASE}/alerts/${alertId}/resolve`, { method: 'PATCH' });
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
      const res = await apiFetch(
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

  // ============================================================================
  // 4.5-SECOND PUMPING HEART SPLASH SCREEN
  // ============================================================================
  if (showSplash) {
    return (
      <div className="fixed inset-0 z-50 bg-gradient-to-br from-[#07263B] via-[#0B3B5B] to-[#0E7490] flex flex-col items-center justify-center text-white animate-splash-exit px-6">
        <div className="relative flex items-center justify-center">
          <div className="absolute w-44 h-44 rounded-full bg-teal-400/15 animate-ping" />
          <div className="absolute w-36 h-36 rounded-full border border-cyan-300/30" />
          <div className="relative w-28 h-28 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-2xl">
            <Heart className="w-16 h-16 text-rose-400 fill-rose-500 animate-heart-pump drop-shadow-[0_0_18px_rgba(244,63,94,0.65)]" />
          </div>
        </div>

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
  // PATIENT DIRECTORY SCREEN (SHOWN WHEN DOCTOR NEEDS TO SELECT A PATIENT)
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

          <button
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-teal-100 text-xs font-bold shadow-2xs transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </header>

        <main className="max-w-5xl w-full mx-auto px-6 py-6 space-y-8">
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
                  Upload prescriptions and lab reports to build a document-grouped health timeline.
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
                  Voice notes are saved automatically to your clinical record for doctor review.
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
                  Doctors inspect unclear drafts side-by-side with the original scan before confirming.
                </p>
              </div>
              <div className="mt-6 h-2 rounded-full bg-gradient-to-r from-teal-500 to-[#0B3B5B] w-20" />
            </div>
          </div>

          <div className="max-w-2xl mx-auto bg-white rounded-3xl p-7 border border-teal-100/80 shadow-sm">
            <div className="flex items-center gap-2.5 font-bold text-[#0B3B5B] mb-4">
              <Users className="w-5 h-5 text-[#0E8A9D]" />
              <h3>Select a Patient Record ({patients.length})</h3>
            </div>
            {errorMsg && (
              <div className="mb-4 text-xs bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl">
                {errorMsg}
              </div>
            )}
            {patients.length > 0 ? (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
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
                No patient records found yet. Register a patient account on the sign-in screen to get started.
              </p>
            )}
          </div>
        </main>

        <footer className="py-4 text-center text-xs text-slate-400">
          MedSutra Clinical Workspace • Built for Safe Multilingual Healthcare
        </footer>
      </div>
    );
  }

  // ============================================================================
  // MAIN WORKSPACE WITH VERTICAL LEFT SIDEBAR
  // ============================================================================
  return (
    <div className="min-h-screen bg-[#F0F7FA] text-slate-900 font-sans flex">
      {/* Vertical Left Sidebar */}
      <aside className="w-64 bg-white border-r border-teal-100 flex flex-col justify-between p-5 shrink-0 sticky top-0 h-screen">
        <div>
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
                  {item.id === 'overview' && activeAlerts.length > 0 && (
                    <span className={`w-2 h-2 rounded-full ${hasConflict ? 'bg-red-500 animate-ping' : 'bg-amber-400'}`} />
                  )}
                  {item.id === 'doctor' && reviewDocs.length > 0 && (
                    <span className="text-[10px] font-extrabold bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded-full">
                      {reviewDocs.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Patient Card, Role-Gated Switch Button & Sign Out */}
        <div className="bg-[#F4FAFC] border border-teal-100 rounded-2xl p-4 space-y-2">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E8A9D]">Active Patient</p>
            <p className="text-sm font-extrabold text-[#0B3B5B] truncate mt-0.5">
              {summary?.patient?.fullName || 'Loading...'}
            </p>
            {summary?.patient?.knownAllergies?.length > 0 && (
              <p className="text-[11px] text-rose-600 font-semibold truncate mt-1">
                Allergies: {summary.patient.knownAllergies.join(', ')}
              </p>
            )}
          </div>

          {isDoctor && (
            <button
              onClick={resetSession}
              className="w-full py-2 rounded-xl bg-white hover:bg-teal-50 text-[#0B3B5B] border border-teal-200 text-xs font-bold transition cursor-pointer"
            >
              Switch Patient
            </button>
          )}

          <button
            onClick={handleSignOut}
            className="w-full py-2 rounded-xl bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white/85 backdrop-blur-md border-b border-teal-100 px-8 py-4 flex items-center justify-between sticky top-0 z-10">
          <div>
            <h2 className="text-lg font-extrabold text-[#0B3B5B]">
              {SIDEBAR_ITEMS.find((i) => i.id === activePage)?.label}
            </h2>
            <p className="text-xs text-slate-500">
              Your medical resources, timeline & safety guard in one location
            </p>
          </div>
          <div className="flex items-center gap-3">
            {loading && (
              <span className="text-xs font-semibold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
                Syncing Records...
              </span>
            )}
            <span className="text-[11px] font-bold text-[#0B3B5B] bg-[#F4FAFC] border border-teal-100 px-3 py-1 rounded-full">
              {isDoctor ? 'Doctor Mode' : 'Patient Mode'}
            </span>
          </div>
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

          {/* ALERT BANNER: SHOWS FOR BOTH CRITICAL CONFLICTS AND REVIEW REQUESTS */}
          {activeAlerts.length > 0 && (
            <div
              className={`mb-6 rounded-3xl p-6 shadow-lg ${
                hasConflict
                  ? 'bg-gradient-to-r from-red-600 to-rose-700 text-white shadow-red-200'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-amber-200'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-2xl bg-white/15 shrink-0">
                  {hasConflict ? (
                    <AlertOctagon className="w-7 h-7 text-white" />
                  ) : (
                    <AlertTriangle className="w-7 h-7 text-white" />
                  )}
                </div>
                <div className="flex-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                    {hasConflict ? 'Critical Medical Conflict Detected' : 'Doctor Review Needed'}
                  </span>
                  <h3 className="text-lg font-extrabold mt-1.5">
                    {hasConflict
                      ? 'AI Commentary Disabled — Please Consult Your Doctor Immediately'
                      : 'Unverified Draft Held Out of Timeline Until Doctor Confirms'}
                  </h3>
                  <p className="text-xs text-white/90 mt-1 leading-relaxed">
                    {hasConflict
                      ? 'MedSutra detected a medication or allergy conflict in your records. Automated AI commentary is paused.'
                      : 'Some handwriting or dosage values were unclear or differed between readings. AI chat remains active using verified records only.'}
                  </p>
                  <div className="mt-3 space-y-2">
                    {activeAlerts.map((a) => (
                      <div
                        key={a.id}
                        className="bg-white/10 border border-white/20 rounded-2xl px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-4"
                      >
                        <span>
                          <strong>[{a.severity || 'REVIEW'}] {a.alertType}:</strong> {a.message || a.description}
                        </span>
                        {isDoctor && (
                          <div className="flex items-center gap-2 shrink-0">
                            {a.documentId && (
                              <button
                                onClick={() => {
                                  const targetDoc = (summary?.documents || []).find((d) => d.id === a.documentId);
                                  setActivePage('doctor');
                                  if (targetDoc) openDraftReview(targetDoc);
                                }}
                                className="bg-white text-[#0B3B5B] font-bold px-3 py-1 rounded-full text-[11px] hover:bg-teal-50 cursor-pointer"
                              >
                                Review Draft
                              </button>
                            )}
                            <button
                              onClick={() => handleResolveAlert(a.id)}
                              className="bg-white/20 hover:bg-white/30 text-white font-bold px-3 py-1 rounded-full text-[11px] cursor-pointer"
                            >
                              Dismiss Alert
                            </button>
                          </div>
                        )}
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
                      Speak naturally in any language, scan prescriptions, or view your document-grouped timeline.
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
                      <p className="text-2xl font-extrabold">{summary?.documents?.length || 0}</p>
                      <p className="text-[11px] text-cyan-100 mt-0.5">Documents</p>
                    </div>
                    <div className="bg-white/15 backdrop-blur-xs rounded-2xl p-4 text-center min-w-[96px]">
                      <p className="text-2xl font-extrabold">{reviewDocs.length}</p>
                      <p className="text-[11px] text-cyan-100 mt-0.5">Needs Review</p>
                    </div>
                    <div className="bg-white/15 backdrop-blur-xs rounded-2xl p-4 text-center min-w-[96px]">
                      <p className="text-2xl font-extrabold">{activeAlerts.length}</p>
                      <p className="text-[11px] text-cyan-100 mt-0.5">Active Alerts</p>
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
                      desc: 'Speak naturally; voice notes save automatically for doctor sign-off.',
                      icon: Mic
                    },
                    {
                      page: 'upload',
                      title: 'Document AI Extraction',
                      desc: 'Dual-read prescription OCR that holds unclear handwriting for review.',
                      icon: Upload
                    },
                    {
                      page: 'timeline',
                      title: 'Document Health Timeline',
                      desc: 'One clean card per document showing verification status and items.',
                      icon: Clock
                    },
                    {
                      page: 'doctor',
                      title: 'Doctor Summary & Verify',
                      desc: 'Inspect drafts against scans, edit summaries, and verify voice notes.',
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
                    Multilingual Natural Speech & Saved Voice Notes
                  </span>
                  <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-2">Ask Anything in Your Own Words</h2>
                  <p className="text-xs text-slate-500">
                    Speak naturally or type below — every note is saved to your chart for doctor verification.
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
                    <p className="text-sm font-semibold text-[#0B3B5B]">Tap the microphone to speak & auto-send</p>
                    <p className="text-xs max-w-sm mt-1">
                      Speak in Hindi, Marathi, English, or any supported language. Your note is saved and answered immediately.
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
                {asking && <p className="text-xs text-[#0E8A9D] font-semibold animate-pulse">Saving & analyzing note...</p>}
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
                  Dual-Read Clinical OCR & Safety Gate
                </span>
                <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-3">Upload Medical Document</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Every document is read twice independently and stored on disk so a doctor can inspect the original scan if handwriting is unclear.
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
                    {uploading ? 'Running Dual-Pass Clinical Read...' : 'Extract & Check Safety'}
                  </button>
                </form>

                {lastUploadStatus === 'ACCEPTED' && (
                  <div className="mt-4 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl text-xs font-semibold flex items-center justify-between">
                    <span>Both readings matched! Added to timeline (marked &ldquo;Not verified&rdquo; until doctor sign-off).</span>
                    <button
                      onClick={() => setActivePage('timeline')}
                      className="underline font-bold cursor-pointer shrink-0 ml-2"
                    >
                      View Timeline →
                    </button>
                  </div>
                )}

                {lastUploadStatus === 'NEEDS_REVIEW' && (
                  <div className="mt-4 bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-2xl text-xs font-semibold flex items-center justify-between">
                    <span>Held in draft for doctor review (unclear handwriting or safety flag). No timeline items added yet.</span>
                    {isDoctor && (
                      <button
                        onClick={() => setActivePage('doctor')}
                        className="underline font-bold cursor-pointer shrink-0 ml-2"
                      >
                        Review Draft →
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-3xl border border-teal-100 p-7 shadow-sm">
                <h3 className="text-lg font-extrabold text-[#0B3B5B] mb-4">
                  Uploaded Documents ({summary?.documents?.length || 0})
                </h3>
                {summary?.documents?.length > 0 ? (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {summary.documents.map((doc) => {
                      const isReview = doc.status === 'NEEDS_REVIEW';
                      const isVerified = doc.status === 'VERIFIED';
                      return (
                        <div
                          key={doc.id}
                          className="p-4 rounded-2xl bg-[#F4FAFC] border border-teal-100 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-teal-100/70 text-[#0B3B5B] flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#0B3B5B] truncate">{doc.fileName || 'Clinical Record'}</p>
                              <p className="text-xs text-slate-500">
                                {doc.uploadedAt?.slice(0, 10)} · {doc.documentType || 'RECORD'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-3 py-1 rounded-full shrink-0 ${
                              isReview
                                ? 'bg-amber-100 text-amber-800'
                                : isVerified
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isReview ? 'Needs Review' : isVerified ? 'Verified' : 'Not verified'}
                          </span>
                        </div>
                      );
                    })}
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
              PAGE 4: HEALTH TIMELINE (ONE CARD PER DOCUMENT)
             ==================================================================== */}
          {activePage === 'timeline' && (
            <div className="bg-white rounded-3xl border border-teal-100 p-8 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-100">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl border-2 border-teal-200 bg-[#F4FAFC] flex flex-col items-center justify-center text-[#0B3B5B]">
                    <Calendar className="w-4 h-4 text-[#0E8A9D] mb-0.5" />
                    <span className="text-base font-extrabold leading-none">
                      {summary?.documents?.length || 0}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-2xl font-light tracking-widest uppercase text-slate-700">
                      DOCUMENT <span className="font-extrabold text-[#0B3B5B]">TIMELINE</span>
                    </h2>
                    <p className="text-xs text-slate-400">
                      One expandable card per clinical document for {summary?.patient?.fullName}
                    </p>
                  </div>
                </div>
              </div>

              {summary?.documents?.length > 0 ? (
                <div className="py-6 space-y-3">
                  {summary.documents.map((d) => {
                    const items = (summary.timeline || []).filter((e) => e.document?.id === d.id);
                    const verified =
                      d.status === 'VERIFIED' || (items.length > 0 && items.every((e) => e.verifiedByDoctor));
                    return (
                      <details
                        key={d.id}
                        open
                        className="p-4 rounded-2xl border border-teal-100 bg-[#F4FAFC]/60 hover:bg-[#F4FAFC] transition"
                      >
                        <summary className="font-bold text-sm text-[#0B3B5B] cursor-pointer flex flex-wrap items-center justify-between gap-2">
                          <span>
                            {d.uploadedAt?.slice(0, 10)} · {d.documentType || 'DOCUMENT'} ·{' '}
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                d.status === 'NEEDS_REVIEW'
                                  ? 'bg-amber-100 text-amber-800'
                                  : verified
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {d.status === 'NEEDS_REVIEW'
                                ? 'Awaiting doctor review'
                                : verified
                                ? 'Verified by doctor'
                                : 'Not verified'}
                            </span>
                          </span>
                          <span className="text-xs font-normal text-slate-400">{d.fileName}</span>
                        </summary>

                        {items.length > 0 ? (
                          <div className="mt-3 pt-3 border-t border-teal-100/80 space-y-1.5">
                            {items.map((e) => (
                              <p key={e.id} className="text-xs text-slate-700">
                                <span className="font-bold text-[#0B3B5B]">{e.rawName}</span>{' '}
                                {e.valueOrDosage || ''}{' '}
                                <span className="text-slate-400">
                                  ({e.normalizedSalt ? `Salt: ${e.normalizedSalt}` : 'ingredient unknown'})
                                </span>
                              </p>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-amber-800 mt-2">
                            Held in draft until a doctor reviews and confirms this document.
                          </p>
                        )}
                      </details>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-16">
                  <p className="text-sm text-slate-500">No documents on the timeline yet.</p>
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
              PAGE 5: DOCTOR SUMMARY, DRAFT CORRECTION & VOICE-NOTE VERIFICATION
             ==================================================================== */}
          {activePage === 'doctor' && (
            <div className="space-y-6">
              {/* SCREEN 1: DOCTOR DRAFT PRESCRIPTION CORRECTION (SIDE-BY-SIDE WITH SCAN) */}
              {reviewDocs.length > 0 && (
                <div className="bg-white rounded-3xl border-2 border-amber-300 p-7 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <span className="text-[11px] font-bold text-amber-900 bg-amber-100 px-3 py-1 rounded-full">
                        Action Required · {reviewDocs.length} Document(s) Awaiting Review
                      </span>
                      <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-2">
                        Doctor Draft Correction & Confirmation
                      </h2>
                      <p className="text-xs text-slate-500">
                        Compare the original uploaded scan against the AI reading, fix any unclear medicines, and confirm into the patient&apos;s chart.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {reviewDocs.map((doc) => {
                      const isEditingThis = reviewingDocId === doc.id;
                      const scanSrc = doc.fileUrl?.startsWith('http')
                        ? doc.fileUrl
                        : `${BACKEND_ORIGIN}${doc.fileUrl}`;

                      return (
                        <div key={doc.id} className="rounded-2xl bg-amber-50/50 border border-amber-200 p-5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="font-extrabold text-sm text-[#0B3B5B]">{doc.fileName}</p>
                              <p className="text-xs text-slate-500">
                                Uploaded {doc.uploadedAt?.slice(0, 10)} · Type: {doc.documentType}
                              </p>
                            </div>
                            {isDoctor ? (
                              <button
                                onClick={() => (isEditingThis ? setReviewingDocId(null) : openDraftReview(doc))}
                                className="px-4 py-2 rounded-full bg-[#0B3B5B] hover:bg-[#0E8A9D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                {isEditingThis ? 'Close Inspector' : 'Inspect Scan & Correct Draft'}
                              </button>
                            ) : (
                              <span className="text-xs font-semibold text-amber-800 bg-amber-100 px-3 py-1 rounded-full">
                                Pending Doctor Verification
                              </span>
                            )}
                          </div>

                          {isDoctor && isEditingThis && (
                            <div className="mt-5 pt-5 border-t border-amber-200 grid grid-cols-1 lg:grid-cols-12 gap-6">
                              {/* Left: Original Prescription Scan */}
                              <div className="lg:col-span-5 bg-white rounded-2xl border border-teal-100 p-3 flex flex-col">
                                <p className="text-[11px] font-bold text-[#0B3B5B] mb-2">Original Uploaded Document</p>
                                {doc.fileUrl?.toLowerCase().endsWith('.pdf') ? (
                                  <iframe
                                    src={scanSrc}
                                    title={doc.fileName}
                                    className="w-full h-80 rounded-xl border border-slate-200"
                                  />
                                ) : (
                                  <img
                                    src={scanSrc}
                                    alt={doc.fileName}
                                    className="w-full max-h-96 object-contain rounded-xl bg-slate-50 border border-slate-200"
                                  />
                                )}
                                <a
                                  href={scanSrc}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-2 text-[11px] font-bold text-[#0E8A9D] underline text-right"
                                >
                                  Open full resolution in new tab ↗
                                </a>
                              </div>

                              {/* Right: Editable Extracted Draft Items */}
                              <div className="lg:col-span-7 space-y-3">
                                <div className="flex items-center justify-between">
                                  <p className="text-xs font-extrabold text-[#0B3B5B]">Corrected Clinical Items</p>
                                  <button
                                    type="button"
                                    onClick={addDraftItem}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0E8A9D] hover:underline cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" /> Add Item
                                  </button>
                                </div>

                                {draftForm.items.map((item, idx) => (
                                  <div
                                    key={idx}
                                    className={`p-3.5 rounded-2xl border bg-white space-y-2.5 ${
                                      item.isUnclear ? 'border-amber-400 ring-1 ring-amber-300' : 'border-teal-100'
                                    }`}
                                  >
                                    {item.isUnclear && (
                                      <p className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg">
                                        Flagged unclear by AI: {item.unclearReason || 'Verify strokes against scan'}
                                      </p>
                                    )}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                      <div>
                                        <label className="text-[10px] font-bold text-slate-500">Medicine / Finding</label>
                                        <input
                                          type="text"
                                          value={item.rawName}
                                          onChange={(e) => updateDraftItem(idx, 'rawName', e.target.value)}
                                          placeholder="e.g., Tab Augmentin 625"
                                          className="w-full mt-0.5 px-3 py-1.5 rounded-xl bg-[#F4FAFC] border border-teal-100 text-xs"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] font-bold text-slate-500">Generic Salt</label>
                                        <input
                                          type="text"
                                          value={item.normalizedSalt}
                                          onChange={(e) => updateDraftItem(idx, 'normalizedSalt', e.target.value)}
                                          placeholder="e.g., Amoxicillin + Clavulanic Acid"
                                          className="w-full mt-0.5 px-3 py-1.5 rounded-xl bg-[#F4FAFC] border border-teal-100 text-xs"
                                        />
                                      </div>
                                      <div>
                                        <label className="text-[10px] font-bold text-slate-500">Dosage / Frequency</label>
                                        <input
                                          type="text"
                                          value={item.valueOrDosage}
                                          onChange={(e) => updateDraftItem(idx, 'valueOrDosage', e.target.value)}
                                          placeholder="e.g., 1-0-1 for 5 days"
                                          className="w-full mt-0.5 px-3 py-1.5 rounded-xl bg-[#F4FAFC] border border-teal-100 text-xs"
                                        />
                                      </div>
                                      <div className="flex items-end gap-2">
                                        <div className="flex-1">
                                          <label className="text-[10px] font-bold text-slate-500">Category</label>
                                          <select
                                            value={item.category}
                                            onChange={(e) => updateDraftItem(idx, 'category', e.target.value)}
                                            className="w-full mt-0.5 px-3 py-1.5 rounded-xl bg-[#F4FAFC] border border-teal-100 text-xs"
                                          >
                                            <option value="MEDICATION">MEDICATION</option>
                                            <option value="LAB_RESULT">LAB_RESULT</option>
                                            <option value="DIAGNOSIS">DIAGNOSIS</option>
                                            <option value="PRECAUTION">PRECAUTION</option>
                                          </select>
                                        </div>
                                        {draftForm.items.length > 1 && (
                                          <button
                                            type="button"
                                            onClick={() => removeDraftItem(idx)}
                                            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                                            title="Remove row"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                ))}

                                <div className="flex justify-end gap-2 pt-2">
                                  <button
                                    type="button"
                                    onClick={() => setReviewingDocId(null)}
                                    className="px-4 py-2 rounded-full text-xs font-bold text-slate-600 bg-white border border-slate-200 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={submittingDraft}
                                    onClick={() => handleConfirmDraft(doc.id)}
                                    className="px-5 py-2 rounded-full text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                    {submittingDraft ? 'Confirming...' : 'Confirm & Commit to Record'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* SCREEN 2: EDITABLE CLINICAL SUMMARY DRAFTS */}
                <div className="lg:col-span-6 bg-white rounded-3xl border border-teal-100 p-7 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#0B3B5B] bg-teal-50 px-3 py-1 rounded-full">
                        Editable Clinical Summary
                      </span>
                      <button
                        onClick={handleGenerateSummaryDraft}
                        disabled={generatingSummaryDraft}
                        className="px-3.5 py-1.5 rounded-full bg-[#0B3B5B] hover:bg-[#0E8A9D] text-white text-xs font-bold cursor-pointer"
                      >
                        {generatingSummaryDraft ? 'Drafting...' : '+ New Summary Draft'}
                      </button>
                    </div>
                    <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-3">Doctor-Ready Clinical Briefs</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Generate an AI summary draft, edit clinical wording directly, and sign off as verified.
                    </p>

                    <div className="mt-5 space-y-3 max-h-[420px] overflow-y-auto pr-1">
                      {summaryNotes.length > 0 ? (
                        summaryNotes.map((note) => (
                          <div key={note.id} className="p-4 rounded-2xl bg-[#F4FAFC] border border-teal-100">
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-[11px] text-slate-400">{note.createdAt?.slice(0, 16)?.replace('T', ' ')}</span>
                              {note.verified ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                                  <CheckCircle2 className="w-3 h-3" /> Verified by Doctor
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                                  Draft · Unverified
                                </span>
                              )}
                            </div>

                            {isDoctor && editingSummaryId === note.id ? (
                              <div className="space-y-2.5">
                                <textarea
                                  rows={6}
                                  value={summaryEditText}
                                  onChange={(e) => setSummaryEditText(e.target.value)}
                                  className="w-full p-3 rounded-xl bg-white border border-teal-200 text-xs leading-relaxed"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    onClick={() => setEditingSummaryId(null)}
                                    className="px-3 py-1.5 rounded-full text-xs font-bold text-slate-600 bg-white border border-slate-200 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() => handleSaveAndVerifyNote(note.id, summaryEditText)}
                                    className="px-4 py-1.5 rounded-full text-xs font-bold text-white bg-[#0B3B5B] hover:bg-[#0E8A9D] flex items-center gap-1 cursor-pointer"
                                  >
                                    <Save className="w-3.5 h-3.5" /> Save & Verify Summary
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">{note.text}</p>
                                {isDoctor && (
                                  <div className="mt-3 flex justify-end gap-2">
                                    <button
                                      onClick={() => {
                                        setEditingSummaryId(note.id);
                                        setSummaryEditText(note.text || '');
                                      }}
                                      className="px-3 py-1 rounded-full text-xs font-bold text-[#0B3B5B] bg-white border border-teal-200 hover:bg-teal-50 flex items-center gap-1 cursor-pointer"
                                    >
                                      <Edit3 className="w-3 h-3" /> Edit
                                    </button>
                                    {!note.verified && (
                                      <button
                                        onClick={() => handleSaveAndVerifyNote(note.id)}
                                        className="px-3 py-1 rounded-full text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                                      >
                                        Verify As-Is
                                      </button>
                                    )}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400 py-14 text-center">
                          No summary drafts saved yet. Click &ldquo;+ New Summary Draft&rdquo; above to generate one.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* SCREEN 3: SAVED VOICE-NOTE TRANSCRIPT & AI ANSWER VERIFICATION */}
                <div className="lg:col-span-6 bg-white rounded-3xl border border-teal-100 p-7 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <span className="text-[11px] font-bold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
                        Saved Voice & Chat Log
                      </span>
                      <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-2">Verify Saved Voice Notes</h2>
                    </div>
                    <Mic className="w-5 h-5 text-[#0E8A9D]" />
                  </div>

                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {voiceNotes.length > 0 ? (
                      voiceNotes.map((vn) => (
                        <div key={vn.id} className="p-4 rounded-2xl bg-[#F4FAFC] border border-teal-100 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-400">{vn.createdAt?.slice(0, 16)?.replace('T', ' ')}</span>
                            {vn.verified ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                                <CheckCircle2 className="w-3 h-3" /> Verified by Doctor
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                                Not yet verified
                              </span>
                            )}
                          </div>

                          {isDoctor && editingVoiceId === vn.id ? (
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold text-slate-500">Edit Patient Voice Transcript</label>
                              <textarea
                                rows={2}
                                value={voiceEditText}
                                onChange={(e) => setVoiceEditText(e.target.value)}
                                className="w-full p-2.5 rounded-xl bg-white border border-teal-200 text-xs"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => setEditingVoiceId(null)}
                                  className="px-3 py-1 rounded-full text-xs font-bold text-slate-600 bg-white border border-slate-200 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={() => handleSaveAndVerifyNote(vn.id, voiceEditText)}
                                  className="px-3.5 py-1 rounded-full text-xs font-bold text-white bg-[#0B3B5B] hover:bg-[#0E8A9D] cursor-pointer"
                                >
                                  Save & Verify
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="text-xs font-bold text-[#0B3B5B]">Patient asked: &ldquo;{vn.text}&rdquo;</p>
                              {vn.answer && (
                                <p className="text-xs text-slate-600 bg-white p-3 rounded-xl border border-teal-100/80 whitespace-pre-line">
                                  {vn.answer}
                                </p>
                              )}
                              {isDoctor && (
                                <div className="flex justify-end gap-2 pt-1">
                                  <button
                                    onClick={() => {
                                      setEditingVoiceId(vn.id);
                                      setVoiceEditText(vn.text || '');
                                    }}
                                    className="px-3 py-1 rounded-full text-xs font-bold text-[#0B3B5B] bg-white border border-teal-200 hover:bg-teal-50 flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" /> Edit Transcript
                                  </button>
                                  {!vn.verified && (
                                    <button
                                      onClick={() => handleSaveAndVerifyNote(vn.id)}
                                      className="px-3 py-1 rounded-full text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                                    >
                                      Verify Note
                                    </button>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400 py-14 text-center">
                        No voice or chat notes saved for this patient yet.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* EXISTING RECORD ITEMS VERIFICATION */}
              <div className="bg-white rounded-3xl border border-teal-100 p-7 shadow-sm">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <span className="text-[11px] font-bold text-[#0E8A9D] bg-teal-50 px-3 py-1 rounded-full">
                      Committed Timeline Entries
                    </span>
                    <h2 className="text-xl font-extrabold text-[#0B3B5B] mt-2">Verify & Edit Extracted Items</h2>
                  </div>
                  <Stethoscope className="w-6 h-6 text-[#0E8A9D]" />
                </div>

                {summary?.timeline?.length > 0 ? (
                  <div className="space-y-3.5 max-h-[420px] overflow-y-auto pr-1">
                    {summary.timeline.map((ev) => (
                      <div key={ev.id} className="p-4 rounded-2xl bg-[#F4FAFC] border border-teal-100">
                        {isDoctor && editingEventId === ev.id ? (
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
                                Salt: {ev.normalizedSalt || 'ingredient unknown'} • Dosage/Value: {ev.valueOrDosage || '—'}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              {ev.verifiedByDoctor ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-3 py-1.5 rounded-full">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Verified & Confirmed
                                </span>
                              ) : isDoctor ? (
                                <button
                                  onClick={() => handleVerifyEvent(ev.id)}
                                  className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-[#0B3B5B] to-[#0E8A9D] text-white hover:opacity-95 cursor-pointer"
                                >
                                  Verify & Confirm
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-slate-400 bg-slate-100 px-3 py-1.5 rounded-full">
                                  Not verified
                                </span>
                              )}

                              {isDoctor && (
                                <button
                                  onClick={() => startEditing(ev)}
                                  className="p-2 rounded-full bg-white hover:bg-teal-50 border border-teal-200 text-[#0B3B5B] cursor-pointer"
                                  title="Edit extracted record"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-10 text-center">No committed records available yet.</p>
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