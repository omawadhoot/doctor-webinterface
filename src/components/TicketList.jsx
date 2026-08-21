import React, { useState } from 'react';
import { Search, Mic, CheckCircle, Clock, Eye } from 'lucide-react';

export default function TicketList({ tickets, activeTicketId, onSelectTicket }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all, pending, answered

  // Helper for relative time formatting
  const formatRelativeTime = (isoString) => {
    try {
      const date = new Date(isoString);
      const diffMs = Date.now() - date.getTime();
      const diffSec = Math.floor(diffMs / 1000);
      const diffMin = Math.floor(diffSec / 60);
      const diffHour = Math.floor(diffMin / 60);
      
      if (diffSec < 60) return 'Just now';
      if (diffMin < 60) return `${diffMin}m ago`;
      if (diffHour < 24) return `${diffHour}h ago`;
      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch (e) {
      return '';
    }
  };

  const filteredTickets = tickets.filter(ticket => {
    const matchesSearch = 
      ticket.patientId.toLowerCase().includes(search.toLowerCase()) ||
      ticket.componentId.toLowerCase().includes(search.toLowerCase()) ||
      ticket.noteText.toLowerCase().includes(search.toLowerCase());
    
    if (filter === 'pending') {
      return matchesSearch && ticket.status === 'pending';
    }
    if (filter === 'answered') {
      return matchesSearch && ticket.status === 'answered';
    }
    return matchesSearch;
  });

  return (
    <div className="w-full md:w-80 lg:w-96 flex flex-col h-full border-r border-white/5 bg-[#0b0f19]/80 backdrop-blur-md">
      {/* Search Header */}
      <div className="p-4 border-b border-white/5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Patient Queries</h2>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search tickets, components..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-900/60 border border-white/10 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-colors"
          />
        </div>

        {/* Filter Buttons */}
        <div className="flex gap-1.5 p-0.5 bg-slate-900/60 rounded-lg border border-white/5">
          {['all', 'pending', 'answered'].map((type) => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={`flex-1 py-1.5 text-xs font-semibold capitalize rounded-md transition-all ${
                filter === type
                  ? 'bg-slate-800 text-cyan-400 shadow-sm border border-white/5'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Tickets List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {filteredTickets.length === 0 ? (
          <div className="text-center py-10 text-slate-500 text-xs">
            No matching patient records found.
          </div>
        ) : (
          filteredTickets.map((ticket) => {
            const isSelected = ticket.interaction_id === activeTicketId;
            const isPending = ticket.status === 'pending';
            
            return (
              <div
                key={ticket.interaction_id}
                onClick={() => onSelectTicket(ticket)}
                className={`relative p-3.5 rounded-xl cursor-pointer select-none transition-all duration-200 border text-left ${
                  isSelected 
                    ? 'bg-cyan-950/20 border-cyan-500/50 shadow-md ring-1 ring-cyan-500/30'
                    : 'bg-[#111928]/40 border-white/5 hover:bg-slate-900/60 hover:border-white/10'
                }`}
              >
                {/* Visual Accent Bar on active selection */}
                {isSelected && (
                  <div className="absolute left-0 top-3 bottom-3 w-1 rounded-r-md bg-cyan-400 glow-cyan" />
                )}

                {/* Top Row: Name and Time */}
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-200 leading-tight">
                      {ticket.patientId}
                    </h3>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-white/5 text-slate-400 font-medium font-mono uppercase mt-1 inline-block">
                      {ticket.componentId.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span>{formatRelativeTime(ticket.timestamp)}</span>
                    <span className={`w-2 h-2 rounded-full ${
                      isPending ? 'bg-red-500 glow-red animate-pulse' : 'bg-emerald-500 glow-green'
                    }`} />
                  </div>
                </div>

                {/* Note text preview */}
                <p className="text-xs text-slate-400 line-clamp-2 mb-3 leading-relaxed">
                  {ticket.noteText || "Voice note only."}
                </p>

                {/* Bottom Row indicators */}
                <div className="flex justify-between items-center text-[10px] text-slate-400 pt-2.5 border-t border-white/5">
                  <div className="flex items-center gap-3">
                    {ticket.audioUrl && (
                      <span className="flex items-center gap-1 text-cyan-400/90 font-medium">
                        <Mic className="w-3.5 h-3.5" /> Voice message
                      </span>
                    )}
                  </div>
                  <span className={`flex items-center gap-1 ${
                    isPending ? 'text-amber-500/90' : 'text-emerald-500'
                  }`}>
                    {isPending ? (
                      <>
                        <Clock className="w-3 h-3" /> Needs reply
                      </>
                    ) : (
                      <>
                        <CheckCircle className="w-3 h-3" /> Answered
                      </>
                    )}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
