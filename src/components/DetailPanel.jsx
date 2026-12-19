import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Pause, Mic, Square, Trash2, Send, CheckCircle2, 
  AlertTriangle, Volume2, User, HelpCircle, ShieldAlert, Edit3 
} from 'lucide-react';
import { uploadAudioClip, updateAnnotation, createAnnotation } from '../firebase';

export default function DetailPanel({ 
  ticket, 
  onReplySubmitted, 
  activeDoctorROI, 
  onClearActiveDoctorROI,
  onDeleteDoctorResponse,
  inputFocusTrigger = 0 
}) {
  const currentTicket = ticket || (activeDoctorROI ? {
    interaction_id: "new-clinical-roi",
    patientId: "Doctor Clinical Directive",
    componentId: activeDoctorROI.organNames || activeDoctorROI.organName,
    status: "pending",
    noteText: `Doctor-delineated region of interest on ${activeDoctorROI.organNames || activeDoctorROI.organName}. Formulate recommendations or surgical margin response below.`,
    audioUrl: "",
    doctorReply: "",
    doctorAudioUrl: ""
  } : null);

  const [replyText, setReplyText] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedUrl, setRecordedUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recordingError, setRecordingError] = useState('');
  const textareaRef = useRef(null);

  useEffect(() => {
    if (inputFocusTrigger > 0 && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [inputFocusTrigger]);
  
  // Custom Audio Player State (Patient Message)
  const [isPlayingPatient, setIsPlayingPatient] = useState(false);
  const [patientProgress, setPatientProgress] = useState(0);
  const [patientDuration, setPatientDuration] = useState(0);
  const [patientCurrentTime, setPatientCurrentTime] = useState(0);
  
  // Custom Audio Player State (Doctor Recorded Preview)
  const [isPlayingDoctor, setIsPlayingDoctor] = useState(false);
  const [doctorProgress, setDoctorProgress] = useState(0);
  const [doctorDuration, setDoctorDuration] = useState(0);
  const [doctorCurrentTime, setDoctorCurrentTime] = useState(0);

  // References
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const patientAudioRef = useRef(null);
  const doctorAudioRef = useRef(null);

  // Reset fields when active ticket or activeDoctorROI changes
  useEffect(() => {
    setReplyText(ticket?.doctorReply || '');
    setRecordedBlob(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
    }
    setRecordedUrl(ticket?.doctorAudioUrl || '');
    setIsRecording(false);
    setRecordingDuration(0);
    setRecordingError('');
    setIsPlayingPatient(false);
    setIsPlayingDoctor(false);
    setPatientProgress(0);
    setDoctorProgress(0);
    
    // Clear audio sources
    if (patientAudioRef.current) patientAudioRef.current.load();
    if (doctorAudioRef.current) doctorAudioRef.current.load();
  }, [ticket, activeDoctorROI]);

  // Recording Timer
  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  if (!ticket && !activeDoctorROI) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#070a13]/40">
        <HelpCircle className="w-16 h-16 text-slate-600 mb-4 animate-pulse" />
        <h3 className="text-base font-semibold text-slate-400">No Consultation Item Selected</h3>
        <p className="text-xs text-slate-500 max-w-sm mt-2">
          Click an annotation marker in the 3D canvas, draw a closed loop ROI, or choose a ticket from the sidebar to review details.
        </p>
      </div>
    );
  }

  const activeItem = ticket || currentTicket;
  const isPending = activeItem.status === 'pending';

  // ----------------------------------------
  // PATIENT AUDIO CONTROLS (SPEECH SYNTHESIS & AUDIO)
  // ----------------------------------------
  const togglePlayPatient = () => {
    if (!activeItem || !activeItem.noteText) return;

    if (isPlayingPatient) {
      if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
      }
      if (patientAudioRef.current) {
        patientAudioRef.current.pause();
      }
      setIsPlayingPatient(false);
      return;
    }

    // Instant English Web Speech API Synthesis
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(activeItem.noteText);
      utterance.lang = 'en-US';
      utterance.rate = 0.90;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const englishVoices = voices.filter(v => v.lang.startsWith('en-') || v.lang === 'en');
      
      const preferredVoice = englishVoices.find(v => 
        v.name.includes('Natural') || 
        v.name.includes('Online') || 
        v.name.includes('Google') || 
        v.name.includes('Jenny') || 
        v.name.includes('Aria') || 
        v.name.includes('Samantha') ||
        v.name.includes('Guy')
      ) || englishVoices.find(v => !v.name.includes('Desktop')) || englishVoices[0];

      if (preferredVoice) utterance.voice = preferredVoice;

      utterance.onstart = () => setIsPlayingPatient(true);
      utterance.onend = () => {
        setIsPlayingPatient(false);
        setPatientProgress(0);
        setPatientCurrentTime(0);
      };
      utterance.onerror = () => setIsPlayingPatient(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  const handlePatientTimeUpdate = () => {
    const audio = patientAudioRef.current;
    if (!audio) return;
    setPatientCurrentTime(audio.currentTime);
    if (audio.duration) {
      setPatientProgress((audio.currentTime / audio.duration) * 100);
    }
  };

  const handlePatientLoadedMetadata = () => {
    const audio = patientAudioRef.current;
    if (audio && audio.duration) {
      setPatientDuration(audio.duration);
    }
  };

  const handlePatientAudioEnd = () => {
    setIsPlayingPatient(false);
    setPatientProgress(0);
    setPatientCurrentTime(0);
  };

  const seekPatientAudio = (e) => {
    const audio = patientAudioRef.current;
    if (!audio || !audio.duration) return;
    const seekTime = (e.target.value / 100) * audio.duration;
    audio.currentTime = seekTime;
    setPatientProgress(e.target.value);
  };

  // ----------------------------------------
  // RECORDING FUNCTIONALITY
  // ----------------------------------------
  const startRecording = async () => {
    audioChunksRef.current = [];
    setRecordingError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      
      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      mediaRecorderRef.current.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setRecordedBlob(audioBlob);
        setRecordedUrl(url);
        
        // Stop all tracks on the stream to release microphone
        stream.getTracks().forEach(track => track.stop());
      };

      setRecordingDuration(0);
      setIsRecording(true);
      mediaRecorderRef.current.start();
    } catch (err) {
      console.error('Microphone access error:', err);
      setRecordingError('Failed to access microphone. Please allow permissions.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const deleteRecording = () => {
    setRecordedBlob(null);
    if (recordedUrl && !activeItem.doctorAudioUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl('');
    }
    setRecordingDuration(0);
    setIsPlayingDoctor(false);
    setDoctorProgress(0);
  };

  // ----------------------------------------
  // DOCTOR PREVIEW AUDIO CONTROLS
  // ----------------------------------------
  const togglePlayDoctor = () => {
    if (!recordedUrl || !doctorAudioRef.current) return;
    
    if (isPlayingDoctor) {
      doctorAudioRef.current.pause();
    } else {
      if (isPlayingPatient && patientAudioRef.current) {
        patientAudioRef.current.pause();
      }
      doctorAudioRef.current.play().catch(err => console.error(err));
    }
  };

  const handleDoctorTimeUpdate = () => {
    const audio = doctorAudioRef.current;
    if (!audio) return;
    setDoctorCurrentTime(audio.currentTime);
    if (audio.duration) {
      setDoctorProgress((audio.currentTime / audio.duration) * 100);
    }
  };

  const handleDoctorLoadedMetadata = () => {
    const audio = doctorAudioRef.current;
    if (audio && audio.duration) {
      setDoctorDuration(audio.duration);
    }
  };

  const handleDoctorAudioEnd = () => {
    setIsPlayingDoctor(false);
    setDoctorProgress(0);
    setDoctorCurrentTime(0);
  };

  const seekDoctorAudio = (e) => {
    const audio = doctorAudioRef.current;
    if (!audio || !audio.duration) return;
    const seekTime = (e.target.value / 100) * audio.duration;
    audio.currentTime = seekTime;
    setDoctorProgress(e.target.value);
  };

  // ----------------------------------------
  // SUBMIT REPLY
  // ----------------------------------------
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!replyText.trim() && !recordedBlob) return;

    setIsSubmitting(true);
    try {
      let finalAudioUrl = activeItem.doctorAudioUrl || '';
      
      // If we have a new recording blob, upload it
      if (recordedBlob) {
        finalAudioUrl = await uploadAudioClip(recordedBlob, 'doctor');
      }

      if (ticket) {
        const updatePayload = {
          doctorReply: replyText,
          doctorAudioUrl: finalAudioUrl,
          status: 'answered'
        };
        if (activeDoctorROI && activeDoctorROI.contourPoints) {
          updatePayload.doctorContourPoints = activeDoctorROI.contourPoints;
        }
        if (activeDoctorROI && activeDoctorROI.faceIndices) {
          updatePayload.doctorFaceIndices = activeDoctorROI.faceIndices;
        }
        await updateAnnotation(ticket.interaction_id, updatePayload);
      } else if (activeDoctorROI) {
        await createAnnotation({
          patientId: "Doctor Directive",
          mesh_reference: "AbdominalRoot.glb",
          componentId: activeDoctorROI.organName,
          contourPoints: activeDoctorROI.contourPoints,
          faceIndices: activeDoctorROI.faceIndices || [],
          markType: activeDoctorROI.markLabel || "Margin",
          noteText: `Doctor Clinical Directive on ${activeDoctorROI.organName}`,
          doctorReply: replyText,
          doctorAudioUrl: finalAudioUrl,
          status: 'answered',
        });
      }

      if (onReplySubmitted) {
        onReplySubmitted();
      }
    } catch (err) {
      console.error("Failed to submit reply:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Time Formatter
  const formatTime = (secs) => {
    if (isNaN(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#141822] overflow-y-auto">
      {/* Active Closed Loop ROI Banner */}
      {activeDoctorROI && (
        <div className="m-4 mb-0 p-3.5 rounded-xl border border-blue-500/30 bg-blue-950/20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <Edit3 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tracking-widest text-blue-400 uppercase font-bold">
                  {ticket ? '3D Annotation Attached to Response' : 'Closed Loop ROI'}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-medium">
                  {activeDoctorROI.markLabel || 'ROI'}
                </span>
              </div>
              <p className="text-xs text-slate-200 font-semibold mt-0.5">
                Delineated on {activeDoctorROI.organName?.toUpperCase()}
                {activeDoctorROI.faceIndices?.length > 0 && (
                  <span className="text-slate-400 font-normal ml-1.5 font-mono text-[11px]">
                    ({activeDoctorROI.faceIndices.length} faces acquired)
                  </span>
                )}
              </p>
            </div>
          </div>
          {onClearActiveDoctorROI && (
            <button
              onClick={onClearActiveDoctorROI}
              className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-white/10 transition-colors"
              title="Clear active ROI"
            >
              &times;
            </button>
          )}
        </div>
      )}

      {/* Header Info */}
      <div className="p-5 border-b border-[#252b3b] space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-xs text-slate-500 font-mono tracking-wide uppercase">
            CASE: {activeItem.interaction_id}
          </span>
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
            isPending ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
          }`}>
            {isPending ? 'Pending Assessment' : 'Completed'}
          </span>
        </div>
        <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
          <User className="w-4 h-4 text-blue-400" />
          {activeItem.patientId}
        </h2>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>Target Anatomy:</span>
          <span className="font-semibold text-slate-200 font-mono uppercase bg-[#1a1f2c] px-2 py-0.5 rounded border border-[#262d3e]">
            {activeItem.componentId}
          </span>
        </div>
      </div>

      <div className="p-5 space-y-5 flex-1">
        {/* Inquiry / Delineation Details */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
            {ticket ? "Patient Clinical Inquiry" : "Doctor Spatial Delineation"}
          </h3>
          <div className="p-4 rounded-xl bg-[#1a1f2c] border border-[#262d3e] space-y-3.5">
            <p className="text-sm text-slate-200 leading-relaxed font-sans">
              {ticket 
                ? (activeItem.noteText || <em className="text-slate-500">No text note recorded.</em>)
                : `Closed loop region delineated on ${activeDoctorROI?.organName?.toUpperCase()}. Formulate surgical recommendation, margin assessment, or follow-up directive below.`
              }
            </p>

            {/* Patient Voice Query & Audio Player (only if patient ticket with audio exists) */}
            {ticket && activeItem.audioUrl && (
              <div className="space-y-2">
                <div className="flex justify-between items-center text-[10px] text-blue-400 font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-blue-400" /> Patient Voice Recording
                  </span>
                </div>
                
                {/* Custom Styled Audio Player */}
                <div className="flex items-center gap-3 bg-[#141822] p-2.5 rounded-lg border border-[#262d3e]">
                  <button
                    type="button"
                    onClick={togglePlayPatient}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-sm transition-colors cursor-pointer active:scale-95"
                    title="Play/Pause Patient Audio Query"
                  >
                    {isPlayingPatient ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </button>
                  <div className="flex-1 flex flex-col gap-1">
                    <input
                      type="range"
                      value={patientProgress}
                      onChange={seekPatientAudio}
                      className="w-full h-1 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                      <span>{formatTime(patientCurrentTime)}</span>
                      <span>{formatTime(patientDuration)}</span>
                    </div>
                  </div>
                </div>

                <audio 
                  ref={patientAudioRef} 
                  src={activeItem.audioUrl} 
                  onTimeUpdate={handlePatientTimeUpdate}
                  onLoadedMetadata={handlePatientLoadedMetadata}
                  onEnded={handlePatientAudioEnd}
                  className="hidden" 
                />
              </div>
            )}
          </div>
        </div>

        {/* Doctor Consultation Answer Form */}
        <form onSubmit={handleSubmit} className="space-y-4 pt-3 border-t border-[#252b3b]">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">
            {isPending ? "Formulate Clinical Assessment" : "Consultation Reply Record"}
          </h3>

          <div className="space-y-3">
            {/* Text Area */}
            <textarea
              ref={textareaRef}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              disabled={!isPending || isSubmitting}
              placeholder="Enter surgical recommendation, prescription directive, or teleconsultation notes..."
              rows={4}
              className="w-full p-3.5 rounded-xl bg-[#1a1f2c] border border-[#262d3e] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors text-sm"
            />

            {/* Doctor Voice Recording Interface */}
            {isPending ? (
              <div className="space-y-3 p-3.5 rounded-xl bg-[#181d28] border border-[#252b3b]">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-300 font-medium">Attending Audio Assessment</span>
                  
                  {isRecording && (
                    <span className="flex items-center gap-1.5 text-xs text-rose-400 font-semibold font-mono">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                      Recording: {formatTime(recordingDuration)}
                    </span>
                  )}
                </div>

                {recordingError && (
                  <div className="flex items-center gap-1.5 text-xs text-rose-400 bg-rose-950/20 p-2 rounded-lg border border-rose-500/20">
                    <ShieldAlert className="w-4 h-4" />
                    <span>{recordingError}</span>
                  </div>
                )}

                {/* Recorder Control Buttons */}
                <div className="flex items-center gap-3">
                  {!isRecording && !recordedUrl && (
                    <button
                      type="button"
                      onClick={startRecording}
                      disabled={isSubmitting}
                      className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600/10 hover:bg-blue-600/20 border border-blue-500/30 text-blue-400 text-xs font-semibold transition-all"
                    >
                      <Mic className="w-3.5 h-3.5" /> Record Voice Assessment
                    </button>
                  )}

                  {isRecording && (
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-all"
                    >
                      <Square className="w-3.5 h-3.5" /> Complete Recording
                    </button>
                  )}

                  {recordedUrl && (
                    <div className="flex-1 flex items-center gap-3">
                      <audio 
                        ref={doctorAudioRef} 
                        src={recordedUrl} 
                        onTimeUpdate={handleDoctorTimeUpdate}
                        onLoadedMetadata={handleDoctorLoadedMetadata}
                        onEnded={handleDoctorAudioEnd}
                        className="hidden" 
                      />
                      <button
                        type="button"
                        onClick={togglePlayDoctor}
                        className="w-8 h-8 flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-colors"
                      >
                        {isPlayingDoctor ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </button>
                      <div className="flex-1 flex flex-col gap-0.5">
                        <input
                          type="range"
                          value={doctorProgress}
                          onChange={seekDoctorAudio}
                          className="w-full h-1"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400 font-mono">
                          <span>{formatTime(doctorCurrentTime)}</span>
                          <span>{formatTime(doctorDuration)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={deleteRecording}
                        className="p-2 rounded-lg bg-[#141822] border border-[#252b3b] text-slate-400 hover:text-rose-400 transition-all"
                        title="Delete recording"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              // Reply display for Answered items
              activeItem.doctorAudioUrl && (
                <div className="space-y-2">
                  <div className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5" /> Doctor Voice Directive
                  </div>
                  <audio 
                    ref={doctorAudioRef} 
                    src={activeItem.doctorAudioUrl} 
                    onTimeUpdate={handleDoctorTimeUpdate}
                    onLoadedMetadata={handleDoctorLoadedMetadata}
                    onEnded={handleDoctorAudioEnd}
                    className="hidden" 
                  />
                  <div className="flex items-center gap-3 bg-[#1a1f2c] p-2.5 rounded-lg border border-[#262d3e]">
                    <button
                      type="button"
                      onClick={togglePlayDoctor}
                      className="w-8 h-8 flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-colors"
                    >
                      {isPlayingDoctor ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                    </button>
                    <div className="flex-1 flex flex-col gap-1">
                      <input
                        type="range"
                        value={doctorProgress}
                        onChange={seekDoctorAudio}
                        className="w-full h-1"
                      />
                      <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                        <span>{formatTime(doctorCurrentTime)}</span>
                        <span>{formatTime(doctorDuration)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )
            )}
          </div>

          {/* Action Button */}
          {isPending ? (
            <button
              type="submit"
              disabled={(!replyText.trim() && !recordedBlob) || isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Persisting Directive...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" /> Submit Clinical Directive
                </>
              )}
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-center gap-2 p-2.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold rounded-lg select-none">
                <CheckCircle2 className="w-4 h-4" /> Case Assessment Completed
              </div>
              {onDeleteDoctorResponse && (
                <button
                  type="button"
                  onClick={() => onDeleteDoctorResponse(activeItem)}
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-rose-600/10 hover:bg-rose-600/20 border border-rose-500/30 text-rose-400 hover:text-rose-300 font-semibold text-xs transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Doctor's Response & Remove Annotations
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
