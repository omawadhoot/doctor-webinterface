import React from 'react';
import { Shield, ShieldAlert, Activity, User, CheckCircle, Clock, Stethoscope } from 'lucide-react';

export default function Header({ tickets, isMockDb }) {
  const pendingCount = tickets.filter(t => t.status === 'pending').length;
  const answeredCount = tickets.filter(t => t.status === 'answered').length;

  return (
    <header className="bg-[#141822] border-b border-[#252b3b] py-3.5 px-6 flex items-center justify-between z-10 select-none">
      {/* Hospital / Clinic Brand */}
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-blue-600/15 border border-blue-500/30 text-blue-400">
          <Stethoscope className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-bold text-slate-100 tracking-tight">
              Surgical Teleconsultation Suite
            </h1>
            <span className="text-[10px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 font-mono font-medium">
              3D PACS v2.4
            </span>
          </div>
          <p className="text-xs text-slate-400 font-normal">Asymmetric Mixed Reality Clinical Review Portal</p>
        </div>
      </div>

      {/* Case Metrics */}
      <div className="hidden md:flex items-center gap-4">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1a1f2c] border border-[#262d3e]">
          <Clock className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-xs text-slate-300">
            Pending Review: <strong className="text-amber-400 font-semibold">{pendingCount}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1a1f2c] border border-[#262d3e]">
          <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-xs text-slate-300">
            Answered: <strong className="text-emerald-400 font-semibold">{answeredCount}</strong>
          </span>
        </div>
      </div>

      {/* Right Side: DB Info & Attending Surgeon */}
      <div className="flex items-center gap-4">
        {/* Database Status */}
        <div className={`flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-medium border ${isMockDb
            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
          }`}>
          {isMockDb ? <ShieldAlert className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Database:</span>
          <span>{isMockDb ? 'Local Diagnostic Store' : 'Live EHR'}</span>
        </div>

        {/* Attending Surgeon Profile */}
        <div className="flex items-center gap-2.5 pl-3 border-l border-[#262d3e]">
          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-800 text-blue-400 font-bold text-xs border border-slate-700">
            Dr
          </div>
          <div className="hidden lg:block text-left">
            <div className="text-xs font-semibold text-slate-200">Dr. Alex Sterling, MD</div>
            <div className="text-[10px] text-slate-400">Department of Hepatobiliary Surgery</div>
          </div>
        </div>
      </div>
    </header>
  );
}
