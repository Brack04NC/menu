# Verifiche della versione 2.0.2

La suite comprende 41 test automatici: 15 sul modello dati, 4 sul rendering della carta, 7 su generazione e file, 15 sulle interazioni DOM. Le prove DOM usano jsdom e simulazioni locali delle API: non sono misure di layout, prestazioni del browser o comportamento del tocco.

| Area | Risultato controllato |
| --- | --- |
| Allergeni | Mancanza, dati non verificati, identificativi testuali/sconosciuti e duplicati bloccano la build. Varianti, supplementi e alternative dei menù fissi partecipano alle esclusioni. |
| Prezzi | Numeri finiti, non negativi e al massimo due decimali; testi con virgola bloccati nel JSON e convertiti nell'importazione CSV. |
| Filtri | Regola condivisa per navigazione e selettore della ricerca; passaggio dai vegani ai vini senza filtro nascosto. Chip rimovibili e ripristino completi. |
| Vini | Sei vini dimostrativi sotto 8 € al calice e nessuno sotto 8 € a bottiglia. I vini senza prezzo al calice non passano un limite al calice. |
| Focus e finestre | Controlli di categoria/tipologia non ricreati; focus mantenuto. X della scheda fuori dal contenitore scorrevole. Chiusura e Indietro ripristinano il contesto di lettura. |
| Navigazione | Collegamenti a piatti/categorie, parametri validati, elenco di tutte le categorie, scorrimento delle portate senza selezionarle e comandi da tastiera. |
| Ricerca | Ordine globale effettivo nelle schede per pertinenza, prezzo e nome; categoria visibile nei risultati e ripristino delle sezioni. Cambiare un filtro prima della fine della digitazione non perde la query. Testo HTML non viene eseguito. |
| Nomi alternativi | Sinonimi IT e EN cercabili in entrambe le lingue, precedenza al nome ufficiale, ricerca senza accenti e tolleranza agli errori. Collegamenti `?dish=` con alias sotto i pulsanti; elenchi precedenti compatibili ed errori di configurazione segnalati. |
| Calendari | Fuso del locale, fasce oltre mezzanotte, giorno iniziale, date, disponibilità delle portate e numero delle alternative. |
| Aggiornamento degli orari | Timer al cambio di minuto; apertura e chiusura del servizio simulate; rientro da scheda nascosta e ripristino della pagina. Dettagli aperti mantengono focus e posizione. Il riquadro in evidenza si ripristina quando il piatto torna disponibile. |
| Sospensione | Piatti sospesi senza schede, riquadro o collegamenti da vini/menù fissi. Portate necessarie indicate come non disponibili; link diretto a piatto sospeso ripulito. |
| Condivisione | Clipboard assente, rifiutata e riuscita; campo alternativo nella finestra corrente, testo selezionato e collegamento corretto. Risposta tardiva dopo passaggio a un altro piatto ignorata. |
| Modulo nella landing | Inizializzazione dal frammento generato, controlli esterni estranei agli eventi del menù, tema locale e ripristino dello scorrimento della pagina ospitante. |
| Personalizzazione | Secondo locale con nome lungo, percorso diverso, SEO pubblica e riquadro senza fotografia generato dai file, senza cambiare la logica. |
| Testo e lingue | 27 voci nell'HTML iniziale in entrambe le lingue, ingredienti e legenda leggibili senza JS; interfaccia inglese e prezzi localizzati. |
| Contrasti | Coppie principali testo/carta, superficie e sfondo tenue, nei due temi, tutte almeno 4,5:1. Questo non certifica ogni stato dell'interfaccia. |
| Tema/preferiti | Chiaro/scuro, ritorno ad Automatico, preferiti locali, rimozione e cancellazione dei dati del dispositivo. |
| Generazione | Un errore mantiene l'ultimo dist valido; collegamenti ai file generati esistenti, ID univoci, canonical/hreflang/JSON-LD/OG e robots coerenti con la demo. |
| Importazione | Esportazione/importazione CSV con anteprima, preservazione dei dati ricchi già esistenti e blocco di allergeni non verificati. |
| Stampa | Pagine statiche complete con dettagli aperti e stampa dalla vista filtrata che prepara tutte le voci. PDF IT/EN: tutte le 27 voci presenti. |
| PDF e QR | Nella versione 2.0 tutte le pagine dei PDF sono state renderizzate e controllate visivamente; margini e testo verificati. QR SVG/PNG con quiet zone e URL configurato; supporto A5 controllato. La scansione fisica resta da provare. |

Gli otto casi principali di regressione dell'analisi sono coperti dal nuovo flusso: allergeni mancanti/identificativi testuali, dieta nascosta sulla cantina, focus delle categorie, accesso al locale mobile, contrasto, riquadro senza fotografia, prezzi non numerici e confronto bottiglia/calice.

## Misure locali

Le foto delle schede a 480 px occupano circa 26–32 kB ciascuna, contro circa 212–241 kB per gli originali della demo. La versione principale usa srcset per scegliere una dimensione maggiore quando serve; queste misure non rappresentano il trasferimento di una visita.

HTML iniziale: circa 174 kB non compressi; CSS circa 32 kB e JavaScript circa 60 kB. La carta completa e il fallback aumentano l'HTML; compressione, lazy loading e cache dipendono dall'hosting. La ricerca su 300 voci nel test Node ha impiegato circa 5 ms in questa esecuzione: **non è una misura di INP o della fluidità su telefono**.

## Collaudo sul dominio del cliente

Queste verifiche richiedono browser, dispositivi e hosting reali e non sono state completate qui:

1. iPhone/Safari e Android/Chrome: scorrimento delle categorie, scroll verticale, apertura/chiusura dei dettagli, rotazione e Indietro, compreso il caso iframe.
2. Desktop: tastiera completa, Escape nativo dei dialog, zoom al 200%, viewport da 320 px, nomi lunghi e contenuti di lunghezza diversa. I CSS prevedono adattamento e focus visibile; manca la conferma visiva nei browser.
3. VoiceOver e TalkBack: ordine delle schede, etichette dei filtri, annunci dei risultati, focus nei dialog e lingua dei contenuti.
4. HTTPS, assenza di autenticazione per gli ospiti, cache/rivalidazione di listino e PDF, compressione, intestazioni di sicurezza e autorizzazione all'iframe. Il file `_headers` dipende dal supporto del provider.
5. QR stampato nella dimensione prevista, distanza di scansione, contrasto e accesso senza account. L'indirizzo della demo rimane riservato.
6. PageSpeed e dati sul dominio pubblico: obiettivi LCP ≤2,5 s, INP ≤200 ms, CLS ≤0,1 al 75° percentile. Nessuno di questi valori è stato misurato o promesso per questa versione.
7. Approvazione del locale di ricette, allergeni, traduzioni, foto, contatti, prezzi, orari e condizioni. Le prove software non attestano la correttezza dei dati di un ristorante.

Le prove degli orari usano un orologio simulato e i test del modulo controllano il DOM, non il layout della landing del cliente. I PDF vengono rigenerati senza modifiche al loro impianto grafico. Non è una certificazione di accessibilità, privacy o posizionamento. I test funzionali inclusi usano la carta dimostrativa: se la sostituisci, adatta identificativi e conteggi dei casi di prova; il validatore della build si applica invece a qualsiasi carta configurata.
