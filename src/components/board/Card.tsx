'use client';

import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Task, UserRole } from '@/lib/types';

interface CardProps {
  task: Task;
  userRole: UserRole;
  isShaking: boolean;
  isVisible: boolean;
  onClick: (task: Task) => void;
}

export default function Card({ task, userRole, isShaking, isVisible, onClick }: CardProps) {
  // Members cannot drag cards in the Done column (Done is locked for them)
  const isDragDisabled = userRole === 'member' && task.status === 'Done';

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: isDragDisabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.25 : 1,
    display: isVisible ? 'flex' : 'none',
  };

  // Check if overdue
  const isOverdue = (dueDateStr?: string, status?: string) => {
    if (!dueDateStr || status === 'Done') return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dueDateStr);
    due.setHours(0, 0, 0, 0);
    return due < today;
  };

  const overdue = isOverdue(task.due_date, task.status);

  // Format date display
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group relative flex flex-col bg-slate-900 border border-slate-800 hover:border-slate-700/80 rounded-xl p-4 shadow-md transition-all duration-200 ${
        isShaking ? 'animate-shake border-rose-500/50 shadow-rose-500/5' : ''
      } ${isDragDisabled ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      onClick={() => onClick(task)}
    >
      {/* Invisible drag handle area that covers the card, but lets buttons work */}
      <div
        className="absolute inset-0 rounded-xl z-0"
        {...(!isDragDisabled ? { ...attributes, ...listeners } : {})}
      />

      <div className="relative z-10 flex flex-col h-full pointer-events-none">
        {/* Card Header */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-bold text-slate-500 tracking-wider">
              {task.id}
            </span>
            {task.has_warning && (
              <span
                className="text-amber-500 inline-block text-[11px]"
                title="This record was cleaned/modified during migration."
              >
                ⚠️
              </span>
            )}
          </div>
          <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider ${
            task.priority === 'high' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/10' :
            task.priority === 'med' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/10' :
            'bg-slate-800 text-slate-400 border border-slate-700'
          }`}>
            {task.priority}
          </span>
        </div>

        {/* Title */}
        <h4 className="text-sm font-bold text-white group-hover:text-emerald-400 transition-colors leading-snug mb-1.5 pointer-events-auto cursor-pointer">
          {task.title}
        </h4>

        {/* Description (Truncated) */}
        {task.description && (
          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-3">
            {task.description}
          </p>
        )}

        {/* Labels */}
        {task.labels && task.labels.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {task.labels.map(l => (
              <span
                key={l}
                className="px-2 py-0.5 rounded-full bg-slate-950 text-[10px] text-slate-400 font-medium"
              >
                {l}
              </span>
            ))}
          </div>
        )}

        {/* Card Footer */}
        <div className="flex items-center justify-between gap-2 mt-auto border-t border-slate-800/60 pt-3">
          {/* Due date */}
          {task.due_date ? (
            <div className="flex items-center gap-1.5">
              <svg className={`w-3.5 h-3.5 ${overdue ? 'text-rose-500' : 'text-slate-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span className={`text-[10px] font-semibold ${overdue ? 'text-rose-500 font-bold' : 'text-slate-400'}`}>
                {formatDate(task.due_date)}
              </span>
            </div>
          ) : (
            <div />
          )}

          {/* Estimate and Assignee */}
          <div className="flex items-center gap-2">
            {task.estimate_hours > 0 && (
              <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-400">
                {task.estimate_hours}h
              </span>
            )}
            <div
              className="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-200 capitalize"
              title={task.assignee}
            >
              {task.assignee && task.assignee !== 'Unassigned'
                ? task.assignee.substring(0, 2).toUpperCase()
                : 'UN'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
