# Verifiche della versione 2.0.2

La suite comprende test per dati, rendering, build e aggiornamenti, test DOM e sei prove Chromium. In CI le prove browser coprono la modalità tavolo a 320 px, il modulo in una colonna da 620 px con query e stile della landing, la stampa dal tema scuro con una ricerca attiva e la carta consultabile senza JavaScript in italiano e inglese.

| Area | Risultato controllato |
| --- | --- |
| Allergeni | Mancanza, dati non verificati, identificativi testuali/sconosciuti e duplicati bloccano la build. Varianti, supplementi e alternative dei menù fissi partecipano alle esclusioni. |
| Prezzi | Numeri finiti, non negativi e al massimo due decimali; testi con virgola bloccati nel JSON e convertiti nell'importazione CSV. |
| Filtri | Regola condivisa per navigazione e selettore della ricerca; passaggio dai vegani ai vini senza filtro nascosto. Chip rimovibili e ripristino completi. |
| Vini | Sei vini dimostrativi fino a 8 € al calice e nessuno fino a 8 € a bottiglia. I vini senza prezzo al calice non passano un limite al calice. |
| Focus e finestre | La barra categorie sposta il focus sulla voce raggiunta da tastiera. Escape e Indietro ripristinano il comando di apertura. Dopo la navigazione fra dettagli, Indietro recupera focus e scorrimento. |
| Navigazione | Collegamenti a piatti/categorie, parametri validati, elenco di tutte le categorie, scorrimento delle portate senza selezionarle e comandi da tastiera. |
| Ricerca | Ordine globale per pertinenza, prezzo e nome. L’etichetta identifica la categoria attiva e l’estensione della ricerca la rimuove preservando gli altri filtri. Quando ci sono esclusioni alimentari, una nota accanto ai risultati ricorda il limite delle dichiarazioni. Il collegamento copiato contiene solo il piatto. |
| Nomi alternativi | Sinonimi IT e EN cercabili in entrambe le lingue, precedenza al nome ufficiale, ricerca senza accenti e tolleranza agli errori. Collegamenti `?dish=` con alias sotto i pulsanti; elenchi precedenti compatibili ed errori di configurazione segnalati. |
| Calendari | Fuso del locale, fasce oltre mezzanotte, giorno iniziale, date, disponibilità delle portate e numero delle alternative. |
| Aggiornamento degli orari | Timer al cambio di minuto; apertura e chiusura del servizio simulate; rientro da scheda nascosta e ripristino della pagina. Dettagli aperti mantengono focus e posizione. Il riquadro in evidenza si ripristina quando il piatto torna disponibile. |
| Sospensione | Piatti sospesi senza schede, riquadro o collegamenti da vini/menù fissi. Portate necessarie indicate come non disponibili; link diretto a piatto sospeso ripulito. |
| Condivisione | Clipboard assente, rifiutata e riuscita; campo alternativo nella finestra corrente, testo selezionato e collegamento corretto. Risposta tardiva dopo passaggio a un altro piatto ignorata. |
| Modulo nella landing | Layout provato in colonne da 375 a 960 px. La query e le ancore della landing restano intatte durante la navigazione nel modulo. Verificati anche controlli esterni, tema locale e ripristino dello scorrimento. |
| Personalizzazione | Secondo locale con nome lungo, percorso diverso, SEO pubblica e riquadro senza fotografia generato dai file, senza cambiare la logica. |
| Testo e lingue | 27 voci nell'HTML iniziale in entrambe le lingue, ingredienti e legenda leggibili senza JS; interfaccia inglese e prezzi localizzati. |
| Contrasti | La validazione richiede almeno 4,5:1 per testo principale, testo secondario e accento sugli sfondi della carta nei due temi, anche con una palette cliente. |
| Tema/preferiti | Chiaro/scuro, ritorno ad Automatico, preferiti locali, rimozione e cancellazione dei dati del dispositivo. |
| Generazione | La CI confronta `dist` con il risultato della build completa e della build di contenuto. Questa riusa gli asset solo se l’impronta degli input coincide. L’opzione `assetScope:"menu"` mantiene le risorse nella cartella della carta. |
| Importazione | Il CSV mostra i valori prima e dopo e rifiuta intestazioni ambigue o sconosciute. Una ricetta modificata richiede una nuova conferma degli allergeni. Provati il round trip in inglese e il ripristino da backup. |
| Revisione approvata | Per un locale reale, il comando `verify` richiede la revisione approvata corrispondente a configurazione, asset e output. Un cambio di prezzo o una modifica alla distribuzione invalida la revisione. |
| Stampa | HTML e PDF IT/EN includono orari, esauriti dichiarati e ingredienti delle opzioni quando presenti. La stampa da Chromium usa una palette chiara in entrambi i temi e rimuove i comandi digitali. |
| PDF e QR | Le carte PDF della demo occupano nove pagine per lingua. Ingredienti e allergeni utilizzano 10,5 pt. Il segnatavolo A5 mostra un indirizzo leggibile. I QR decodificati da PNG, SVG e PDF coincidono con il manifest. La scansione su carta resta da provare. |

