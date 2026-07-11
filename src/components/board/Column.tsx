'use client';

import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { TaskStatus, UserRole } from '@/lib/types';

interface ColumnProps {
  id: TaskStatus;
  title: string;
  userRole: UserRole;
  count: number;
  totalHours: number;
  doneHoursThisWeek?: number;
  children: React.ReactNode;
}

export default function Column({
  id,
  title,
  userRole,
  count,
  totalHours,
  doneHoursThisWeek = 0,
  children,
}: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col-${id}`,
  });

  const isDoneCol = id === 'Done';
  const isLocked = isDoneCol && userRole === 'member';

  // Highlight column container when dragging over
  const borderStyle = isOver
    ? isLocked
      ? 'border-rose-500/50 bg-rose-950/5'
      : 'border-emerald-500/50 bg-emerald-950/5'
    : 'border-slate-800 bg-slate-900/40';

  const bulletColor =
    id === 'Backlog' ? 'bg-slate-500' :
    id === 'In Progress' ? 'bg-amber-500' :
    id === 'Review' ? 'bg-blue-500' : 'bg-emerald-500';

  const isWipExceeded =
    (id === 'In Progress' && count > 5) ||
    (id === 'Review' && count > 3);

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col border rounded-2xl p-4 min-h-[500px] transition-all duration-200 ${borderStyle}`}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${bulletColor}`} />
          <h3 className="text-sm font-bold text-white capitalize flex items-center gap-1.5">
            {title}
            {isLocked && (
              <span className="text-[11px] text-rose-500 font-bold" title="Locked: Done is restricted for members">
                🔒
              </span>
            )}
          </h3>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-bold ${
            isWipExceeded ? 'bg-rose-500/20 text-rose-400 border border-rose-500/20' : 'bg-slate-800 text-slate-400 border border-slate-700'
          }`}
        >
          {count}
          {id === 'In Progress' && ' / 5'}
          {id === 'Review' && ' / 3'}
        </span>
      </div>

      {/* Column Hours Info */}
      <div className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-4">
        <div className="flex justify-between">
          <span>Total Hours:</span>
          <span className="text-slate-300 font-bold">{totalHours}h</span>
        </div>
        {isDoneCol && (
          <div className="flex justify-between border-t border-slate-800/40 pt-1 mt-1 text-emerald-500">
            <span>This Week:</span>
            <span className="font-bold">{doneHoursThisWeek}h</span>
          </div>
        )}
      </div>

      {/* Children Card List */}
      <div className="flex flex-col gap-3 flex-grow overflow-y-auto pr-1">
        {children}
      </div>
    </div>
  );
}
