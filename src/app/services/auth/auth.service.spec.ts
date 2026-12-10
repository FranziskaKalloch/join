import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AuthService } from './auth.service';
import { ContactService } from '../contacts/contact.service';
import { TaskService } from '../tasks/task.service';

const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const user = {
  id: 7, full_name: 'Test Person', email: 'test@example.invalid',
  first_name: 'Test', last_name: 'Person', is_guest: false, contact_id: 12,
};

describe('Django authentication', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('registers all five fields in Django without creating a second contact', async () => {
    const result = service.signUpNewUser('Test Person', ' TEST@example.invalid ', 'example123', 'example123', true);
    const request = http.expectOne('/api/sign-up/');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      full_name: 'Test Person', email: 'test@example.invalid', password: 'example123',
      confirm_password: 'example123', privacy_policy: true,
    });
    request.flush({ full_name: 'Test Person', email: 'test@example.invalid' }, { status: 201, statusText: 'Created' });
    expect(await result).toBe(true);
    expect(service.isLoggedIn()).toBe(false);
    http.expectNone('/api/contact/');
  });

  it('shows backend duplicate-email errors without treating registration as successful', async () => {
    const result = service.signUpNewUser('Test Person', user.email, 'example123', 'example123', true);
    http.expectOne('/api/sign-up/').flush({ email: ['This email address is already in use.'] }, {
      status: 400, statusText: 'Bad Request',
    });
    expect(await result).toBe(false);
    expect(service.registrationError()).toBe('This email address is already in use.');
  });

  it('logs in and loads the complete profile used by the guard and header', async () => {
    const result = service.signIn(' TEST@example.invalid ', 'example123');
    const login = http.expectOne('/api/login/');
    expect(login.request.body).toEqual({ email: user.email, password: 'example123' });
    login.flush({ user: { id: 7, full_name: 'Test Person' }, csrfToken: 'rotated' });
    await turn();
    http.expectOne('/api/auth/user/').flush(user);
    expect(await result).toBe(true);
    expect(service.currentUser()).toEqual(user);
    expect(service.isLoggedIn()).toBe(true);
  });

  it('loads the guest profile after creating a temporary account', async () => {
    const result = service.signInAnonymously();
    http.expectOne('/api/guest-login/').flush({ csrfToken: 'rotated' });
    await turn();
    http.expectOne('/api/auth/user/').flush({ ...user, is_guest: true, contact_id: null });
    expect(await result).toBe(true);
    expect(service.currentUser()?.is_guest).toBe(true);
  });

  it('restores a Django session on page reload', async () => {
    const result = service.getUser();
    http.expectOne('/api/auth/user/').flush(user);
    await result;
    expect(service.currentUser()).toEqual(user);
  });

  it('clears cached contacts and tasks after Django logout', async () => {
    service.currentUser.set(user);
    service.isLoggedIn.set(true);
    const contacts = TestBed.inject(ContactService);
    const tasks = TestBed.inject(TaskService);
    contacts.selectedContact.set({ id: 12, firstname: 'Test', lastname: 'Person', email: user.email });
    const result = service.signOut();
    http.expectOne('/api/logout/').flush({ detail: 'Logged out' });
    expect(await result).toBe(true);
    expect(service.currentUser()).toBeNull();
    expect(service.isLoggedIn()).toBe(false);
    expect(contacts.selectedContact()).toBeNull();
    expect(tasks.tasks()).toEqual([]);
  });

  it('does not authenticate a rejected login', async () => {
    const result = service.signIn(user.email, 'incorrect');
    http.expectOne('/api/login/').flush({ detail: 'No active account found' }, {
      status: 401, statusText: 'Unauthorized',
    });
    expect(await result).toBe(false);
    expect(service.currentUser()).toBeNull();
  });
});
