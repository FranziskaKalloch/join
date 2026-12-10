import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface CsrfResponse {
  csrfToken: string;
}

@Injectable({ providedIn: 'root' })
export class ApiSessionService {
  // Bypass interceptors to prevent recursive bootstrap and refresh requests.
  private http = new HttpClient(inject(HttpBackend));
  private csrfToken: string | null = null;
  private csrfRequest: Promise<CsrfResponse> | null = null;
  private refreshRequest: Promise<void> | null = null;

  /** Load a fresh CSRF cookie and share concurrent bootstrap requests. */
  loadCsrfToken(): Promise<CsrfResponse> {
    if (!this.csrfRequest) {
      this.csrfRequest = firstValueFrom(
        this.http.get<CsrfResponse>('/api/auth/csrf/'),
      ).then((response) => {
        this.csrfToken = response.csrfToken;
        return response;
      }).finally(() => {
        this.csrfRequest = null;
      });
    }
    return this.csrfRequest;
  }

  /** Return a token before sending the first write request. */
  async ensureCsrfToken(): Promise<string> {
    return this.csrfToken ?? (await this.loadCsrfToken()).csrfToken;
  }

  /** Remember the CSRF token rotated by login or guest login. */
  captureCsrfToken(body: unknown): void {
    if (body && typeof body === 'object' && 'csrfToken' in body
      && typeof body.csrfToken === 'string') {
      this.csrfToken = body.csrfToken;
    }
  }

  /** Renew authentication cookies once for concurrent expired requests. */
  refreshAccessToken(): Promise<void> {
    if (!this.refreshRequest) {
      this.refreshRequest = this.sendRefresh().finally(() => {
        this.refreshRequest = null;
      });
    }
    return this.refreshRequest;
  }

  /** Retry a rejected CSRF token once without creating a refresh loop. */
  private async sendRefresh(): Promise<void> {
    const send = async (token: string) => {
      await firstValueFrom(this.http.post('/api/token/refresh/', {}, {
        headers: { 'X-XSRF-TOKEN': token },
      }));
    };
    try {
      await send(await this.ensureCsrfToken());
    } catch (error) {
      if (!(error instanceof HttpErrorResponse) || error.status !== 403
        || error.error?.code !== 'csrf_failed') {
        throw error;
      }
      await send((await this.loadCsrfToken()).csrfToken);
    }
  }
}
