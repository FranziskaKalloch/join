import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ContactService } from './contact.service';

const turn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const apiContact = {
  id: 12, first_name: 'Test', last_name: 'Person',
  email: 'test@example.invalid', phone: '', user_id: 7,
};

describe('Django contact mapping', () => {
  let service: ContactService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ContactService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('maps contact names and the numeric linked user ID for the header', async () => {
    const loaded = service.loadContacts();
    http.expectOne('/api/contact/').flush([apiContact]);
    expect((await loaded)[0]).toMatchObject({
      id: 12, firstname: 'Test', lastname: 'Person', authUserId: 7, initials: 'TP',
    });
  });

  it('creates a contact without submitting account ownership', async () => {
    const result = service.addContact({
      firstname: 'Test', lastname: 'Person', email: apiContact.email, authUserId: 99,
    });
    const request = http.expectOne('/api/contact/');
    expect(request.request.body).toEqual({
      first_name: 'Test', last_name: 'Person', email: apiContact.email, phone: '',
    });
    request.flush({ ...apiContact, user_id: null });
    await turn();
    http.expectOne('/api/contact/').flush([{ ...apiContact, user_id: null }]);
    expect(await result).toBe(true);
    expect(service.selectedContact()?.authUserId).toBeUndefined();
  });

  it('uses PATCH for edits and refreshes the selected contact', async () => {
    service.selectedContact.set({ id: 12, firstname: 'Test', lastname: 'Person', email: apiContact.email });
    const result = service.updateContact({ ...service.selectedContact()!, firstname: 'Updated' });
    const request = http.expectOne('/api/contact/12/');
    expect(request.request.method).toBe('PATCH');
    request.flush({ ...apiContact, first_name: 'Updated' });
    await turn();
    http.expectOne('/api/contact/').flush([{ ...apiContact, first_name: 'Updated' }]);
    expect(await result).toBe(true);
    expect(service.selectedContact()?.firstname).toBe('Updated');
  });

  it('keeps contact removal local as required by the Django API contract', async () => {
    const loaded = service.loadContacts();
    http.expectOne('/api/contact/').flush([apiContact]);
    service.selectedContact.set((await loaded)[0]);
    service.deleteSelectedContact();
    expect(service.contacts()).toEqual([]);
    expect(service.selectedContact()).toBeNull();
  });

  it('ignores a response that arrives after logout', async () => {
    const loaded = service.loadContacts();
    service.clear();
    http.expectOne('/api/contact/').flush([apiContact]);
    await loaded;
    expect(service.contacts()).toEqual([]);
  });
});
