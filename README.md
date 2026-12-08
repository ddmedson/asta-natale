# 🎄 Asta di Natale di Beneficenza (Pronta per Vercel)

Questo pacchetto contiene già la configurazione Firebase `asta-natale` inserita e pronta all'uso.

## Come funziona
- **Invitati (Anziani, amici, parenti):** aprono il link su WhatsApp, scrivono **solo il loro Nome** e partecipano subito a schermo intero (puntate rapide + chat in stile WhatsApp). Nessuna email o password richiesta.
- **Amministratore principale (Battitore):** la prima persona che tocca il lucchetto 🔒 in alto a destra ("Battitore") e si registra con Email/Password o Google diventa l'**amministratore principale** e blocca la cabina di regia per chiunque altro.
- **Altri amministratori:** dalla Cabina di Regia l'amministratore può nominare altri Battitori inserendo la loro email; entrano dal lucchetto 🔒 con quella email (scegliendo la password al primo accesso) o con Google.
- **Caricamento multiplo:** in Cabina di Regia si possono selezionare tante foto insieme; ogni foto diventa un regalo nascosto con il suo **numero di lotto**. Prima di salvare si possono ordinare (ordine di caricamento o per numero nel nome della foto), rinominare e cambiare la base d'asta.
- **Lista di vendita:** i regali in attesa si vedono per N° di lotto (riordinabili con le frecce o scrivendo il numero) oppure per ordine di caricamento; il pulsante "Manda in asta il prossimo" mette in vendita il primo della lista.
- **Svuota chat:** gli amministratori possono cancellare tutti i messaggi della chat per tutti (regali e riepilogo restano).

## Pubblicazione rapida su Vercel
1. Carica questa cartella su un repository GitHub (trascinando i file) oppure usa Vercel CLI.
2. Collega il repository su [vercel.com](https://vercel.com) e clicca **Deploy**.
3. Assicurati che nella console Firebase (`asta-natale`) siano attivi:
   - **Authentication** -> *Anonimo* + *Email/Password* (ed eventualmente *Google*, aggiungendo il dominio `.vercel.app` tra i *Domini autorizzati*).
   - **Firestore Database** -> avviato in modalità test (o con regola `allow read, write: if request.auth != null;`).
