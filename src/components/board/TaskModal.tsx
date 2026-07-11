'use client';

import React, { useState, useEffect } from 'react';
import { Task, UserRole, TaskStatus, TaskPriority } from '@/lib/types';

interface TaskModalProps {
  task: Task | null; // Null in create mode, task object in edit/detail mode
  isOpen: boolean;
  userRole: UserRole;
  teamUsers: Array<{ name: string; email: string }>;
  existingAssignees: string[];
  onClose: () => void;
  onSave: (taskData: any) => Promise<boolean>;
  onDelete: (taskId: string) => Promise<boolean>;
  addToast: (text: string, type: 'success' | 'error') => void;
}

export default function TaskModal({
  task,
  isOpen,
  userRole,
  teamUsers,
  existingAssignees,
  onClose,
  onSave,
  onDelete,
  addToast,
}: TaskModalProps) {
  const isCreateMode = !task;
  const isReadOnly = userRole === 'member';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('Backlog');
  const [assignee, setAssignee] = useState('Unassigned');
  const [priority, setPriority] = useState<TaskPriority>('low');
  const [labels, setLabels] = useState<string[]>([]);
  const [labelText, setLabelText] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [estimateHours, setEstimateHours] = useState(0);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Comments state
  const [comments, setComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [postingComment, setPostingComment] = useState(false);

  const fetchComments = async (taskId: string) => {
    setLoadingComments(true);
    try {
      const res = await fetch(`/api/comments?taskId=${taskId}`);
      const data = await res.json();
      if (res.ok && data.ok) {
        setComments(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load comments:', err);
    } finally {
      setLoadingComments(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !task) return;
    setPostingComment(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ taskId: task.id, text: commentText }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setComments(prev => [...prev, data.data]);
        setCommentText('');
        addToast('Comment posted successfully!', 'success');
      } else {
        addToast(data.error || 'Failed to post comment', 'error');
      }
    } catch {
      addToast('Network error posting comment', 'error');
    } finally {
      setPostingComment(false);
    }
  };

  // Initialize form fields when task or mode changes
  useEffect(() => {
    if (isOpen) {
      if (task) {
        setTitle(task.title || '');
        setDescription(task.description || '');
        setStatus(task.status || 'Backlog');
        setAssignee(task.assignee || 'Unassigned');
        setPriority(task.priority || 'low');
        setLabels(task.labels || []);
        setDueDate(task.due_date || '');
        setEstimateHours(task.estimate_hours || 0);
        fetchComments(task.id);
      } else {
        setTitle('');
        setDescription('');
        setStatus('Backlog');
        setAssignee('Unassigned');
        setPriority('low');
        setLabels([]);
        setDueDate('');
        setEstimateHours(0);
        setComments([]);
      }
    }
  }, [task, isOpen]);

  if (!isOpen) return null;

  // Handle Label Add (on Enter or Comma)
  const handleLabelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const val = labelText.trim().replace(/,/g, '');
      if (val && !labels.includes(val)) {
        setLabels([...labels, val]);
        setLabelText('');
      }
    }
  };

  const removeLabel = (labelToRemove: string) => {
    setLabels(labels.filter(l => l !== labelToRemove));
  };

  // Compile assignee dropdown list
  const assigneeOptions = Array.from(
    new Set([
      'Unassigned',
      ...teamUsers.map(u => u.name),
      ...existingAssignees,
    ])
  );

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!title.trim()) {
      addToast('Title is required', 'error');
      return;
    }

    setSaving(true);
    const payload: any = {
      title,
      description,
      assignee,
      priority,
      labels,
      due_date: dueDate || null,
      estimate_hours: Number(estimateHours) || 0,
    };

    if (isCreateMode) {
      payload.status = status;
    }

    const success = await onSave(payload);
    setSaving(false);
    if (success) {
      onClose();
    }
  };

  const handleDeleteClick = async () => {
    if (isReadOnly || !task) return;
    if (confirm('Are you sure you want to delete this task?')) {
      setDeleting(true);
      const success = await onDelete(task.id);
      setDeleting(false);
      if (success) {
        onClose();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={onClose} />

      {/* Modal Container */}
      <div className="relative bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl z-10 animate-slide-in flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-800/80">
          <h3 className="text-lg font-bold text-white">
            {isCreateMode ? 'Create Task' : isReadOnly ? 'Task Details' : 'Edit Task'}
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white hover:bg-slate-800 p-1.5 rounded-lg transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Form Content */}
        <form onSubmit={handleFormSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Title */}
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              Title
            </label>
            <input
              type="text"
              required
              disabled={isReadOnly}
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Implement authentication"
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none transition-all disabled:opacity-60"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              Description
            </label>
            <textarea
              rows={4}
              disabled={isReadOnly}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Describe the objective and requirements of the task..."
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none transition-all disabled:opacity-60 resize-none"
            />
          </div>

          {/* Double Column Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Status (Only editable on create) */}
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Status / Column
              </label>
              {isCreateMode ? (
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value as TaskStatus)}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl text-sm text-white focus:outline-none"
                >
                  <option value="Backlog">Backlog</option>
                  <option value="In Progress">In Progress (Limit: 5)</option>
                  <option value="Review">Review (Limit: 3)</option>
                  <option value="Done">Done</option>
                </select>
              ) : (
                <div className="space-y-1.5">
                  <div className="px-4 py-2.5 bg-slate-950 border border-slate-800/80 rounded-xl text-sm text-slate-300 font-semibold flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    {status}
                  </div>
                  {!isReadOnly && (
                    <span className="text-[10px] text-slate-500 italic block pl-1">
                      Drag card to move between columns.
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Assignee */}
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Assignee
              </label>
              <select
                disabled={isReadOnly}
                value={assignee}
                onChange={e => setAssignee(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl text-sm text-white focus:outline-none disabled:opacity-60"
              >
                {assigneeOptions.map(opt => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Priority
              </label>
              <select
                disabled={isReadOnly}
                value={priority}
                onChange={e => setPriority(e.target.value as TaskPriority)}
                className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl text-sm text-white focus:outline-none disabled:opacity-60"
              >
                <option value="low">Low</option>
                <option value="med">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            {/* Estimate Hours */}
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Estimate Hours
              </label>
              <input
                type="number"
                min={0}
                disabled={isReadOnly}
                value={estimateHours}
                onChange={e => setEstimateHours(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl text-sm text-white focus:outline-none disabled:opacity-60"
              />
            </div>

            {/* Due Date */}
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Due Date
              </label>
              <input
                type="date"
                disabled={isReadOnly}
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl text-sm text-white focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          {/* Labels / Tags Input */}
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              Labels / Tags
            </label>
            {!isReadOnly && (
              <input
                type="text"
                value={labelText}
                onChange={e => setLabelText(e.target.value)}
                onKeyDown={handleLabelKeyDown}
                placeholder="Type tag and press Enter or Comma..."
                className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none transition-all mb-3"
              />
            )}
            <div className="flex flex-wrap gap-1.5">
              {labels.length === 0 ? (
                <span className="text-xs text-slate-600 italic">No labels added yet.</span>
              ) : (
                labels.map(l => (
                  <span
                    key={l}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-950 border border-slate-800 text-xs text-slate-300 font-semibold"
                  >
                    <span>{l}</span>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => removeLabel(l)}
                        className="text-slate-500 hover:text-rose-400 p-0.5 rounded-full transition-colors"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Comments Section (only if task exists) */}
          {!isCreateMode && (
            <div className="border-t border-slate-800/80 my-6 pt-6 space-y-4">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Comments ({comments.length})
              </h4>

              {/* Add Comment Box */}
              <div className="flex gap-3 items-start mt-2">
                <div
                  className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-200 capitalize"
                  title="Current User"
                >
                  ME
                </div>
                <div className="flex-grow space-y-2">
                  <textarea
                    rows={2}
                    value={commentText}
                    onChange={e => setCommentText(e.target.value)}
                    placeholder="Write a comment..."
                    className="w-full px-4 py-2 bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none resize-none transition-colors"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={postingComment || !commentText.trim()}
                      onClick={handlePostComment}
                      className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-[10px] rounded-xl shadow-md transition-all active:scale-[0.98] disabled:opacity-50"
                    >
                      {postingComment ? 'Posting...' : 'Post Comment'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Comments List */}
              <div className="space-y-3 mt-4">
                {loadingComments ? (
                  <div className="text-xs text-slate-500 italic">Loading comments...</div>
                ) : comments.length === 0 ? (
                  <div className="text-xs text-slate-500 italic">No comments on this task. Be the first to comment!</div>
                ) : (
                  comments.map(c => (
                    <div key={c.id} className="flex gap-3 items-start p-3 bg-slate-950/40 border border-slate-800/60 rounded-xl">
                      <img
                        src={c.user?.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${c.user?.name || 'User'}`}
                        alt={c.user?.name || 'User'}
                        className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 mt-0.5"
                      />
                      <div className="flex-1 space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-white">{c.user?.name || 'Unknown User'}</span>
                          <span className="text-[10px] text-slate-500">
                            {new Date(c.created_at).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed font-medium">
                          {c.text}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </form>

        {/* Modal Action Buttons Footer */}
        <div className="px-6 py-4 bg-slate-900/60 border-t border-slate-800/80 flex items-center justify-between gap-3">
          {/* Delete Button (edit mode & manager/admin only) */}
          {!isCreateMode && !isReadOnly ? (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteClick}
              className="px-4 py-2 border border-rose-500/20 bg-rose-500/5 hover:bg-rose-500/10 text-rose-400 hover:text-rose-300 font-semibold text-xs rounded-xl shadow-lg transition-all active:scale-[0.98] disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Delete Task'}
            </button>
          ) : (
            <div />
          )}

          {/* Cancel/Save Buttons */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-800 bg-slate-900/50 hover:bg-slate-900 text-slate-300 hover:text-white font-semibold text-xs rounded-xl transition-all"
            >
              Cancel
            </button>
            {!isReadOnly && (
              <button
                type="submit"
                disabled={saving}
                onClick={handleFormSubmit}
                className="px-5 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-semibold text-xs rounded-xl shadow-lg hover:shadow-emerald-500/10 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? 'Saving...' : isCreateMode ? 'Create Task' : 'Save Changes'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
