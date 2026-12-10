export interface DjangoUser {
  id: number;
  full_name: string;
  email: string;
  first_name: string;
  last_name: string;
  is_guest: boolean;
  contact_id: number | null;
}
