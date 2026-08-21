import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import TicketList from './components/TicketList';
import DetailPanel from './components/DetailPanel';
import ThreeCanvas from './components/ThreeCanvas';
import SimulationPanel from './components/SimulationPanel';
import { subscribeToAnnotations, isMock } from './firebase';
import { HelpCircle, Layers, RefreshCw } from 'lucide-react';

export default function App() {
  const [tickets, setTickets] = useState([]);
  const [activeTicketId, setActiveTicketId] = useState(null);
  const [activeComponentId, setActiveComponentId] = useState(null);
  const [loading, setLoading] = useState(true);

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

  // Sync selection helper
  const handleSelectTicket = (ticket) => {
    setActiveTicketId(ticket.interaction_id);
    setActiveComponentId(null); // Clear raw component selection when inspecting ticket
  };

  // Sync segment click helper
  const handleSelectComponent = (componentId) => {
    setActiveComponentId(componentId);
    
    // Find if there are tickets associated with this segment
    const segmentTickets = tickets.filter(t => t.componentId === componentId);
    if (segmentTickets.length > 0) {
      // Prioritize pending tickets
      const pendingTicket = segmentTickets.find(t => t.status === 'pending');
      if (pendingTicket) {
        setActiveTicketId(pendingTicket.interaction_id);
      } else {
        // Fall back to first answered ticket
        setActiveTicketId(segmentTickets[0].interaction_id);
      }
    } else {
      // If no tickets on this node, clear selected ticket but show node details
      setActiveTicketId(null);
    }
  };

  const activeTicket = tickets.find(t => t.interaction_id === activeTicketId) || null;

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[#070a13] font-sans selection:bg-cyan-500/30 selection:text-cyan-200">
      {/* Top Header */}
      <Header tickets={tickets} isMockDb={isMock} />

      {/* Main Body */}
      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[#070a13]">
          <RefreshCw className="w-10 h-10 text-cyan-500 animate-spin" />
          <p className="text-xs text-slate-400 font-mono">Synchronizing clinical data overlay...</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden relative">
          
          {/* Left Panel: Ticket List */}
          <TicketList 
            tickets={tickets} 
            activeTicketId={activeTicketId}
            onSelectTicket={handleSelectTicket}
          />

          {/* Center Panel: Three.js Viewport */}
          <div className="flex-1 h-2/3 md:h-full relative border-r border-white/5 bg-[#070a13]">
            <ThreeCanvas 
              tickets={tickets}
              activeTicket={activeTicket}
              onSelectTicket={handleSelectTicket}
              activeComponentId={activeComponentId}
              onSelectComponent={handleSelectComponent}
            />

            {/* Simulated Quest 3 overlay in bottom right */}
            <SimulationPanel />
          </div>

          {/* Right Panel: Detail Inspection & Doctor Form */}
          <div className="w-full md:w-96 lg:w-[420px] h-1/3 md:h-full flex flex-col border-t md:border-t-0 border-white/5 bg-[#0b0f19]/90 backdrop-blur-md">
            {activeTicket ? (
              <DetailPanel 
                ticket={activeTicket} 
                onReplySubmitted={() => {
                  // Keep inspection active but visual state updates automatically through subscription
                }}
              />
            ) : activeComponentId ? (
              // If segment clicked but has no tickets
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#0d1426]/60 backdrop-blur-md">
                <Layers className="w-16 h-16 text-cyan-600/40 mb-4 animate-pulse" />
                <h3 className="text-sm font-semibold text-slate-300 font-mono uppercase tracking-wide">
                  {activeComponentId.replace('_', ' ')}
                </h3>
                <p className="text-xs text-slate-400 mt-2 max-w-xs leading-relaxed">
                  This anatomical component has no active patient queries.
                </p>
                <div className="mt-4 p-3 rounded-lg bg-slate-950/40 border border-white/5 text-[10px] text-left text-slate-500 max-w-[280px]">
                  <strong>Tip:</strong> Open the <em>Quest 3 Emulator</em> in the bottom right to drop a query pin directly onto this segment.
                </div>
              </div>
            ) : (
              // Initial empty state
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#0d1426]/60 backdrop-blur-md">
                <HelpCircle className="w-12 h-12 text-slate-700 mb-3" />
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Session Active</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-[240px] leading-relaxed">
                  Select a patient ticket or click a 3D component to begin review.
                </p>
              </div>
            )}
          </div>
          
        </div>
      )}
    </div>
  );
}