Gli otto casi principali di regressione dell'analisi sono coperti dal nuovo flusso: allergeni mancanti/identificativi testuali, dieta nascosta sulla cantina, focus delle categorie, accesso al locale mobile, contrasto, riquadro senza fotografia, prezzi non numerici e confronto bottiglia/calice.

## Misure locali

Le foto delle schede a 480 px occupano circa 26–32 kB ciascuna, contro circa 212–241 kB per gli originali della demo. La versione principale usa srcset per scegliere una dimensione maggiore quando serve; queste misure non rappresentano il trasferimento di una visita.

L'HTML iniziale della carta pesa circa 186–188 kB, il CSS 38 kB e JavaScript 84 kB prima della compressione. In modalità tavolo il caricamento iniziale evita la versione grande della foto in evidenza. Il peso trasferito dipende anche dalle regole di compressione e cache dell'hosting. I tempi della ricerca su 300 voci misurati nella suite Node descrivono il solo test locale.

## Collaudo sul dominio del cliente

Queste verifiche richiedono browser, dispositivi e hosting reali e non sono state completate qui:

1. iPhone/Safari e Android/Chrome: scorrimento delle categorie, scroll verticale, apertura/chiusura dei dettagli, rotazione e Indietro, compreso il caso iframe.
2. Desktop con i browser di destinazione: tastiera completa, Escape dei dialog, zoom al 200%, nomi lunghi e contenuti di lunghezza diversa.
3. VoiceOver e TalkBack: ordine delle schede, etichette dei filtri, annunci dei risultati, focus nei dialog e lingua dei contenuti.
4. HTTPS, assenza di autenticazione per gli ospiti, cache/rivalidazione di listino e PDF, compressione, intestazioni di sicurezza e autorizzazione all'iframe. Il file `_headers` dipende dal supporto del provider.
5. QR stampato nella dimensione prevista, distanza di scansione, contrasto e accesso senza account su `menu.doublen.it` dopo l'attivazione.
6. PageSpeed e dati sul dominio pubblico: obiettivi LCP ≤2,5 s, INP ≤200 ms, CLS ≤0,1 al 75° percentile. Nessuno di questi valori è stato misurato o promesso per questa versione.
7. Approvazione del locale di ricette, allergeni, traduzioni, foto, contatti, prezzi, orari e condizioni. Le prove software non attestano la correttezza dei dati di un ristorante.

Le prove degli orari usano un orologio simulato e i test del modulo usano una landing di prova. Dopo aver sostituito la carta dimostrativa, adatta identificativi e conteggi dei casi di prova. Il validatore della build si applica a qualsiasi carta configurata.
