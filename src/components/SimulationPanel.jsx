import React, { useState } from 'react';
import { PlusCircle, Mic, Terminal, ChevronDown, ChevronUp, Pencil, CheckCircle2, X } from 'lucide-react';
import { createAnnotation } from '../firebase';

export default function SimulationPanel({ onStartPatientAnnotate, pendingPatientAnnotation, onPatientQueryInjected }) {
  const [isOpen, setIsOpen] = useState(false);
  const [patientName, setPatientName] = useState('Jane Jenkins');
  const [segment, setSegment] = useState('liver');
  const [text, setText] = useState('Feeling a dull pressure in this region during lateral rotation.');
  const [hasVoice, setHasVoice] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);

  const MOCK_AUDIO_BASE64 = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

  const handleAnnotate = () => {
    if (typeof onStartPatientAnnotate === 'function') {
      onStartPatientAnnotate(segment);
    }
  };

  const handleSimulate = async (e) => {
    e.preventDefault();
    if (!patientName.trim()) return;
    setIsSimulating(true);
    try {
      const annotationPayload = {
        patientId: patientName,
        componentId: segment,
        noteText: text,
        audioUrl: hasVoice ? MOCK_AUDIO_BASE64 : "",
        doctorReply: "",
        doctorAudioUrl: "",
        status: "pending",
      };
      if (pendingPatientAnnotation) {
        annotationPayload.contourPoints = pendingPatientAnnotation.contourPoints ?? null;
        annotationPayload.faceIndices   = pendingPatientAnnotation.faceIndices   ?? null;
        annotationPayload.anchorPoint   = pendingPatientAnnotation.anchorPoint   ?? null;
        if (pendingPatientAnnotation.organName) {
          annotationPayload.componentId = pendingPatientAnnotation.organName;
        }
      } else {
        annotationPayload.contourPoints = null;
        annotationPayload.faceIndices   = null;
        annotationPayload.anchorPoint   = null;
      }
      await createAnnotation(annotationPayload);
      if (typeof onPatientQueryInjected === 'function') {
        onPatientQueryInjected();
      }
      const names = ['Emma Watson', 'James Carter', 'Sophia Lopez', 'William Davis', 'Aiden Park', 'Fatima Malik'];
      setPatientName(names[Math.floor(Math.random() * names.length)]);
      setText('New patient query regarding the ' + segment + ' region.');
    } catch (err) {
      console.error("Simulation error:", err);
    } finally {
      setIsSimulating(false);
    }
  };

  const faceCount = pendingPatientAnnotation?.faceIndices?.length ?? 0;

  return (
    <div className="absolute bottom-5 right-5 z-20 w-80 bg-[#141822] rounded-xl shadow-xl border border-[#252b3b] select-none overflow-hidden transition-all">
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="p-3 bg-[#1a1f2c] flex justify-between items-center cursor-pointer hover:bg-[#202535] transition-colors border-b border-[#252b3b]"
      >
        <span className="text-xs font-semibold text-blue-400 flex items-center gap-1.5 font-mono">
          <Terminal className="w-3.5 h-3.5" /> Patient XR Client Simulator
        </span>
        {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
      </div>

      {isOpen && (
        <form onSubmit={handleSimulate} className="p-4 space-y-3 text-left">
          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono">Patient Identifier</label>
            <input
              type="text"
              value={patientName}
              onChange={e => setPatientName(e.target.value)}
              placeholder="e.g. Jane Doe"
              className="w-full bg-[#1a1f2c] border border-[#262d3e] rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono">Anatomical Target</label>
            <select
              value={segment}
              onChange={e => setSegment(e.target.value)}
              className="w-full bg-[#1a1f2c] border border-[#262d3e] rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="liver">Liver (Hepatic)</option>
              <option value="hepatictumor">Hepatic Tumor</option>
              <option value="stomach">Stomach (Gastric)</option>
              <option value="gallbladder">Gallbladder</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono">Spatial Annotation</label>
            {pendingPatientAnnotation ? (
              <div className="flex items-center gap-2 px-2.5 py-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                <span className="text-xs text-emerald-400 font-medium flex-1">
                  ROI Captured &mdash; {faceCount} face{faceCount !== 1 ? 's' : ''} on {pendingPatientAnnotation.organName ?? segment}
                </span>
                <button
                  type="button"
                  onClick={() => typeof onPatientQueryInjected === 'function' && onPatientQueryInjected()}
                  title="Discard annotation"
                  className="text-slate-400 hover:text-rose-400 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAnnotate}
                disabled={!onStartPatientAnnotate}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-[#1a1f2c] border border-[#262d3e] hover:border-blue-500 hover:bg-[#1d2540] text-blue-400 font-semibold rounded text-xs transition-all active:scale-[0.98] disabled:opacity-40"
              >
                <Pencil className="w-3.5 h-3.5" />
                Draw on Organ
              </button>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono">Patient Query Description</label>
            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              rows={2}
              placeholder="Add patient query note..."
              className="w-full bg-[#1a1f2c] border border-[#262d3e] rounded px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-between py-1 border-t border-b border-[#252b3b]">
            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-blue-400" /> Attach Voice Clip
            </span>
            <input
              type="checkbox"
              checked={hasVoice}
              onChange={e => setHasVoice(e.target.checked)}
              className="w-4 h-4 accent-blue-600 cursor-pointer"
            />
          </div>

          <button
            type="submit"
            disabled={isSimulating || !patientName.trim()}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded text-xs transition-all shadow-sm active:scale-[0.98] disabled:opacity-40"
          >
            <PlusCircle className="w-4 h-4" />
            {isSimulating ? 'Dispatching...' : 'Inject Patient Query'}
          </button>
        </form>
      )}
    </div>
  );
}
