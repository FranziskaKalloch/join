import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { DjangoUser } from '../../interfaces/auth/django-user';
import { ContactService } from '../contacts/contact.service';
import { TaskService } from '../tasks/task.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private contactService = inject(ContactService);
  private taskService = inject(TaskService);
  isLoggedIn = signal(false);
  currentUser = signal<DjangoUser | null>(null);
  registrationError = signal('');
  showSummaryGreeting = signal(true);

  /** Register a user and their linked contact through Django. */
  async signUpNewUser(
    fullName: string, email: string, password: string,
    confirmedPassword: string, privacyPolicy: boolean,
  ): Promise<boolean> {
    this.registrationError.set('');
    try {
      await firstValueFrom(this.http.post<{ full_name: string; email: string }>(
        '/api/sign-up/', {
          full_name: fullName,
          email: email.trim().toLowerCase(),
          password,
          confirm_password: confirmedPassword,
          privacy_policy: privacyPolicy,
        },
      ));
      return true;
    } catch (error) {
      this.registrationError.set(this.getRegistrationError(error));
      return false;
    }
  }

  /** Sign in with Django cookies and load the complete user profile. */
  async signIn(email: string, password: string): Promise<boolean> {
    try {
      await firstValueFrom(this.http.post('/api/login/', {
        email: email.trim().toLowerCase(), password,
      }));
      await this.loadProfile();
      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  /** Clear Django cookies and reset local data after successful logout. */
  async signOut(): Promise<boolean> {
    try {
      await firstValueFrom(this.http.post('/api/logout/', {}));
      this.clearSession();
      return true;
    } catch {
      return false;
    }
  }

  /** Restore the current user from Django, including refreshed cookies. */
  async getUser(): Promise<void> {
    try {
      await this.loadProfile();
    } catch {
      this.clearSession();
    }
  }

  /** Create a temporary Django guest account and load its profile. */
  async signInAnonymously(): Promise<boolean> {
    try {
      await firstValueFrom(this.http.post('/api/guest-login/', {}));
      await this.loadProfile();
      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  /** Store the profile shared by login, guest login, and route restoration. */
  private async loadProfile(): Promise<void> {
    const user = await firstValueFrom(this.http.get<DjangoUser>('/api/auth/user/'));
    this.currentUser.set(user);
    this.isLoggedIn.set(true);
  }

  /** Clear data and stop polling when the authenticated session ends. */
  private clearSession(): void {
    this.currentUser.set(null);
    this.isLoggedIn.set(false);
    this.contactService.clear();
    this.taskService.clear();
  }

  /** Present Django validation errors without exposing submitted credentials. */
  private getRegistrationError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 400
      && error.error && typeof error.error === 'object') {
      return Object.values(error.error)
        .flatMap((value) => Array.isArray(value) ? value : [value])
        .filter((value): value is string => typeof value === 'string')
        .join(' ') || 'Registration failed. Please check your entries.';
    }
    return 'Registration failed. Please try again.';
  }

  /** Show the greeting after the next successful sign-in. */
  resetSummaryGreeting(): void {
    this.showSummaryGreeting.set(true);
  }

  /** Hide the greeting until the next successful sign-in. */
  hideSummaryGreeting(): void {
    this.showSummaryGreeting.set(false);
  }
}
