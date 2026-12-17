# Epressio Food | pilota locale

Progetto autonomo con cronologia propria. Nessun collegamento a Crepes Hub, al suo database o ai suoi deploy. Il branch saas/develop di questo archivio non contiene la cronologia del progetto Mac. Non unire alla produzione.

## Avvio

Con Node.js 24.24 e npm, apri il terminale nella cartella estratta ed esegui `npm start`. Apri http://127.0.0.1:3030 . Non servono dipendenze npm, chiavi o servizi esterni.

1. Premi **Prova il turno demo**. Ogni sessione genera un locale distinto e dati sintetici. Usa solo dati inventati.
2. Apri **Pagina clienti** in una seconda scheda. Se oggi non restano fasce, scegli domani su entrambe le pagine.
3. Aggiungi un piatto con extra, scegli l'orario, invia e conserva il link riservato. In Cucina premi Inizia, Segna pronto e Consegnato. Il cliente vede lo stato aggiornato ogni 5 secondi con scheda visibile.
4. Dalla pagina clienti prenota un tavolo. In Sala gestisci arrivo e fine servizio. Lo Storico mostra anche gli annullamenti. Il totale consegnato è il valore degli ordini completati, senza verifica del pagamento.
5. Per un locale vuoto esci e registrati. Inserisci i piatti in Menù, configura tavoli e capacità in Locale e togli la sospensione. Ogni titolare ha una pagina /r/identificativo. Il link locale è utilizzabile sullo stesso computer.

## Modello e limiti

Node HTTP e SQLite su disco locale (food.sqlite e file associati). Un account titolare per locale, sessione di 24 ore. Prezzi in centesimi calcolati dal server. Le scritture usano transazioni immediate, identificativo per i tentativi ripetuti e controllo di versione del menù. La sessione seleziona il titolare e il server confronta il locale richiesto. Le demo persistono su disco. Non includere database in Git.

Orario unico giornaliero entro mezzanotte, fuso Europe/Rome, anticipo minimo 15 minuti e orizzonte 30 giorni. La capacità è la somma dei minuti lavorabili da tutti gli addetti in un quarto d'ora. Il carico grava solo sulla fascia scelta. Il tavolo più piccolo disponibile resta riservato 90 minuti anche dopo chiusura anticipata. Prenotare impegna 3 minuti per coperto all'arrivo. Sono ipotesi da calibrare, senza ottimizzazione delle postazioni o turni dopo mezzanotte. Gli ordini di asporto sono separati dalle prenotazioni. Nessun pagamento online.

## Verifiche

- `npm test` avvia i test API su database in memoria.
- Test UI opzionale con Python, Playwright e Chromium installati. Con il server di prova attivo sulla porta 3030 esegui `python smoke.py`. Per un browser esterno imposta CHROMIUM al percorso del binario. Il test crea un locale demo.
- Per ripristinare Git dall'archivio estratto esegui `git clone Epressio-Food.bundle nuovo-saas`. Nella copia clonata rimuovi il riferimento al file con `git remote remove origin` prima di configurare un nuovo repository privato vuoto. Il bundle è incluso nello ZIP, escluso dall'albero Git.

## Prima di esporre il servizio

Non pubblicare questo pilota su Internet con clienti reali. Completare HTTPS e cookie Secure (SECURE_COOKIE=1), limiti di richiesta, verifica email e telefono, recupero account, permessi staff, tracciamento delle azioni e conservazione dati. Disattivare demo pubbliche e predisporre backup con prova di ripristino. Verificare allergeni, privacy e processi con il locale. Validare il servizio su dispositivi fisici e sotto carico prolungato. Mancano abbonamenti, integrazione WhatsApp, stampa e notifiche push.

Per Azure prevedere uno staging isolato. Prima di introdurre più istanze migrare la persistenza a un database transazionale condiviso con vincoli per locale e blocchi di capacità. Conservare prenotazione e variazione di capacità nella stessa transazione. Usare una tabella outbox per notifiche asincrone, con worker idempotente e coda Service Bus solo quando necessaria. Monitorare latenza, collisioni, messaggi falliti e costi. Nessuna risorsa cloud configurata.
