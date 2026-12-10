import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ApiSessionService } from '../services/api/api-session.service';
import { apiInterceptor } from './api.interceptor';

const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('Django API interceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let session: ApiSessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(withInterceptors([apiInterceptor])),
      provideHttpClientTesting(),
    ] });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(ApiSessionService);
  });

  afterEach(() => http.verify());

  it('bootstraps direct sign-up and uses the token rotated by login', async () => {
    const registration = firstValueFrom(client.post('/api/sign-up/', {}));
    http.expectOne('/api/auth/csrf/').flush({ csrfToken: 'initial' });
    await turn();
    const signUp = http.expectOne('/api/sign-up/');
    expect(signUp.request.headers.get('X-XSRF-TOKEN')).toBe('initial');
    signUp.flush({ full_name: 'Test Person', email: 'test@example.invalid' });
    await registration;

    const login = firstValueFrom(client.post('/api/login/', {}));
    await turn();
    http.expectOne('/api/login/').flush({ csrfToken: 'rotated', user: { id: 1 } });
    await login;

    const write = firstValueFrom(client.post('/api/tasks/', {}));
    await turn();
    const task = http.expectOne('/api/tasks/');
    expect(task.request.headers.get('X-XSRF-TOKEN')).toBe('rotated');
    task.flush({ id: 1 });
    await write;
  });

  it('repairs a stale CSRF token once before retrying the write', async () => {
    session.captureCsrfToken({ csrfToken: 'stale' });
    const result = firstValueFrom(client.patch('/api/tasks/1/', { status: 'done' }));
    await turn();
    http.expectOne('/api/tasks/1/').flush({ code: 'csrf_failed' }, {
      status: 403, statusText: 'Forbidden',
    });
    await turn();
    http.expectOne('/api/auth/csrf/').flush({ csrfToken: 'fresh' });
    await turn();
    const retry = http.expectOne('/api/tasks/1/');
    expect(retry.request.headers.get('X-XSRF-TOKEN')).toBe('fresh');
    expect(retry.request.body).toEqual({ status: 'done' });
    retry.flush({ id: 1 });
    await result;
  });

  it('shares one refresh for concurrent expired requests and replays both reads', async () => {
    session.captureCsrfToken({ csrfToken: 'token' });
    const tasks = firstValueFrom(client.get('/api/tasks/'));
    const contacts = firstValueFrom(client.get('/api/contact/'));
    await turn();
    http.expectOne('/api/tasks/').flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/contact/').flush({}, { status: 401, statusText: 'Unauthorized' });
    await turn();
    const refresh = http.expectOne('/api/token/refresh/');
    expect(refresh.request.body).toEqual({});
    expect(refresh.request.headers.get('X-XSRF-TOKEN')).toBe('token');
    refresh.flush({ detail: 'Renewed' });
    await turn();
    http.expectOne('/api/tasks/').flush([]);
    http.expectOne('/api/contact/').flush([]);
    await Promise.all([tasks, contacts]);
  });

  it('does not refresh rejected login credentials', async () => {
    session.captureCsrfToken({ csrfToken: 'token' });
    const result = firstValueFrom(client.post('/api/login/', {}));
    const rejected = expect(result).rejects.toMatchObject({ status: 401 });
    await turn();
    http.expectOne('/api/login/').flush({}, { status: 401, statusText: 'Unauthorized' });
    await rejected;
    http.expectNone('/api/token/refresh/');
  });

  it('stops after a failed refresh instead of looping', async () => {
    session.captureCsrfToken({ csrfToken: 'token' });
    const result = firstValueFrom(client.get('/api/auth/user/'));
    const rejected = expect(result).rejects.toMatchObject({ status: 401 });
    await turn();
    http.expectOne('/api/auth/user/').flush({}, { status: 401, statusText: 'Unauthorized' });
    await turn();
    http.expectOne('/api/token/refresh/').flush({}, { status: 401, statusText: 'Unauthorized' });
    await rejected;
    http.expectNone('/api/auth/user/');
  });

  it('never sends CSRF data to unrelated URLs', async () => {
    session.captureCsrfToken({ csrfToken: 'private' });
    const result = firstValueFrom(client.post('https://example.invalid/api/data', {}));
    const request = http.expectOne('https://example.invalid/api/data');
    expect(request.request.headers.has('X-XSRF-TOKEN')).toBe(false);
    request.flush({});
    await result;
    http.expectNone('/api/auth/csrf/');
  });
});
