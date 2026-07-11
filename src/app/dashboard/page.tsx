'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

import { UserRole } from '@/lib/types';

// Hydration guard wrapper
const CHART_COLORS = ['#64748b', '#f59e0b', '#3b82f6', '#10b981']; // Backlog, In Progress, Review, Done
const WORKLOAD_COLORS = ['#6366f1', '#ec4899', '#f43f5e', '#a855f7', '#06b6d4', '#10b981'];

export default function DashboardPage() {
  const router = useRouter();

  const [user, setUser] = useState<{ name: string; email: string; role: UserRole; avatar?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [stats, setStats] = useState<{
    statusCounts: Record<string, number>;
    statusHours: Record<string, number>;
    assigneeHours: Record<string, number>;
    completedThisWeekHours: number;
  } | null>(null);

  const [activities, setActivities] = useState<any[]>([]);

  // Prevent hydration errors by rendering Recharts only on client
  const [mounted, setMounted] = useState(false);

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/stats');
      const data = await res.json();
      if (res.ok && data.ok) {
        setStats(data.data);
      }
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  };

  const fetchActivities = async () => {
    try {
      const res = await fetch('/api/activity');
      const data = await res.json();
      if (res.ok && data.ok) {
        setActivities(data.data);
      }
    } catch (err) {
      console.error('Failed to load activities:', err);
    }
  };

  useEffect(() => {
    setMounted(true);
    async function init() {
      try {
        const userRes = await fetch('/api/auth/me');
        if (!userRes.ok) {
          router.push('/login');
          return;
        }
        const userData = await userRes.json();
        if (userData.ok) {
          setUser(userData.data);
        } else {
          router.push('/login');
          return;
        }

        await fetchStats();
        await fetchActivities();
      } catch (err) {
        setError('Failed to load dashboard metrics');
      } finally {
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
        fetchStats();
        fetchActivities();
      }
    };

    eventSource.onerror = () => {
      console.warn('Dashboard SSE connection severed. Browser will auto-retry.');
    };

    return () => {
      eventSource.close();
    };
  }, [user]);

  // Activity description formatter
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-8 w-8 text-emerald-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-sm font-medium tracking-wide">Compiling sprint insights...</span>
        </div>
      </div>
    );
  }

  // Prep data for charts
  const statusChartData = stats
    ? Object.keys(stats.statusCounts).map((status, index) => ({
        name: status,
        value: stats.statusCounts[status],
        hours: stats.statusHours[status],
        color: CHART_COLORS[index] || '#64748b',
      }))
    : [];

  const workloadChartData = stats
    ? Object.keys(stats.assigneeHours).map((assignee) => ({
        name: assignee,
        hours: stats.assigneeHours[assignee],
      })).sort((a, b) => b.hours - a.hours)
    : [];

  const totalTasks = stats ? Object.values(stats.statusCounts).reduce((a, b) => a + b, 0) : 0;
  const completedTasks = stats ? stats.statusCounts['Done'] || 0 : 0;
  const activeTasks = totalTasks - completedTasks;

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 font-sans text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-300">
      {/* Background Glow */}
      <div className="absolute top-[-10%] left-[20%] w-[600px] h-[600px] rounded-full bg-violet-600/5 blur-[150px] pointer-events-none" />
      <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-emerald-500/5 blur-[120px] pointer-events-none" />

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-slate-900/80 backdrop-blur-md border-b border-slate-800/80 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <svg className="w-8 h-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            <h1 className="text-xl font-bold tracking-tight text-white">Sprintify</h1>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/board')}
              className="inline-flex items-center gap-2 px-4 py-2 border border-slate-800 hover:border-slate-700 bg-slate-900/50 hover:bg-slate-900 text-xs font-semibold text-slate-200 hover:text-white rounded-xl transition-all"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              <span>Back to Board</span>
            </button>
          </div>
        </div>
      </header>

      {/* Grid Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left 2 columns: Insights and Charts */}
        <div className="lg:col-span-2 space-y-8">
          <div>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">Sprint Insights</h2>
            <p className="text-xs text-slate-400 mt-1">Real-time workload distribution and sprint velocity.</p>
          </div>

          {/* Key Metrics cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-5 shadow-lg">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Tasks</div>
              <div className="text-3xl font-extrabold text-white mt-2">{totalTasks}</div>
              <div className="text-[10px] text-slate-400 mt-1">{activeTasks} remaining in progress</div>
            </div>

            <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-5 shadow-lg">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Done Ratio</div>
              <div className="text-3xl font-extrabold text-emerald-400 mt-2">
                {totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0}%
              </div>
              <div className="text-[10px] text-slate-400 mt-1">{completedTasks} of {totalTasks} tasks completed</div>
            </div>

            <div className="bg-slate-900/50 border border-slate-800/80 rounded-2xl p-5 shadow-lg">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Velocity This Week</div>
              <div className="text-3xl font-extrabold text-white mt-2">
                {stats?.completedThisWeekHours || 0}h
              </div>
              <div className="text-[10px] text-emerald-400 mt-1 font-semibold">Completed Mon - Sun</div>
            </div>
          </div>

          {/* Visual Graphs section */}
          {mounted && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Status Hours Bar Chart */}
              <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 flex flex-col h-[300px]">
                <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
                  Hours per Column
                </h3>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusChartData}>
                      <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} />
                      <YAxis stroke="#64748b" fontSize={10} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: '12px',
                          fontSize: '11px',
                        }}
                      />
                      <Bar dataKey="hours" fill="#10b981" radius={[4, 4, 0, 0]}>
                        {statusChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Status Task Pie Chart */}
              <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 flex flex-col h-[300px]">
                <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
                  Task Count Distribution
                </h3>
                <div className="flex-1 min-h-0 flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={75}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {statusChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: '12px',
                          fontSize: '11px',
                        }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        height={36}
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{ fontSize: '10px' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Workload Distribution Chart */}
              <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 flex flex-col h-[320px] md:col-span-2">
                <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
                  Team Workload (Estimated Hours)
                </h3>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={workloadChartData} layout="vertical">
                      <XAxis type="number" stroke="#64748b" fontSize={10} tickLine={false} />
                      <YAxis dataKey="name" type="category" stroke="#64748b" fontSize={10} tickLine={false} width={80} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: '12px',
                          fontSize: '11px',
                        }}
                      />
                      <Bar dataKey="hours" radius={[0, 4, 4, 0]}>
                        {workloadChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={WORKLOAD_COLORS[index % WORKLOAD_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Right 1 column: Recent Activity Feed */}
        <div className="flex flex-col bg-slate-900/30 border border-slate-800 rounded-3xl p-6 h-[calc(100vh-12rem)] lg:sticky lg:top-28">
          <div className="mb-4">
            <h3 className="text-base font-bold text-white tracking-tight">Recent Activity</h3>
            <p className="text-[11px] text-slate-500 mt-1">Audit trail of board updates.</p>
          </div>

          {/* Activities List */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {activities.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-600 italic">
                No recent activity recorded.
              </div>
            ) : (
              activities.map((act) => {
                const date = new Date(act.created_at);
                const timeStr = date.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div key={act.id} className="flex items-start gap-3 text-xs leading-relaxed group">
                    <img
                      src={
                        act.user?.avatar ||
                        `https://api.dicebear.com/7.x/adventurer/svg?seed=${act.user?.name || 'User'}`
                      }
                      alt={act.user?.name || 'User'}
                      className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 mt-0.5"
                    />
                    <div className="flex-1 space-y-0.5">
                      <p className="text-slate-300 font-medium break-words">
                        {formatActivityText(act)}
                      </p>
                      <span className="text-[10px] text-slate-500 font-semibold block">{timeStr}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

      </main>
    </div>
  );
}
