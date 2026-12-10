import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { SignUp } from './sign-up';

describe('SignUp', () => {
  let component: SignUp;
  let fixture: ComponentFixture<SignUp>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SignUp],
      providers: [provideRouter([]), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(SignUp);
    component = fixture.componentInstance;
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/auth/csrf/').flush({ csrfToken: 'test' });
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('submits the complete form to Django and shows its validation error', async () => {
    const http = TestBed.inject(HttpTestingController);
    component.signUpForm.setValue({
      fullName: 'Test Person', email: 'test@example.invalid', password: 'example123',
      confirmedPassword: 'example123', privacyPolicy: true,
    });
    const result = component.onSubmit();
    const request = http.expectOne('/api/sign-up/');
    expect(request.request.body).toEqual({
      full_name: 'Test Person', email: 'test@example.invalid', password: 'example123',
      confirm_password: 'example123', privacy_policy: true,
    });
    request.flush({ email: ['This email address is already in use.'] }, {
      status: 400, statusText: 'Bad Request',
    });
    await result;
    expect(component.showSuccessPopup).toBe(false);
    expect(component.errorMessage).toBe('This email address is already in use.');
    expect(component.isSubmitting).toBe(false);
    http.verify();
  });
});
