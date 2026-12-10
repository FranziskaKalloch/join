Join – Kanban Project Management Tool

A modern Kanban-based task management application developed as a collaborative team project during my web development training.

Features

* User authentication
* Kanban board with drag & drop
* Task creation and editing
* Contacts and task assignment
* Subtasks
* Task priorities
* Responsive design
* Guest login

Built With

* Angular
* TypeScript
* Django REST Framework (separate backend)
* HTML5
* SCSS
* RxJS

Team Project

This project was developed collaboratively as part of the Developer Akademie.

We worked using a professional Git workflow including:

* Feature branches
* Pull requests
* Code reviews
* Team planning
* Agile collaboration

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.13.

## Django-Anbindung

Das Frontend verwendet ausschließlich die Django-API unter relativen `/api/`-Adressen.
Der bisherige Datenbestand wird dadurch nicht übertragen. Benutzer, Kontakte und
Aufgaben stammen aus der Django-Datenbank. Ein angelegter Kontakt ist kein Login-Konto.

### Lokal starten

1. Im Backend die virtuelle Umgebung aktivieren und `python manage.py migrate` ausführen.
2. Django mit `python manage.py runserver 8000` starten.
3. Im Frontend `npm ci` und anschließend `npm start` ausführen.
4. Die Anwendung unter `http://localhost:5500` öffnen und ein Konto registrieren.

Der Angular-Entwicklungsserver leitet `/api/**` über `src/proxy.conf.json` an
`http://localhost:8000` weiter. Im Browser durchgehend `localhost` verwenden;
ein Wechsel zu `127.0.0.1` verwendet andere Cookies.

Schreibende Anfragen holen bei Bedarf zuerst einen CSRF-Token, senden
`X-XSRF-TOKEN` und übernehmen den nach Login/Gastlogin erneuerten Token.
Access- und Refresh-Token bleiben in Djangos HttpOnly-Cookies. Geschützte Anfragen
werden nach HTTP 401 einmal nach Cookie-Erneuerung wiederholt. Falsche Login-Daten
lösen keine automatische Token-Erneuerung aus.

Die gemeinsame Benutzerstruktur kommt aus `GET /api/auth/user/`. Login, Gastlogin
und Wiederherstellung beim Neuladen verwenden diesen Endpunkt. Registrierung
erstellt den zugehörigen Kontakt im Backend und meldet den Benutzer noch nicht an.

### Kontakte und Aufgaben

- Kontakte: `GET/POST /api/contact/`, `PATCH /api/contact/<id>/`.
- Aufgaben: `GET/POST /api/tasks/`, `PATCH/DELETE /api/tasks/<id>/`.
- Aufgaben-Zuweisungen werden als `assigned_to` übertragen; vorhandene Subtask-IDs
  werden beim Bearbeiten mitgesendet, neue Subtasks haben noch keine ID.
- Board und Kontaktseite laden Änderungen anderer Clients alle 15 Sekunden nach.
  Eigene Änderungen werden nach erfolgreichem Speichern sofort nachgeladen.
- Kontaktlöschen bleibt entsprechend dem Backend-Vertrag ein lokales Ausblenden.
  Beim nächsten Nachladen erscheint der Kontakt wieder. Es wird kein Konto gelöscht.

### Netcup

Der Produktionsbuild benötigt auf dem Server eine Weiterleitung von `/api/` an
den laufenden Django-Prozess unter derselben öffentlichen HTTPS-Origin wie Angular.
Der Entwicklungsproxy wird nicht mitgebaut. Die `.htaccess` nimmt `/api/` ausdrücklich
von der Angular-Fallbackregel aus; sie richtet selbst keinen Django-Prozess oder
Reverse Proxy ein. Diese Serverkonfiguration hängt vom Netcup-Tarif ab.

Django benötigt für den Betrieb insbesondere passende `ALLOWED_HOSTS`, HTTPS,
`DEBUG=False`, Datenbank und Migrationen. Bei derselben Origin ist für die
Angular-Anfragen keine CORS-Freigabe erforderlich. Der vorhandene GitHub-Workflow
überträgt nur den Frontend-Build; er deployt das Backend nicht.

### Prüfungen

`npm run build` erstellt den Produktionsbuild, `npm test -- --watch=false` führt
die Angular-Tests aus. Im Backend prüft `python manage.py test` die API inklusive
CSRF, Cookie-Login, Registrierung, Kontakte und Aufgaben in einer Testdatenbank.

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
