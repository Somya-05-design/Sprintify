'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
  pointerWithin,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';

import { Task, UserRole, TaskStatus } from '@/lib/types';
import { isCompletedThisWeek } from '@/lib/dates';
import Toast, { ToastMessage } from '@/components/Toast';
import Column from '@/components/board/Column';
import Card from '@/components/board/Card';
import TaskModal from '@/components/board/TaskModal';

export default function BoardPage() {
  const router = useRouter();

  // Active user details
  const [user, setUser] = useState<{ name: string; email: string; role: UserRole; avatar?: string } | null>(null);
  const [teamUsers, setTeamUsers] = useState<Array<{ name: string; email: string }>>([]);

  // Board task state
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [healthStats, setHealthStats] = useState({ issuesFixed: 13, tasksLoaded: 37 });
  const [importing, setImporting] = useState(false);

  // Drag and drop overlay
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  // Card shake state on WIP limits violation
  const [shakingCards, setShakingCards] = useState<string[]>([]);

  // Undo/Redo State
  const [undoStack, setUndoStack] = useState<Task[][]>([]);
  const [redoStack, setRedoStack] = useState<Task[][]>([]);

  const pushToUndo = (currentTasksState: Task[]) => {
    // Limit history depth to 20
    setUndoStack(prev => {
      const nextStack = [...prev, JSON.parse(JSON.stringify(currentTasksState))];
      if (nextStack.length > 20) {
        nextStack.shift();
      }
      return nextStack;
    });
    setRedoStack([]); // Clear redo stack on new action
  };

  const findMovedTask = (oldTasks: Task[], newTasks: Task[]): Task | null => {
    for (const newT of newTasks) {
      const oldT = oldTasks.find(t => t.id === newT.id);
      if (oldT && (oldT.status !== newT.status || oldT.position !== newT.position)) {
        return newT;
      }
    }
    return null;
  };

  const syncMoveToDb = async (taskId: string, toStatus: TaskStatus, toPosition: number) => {
    try {
      const res = await fetch('/api/tasks/move', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: taskId, toStatus, toPosition }),
      });
      const result = await res.json();
      if (!res.ok || !result.ok) {
        addToast(result.error || 'Failed to sync move with server', 'error');
        await fetchTasks(); // reload DB state to restore consistency
      }
    } catch {
      addToast('Network failure syncing state', 'error');
      await fetchTasks();
    }
  };

  const performUndo = async () => {
    if (undoStack.length === 0) {
      addToast('Nothing to undo', 'info');
      return;
    }
    const previousState = undoStack[undoStack.length - 1];
    const currentStateSnapshot = JSON.parse(JSON.stringify(tasks));

    setUndoStack(prev => prev.slice(0, -1));
    setRedoStack(prev => [...prev, currentStateSnapshot]);
    setTasks(previousState);

    const movedTask = findMovedTask(currentStateSnapshot, previousState);
    if (movedTask) {
      await syncMoveToDb(movedTask.id, movedTask.status, movedTask.position);
    }
    addToast('Action undone', 'success');
  };

  const performRedo = async () => {
    if (redoStack.length === 0) {
      addToast('Nothing to redo', 'info');
      return;
    }
    const nextState = redoStack[redoStack.length - 1];
    const currentStateSnapshot = JSON.parse(JSON.stringify(tasks));

    setRedoStack(prev => prev.slice(0, -1));
    setUndoStack(prev => [...prev, currentStateSnapshot]);
    setTasks(nextState);

    const movedTask = findMovedTask(currentStateSnapshot, nextState);
    if (movedTask) {
      await syncMoveToDb(movedTask.id, movedTask.status, movedTask.position);
    }
    addToast('Action redone', 'success');
  };

  // Keyboard shortcut listener for Undo/Redo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        performUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        ((e.shiftKey && e.key.toLowerCase() === 'z') || e.key.toLowerCase() === 'y')
      ) {
        e.preventDefault();
        performRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tasks, undoStack, redoStack]);

  // Notifications State & Polling
  const [activities, setActivities] = useState<any[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [lastNotificationToastId, setLastNotificationToastId] = useState<string | null>(null);

  const formatActivityText = (act: any) => {
    const actor = act.user?.name || 'Someone';
    const taskId = act.task_id;
    const taskTitle = act.task?.title ? ` (${act.task.title})` : '';

    switch (act.action) {
      case 'imported':
        return `${actor} imported the seed sprint tasks.`;
      case 'reset':
        return `${actor} reset the board to original seed dataset.`;
      case 'created':
        return `${actor} created task ${taskId}${taskTitle}.`;
      case 'moved':
        return `${actor} moved task ${taskId}${taskTitle} from ${act.from_status} to ${act.to_status}.`;
      case 'completed':
        return `${actor} completed task ${taskId}${taskTitle} and moved it to Done.`;
      case 'reordered':
        return `${actor} reordered tasks in the ${act.to_status} column.`;
      case 'assigned':
        return `${actor} assigned task ${taskId}${taskTitle} to ${act.to_status}.`;
      case 'unassigned':
        return `${actor} unassigned task ${taskId}${taskTitle} (formerly ${act.from_status}).`;
      case 'deleted':
        return `${actor} deleted task "${act.from_status || 'Unknown'}".`;
      default:
        return `${actor} performed action "${act.action}" on task ${taskId || ''}`;
    }
  };

  useEffect(() => {
    if (!user) return;
    
    const fetchActivities = async () => {
      try {
        const res = await fetch('/api/activity');
        const data = await res.json();
        if (res.ok && data.ok) {
          const newActivities = data.data || [];
          setActivities(newActivities);
          
          // Check unread count using localStorage per-user seen stamp
          const lastSeen = localStorage.getItem(`sprintify_last_seen_${user.email}`) || '1970-01-01T00:00:00.000Z';
          const unread = newActivities.filter((a: any) => new Date(a.created_at) > new Date(lastSeen));
          setUnreadNotifications(unread.length);

          // Check if any new activity was assigned to me
          if (newActivities.length > 0) {
            const latest = newActivities[0];
            const isNew = new Date(latest.created_at) > new Date(lastSeen);
            
            // Prevent self-notification and duplicate toasts
            const actorEmail = latest.user?.email;
            const isActorMe = actorEmail === user.email;
            
            if (
              isNew &&
              !isActorMe &&
              latest.action === 'assigned' &&
              latest.to_status === user.name &&
              latest.id !== lastNotificationToastId
            ) {
              setLastNotificationToastId(latest.id);
              addToast(`⚡ Task ${latest.task_id} has been assigned to you by ${latest.user?.name}!`, 'info');
            }
          }
        }
      } catch (err) {
        console.error('Failed to fetch notifications:', err);
      }
    };

    fetchActivities();
    const interval = setInterval(fetchActivities, 10000); // Poll every 10 seconds
    return () => clearInterval(interval);
  }, [user, lastNotificationToastId]);

  const markNotificationsAsRead = () => {
    if (activities.length > 0 && user) {
      const latestTime = activities[0].created_at;
      localStorage.setItem(`sprintify_last_seen_${user.email}`, latestTime);
      setUnreadNotifications(0);
    }
  };

  // Task Modal state
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Toast notifications state
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterText, setFilterText] = useState('');
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [showAssigneeDropdown, setShowAssigneeDropdown] = useState(false);

  useEffect(() => {
    const handler = setTimeout(() => {
      setFilterText(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const matchesFilters = (task: Task) => {
    // 1. Text Search (ID, Title, Description)
    if (filterText.trim()) {
      const q = filterText.toLowerCase();
      const matchId = task.id.toLowerCase().includes(q);
      const matchTitle = task.title.toLowerCase().includes(q);
      const matchDesc = task.description?.toLowerCase().includes(q) || false;
      if (!matchId && !matchTitle && !matchDesc) return false;
    }

    // 2. Assignee Filter
    if (selectedAssignees.length > 0) {
      if (!selectedAssignees.includes(task.assignee || 'Unassigned')) return false;
    }

    // 3. Overdue Filter
    if (onlyOverdue) {
      if (!isOverdue(task.due_date, task.status)) return false;
    }

    return true;
  };

  const toggleAssigneeFilter = (name: string) => {
    setSelectedAssignees(prev =>
      prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name]
    );
  };

  const clearFilters = () => {
    setSearchQuery('');
    setFilterText('');
    setSelectedAssignees([]);
    setOnlyOverdue(false);
  };

  const addToast = (text: string, type: 'success' | 'error' | 'warning' | 'info' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, type, text }]);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Drag sensors configuration (with delay constraint to allow clicks to open details)
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // Fetch initial data
  useEffect(() => {
    async function init() {
      try {
        // 1. Fetch current user info
        const meRes = await fetch('/api/auth/me');
        if (!meRes.ok) {
          router.push('/login');
          return;
        }
        const meData = await meRes.json();
        if (meData.ok) {
          setUser(meData.data);
        } else {
          router.push('/login');
          return;
        }

        // 2. Fetch team roster
        const teamRes = await fetch('/api/users');
        const teamData = await teamRes.json();
        if (teamData.ok) {
          setTeamUsers(teamData.data);
        }

        // 3. Load health stats
        const storedStats = localStorage.getItem('sprintify_health_stats');
        if (storedStats) {
          setHealthStats(JSON.parse(storedStats));
        }

        // 4. Fetch tasks list
        await fetchTasks();
      } catch (err: any) {
        setError('Failed to initialize sprint workspace');
        setLoading(false);
      }
    }
    init();
  }, [router]);

  // SSE Real-time streaming sync
  useEffect(() => {
    if (!user) return;

    const eventSource = new EventSource('/api/stream');

    eventSource.onmessage = (e) => {
      if (e.data === 'change') {
        fetchTasks();
      }
    };

    eventSource.onerror = () => {
      console.warn('Real-time SSE connection severed. Browser will auto-retry.');
    };

    return () => {
      eventSource.close();
    };
  }, [user]);

  const fetchTasks = async () => {
    try {
      const res = await fetch('/api/tasks');
      const data = await res.json();
      if (res.ok && data.ok) {
        setTasks(data.data);
      } else {
        setError(data.error || 'Failed to fetch tasks');
      }
    } catch {
      setError('Connection failure loading tasks');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch {
      addToast('Sign out failed', 'error');
    }
  };

  // Clean / Import / Reset Board
  const handleImport = async () => {
    setImporting(true);
    setError('');
    try {
      const res = await fetch('/api/import', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.ok) {
        const stats = {
          issuesFixed: data.data.issuesFixed,
          tasksLoaded: data.data.tasksLoaded,
        };
        setHealthStats(stats);
        localStorage.setItem('sprintify_health_stats', JSON.stringify(stats));
        await fetchTasks();
        addToast('Seed data cleaned and imported successfully!', 'success');
      } else {
        addToast(data.error || 'Import failed', 'error');
      }
    } catch {
      addToast('Network error during data import', 'error');
    } finally {
      setImporting(false);
    }
  };

  // Reset Board handler (reset endpoint)
  const handleReset = async () => {
    setImporting(true);
    try {
      const res = await fetch('/api/board/reset', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.ok) {
        const stats = {
          issuesFixed: data.data.issuesFixed,
          tasksLoaded: data.data.tasksLoaded,
        };
        setHealthStats(stats);
        localStorage.setItem('sprintify_health_stats', JSON.stringify(stats));
        await fetchTasks();
        addToast('Board state reset to original seed data!', 'success');
      } else {
        addToast(data.error || 'Reset failed', 'error');
      }
    } catch {
      addToast('Network error resetting board', 'error');
    } finally {
      setImporting(false);
    }
  };

  // Save Task (Create or Edit)
  const handleSaveTask = async (taskData: any): Promise<boolean> => {
    try {
      const url = selectedTask ? `/api/tasks/${selectedTask.id}` : '/api/tasks';
      const method = selectedTask ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(taskData),
      });

      const result = await res.json();

      if (res.ok && result.ok) {
        addToast(
          selectedTask ? 'Task updated successfully!' : 'Task created successfully!',
          'success'
        );
        await fetchTasks();
        return true;
      } else {
        // If WIP limit or role permission failed on create
        if (res.status === 409) {
          addToast(result.error || 'WIP Limit Exceeded', 'error');
        } else {
          addToast(result.error || 'Failed to save task', 'error');
        }
        return false;
      }
    } catch {
      addToast('Network error saving task', 'error');
      return false;
    }
  };

  // Delete Task
  const handleDeleteTask = async (taskId: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
      const result = await res.json();

      if (res.ok && result.ok) {
        addToast('Task deleted successfully!', 'success');
        await fetchTasks();
        return true;
      } else {
        addToast(result.error || 'Failed to delete task', 'error');
        return false;
      }
    } catch {
      addToast('Network error deleting task', 'error');
      return false;
    }
  };

  // Trigger shake animation on a card
  const triggerShake = (taskId: string) => {
    setShakingCards(prev => [...prev, taskId]);
    setTimeout(() => {
      setShakingCards(prev => prev.filter(id => id !== taskId));
    }, 400);
  };

  // Drag and Drop Handlers
  const handleDragStart = (e: DragStartEvent) => {
    setActiveTaskId(String(e.active.id));
  };

  const handleDragEnd = async (e: DragEndEvent) => {
    const { active, over } = e;
    setActiveTaskId(null);

    if (!over || !user) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const activeTask = tasks.find(t => t.id === activeId);
    if (!activeTask) return;

    const fromStatus = activeTask.status;

    // 1. Determine target status & position index
    let toStatus: TaskStatus = fromStatus;
    let toPosition = 0;

    if (overId.startsWith('col-')) {
      // Dropped on empty column container
      toStatus = overId.replace('col-', '') as TaskStatus;
      const targetColTasks = tasks.filter(t => t.status === toStatus && t.id !== activeId);
      toPosition = targetColTasks.length;
    } else {
      // Dropped on another task card
      const overTask = tasks.find(t => t.id === overId);
      if (!overTask) return;
      toStatus = overTask.status;

      const targetColTasks = tasks.filter(t => t.status === toStatus && t.id !== activeId);
      const overIdx = targetColTasks.findIndex(t => t.id === overId);
      toPosition = overIdx !== -1 ? overIdx : targetColTasks.length;
    }

    // 2. Client-side Permission checks
    // Members are blocked from moving tasks into/out of Done column
    if (user.role === 'member') {
      if (fromStatus === 'Done' || toStatus === 'Done') {
        if (fromStatus !== toStatus) {
          addToast('Forbidden: Members cannot move tasks in/out of the Done column', 'error');
          return;
        }
      }
    }

    // 3. No actual change in column or position
    if (fromStatus === toStatus && activeTask.position === toPosition) {
      return;
    }

    // 4. Client-side optimistic update
    const previousTasks = [...tasks];
    pushToUndo(tasks);
    const updatedTasks = reorderTasksOptimistically(tasks, activeId, toStatus, toPosition);
    setTasks(updatedTasks);

    // 5. Backend sync call
    try {
      const res = await fetch('/api/tasks/move', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: activeId,
          toStatus,
          toPosition,
        }),
      });

      const result = await res.json();

      if (!res.ok || !result.ok) {
        // Rollback state
        setTasks(previousTasks);
        addToast(result.error || 'Failed to move task', 'error');
        
        // Shake animation
        triggerShake(activeId);
      } else {
        // Sync with actual DB state
        await fetchTasks();
      }
    } catch {
      // Rollback state on network fail
      setTasks(previousTasks);
      addToast('Network error moving task', 'error');
      triggerShake(activeId);
    }
  };

  // Helper for Client-Side Optimistic UI Reordering
  const reorderTasksOptimistically = (
    tasksList: Task[],
    activeId: string,
    toStatus: TaskStatus,
    toPosition: number
  ): Task[] => {
    const activeTask = tasksList.find(t => t.id === activeId);
    if (!activeTask) return tasksList;

    const fromStatus = activeTask.status;

    // Filter out moved task
    const remaining = tasksList.filter(t => t.id !== activeId);

    // Reindex source column
    const sourceCol = remaining.filter(t => t.status === fromStatus);
    sourceCol.sort((a, b) => a.position - b.position);
    sourceCol.forEach((t, i) => { t.position = i; });

    // Reindex target column
    const targetCol = remaining.filter(t => t.status === toStatus);
    targetCol.sort((a, b) => a.position - b.position);

    // Insert activeTask at target position
    const updatedActiveTask = { ...activeTask, status: toStatus };
    if (toStatus === 'Done') {
      updatedActiveTask.completed_date = new Date().toISOString().split('T')[0];
    } else if (fromStatus === 'Done') {
      updatedActiveTask.completed_date = undefined;
    }

    const insertIdx = Math.max(0, Math.min(toPosition, targetCol.length));
    targetCol.splice(insertIdx, 0, updatedActiveTask);
    targetCol.forEach((t, i) => { t.position = i; });

    // Combine all
    const rest = remaining.filter(t => t.status !== fromStatus && t.status !== toStatus);
    return [...rest, ...sourceCol, ...targetCol];
  };

  // Helper: check if task is overdue
  const isOverdue = (dueDateStr?: string, status?: string) => {
    if (!dueDateStr || status === 'Done') return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dueDateStr);
    due.setHours(0, 0, 0, 0);
    return due < today;
  };

  // Helper: format date
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-8 w-8 text-emerald-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-sm font-medium tracking-wide">Syncing board state...</span>
        </div>
      </div>
    );
  }

  // Column status listings
  const columnStatuses: TaskStatus[] = ['Backlog', 'In Progress', 'Review', 'Done'];

  const getColumnTasks = (status: TaskStatus) => {
    return tasks
      .filter(t => t.status === status)
      .sort((a, b) => a.position - b.position);
  };

  const getColumnHours = (status: TaskStatus) => {
    return getColumnTasks(status).reduce((sum, t) => sum + (t.estimate_hours || 0), 0);
  };

  const getDoneHoursThisWeek = () => {
    return getColumnTasks('Done')
      .filter(t => isCompletedThisWeek(t.completed_date))
      .reduce((sum, t) => sum + (t.estimate_hours || 0), 0);
  };

  const activeTask = tasks.find(t => t.id === activeTaskId) || null;
  const existingAssignees = Array.from(new Set(tasks.map(t => t.assignee).filter(Boolean)));

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 font-sans text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-300">
      {/* Background Glow */}
      <div className="absolute top-[-10%] left-[20%] w-[600px] h-[600px] rounded-full bg-violet-600/5 blur-[150px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-emerald-500/5 blur-[120px] pointer-events-none" />

      {/* Toast Notifications */}
      <Toast toasts={toasts} onClose={removeToast} />

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-slate-900/80 backdrop-blur-md border-b border-slate-800/80 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            {/* Logo */}
            <div className="flex items-center gap-2">
              <svg className="w-8 h-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              <h1 className="text-xl font-bold tracking-tight text-white">Sprintify</h1>
            </div>

            {/* Data Health Badge */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 shadow-[0_0_15px_rgba(16,185,129,0.05)]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-semibold text-emerald-400">
                {healthStats.issuesFixed} issues fixed · {healthStats.tasksLoaded} tasks loaded
              </span>
            </div>
          </div>

          {/* User profile & Actions */}
          <div className="flex items-center gap-4">
            {user && (
              <div className="flex items-center gap-3">
                <img
                  src={user.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.name}`}
                  alt={user.name}
                  className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 shadow-md"
                />
                <div className="hidden md:block text-left">
                  <div className="text-sm font-semibold text-white leading-none">{user.name}</div>
                  <div className="text-xs text-slate-400 mt-1 capitalize">{user.role}</div>
                </div>
              </div>
            )}

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotifications(!showNotifications);
                  markNotificationsAsRead();
                }}
                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors relative"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full border border-slate-900 animate-pulse" />
                )}
              </button>

              {showNotifications && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowNotifications(false)} />
                  <div className="absolute right-0 mt-2 w-80 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl p-4 space-y-3 z-20">
                    <div className="flex justify-between items-center border-b border-slate-850 pb-2">
                      <h4 className="text-xs font-bold text-white uppercase tracking-wider">Notifications</h4>
                      <button
                        onClick={() => {
                          markNotificationsAsRead();
                          setShowNotifications(false);
                        }}
                        className="text-[10px] text-slate-500 hover:text-white transition-colors"
                      >
                        Clear badge
                      </button>
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-3 pr-1">
                      {activities.length === 0 ? (
                        <div className="text-center text-xs text-slate-600 italic py-4">No notifications</div>
                      ) : (
                        activities.slice(0, 10).map(act => (
                          <div key={act.id} className="text-[11px] leading-normal flex items-start gap-2 border-b border-slate-800/40 pb-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 flex-shrink-0" />
                            <div>
                              <p className="text-slate-300 font-medium">{formatActivityText(act)}</p>
                              <span className="text-[9px] text-slate-500">{new Date(act.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => router.push('/dashboard')}
              className="px-3.5 py-1.5 rounded-lg border border-emerald-500/20 hover:border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-semibold text-emerald-400 transition-all"
            >
              Dashboard
            </button>

            <button
              onClick={handleLogout}
              className="px-3.5 py-1.5 rounded-lg border border-slate-800 hover:border-slate-700 bg-slate-900/50 hover:bg-slate-900 text-xs font-medium text-slate-300 transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 flex flex-col">
        {/* Workspace is Empty View */}
        {tasks.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-slate-800 rounded-3xl p-12 bg-slate-900/20 my-auto text-center">
            <svg className="w-16 h-16 text-slate-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <h3 className="text-lg font-bold text-white mb-2">Workspace is Empty</h3>
            <p className="text-sm text-slate-400 max-w-sm mb-6">
              No tasks found in the database. Clean and import the seed dataset to initialize the board.
            </p>
            <button
              onClick={handleImport}
              disabled={importing}
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-semibold rounded-xl shadow-lg disabled:opacity-50 flex items-center gap-2"
            >
              {importing ? (
                <span>Cleaning & Importing...</span>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  <span>Import seed tasks</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="space-y-6 flex-1 flex flex-col">
            {/* Board Top Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-extrabold text-white tracking-tight">Sprint Board</h2>
                <p className="text-xs text-slate-400 mt-1">Manage, prioritize, and track team issues.</p>
              </div>

              <div className="flex items-center gap-3">
                {/* Reset button */}
                <button
                  onClick={handleReset}
                  disabled={importing}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-slate-800 hover:border-slate-700 bg-slate-900/50 hover:bg-slate-900 text-xs font-semibold text-slate-200 hover:text-white rounded-xl transition-all"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 8H18.2" />
                  </svg>
                  <span>Reset Board</span>
                </button>

                {/* Create Task Button (Manager/Admin only) */}
                {user && user.role !== 'member' && (
                  <button
                    onClick={() => {
                      setSelectedTask(null);
                      setIsModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-semibold text-xs rounded-xl shadow-md transition-all active:scale-[0.98]"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                    </svg>
                    <span>Create Task</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filters Bar */}
            <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                {/* Text Search */}
                <div className="relative max-w-xs w-full">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Filter by title, desc, ID..."
                    className="w-full pl-9 pr-4 py-2 bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded-xl text-xs text-white focus:outline-none transition-colors"
                  />
                </div>

                {/* Assignee Multi-select Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowAssigneeDropdown(!showAssigneeDropdown)}
                    className="px-4 py-2 bg-slate-950 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-300 rounded-xl flex items-center gap-2 transition-colors animate-fade-in"
                  >
                    <span>Assignees</span>
                    {selectedAssignees.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-extrabold text-[9px]">
                        {selectedAssignees.length}
                      </span>
                    )}
                    <svg className="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {showAssigneeDropdown && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setShowAssigneeDropdown(false)} />
                      <div className="absolute left-0 mt-2 w-48 bg-slate-900 border border-slate-800 rounded-2xl shadow-xl p-3 space-y-2 z-20">
                        {existingAssignees.map(name => (
                          <label key={name} className="flex items-center gap-2 px-2 py-1 hover:bg-slate-800/50 rounded-lg cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={selectedAssignees.includes(name)}
                              onChange={() => toggleAssigneeFilter(name)}
                              className="accent-emerald-500 rounded"
                            />
                            <span className="text-xs text-slate-300">{name}</span>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Overdue Switch */}
                <button
                  type="button"
                  onClick={() => setOnlyOverdue(!onlyOverdue)}
                  className={`px-4 py-2 border text-xs font-semibold rounded-xl flex items-center gap-2 transition-colors ${
                    onlyOverdue
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400 font-bold shadow-[0_0_15px_rgba(239,68,68,0.05)]'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700 text-slate-300'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${onlyOverdue ? 'bg-rose-400 animate-pulse' : 'bg-slate-600'}`} />
                  <span>Overdue Only</span>
                </button>
              </div>

              {/* Clear Filters button */}
              {(searchQuery || selectedAssignees.length > 0 || onlyOverdue) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-semibold text-slate-500 hover:text-white transition-colors"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {/* Kanban Drag-and-Drop Area */}
            <DndContext
              sensors={sensors}
              collisionDetection={pointerWithin}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6 flex-1 items-start">
                {columnStatuses.map(status => {
                  const colTasks = getColumnTasks(status);
                  const totalHours = getColumnHours(status);
                  const doneHoursThisWeek = status === 'Done' ? getDoneHoursThisWeek() : 0;

                  return (
                    <Column
                      key={status}
                      id={status}
                      title={status}
                      userRole={user?.role || 'member'}
                      count={colTasks.length}
                      totalHours={totalHours}
                      doneHoursThisWeek={doneHoursThisWeek}
                    >
                      <SortableContext
                        items={colTasks.map(t => t.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        {colTasks.map(task => (
                          <Card
                            key={task.id}
                            task={task}
                            userRole={user?.role || 'member'}
                            isShaking={shakingCards.includes(task.id)}
                            isVisible={matchesFilters(task)}
                            onClick={(t) => {
                              setSelectedTask(t);
                              setIsModalOpen(true);
                            }}
                          />
                        ))}
                      </SortableContext>
                    </Column>
                  );
                })}
              </div>

              {/* Drag Overlay (renders a ghost card during drag) */}
              <DragOverlay adjustScale={false}>
                {activeTaskId && activeTask && user ? (
                  <div className="opacity-90 scale-[1.03] shadow-2xl rotate-2 cursor-grabbing pointer-events-none">
                    <div className="relative flex flex-col bg-slate-900 border border-emerald-500/50 rounded-xl p-4">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[10px] font-bold text-slate-500 tracking-wider">
                          {activeTask.id}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider ${
                          activeTask.priority === 'high' ? 'bg-rose-500/10 text-rose-400' :
                          activeTask.priority === 'med' ? 'bg-amber-500/10 text-amber-400' :
                          'bg-slate-800 text-slate-400'
                        }`}>
                          {activeTask.priority}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white leading-snug mb-1.5">
                        {activeTask.title}
                      </h4>
                      {activeTask.description && (
                        <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-3">
                          {activeTask.description}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2 border-t border-slate-800/60 pt-3">
                        {activeTask.due_date ? (
                          <span className="text-[10px] font-semibold text-slate-400">
                            {formatDate(activeTask.due_date)}
                          </span>
                        ) : <div />}
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-bold text-slate-400">
                            {activeTask.estimate_hours}h
                          </span>
                          <div className="w-6 h-6 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-200 capitalize">
                            {activeTask.assignee?.substring(0, 2).toUpperCase()}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>
        )}
      </main>

      {/* Task Modal (Create / Edit / Details) */}
      <TaskModal
        task={selectedTask}
        isOpen={isModalOpen}
        userRole={user?.role || 'member'}
        teamUsers={teamUsers}
        existingAssignees={existingAssignees}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedTask(null);
        }}
        onSave={handleSaveTask}
        onDelete={handleDeleteTask}
        addToast={addToast}
      />
    </div>
  );
}
