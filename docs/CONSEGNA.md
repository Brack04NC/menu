# Offerta con personalizzazione e aggiornamenti gestiti

Il prodotto comprende menù pubblico responsive, adattamento del marchio, italiano/inglese, inserimento delle informazioni alimentari fornite dal locale, carta vini e menù fissi, QR stabile, file stampabili, installazione e aggiornamenti eseguiti dal fornitore sui file. Il ristoratore non deve utilizzare un pannello e non riceve accesso a funzioni di modifica pubbliche.

## Dati da ricevere per ogni cliente

Nome e logo, palette, contatti, orari, dominio e percorso; carta con prezzi, porzioni/formati, ingredienti e i 14 gruppi di allergeni; ricette delle varianti e supplementi; produttori e formati dei vini; calendari e condizioni dei menù fissi; fotografie autorizzate e corrispondenti ai piatti; traduzioni approvate e informativa del sito. Per menù bambini o sostituzioni, chiarire cosa è incluso e cosa varia.

Non inventare recapiti, ingredienti, produttori, tracciamenti o certificazioni. L'offerta va presentata come menù digitale personalizzato: i badge sono assegnati editorialmente, non rappresentano statistiche degli ordini.

## Procedura di aggiornamento

1. Conserva l'esportazione JSON e gli originali prima di modificare la carta.
2. Applica le modifiche nei file o controlla il diff dell’anteprima CSV prima di applicarlo. Conserva il riepilogo con la richiesta di aggiornamento.
3. Fai verificare al locale ricette, allergeni, traduzioni, prezzi, disponibilità e foto. Dopo la verifica dei dati imposta `contentReviewed:true` e aggiorna la data.
4. Genera la build completa e la relativa scheda di revisione. Presenta al locale l'HTML e i PDF di questa build, indicando l'impronta stampata dal comando.
5. Dopo l'approvazione della versione, salva la stessa scheda in `config/release-approval.json` e verifica il rilascio. Incorpora questa verifica nel controllo prima di pubblicare `dist/`.
6. Conserva versione, data e approvazione del locale nel suo spazio riservato. Prova PDF, collegamenti e QR senza usare la sessione del fornitore.

```bash
node scripts/release.mjs review > lume-candidata.json
# Dopo l'approvazione, salva lume-candidata.json come config/release-approval.json.
node scripts/release.mjs verify
```

`review` rigenera gli artefatti. `verify` confronta l’impronta approvata con sorgenti, asset e risultato della build, quindi fallisce se la versione è cambiata. Il file di approvazione resta fuori da `dist/`. Conserva anche l’ultima versione approvata completa di file e scheda. Per un ripristino, verifica insieme sorgenti e distribuzione della versione scelta prima di ripubblicarla.

L'orario dei calendari è calcolato sul dispositivo dell'ospite. Senza aggiornare/pubblicare i file, una modifica a disponibilità o prezzo nella configurazione locale non diventa visibile al pubblico. Non c'è sincronizzazione da un browser del personale né un salvataggio sul server del menù.

## Condizioni da concordare nell'offerta

| Argomento | Cosa chiarire |
| --- | --- |
| Approvazione dei dati | Chi verifica ingredienti, allergeni, foto e traduzioni e come conserva l'approvazione. |
| Inserimento iniziale | Quantità di voci, categorie, lingue e materiale fotografico compreso. |
| Aggiornamenti | Numero/volume compreso, modalità di richiesta, tempi ordinari e disponibilità per urgenze. |
| Dominio e QR | Titolare del dominio, controllo dell'indirizzo stabile e gestione di un eventuale trasferimento. |
| Hosting e assistenza | Servizio incluso, durata, manutenzione e responsabilità in caso di indisponibilità. |
| Esportazione | Consegna di carta JSON, sorgenti, fotografie autorizzate, output e QR alla cessazione del servizio. |
| Personalizzazione | Utilizzi consentiti di codice, marchio e immagini e possibilità di riuso del template. |
| Collaudo | Dispositivi/browser concordati e limiti dichiarati; nessuna certificazione SEO, privacy o accessibilità automatica. |

Ruoli, sedi multiple, statistiche, ordini, pagamenti, chiamata del cameriere e pannello richiedono un progetto distinto con processi operativi propri. Non sono parte di questa versione.
