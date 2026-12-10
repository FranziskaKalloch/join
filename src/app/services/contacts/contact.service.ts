import { HttpClient } from '@angular/common/http';
import { inject, Injectable, OnDestroy, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Contact } from '../../interfaces/contacts/contact';

interface ApiContact {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  user_id: number | null;
}

@Injectable({ providedIn: 'root' })
export class ContactService implements OnDestroy {
  private http = inject(HttpClient);
  private pollTimer?: ReturnType<typeof setInterval>;
  private revision = 0;
  contacts = signal<Contact[]>([]);
  selectedContact = signal<Contact | null>(null);
  loadError = signal('');

  private bubbleColors = [
    '#FF7A00', '#FF5EB3', '#6E52FF', '#9327FF', '#00BEE8',
    '#1FD7C1', '#FF745E', '#FFA35E', '#FC71FF', '#FFC702',
    '#0038FF', '#C3FF2B', '#FFE62B', '#FF4646', '#FFBB2B',
  ];

  /** Load Django contacts and translate their fields for the UI. */
  async loadContacts(): Promise<Contact[]> {
    const revision = this.revision;
    try {
      const data = await firstValueFrom(this.http.get<ApiContact[]>('/api/contact/'));
      const contacts = data.map((contact) => this.mapContact(contact))
        .sort((a, b) => a.firstname.localeCompare(b.firstname));
      if (revision !== this.revision) return [];
      this.contacts.set(contacts);
      this.loadError.set('');
      const selectedId = this.selectedContact()?.id;
      if (selectedId !== undefined) {
        this.selectedContact.set(contacts.find((contact) => contact.id === selectedId) ?? null);
      }
      return contacts;
    } catch {
      if (revision === this.revision) this.loadError.set('Contacts could not be loaded.');
      return [];
    }
  }

  /** Load the contact list for existing component callers. */
  getContacts(): Promise<Contact[]> {
    return this.loadContacts();
  }

  /** Return initials from the first and last names. */
  getInitials(firstName?: string, lastName?: string): string {
    return (firstName?.[0] ?? '').toUpperCase() + (lastName?.[0] ?? '').toUpperCase();
  }

  /** Assign a stable color based on the saved contact ID. */
  getBubbleColors(id: number): string {
    return this.bubbleColors[id % this.bubbleColors.length];
  }

  /** Check Django contacts for an email, excluding the contact being edited. */
  async emailExists(email: string, excludeId?: number): Promise<boolean> {
    const contacts = await this.loadContacts();
    return contacts.some((contact) => contact.id !== excludeId
      && contact.email.toLowerCase() === email.trim().toLowerCase());
  }

  /** Create a Django contact and select the returned record. */
  async addContact(contact: Contact): Promise<boolean> {
    try {
      const saved = await firstValueFrom(this.http.post<ApiContact>(
        '/api/contact/', this.contactPayload(contact),
      ));
      await this.loadContacts();
      this.selectedContact.set(this.mapContact(saved));
      return true;
    } catch {
      return false;
    }
  }

  /** Update editable contact fields without changing the linked login account. */
  async updateContact(contact: Contact): Promise<boolean> {
    if (contact.id === undefined) return false;
    try {
      await firstValueFrom(this.http.patch<ApiContact>(
        '/api/contact/' + contact.id + '/', this.contactPayload(contact),
      ));
      await this.loadContacts();
      return true;
    } catch {
      return false;
    }
  }

  /** Hide the selected contact locally; Django does not expose contact deletion. */
  deleteSelectedContact(): void {
    const contact = this.selectedContact();
    if (!contact) return;
    this.contacts.update((contacts) => contacts.filter((entry) => entry.id !== contact.id));
    this.selectedContact.set(null);
  }

  /** Poll for shared contact changes while the contacts page is open. */
  subscribeToContactChanges(): void {
    this.unsubscribeFromContactChanges();
    this.pollTimer = setInterval(() => { void this.loadContacts(); }, 15000);
  }

  /** Stop polling when leaving the contacts page. */
  unsubscribeFromContactChanges(): void {
    if (this.pollTimer !== undefined) clearInterval(this.pollTimer);
    this.pollTimer = undefined;
  }

  /** Reset session data and ignore responses from earlier sessions. */
  clear(): void {
    this.revision++;
    this.unsubscribeFromContactChanges();
    this.contacts.set([]);
    this.selectedContact.set(null);
    this.loadError.set('');
  }

  /** Release polling resources when Angular destroys the service. */
  ngOnDestroy(): void {
    this.unsubscribeFromContactChanges();
  }

  /** Map the public API profile to the existing contact interface. */
  private mapContact(contact: ApiContact): Contact {
    return {
      id: contact.id,
      firstname: contact.first_name,
      lastname: contact.last_name,
      email: contact.email,
      phone: contact.phone,
      initials: this.getInitials(contact.first_name, contact.last_name),
      colors: this.getBubbleColors(contact.id),
      authUserId: contact.user_id ?? undefined,
    };
  }

  /** Translate editable fields to Django serializer names. */
  private contactPayload(contact: Contact) {
    return {
      first_name: contact.firstname,
      last_name: contact.lastname,
      email: contact.email.trim().toLowerCase(),
      phone: String(contact.phone ?? ''),
    };
  }
}
