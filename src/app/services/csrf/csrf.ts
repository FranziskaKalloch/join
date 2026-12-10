import { inject, Injectable } from '@angular/core';
import { defer } from 'rxjs';
import { ApiSessionService } from '../api/api-session.service';

@Injectable({
  providedIn: 'root',
})
export class Csrf {
  private session = inject(ApiSessionService);

  /** Request a CSRF token and let Django set the CSRF cookie. */
  getToken() {
    return defer(() => this.session.loadCsrfToken());
  }
}
