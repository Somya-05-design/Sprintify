export type UserRole = 'admin' | 'manager' | 'member';
export type TaskStatus = 'Backlog' | 'In Progress' | 'Review' | 'Done';
export type TaskPriority = 'low' | 'med' | 'high';

export interface User {
  id: string; // UUID
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  avatar?: string;
  created_at?: string;
}

export interface Task {
  id: string; // from source data
  title: string;
  description?: string;
  status: TaskStatus;
  assignee: string; // Name or email or "Unassigned"
  priority: TaskPriority;
  labels: string[];
  due_date?: string; // YYYY-MM-DD
  estimate_hours: number;
  completed_date?: string; // YYYY-MM-DD
  position: number;
  has_warning: boolean;
  created_by?: string; // UUID
  created_at?: string;
  updated_at?: string;
}

export interface Comment {
  id: string; // UUID
  task_id: string;
  user_id: string; // UUID
  text: string;
  created_at?: string;
  user?: {
    name: string;
    avatar?: string;
  };
}

export type ActivityAction = 
  | 'created' 
  | 'moved' 
  | 'completed' 
  | 'reordered' 
  | 'assigned' 
  | 'unassigned' 
  | 'deleted' 
  | 'imported' 
  | 'reset';

export interface ActivityLog {
  id: string; // UUID
  task_id?: string;
  user_id: string; // UUID
  action: ActivityAction;
  from_status?: string;
  to_status?: string;
  created_at?: string;
  user?: {
    name: string;
  };
  task?: {
    title: string;
  };
}

export interface JWTPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
}
