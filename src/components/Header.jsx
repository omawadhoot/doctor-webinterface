import React from 'react';
import { Database, Shield, ShieldAlert, Activity, User, CheckCircle, Clock } from 'lucide-react';

export default function Header({ tickets, isMockDb }) {
  const pendingCount = tickets.filter(t => t.status === 'pending').length;
  const answeredCount = tickets.filter(t => t.status === 'answered').length;
  
  return (
    <header className="glass-panel border-b border-white/5 py-4 px-6 flex items-center justify-between z-10 select-none">
      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 shadow-lg glow-cyan text-white">
          <Activity className="w-5 h-5 animate-pulse" />
        </div>
        <div>
          <h1 className="text-lg font-bold font-sans tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
            AETHERIS Teleconsult
          </h1>
          <p className="text-xs text-slate-400 font-medium">Asymmetric MR-to-Web Portal</p>
        </div>
      </div>

      {/* Statistics */}
      <div className="hidden md:flex items-center gap-6">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/40 border border-white/5">
          <Clock className="w-4 h-4 text-amber-400" />
          <span className="text-xs text-slate-300 font-medium">
            Pending: <strong className="text-amber-400 font-semibold">{pendingCount}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/40 border border-white/5">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span className="text-xs text-slate-300 font-medium">
            Answered: <strong className="text-emerald-400 font-semibold">{answeredCount}</strong>
          </span>
        </div>
      </div>

      {/* Right Side: DB Info & Doctor Profile */}
      <div className="flex items-center gap-4">
        {/* Database Badge */}
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border ${
          isMockDb 
            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' 
            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
        }`}>
          {isMockDb ? <ShieldAlert className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Database:</span>
          <span>{isMockDb ? 'Local Mock' : 'Live Firestore'}</span>
        </div>

        {/* Profile */}
        <div className="flex items-center gap-2 pl-3 border-l border-white/10">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-800 text-cyan-400 font-bold text-sm border border-cyan-500/20 shadow-md">
            Dr
          </div>
          <div className="hidden lg:block text-left">
            <div className="text-xs font-semibold">Dr. Alex Sterling</div>
            <div className="text-[10px] text-cyan-400 font-medium">Neurosurgeon</div>
          </div>
        </div>
      </div>
    </header>
  );
}
