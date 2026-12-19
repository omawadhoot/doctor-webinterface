import React, { useState, useEffect, useRef } from 'react';
import Header from './components/Header';
import TicketList from './components/TicketList';
import DetailPanel from './components/DetailPanel';
import ThreeCanvas from './components/ThreeCanvas';
import SimulationPanel from './components/SimulationPanel';
import AnnotationGuardModal from './components/AnnotationGuardModal';
import { subscribeToAnnotations, isMock, resetDoctorResponse, deleteAnnotation } from './firebase';
import { HelpCircle, Layers, RefreshCw } from 'lucide-react';

export default function App() {
  const [tickets, setTickets] = useState([]);
  const [activeTicketId, setActiveTicketId] = useState(null);
  const [activeComponentId, setActiveComponentId] = useState(null);
  const [activeDoctorROI, setActiveDoctorROI] = useState(null);
  const [loading, setLoading] = useState(true);

  // Consecutive & Multi-Part Annotation Gating States
  const [isGuardOpen, setIsGuardOpen] = useState(false);
  const [allowConsecutive, setAllowConsecutive] = useState(false);
  const [isMultiPart, setIsMultiPart] = useState(false);
  const [inputFocusTrigger, setInputFocusTrigger] = useState(0);

  // Ref callbacks from ThreeCanvas to clear strokes & exit draw mode from outside React
  const clearAllAnnotationsRef = useRef(null);
  const resetDrawModeRef = useRef(null);

  // Patient XR Simulator — pending annotation drawn by patient in ThreeCanvas
  const [pendingPatientAnnotation, setPendingPatientAnnotation] = useState(null);
  const startPatientAnnotateRef = useRef(null);

  // Subscribe to Firestore / localStorage Mock changes
  useEffect(() => {
    const unsubscribe = subscribeToAnnotations((querySnapshot) => {
      const annotationsList = [];
      querySnapshot.docs.forEach((doc) => {
        annotationsList.push({ ...doc.data(), interaction_id: doc.id });
      });
      
      // Sort annotations: pending first, then by timestamp descending
      annotationsList.sort((a, b) => {
        if (a.status === 'pending' && b.status === 'answered') return -1;
        if (a.status === 'answered' && b.status === 'pending') return 1;
        return new Date(b.timestamp) - new Date(a.timestamp);
      });

      setTickets(annotationsList);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Handle closed loop created by doctor drawing (or updated on undo/redo/clear)
  const handleDoctorLoopClosed = (newLoopData) => {
    if (!newLoopData) {
      setActiveDoctorROI(null);
      setAllowConsecutive(false);
      setIsMultiPart(false);
      return;
    }

    if (isMultiPart && activeDoctorROI) {
      // Merge into a multi-part clinical annotation
      const existingParts = activeDoctorROI.parts || [activeDoctorROI];
      const updatedParts = [...existingParts, newLoopData];
      const combinedContourPoints = updatedParts.flatMap(p => p.contourPoints || []);
      const combinedFaceIndices = Array.from(new Set(updatedParts.flatMap(p => p.faceIndices || [])));
      const combinedOrganNames = Array.from(new Set(updatedParts.map(p => p.organName?.toUpperCase()))).join(' + ');

      setActiveDoctorROI({
        ...activeDoctorROI,
        parts: updatedParts,
        contourPoints: combinedContourPoints,
        faceIndices: combinedFaceIndices,
        organNames: combinedOrganNames,
      });

      // Strict condition: Reset flags so consecutive annotation #3 prompts the condition again!
      setIsMultiPart(false);
      setAllowConsecutive(false);
      return;
    }

    setActiveDoctorROI(newLoopData);
    setAllowConsecutive(false);
  };

  // Sync selection helper
  const handleSelectTicket = (ticket) => {
    setActiveTicketId(ticket.interaction_id);
    setActiveComponentId(null); // Clear raw component selection when inspecting ticket
    setActiveDoctorROI(null);
  };

  // Sync segment click helper — selects the anatomical organ without activating patient queries
  const handleSelectComponent = (componentId) => {
    setActiveComponentId(componentId);
    // Patient queries are only activated by explicitly clicking them through the sidebar
  };

  // Reset selection & camera view helper
  const handleResetView = () => {
    setActiveTicketId(null);
    setActiveComponentId(null);
    setActiveDoctorROI(null);
  };

  // Delete a ticket or doctor's submitted response + remove all 3D annotations from the scene
  const handleDeleteDoctorResponse = async (ticket) => {
    if (!ticket) return;
    const id = ticket.interaction_id;
    const hasDoctorResponse = ticket.status === 'answered' || Boolean(ticket.doctorReply) || Boolean(ticket.doctorAudioUrl) || Boolean(ticket.doctorContourPoints);

    try {
      if (hasDoctorResponse && !ticket.patientId?.includes('Doctor')) {
        // Has a doctor reply: reset doctor's response back to pending
        await resetDoctorResponse(id);
      } else {
        // Pending patient query, simulated query, or doctor directive: delete query completely from sidebar
        await deleteAnnotation(id);
      }
    } catch (err) {
      console.error('Failed to delete ticket / doctor response:', err);
    }
    // Clear 3D scene strokes and patches, and exit annotate mode via ThreeCanvas refs
    if (typeof clearAllAnnotationsRef.current === 'function') {
      clearAllAnnotationsRef.current();
    }
    if (typeof resetDrawModeRef.current === 'function') {
      resetDrawModeRef.current();
    }
    // Reset sidebar state
    setActiveDoctorROI(null);
    setAllowConsecutive(false);
    setIsMultiPart(false);
    if (activeTicketId === id) {
      setActiveTicketId(null);
    }
  };

  const activeTicket = tickets.find(t => t.interaction_id === activeTicketId) || null;

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[#11141c] font-sans selection:bg-blue-500/30 selection:text-blue-200">
      {/* Top Header */}
      <Header tickets={tickets} isMockDb={isMock} />

      {/* Main Body */}
      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[#11141c]">
          <RefreshCw className="w-8 h-8 text-blue-500 animate-spin" />
          <p className="text-xs text-slate-400 font-mono">Synchronizing clinical data repository...</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden relative">
          
          {/* Left Panel: Ticket List */}
          <TicketList 
            tickets={tickets} 
            activeTicketId={activeTicketId}
            onSelectTicket={handleSelectTicket}
            onDeleteDoctorResponse={handleDeleteDoctorResponse}
          />

          {/* Center Panel: Three.js Viewport */}
          <div className="flex-1 h-2/3 md:h-full relative border-r border-[#252b3b] bg-[#11141c]">
            <ThreeCanvas 
              tickets={tickets}
              activeTicket={activeTicket}
              onSelectTicket={handleSelectTicket}
              activeComponentId={activeComponentId}
              onSelectComponent={handleSelectComponent}
              onResetView={handleResetView}
              onDoctorLoopClosed={handleDoctorLoopClosed}
              hasPendingAnnotation={Boolean(activeDoctorROI)}
              allowConsecutiveAnnotation={Boolean(allowConsecutive)}
              onRequestConsecutiveAnnotation={() => setIsGuardOpen(true)}
              onRegisterClearAll={(fn) => { clearAllAnnotationsRef.current = fn; }}
              onRegisterResetDrawMode={(fn) => { resetDrawModeRef.current = fn; }}
              onRegisterPatientAnnotate={(fn) => { startPatientAnnotateRef.current = fn; }}
              onPatientLoopClosed={(loopData) => setPendingPatientAnnotation(loopData)}
            />

            {/* Patient XR Stream Emulator */}
            <SimulationPanel
              onStartPatientAnnotate={(segmentName) => {
                if (typeof startPatientAnnotateRef.current === 'function') {
                  startPatientAnnotateRef.current(segmentName);
                }
              }}
              pendingPatientAnnotation={pendingPatientAnnotation}
              onPatientQueryInjected={() => {
                setPendingPatientAnnotation(null);
                if (typeof clearAllAnnotationsRef.current === 'function') {
                  clearAllAnnotationsRef.current();
                }
              }}
            />

          </div>

          {/* Right Panel: Detail Inspection & Doctor Form */}
          <div className="w-full md:w-96 lg:w-[420px] h-1/3 md:h-full flex flex-col border-t md:border-t-0 border-[#252b3b] bg-[#141822]">
            {activeTicket || activeDoctorROI ? (
              <DetailPanel 
                ticket={activeTicket} 
                activeDoctorROI={activeDoctorROI}
                onClearActiveDoctorROI={() => {
                  setActiveDoctorROI(null);
                  setAllowConsecutive(false);
                  setIsMultiPart(false);
                }}
                onReplySubmitted={() => {
                  setActiveDoctorROI(null);
                  setAllowConsecutive(false);
                  setIsMultiPart(false);
                  // Exit annotate mode and clear any remaining stroke visuals
                  if (typeof resetDrawModeRef.current === 'function') {
                    resetDrawModeRef.current();
                  }
                }}
                onDeleteDoctorResponse={handleDeleteDoctorResponse}
                inputFocusTrigger={inputFocusTrigger}
              />
            ) : activeComponentId ? (
              // If segment clicked but has no tickets
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#141822]">
                <Layers className="w-12 h-12 text-slate-600 mb-4" />
                <h3 className="text-xs font-semibold text-slate-300 font-mono uppercase tracking-wider">
                  {activeComponentId.replace('_', ' ')}
                </h3>
                <p className="text-xs text-slate-400 mt-2 max-w-xs leading-relaxed">
                  No active patient queries recorded for this anatomical region.
                </p>
                <div className="mt-4 p-3 rounded-lg bg-[#1a1f2c] border border-[#262d3e] text-[11px] text-left text-slate-400 max-w-[280px]">
                  <strong>Clinical Note:</strong> Use <em>3D Annotate</em> to draw a surgical contour or review other segments.
                </div>
              </div>
            ) : (
              // Initial empty state
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#141822]">
                <HelpCircle className="w-10 h-10 text-slate-600 mb-3" />
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">Clinical Session Ready</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-[240px] leading-relaxed">
                  Select a patient query from the queue or click on 3D anatomy to review.
                </p>
              </div>
            )}
          </div>
          
        </div>
      )}

      {/* Consecutive & Multi-Part Annotation Gatekeeper Dialog */}
      <AnnotationGuardModal
        isOpen={isGuardOpen}
        currentAnnotation={activeDoctorROI}
        onAllowNext={() => {
          setIsGuardOpen(false);
          setAllowConsecutive(true);
        }}
        onAllowMultiPart={() => {
          setIsGuardOpen(false);
          setIsMultiPart(true);
          setAllowConsecutive(true);
        }}
        onReturnToSidebar={() => {
          setIsGuardOpen(false);
          setAllowConsecutive(false);
          setIsMultiPart(false);
          setInputFocusTrigger(prev => prev + 1);
        }}
        onClose={() => setIsGuardOpen(false)}
      />
    </div>
  );
}
