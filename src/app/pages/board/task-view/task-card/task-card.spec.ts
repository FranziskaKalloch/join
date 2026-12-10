import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TaskCardComponent as TaskCard } from './task-card';

describe('TaskCard', () => {
  let component: TaskCard;
  let fixture: ComponentFixture<TaskCard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TaskCard],
    }).compileComponents();

    fixture = TestBed.createComponent(TaskCard);
    fixture.componentRef.setInput('task', {
      id: 1, title: 'Test task', description: '', dueDate: '2027-01-01',
      priority: 'medium', category: 'technicalTask', status: 'todo',
      assignedContactIds: [], subtasks: [], createdAt: '2026-12-10',
    });
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('displays the Django category value as a technical task', () => {
    expect(component.categoryDisplayName).toBe('Technical Task');
    expect(component.categoryClass).toBe('technicalTask');
  });
});
