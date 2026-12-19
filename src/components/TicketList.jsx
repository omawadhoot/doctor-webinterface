import React, { useState } from 'react';
import { Search, Mic, CheckCircle, Clock, Eye, Trash2 } from 'lucide-react';

export default function TicketList({ tickets, activeTicketId, onSelectTicket, onDeleteDoctorResponse }) {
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
    <div className="w-full md:w-80 lg:w-96 flex flex-col h-full border-r border-[#252b3b] bg-[#141822]">
      {/* Search & Case Filters */}
      <div className="p-4 border-b border-[#252b3b] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">Patient Queries</h2>
          <span className="text-[10px] text-slate-400 font-mono">{filteredTickets.length} cases</span>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search patient, anatomy, notes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-[#1a1f2c] border border-[#262d3e] rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-1 p-1 bg-[#1a1f2c] rounded-lg border border-[#262d3e]">
          {['all', 'pending', 'answered'].map((type) => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={`flex-1 py-1 text-xs font-medium capitalize rounded transition-all ${
                filter === type
                  ? 'bg-blue-600 text-white shadow-sm font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Tickets List */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {filteredTickets.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-xs">
            No clinical records match the search criteria.
          </div>
        ) : (
          filteredTickets.map((ticket) => {
            const isSelected = ticket.interaction_id === activeTicketId;
            const isPending = ticket.status === 'pending';
            const hasDoctorResponse = !isPending || Boolean(ticket.doctorReply) || Boolean(ticket.doctorAudioUrl) || Boolean(ticket.doctorContourPoints) || ticket.patientId?.includes('Doctor');
            
            return (
              <div
                key={ticket.interaction_id}
                onClick={() => onSelectTicket(ticket)}
                className={`relative p-3.5 rounded-xl cursor-pointer select-none transition-all duration-150 border text-left ${
                  isSelected 
                    ? 'bg-[#202636] border-blue-500 shadow-sm ring-1 ring-blue-500/40'
                    : 'bg-[#181d28] border-[#252b3b] hover:bg-[#1e2330] hover:border-[#32394c]'
                }`}
              >
                {/* Visual Accent Bar on active selection */}
                {isSelected && (
                  <div className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r bg-blue-500" />
                )}

                {/* Top Row: Name and Time */}
                <div className="flex justify-between items-start mb-1.5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100 leading-tight">
                      {ticket.patientId}
                    </h3>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-[#13161f] border border-[#252b3b] text-slate-300 font-medium font-mono uppercase mt-1 inline-block">
                      {ticket.componentId.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
                    <span>{formatRelativeTime(ticket.timestamp)}</span>
                    <span className={`w-2 h-2 rounded-full ${
                      isPending ? 'bg-rose-500' : 'bg-emerald-500'
                    }`} />
                  </div>
                </div>

                {/* Note text preview */}
                <p className="text-xs text-slate-300 line-clamp-2 mb-3 leading-relaxed">
                  {ticket.noteText || "Voice consultation query."}
                </p>

                {/* Bottom Row indicators */}
                <div className="flex justify-between items-center text-[10px] text-slate-400 pt-2 border-t border-[#252b3b]">
                  <div className="flex items-center gap-3">
                    {ticket.audioUrl && (
                      <span className="flex items-center gap-1 text-blue-400 font-medium">
                        <Mic className="w-3 h-3" /> Voice Audio
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`flex items-center gap-1 font-medium ${
                      isPending ? 'text-amber-400' : 'text-emerald-400'
                    }`}>
                      {isPending ? (
                        <>
                          <Clock className="w-3 h-3" /> Needs Assessment
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-3 h-3" /> Reviewed
                        </>
                      )}
                    </span>
                    {onDeleteDoctorResponse && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteDoctorResponse(ticket);
                        }}
                        title={hasDoctorResponse ? "Delete doctor response & remove annotations" : "Delete query card & remove annotation"}
                        className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
