import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, defer, from, switchMap, tap, throwError } from 'rxjs';

import { ApiSessionService } from '../services/api/api-session.service';

const publicEndpoints = new Set([
  '/api/auth/csrf/', '/api/sign-up/', '/api/login/', '/api/guest-login/',
  '/api/token/refresh/', '/api/logout/',
]);

/** Prepare Django API writes and retry expired authentication once. */
export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  // Never send authentication or CSRF data to unrelated URLs.
  if (!request.url.startsWith('/api/')) {
    return next(request);
  }

  const session = inject(ApiSessionService);
  const writesData = !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(request.method);
  const path = request.url.split('?')[0];

  const send = () => defer(async () => writesData ? session.ensureCsrfToken() : null).pipe(
    switchMap((token) => next(token
      ? request.clone({ setHeaders: { 'X-XSRF-TOKEN': token } })
      : request)),
    tap((event) => {
      if (event instanceof HttpResponse) {
        session.captureCsrfToken(event.body);
      }
    }),
  );

  const sendWithCsrfRetry = () => send().pipe(
    catchError((error: unknown) => {
      if (writesData && error instanceof HttpErrorResponse && error.status === 403
        && error.error?.code === 'csrf_failed') {
        return from(session.loadCsrfToken()).pipe(switchMap(() => send()));
      }
      return throwError(() => error);
    }),
  );

  return sendWithCsrfRetry().pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401
        && !publicEndpoints.has(path)) {
        return from(session.refreshAccessToken()).pipe(
          switchMap(() => sendWithCsrfRetry()),
        );
      }
      return throwError(() => error);
    }),
  );
};
