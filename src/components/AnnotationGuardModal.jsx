import React, { useState } from 'react';
import { HelpCircle, Layers, ArrowRight, CornerDownLeft, AlertCircle, CheckCircle2 } from 'lucide-react';

/**
 * AnnotationGuardModal
 * 
 * Interactive clinical gatekeeper dialog when attempting to draw a consecutive annotation:
 * 1. Checks if doctor is done addressing information for the first annotation:
 *    - Yes -> Allows annotating the next annotation.
 *    - No  -> Asks whether this is part of a multi-part annotation:
 *             - Yes -> Allows annotating as a multi-part ROI.
 *             - No  -> Switches right back to the first annotation case input in the right sidebar.
 */
export default function AnnotationGuardModal({
  isOpen,
  currentAnnotation,
  onAllowNext,
  onAllowMultiPart,
  onReturnToSidebar,
  onClose
}) {
  const [step, setStep] = useState(1); // Step 1: Done with first? | Step 2: Multi-part?

  if (!isOpen) return null;

  const organName = currentAnnotation?.organName?.toUpperCase() || 'ANATOMICAL REGION';
  const markLabel = currentAnnotation?.markLabel || 'ROI';

  const handleDoneYes = () => {
    setStep(1);
    onAllowNext();
  };

  const handleDoneNo = () => {
    setStep(2);
  };

  const handleMultiPartYes = () => {
    setStep(1);
    onAllowMultiPart();
  };

  const handleMultiPartNo = () => {
    setStep(1);
    onReturnToSidebar();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#141822] border border-[#2e384d] rounded-2xl shadow-2xl overflow-hidden p-6 space-y-6">
        
        {step === 1 ? (
          /* STEP 1: Done addressing first annotation? */
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wide font-mono">
                  Pending Annotation Detected
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Consecutive annotation workflow guard
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#1a1f2c] border border-[#262d3e] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Target Anatomy:</span>
                <span className="font-mono font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                  {organName}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Annotation Type:</span>
                <span className="font-mono text-slate-200">{markLabel}</span>
              </div>
              <p className="text-xs text-slate-300 pt-2 border-t border-[#262d3e] leading-relaxed">
                You already have an active 3D annotation awaiting clinical recommendations in the sidebar.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-200">
                Have you finished addressing the clinical details for this annotation?
              </p>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleDoneYes}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Yes, I'm Done
                </button>
                <button
                  type="button"
                  onClick={handleDoneNo}
                  className="px-4 py-2.5 rounded-xl bg-[#1e2433] hover:bg-[#252c3e] text-slate-200 hover:text-white border border-[#2e384d] text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" /> No, Not Yet
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* STEP 2: Multi-part annotation? */
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wide font-mono">
                  Multi-Part Clinical ROI?
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Sub-region annotation linkage
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#1a1f2c] border border-[#262d3e] space-y-2">
              <p className="text-xs text-slate-300 leading-relaxed">
                Is this new annotation part of a <strong className="text-amber-300 font-semibold">multi-part annotation</strong> (e.g. secondary surgical margin, multiple tumor nodules, or dual anatomical ROIs) for this same case?
              </p>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={handleMultiPartYes}
                  className="w-full px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                  <Layers className="w-4 h-4" /> Yes, Link as Multi-Part Annotation
                </button>
                <button
                  type="button"
                  onClick={handleMultiPartNo}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#1e2433] hover:bg-[#252c3e] text-slate-200 hover:text-white border border-[#2e384d] text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
                >
                  <CornerDownLeft className="w-4 h-4" /> No, Return to First Annotation Input
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
