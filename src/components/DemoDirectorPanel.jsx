import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, RotateCcw, ChevronLeft, ChevronRight, X, Volume2, Film, CheckSquare, Sparkles } from 'lucide-react';

const SCENES = [
  {
    id: 1,
    title: "1. Platform Overview & 3D Model View",
    audioSrc: "/demo_audio/scene1_intro.mp3",
    duration: "18s",
    actions: [
      "Show the clean 3D abdominal model in Diagnostic Orbit view.",
      "Gently orbit/rotate the model with mouse left-click to showcase the 3D organ segmentation (liver, stomach, gallbladder, kidneys).",
      "Point out the left triage queue and top clinic stats."
    ],
    script: "Welcome to the Surgical XR Teleconsultation platform—bridging post-operative patients recovering at home in spatial computing with clinicians in the surgical suite. At the center of the workspace is a patient-specific 3D anatomical model reconstructed from diagnostic CT scans, providing full spatial context across segmented organs."
  },
  {
    id: 2,
    title: "2. Patient XR Simulator (Draw & Inject)",
    audioSrc: "/demo_audio/scene2_patient_xr.mp3",
    duration: "23s",
    actions: [
      "Click 'Patient XR Client Simulator' at bottom-right to expand it.",
      "Set Patient Identifier to 'Marcus Sterling' and Target to 'Liver (Hepatic)'.",
      "Click 'Draw on Organ' — observe the blue 'Patient XR Annotate' cursor.",
      "Draw a closed loop on the upper liver dome — watch it snap and display 'ROI Captured'.",
      "Click 'Inject Patient Query' button to transmit."
    ],
    script: "Here, the Patient XR Simulator emulates what a patient sees inside their headset. Patient Marcus Sterling, recovering from a partial hepatectomy, is experiencing focal pain. By selecting the liver and clicking Draw on Organ, Marcus outlines the exact region of discomfort directly on the liver surface. The system captures the anatomical faces and transmits the spatial contour and voice query directly to the clinical queue."
  },
  {
    id: 3,
    title: "3. Doctor Intake & Intelligent Auto-Framing",
    audioSrc: "/demo_audio/scene3_doctor_intake.mp3",
    duration: "17s",
    actions: [
      "Observe Marcus Sterling's new ticket appear in real time in the left sidebar with coral 'Needs Assessment' badge.",
      "Click Marcus Sterling's card.",
      "Watch the 3D camera smoothly zoom in and frame the exact hepatic annotation area from an exterior viewing angle."
    ],
    script: "In the surgical clinic, Dr. Chen's dashboard updates in real time. Marcus's case appears with a Needs Assessment status. Clicking his card automatically commands the camera to zoom into the exact annotation site, framing the patient's contour from an exterior surface perspective so tissue details are immediately visible."
  },
  {
    id: 4,
    title: "4. Multimodal Assessment & 3D Directive",
    audioSrc: "/demo_audio/scene4_doctor_directive.mp3",
    duration: "19s",
    actions: [
      "Review the right Detail Panel: patient description, voice clip toggle, and the glowing red ROI patch on the liver.",
      "Click '3D Annotate' on the top-right toolbar.",
      "Select 'Surgical Margin' (blue preset).",
      "Draw a boundary contour on the liver next to Marcus's red annotation.",
      "In the right panel, type guidance or click microphone."
    ],
    script: "Dr. Chen reviews the patient's voice audio and inspects the highlighted tissue faces. To formulate a visual directive, she enters 3D Annotate mode and selects Surgical Margin. Drawing a secondary boundary directly over the 3D liver, she delineates the healing resection margin, visualising safe physical movement boundaries for the patient."
  },
  {
    id: 5,
    title: "5. Response Submission & Viewport Reset",
    audioSrc: "/demo_audio/scene5_conclusion.mp3",
    duration: "19s",
    actions: [
      "Click 'Submit Clinical Reply' in the right sidebar.",
      "Notice the ticket status updates to 'Reviewed' (green checkmark) and the view reverts to Diagnostic Orbit.",
      "Press Escape key on keyboard to demonstrate instant camera reset.",
      "Point out the Trash icon on cards allowing deletion of queries when completed."
    ],
    script: "The surgeon attaches her voice guidance and submits the assessment. Marcus's ticket updates to Reviewed, and the 3D viewport smoothly reverts to diagnostic orbit. With intuitive keyboard shortcuts like Escape to reset perspective and full annotation lifecycle controls, the platform delivers precision spatial telehealth for surgical recovery."
  }
];

