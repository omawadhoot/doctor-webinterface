import React, { useState } from 'react';
import { Play, PlusCircle, Mic, Terminal, ChevronDown, ChevronUp } from 'lucide-react';
import { createAnnotation } from '../firebase';

export default function SimulationPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [patientName, setPatientName] = useState('Jane Jenkins');
  const [segment, setSegment] = useState('Middle_Segment');
  const [text, setText] = useState('Feeling a dull pressure in this vertebral segment during lateral rotation.');
  const [hasVoice, setHasVoice] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);

  // Tiny silent sound WAV data url
  const MOCK_AUDIO_BASE64 = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

  const handleSimulate = async (e) => {
    e.preventDefault();
    if (!patientName.trim()) return;

    setIsSimulating(true);
    
    // Generate semi-random coordinate offset within bounds of the mesh segment cube (mesh size is 1.0x0.55x1.0)
    // We constrain the points to be on or near the surfaces of the cube
    const coordinates = {
      x: (Math.random() - 0.5) * 0.8, // -0.4 to 0.4
      y: (Math.random() - 0.5) * 0.4, // -0.2 to 0.2
      z: 0.51 * (Math.random() > 0.5 ? 1 : -1) // place exactly on front/back face for better visual placement
    };

    try {
      await createAnnotation({
        patientId: patientName,
        componentId: segment,
        coordinates: coordinates,
        noteText: text,
        audioUrl: hasVoice ? MOCK_AUDIO_BASE64 : "",
        doctorReply: "",
        doctorAudioUrl: "",
        status: "pending"
      });

      // Clear input text or cycle names
      const names = ['Emma Watson', 'James Carter', 'Sophia Lopez', 'William Davis'];
      setPatientName(names[Math.floor(Math.random() * names.length)]);
      setText('New simulated spatial query relative to ' + segment.replace('_', ' ') + '.');
    } catch (e) {
      console.error("Simulation error:", e);
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="absolute bottom-5 right-5 z-20 w-80 glass-panel rounded-xl shadow-2xl border border-white/10 select-none overflow-hidden transition-all">
      {/* Header Bar */}
      <div 
        onClick={() => setIsOpen(!isOpen)} 
        className="p-3 bg-slate-900/60 flex justify-between items-center cursor-pointer hover:bg-slate-900/80 transition-colors border-b border-white/5"
      >
        <span className="text-xs font-bold text-cyan-400 flex items-center gap-1.5 font-mono">
          <Terminal className="w-3.5 h-3.5" /> Quest 3 Patient Emulator
        </span>
        {isOpen ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronUp className="w-4 h-4 text-slate-400" />}
      </div>

      {/* Form Content */}
      {isOpen && (
        <form onSubmit={handleSimulate} className="p-4 space-y-3.5 text-left animate-fade-in">
          {/* Patient Selector */}
          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Patient Name</label>
            <input 
              type="text" 
              value={patientName} 
              onChange={e => setPatientName(e.target.value)}
              placeholder="e.g. Jane Doe"
              className="w-full bg-slate-950/60 border border-white/10 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Segment Selector */}
          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Spatial Segment ID</label>
            <select
              value={segment}
              onChange={e => setSegment(e.target.value)}
              className="w-full bg-slate-950/60 border border-white/10 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            >
              <option value="Top_Segment">Top Segment (L3 Spine Mock)</option>
              <option value="Middle_Segment">Middle Segment (L4 Spine Mock)</option>
              <option value="Bottom_Segment">Bottom Segment (L5 Spine Mock)</option>
            </select>
          </div>

          {/* Note Input */}
          <div className="space-y-1">
            <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Query Note</label>
            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              rows={2}
              placeholder="Add patient query note..."
              className="w-full bg-slate-950/60 border border-white/10 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Voice Clip Toggle */}
          <div className="flex items-center justify-between py-1 border-t border-b border-white/5">
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Mic className="w-3.5 h-3.5 text-cyan-400" /> Include Voice Clip
            </span>
            <input
              type="checkbox"
              checked={hasVoice}
              onChange={e => setHasVoice(e.target.checked)}
              className="w-4 h-4 accent-cyan-500 cursor-pointer"
            />
          </div>

          {/* Action Button */}
          <button
            type="submit"
            disabled={isSimulating || !patientName.trim()}
            className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-semibold rounded text-xs transition-all shadow-md active:scale-[0.98] disabled:opacity-50"
          >
            <PlusCircle className="w-4 h-4" /> 
            {isSimulating ? 'Sending...' : 'Inject Spatial Annotation'}
          </button>
        </form>
      )}
    </div>
  );
}
