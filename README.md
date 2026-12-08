# 🎄 Asta di Natale di Beneficenza (Pronta per Vercel)

Questo pacchetto contiene già la configurazione Firebase `asta-natale` inserita e pronta all'uso.

## Come funziona
- **Invitati (Anziani, amici, parenti):** aprono il link su WhatsApp, scrivono **solo il loro Nome** e partecipano subito a schermo intero (puntate rapide + chat in stile WhatsApp). Nessuna email o password richiesta.
- **Amministratore Unico (Battitore):** la prima persona che tocca il lucchetto 🔒 in alto a destra ("Battitore") e si registra con Email/Password o Google diventa l'**unico amministratore** e sigilla automaticamente la cabina di regia per chiunque altro.

## Pubblicazione rapida su Vercel
1. Carica questa cartella su un repository GitHub (trascinando i file) oppure usa Vercel CLI.
2. Collega il repository su [vercel.com](https://vercel.com) e clicca **Deploy**.
3. Assicurati che nella console Firebase (`asta-natale`) siano attivi:
   - **Authentication** -> *Anonimo* + *Email/Password* (ed eventualmente *Google*, aggiungendo il dominio `.vercel.app` tra i *Domini autorizzati*).
   - **Firestore Database** -> avviato in modalità test (o con regola `allow read, write: if request.auth != null;`).
