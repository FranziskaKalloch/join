import { HttpClient } from '@angular/common/http';
import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Subtask } from '../../interfaces/task/subtask';
import { Task } from '../../interfaces/task/task';
import { TaskCategory, TaskPriority, TaskStatus } from '../../interfaces/task/task.types';

interface ApiTask {
  id: number;
  title: string;
  description: string;
  due_date: string;
  priority: TaskPriority;
  category: TaskCategory;
  status: TaskStatus;
  assigned_to: number[];
  subtasks: Subtask[];
  created_at: string;
}

@Injectable({ providedIn: 'root' })
export class TaskService implements OnDestroy {
  private http = inject(HttpClient);
  private pollTimer?: ReturnType<typeof setInterval>;
  private revision = 0;
  tasks = signal<Task[]>([]);
  selectedTask = signal<Task | null>(null);
  loadError = signal('');

  /** Load Django tasks, assignments, and saved subtask IDs. */
  async loadTasks(): Promise<Task[]> {
    const revision = this.revision;
    try {
      const data = await firstValueFrom(this.http.get<ApiTask[]>('/api/tasks/'));
      const tasks = data.map((task) => this.mapTask(task));
      if (revision !== this.revision) return [];
      this.tasks.set(tasks);
      this.loadError.set('');
      const selectedId = this.selectedTask()?.id;
      if (selectedId !== undefined) {
        this.selectedTask.set(tasks.find((task) => task.id === selectedId) ?? null);
      }
      return tasks;
    } catch {
      if (revision === this.revision) this.loadError.set('Tasks could not be loaded.');
      return [];
    }
  }

  /** Create a task and reload the shared board after a successful response. */
  async createTask(task: Omit<Task, 'id' | 'createdAt'>): Promise<void> {
    await firstValueFrom(this.http.post<ApiTask>('/api/tasks/', this.taskPayload(task)));
    await this.loadTasks();
  }

  /** Update a task, preserving the IDs of existing subtasks. */
  async updateTask(task: Task): Promise<void> {
    const saved = await firstValueFrom(this.http.patch<ApiTask>(
      '/api/tasks/' + task.id + '/', this.taskPayload(task),
    ));
    await this.loadTasks();
    this.selectedTask.set(this.mapTask(saved));
  }

  /** Delete a task and its subtasks through Django. */
  async deleteTask(taskId: number): Promise<void> {
    await firstValueFrom(this.http.delete('/api/tasks/' + taskId + '/'));
    if (this.selectedTask()?.id === taskId) this.selectedTask.set(null);
    await this.loadTasks();
  }

  /** Poll for changes from other clients while the board is open. */
  subscribeToTaskChanges(): void {
    this.unsubscribeFromTaskChanges();
    void this.loadTasks();
    this.pollTimer = setInterval(() => { void this.loadTasks(); }, 15000);
  }

  /** Stop polling when leaving the board. */
  unsubscribeFromTaskChanges(): void {
    if (this.pollTimer !== undefined) clearInterval(this.pollTimer);
    this.pollTimer = undefined;
  }

  /** Change a board column without sending unrelated task fields. */
  async updateTaskStatus(taskId: number, status: TaskStatus): Promise<void> {
    await firstValueFrom(this.http.patch('/api/tasks/' + taskId + '/', { status }));
    await this.loadTasks();
  }

  /** Return tasks belonging to the requested board column. */
  getTasksByStatus(status: TaskStatus): Task[] {
    return this.tasks().filter((task) => task.status === status);
  }

  /** Save a subtask toggle before changing the local task state. */
  async toggleSubtask(task: Task, index: number): Promise<void> {
    const subtasks = task.subtasks.map((subtask, subtaskIndex) => subtaskIndex === index
      ? { ...subtask, done: !subtask.done } : subtask);
    await this.updateTask({ ...task, subtasks });
  }

  /** Clear the selected task when its dialog closes. */
  clearSelectedTask(): void {
    this.selectedTask.set(null);
  }

  /** Reset session data and ignore responses from earlier sessions. */
  clear(): void {
    this.revision++;
    this.unsubscribeFromTaskChanges();
    this.tasks.set([]);
    this.selectedTask.set(null);
    this.loadError.set('');
  }

  /** Release polling resources when Angular destroys the service. */
  ngOnDestroy(): void {
    this.unsubscribeFromTaskChanges();
  }

  /** Map serializer fields to the existing task UI model. */
  private mapTask(task: ApiTask): Task {
    return {
      id: task.id,
      title: task.title,
      description: task.description,
      dueDate: task.due_date,
      priority: task.priority,
      category: task.category,
      status: task.status,
      assignedContactIds: task.assigned_to,
      subtasks: task.subtasks,
      createdAt: task.created_at,
    };
  }

  /** Translate UI fields and retain existing subtask IDs for nested updates. */
  private taskPayload(task: Omit<Task, 'id' | 'createdAt'>) {
    return {
      title: task.title,
      description: task.description,
      due_date: task.dueDate,
      priority: task.priority,
      category: task.category,
      status: task.status,
      assigned_to: task.assignedContactIds,
      subtasks: task.subtasks.map((subtask) => ({
        ...(subtask.id !== undefined ? { id: subtask.id } : {}),
        title: subtask.title,
        done: subtask.done,
      })),
    };
  }
}