export default function DemoDirectorPanel({ isOpen, onClose }) {
  const [currentSceneIdx, setCurrentSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullPlaying, setIsFullPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const audioRef = useRef(null);
  const fullAudioRef = useRef(null);

  const scene = SCENES[currentSceneIdx];

  // Stop audio on scene change
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      setAudioProgress(0);
    }
  }, [currentSceneIdx]);

  const togglePlayScene = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      if (fullAudioRef.current && isFullPlaying) {
        fullAudioRef.current.pause();
        setIsFullPlaying(false);
      }
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const togglePlayFull = () => {
    if (!fullAudioRef.current) return;
    if (isFullPlaying) {
      fullAudioRef.current.pause();
      setIsFullPlaying(false);
    } else {
      if (audioRef.current && isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
      fullAudioRef.current.play();
      setIsFullPlaying(true);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed top-16 right-6 z-50 w-96 bg-[#141822] rounded-2xl shadow-2xl border border-blue-500/30 overflow-hidden select-none animate-in fade-in slide-in-from-top-2 duration-200">
      {/* Hidden audio elements */}
      <audio
        ref={audioRef}
        src={scene.audioSrc}
        onTimeUpdate={(e) => {
          if (e.target.duration) {
            setAudioProgress((e.target.currentTime / e.target.duration) * 100);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setAudioProgress(0);
        }}
      />
      <audio
        ref={fullAudioRef}
        src="/demo_audio/full_demonstration_narration.mp3"
        onEnded={() => setIsFullPlaying(false)}
      />

      {/* Header Bar */}
      <div className="p-3 bg-[#1a2030] flex items-center justify-between border-b border-[#252b3b]">
        <div className="flex items-center gap-2">
          <span className="p-1 rounded-md bg-blue-500/20 text-blue-400">
            <Film className="w-4 h-4" />
          </span>
          <span className="text-xs font-bold text-slate-100 font-mono tracking-wide uppercase">
            Clinical Demo Director
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 font-mono">
            {currentSceneIdx + 1}/5
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800 transition-colors"
          title="Minimize Director"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body Content */}
      <div className="p-4 space-y-3.5 text-left text-xs max-h-[75vh] overflow-y-auto">
        {/* Title */}
        <div>
          <span className="text-[10px] text-blue-400 font-bold uppercase tracking-wider font-mono">
            Current Stage ({scene.duration})
          </span>
          <h4 className="text-sm font-semibold text-slate-100 mt-0.5">
            {scene.title}
          </h4>
        </div>

        {/* Action Checklist */}
        <div className="space-y-1.5 bg-[#181d2a] p-3 rounded-xl border border-[#252c3f]">
          <span className="text-[10px] font-bold text-amber-400 font-mono uppercase tracking-wider flex items-center gap-1">
            <CheckSquare className="w-3 h-3" /> Screen Actions:
          </span>
          <ul className="space-y-1 text-slate-300 text-xs">
            {scene.actions.map((act, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-blue-400 font-bold font-mono text-[11px] leading-tight">•</span>
                <span className="leading-snug">{act}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Voiceover Script Preview */}
        <div className="space-y-1 bg-[#181d2a] p-3 rounded-xl border border-[#252c3f]">
          <span className="text-[10px] font-bold text-slate-400 font-mono uppercase tracking-wider flex items-center gap-1">
            <Volume2 className="w-3 h-3 text-blue-400" /> Voiceover Script:
          </span>
          <p className="text-xs text-slate-300 italic leading-relaxed">
            "{scene.script}"
          </p>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-[#202636] h-1.5 rounded-full overflow-hidden">
          <div
            className="bg-blue-500 h-full transition-all duration-150"
            style={{ width: `${audioProgress}%` }}
          />
        </div>

        {/* Playback Controls */}
        <div className="flex items-center justify-between pt-1">
          <button
            onClick={togglePlayScene}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium shadow-md transition-all active:scale-95 cursor-pointer text-xs"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pause Voice' : `Play Scene Voice (${scene.duration})`}</span>
          </button>

          <button
            onClick={() => {
              if (audioRef.current) {
                audioRef.current.currentTime = 0;
                audioRef.current.play();
                setIsPlaying(true);
              }
            }}
            className="p-2 rounded-lg bg-[#1a2030] hover:bg-[#222a40] text-slate-300 border border-[#273044] transition-colors"
            title="Replay from start"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Continuous Narration Toggle */}
        <div className="pt-2 border-t border-[#252c3f] flex items-center justify-between">
          <span className="text-[11px] text-slate-400">Full continuous audio (1m 35s):</span>
          <button
            onClick={togglePlayFull}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border transition-colors ${
              isFullPlaying
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-[#1a2030] hover:bg-[#20273c] text-slate-300 border-[#273044]'
            }`}
          >
            {isFullPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isFullPlaying ? 'Pause Full' : 'Play Full Audio'}</span>
          </button>
        </div>

        {/* Scene Stepper */}
        <div className="flex items-center justify-between pt-2 border-t border-[#252c3f]">
          <button
            onClick={() => setCurrentSceneIdx(prev => Math.max(0, prev - 1))}
            disabled={currentSceneIdx === 0}
            className="flex items-center gap-1 text-xs text-slate-300 hover:text-white disabled:opacity-30 disabled:hover:text-slate-300 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Previous
          </button>
          <span className="text-[11px] font-mono text-slate-400">
            Step {currentSceneIdx + 1} of {SCENES.length}
          </span>
          <button
            onClick={() => setCurrentSceneIdx(prev => Math.min(SCENES.length - 1, prev + 1))}
            disabled={currentSceneIdx === SCENES.length - 1}
            className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-semibold disabled:opacity-30 disabled:hover:text-blue-400 cursor-pointer"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
