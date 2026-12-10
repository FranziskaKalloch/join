import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TaskService } from './task.service';

const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const apiTask = {
  id: 3, title: 'API migration', description: '', due_date: '2027-01-10',
  priority: 'medium', category: 'technicalTask', status: 'todo',
  assigned_to: [12], subtasks: [{ id: 41, title: 'Connect Django', done: false }],
  created_at: '2026-12-10T10:00:00Z',
};

describe('Django task mapping', () => {
  let service: TaskService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TaskService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads assignments and preserves subtask IDs when toggling completion', async () => {
    const loaded = service.loadTasks();
    http.expectOne('/api/tasks/').flush([apiTask]);
    const [task] = await loaded;
    expect(task.assignedContactIds).toEqual([12]);
    expect(task.dueDate).toBe('2027-01-10');
    const toggled = service.toggleSubtask(task, 0);
    const patch = http.expectOne('/api/tasks/3/');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body.assigned_to).toEqual([12]);
    expect(patch.request.body.subtasks).toEqual([{ id: 41, title: 'Connect Django', done: true }]);
    expect(task.subtasks[0].done).toBe(false);
    const saved = { ...apiTask, subtasks: [{ id: 41, title: 'Connect Django', done: true }] };
    patch.flush(saved);
    await turn();
    http.expectOne('/api/tasks/').flush([saved]);
    await toggled;
    expect(service.selectedTask()?.subtasks[0].done).toBe(true);
  });

  it('sends only the status for a board move', async () => {
    const result = service.updateTaskStatus(3, 'done');
    const request = http.expectOne('/api/tasks/3/');
    expect(request.request.body).toEqual({ status: 'done' });
    request.flush({ ...apiTask, status: 'done' });
    await turn();
    http.expectOne('/api/tasks/').flush([{ ...apiTask, status: 'done' }]);
    await result;
    expect(service.getTasksByStatus('done')).toHaveLength(1);
  });

  it('rejects failed task creation instead of showing false success', async () => {
    const result = service.createTask({
      title: 'Task', description: '', dueDate: '2027-01-10', priority: 'medium',
      category: 'technicalTask', status: 'todo', assignedContactIds: [999], subtasks: [],
    });
    const rejected = expect(result).rejects.toMatchObject({ status: 400 });
    const request = http.expectOne('/api/tasks/');
    expect(request.request.body.assigned_to).toEqual([999]);
    expect(request.request.body.category).toBe('technicalTask');
    request.flush({ assigned_to: ['Invalid pk'] }, { status: 400, statusText: 'Bad Request' });
    await rejected;
    http.expectNone({ method: 'GET', url: '/api/tasks/' });
  });

  it('deletes through Django and clears the selected task', async () => {
    const loaded = service.loadTasks();
    http.expectOne('/api/tasks/').flush([apiTask]);
    service.selectedTask.set((await loaded)[0]);
    const result = service.deleteTask(3);
    const request = http.expectOne('/api/tasks/3/');
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await turn();
    http.expectOne('/api/tasks/').flush([]);
    await result;
    expect(service.selectedTask()).toBeNull();
    expect(service.tasks()).toEqual([]);
  });
});
