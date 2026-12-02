# Verifiche della versione 2.0.2

I 68 test automatici passano, di cui 45 per dati, rendering, build e comandi di aggiornamento e 23 per interazioni DOM. Il collaudo locale in Chromium ha coperto viewport da 320, 390, 768 e 1440 px, modalità tavolo, cambio lingua, navigazione da tastiera e consultazione senza JavaScript.

| Area | Risultato controllato |
| --- | --- |
| Allergeni | Mancanza, dati non verificati, identificativi testuali/sconosciuti e duplicati bloccano la build. Varianti, supplementi e alternative dei menù fissi partecipano alle esclusioni. |
| Prezzi | Numeri finiti, non negativi e al massimo due decimali; testi con virgola bloccati nel JSON e convertiti nell'importazione CSV. |
| Filtri | Regola condivisa per navigazione e selettore della ricerca; passaggio dai vegani ai vini senza filtro nascosto. Chip rimovibili e ripristino completi. |
| Vini | Sei vini dimostrativi fino a 8 € al calice e nessuno fino a 8 € a bottiglia. I vini senza prezzo al calice non passano un limite al calice. |
| Focus e finestre | La barra categorie sposta il focus sulla voce raggiunta da tastiera. Escape e Indietro ripristinano il comando di apertura. Dopo la navigazione fra dettagli, Indietro recupera focus e scorrimento. |
| Navigazione | Collegamenti a piatti/categorie, parametri validati, elenco di tutte le categorie, scorrimento delle portate senza selezionarle e comandi da tastiera. |
| Ricerca | Ordine globale per pertinenza, prezzo e nome. Il campo conserva lo spazio durante una pausa tra due parole. Ricerca ed esclusioni restano nel frammento anche dopo un cambio lingua. Il collegamento copiato contiene solo il piatto. |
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
| Generazione | Verificati recupero dopo una build interrotta, rilevamento in CI di un `dist` obsoleto e rifiuto dei nomi riservati per gli asset. PDF demo e moduli espongono la direttiva `noindex` nelle regole HTTP generate. |
| Importazione | Una ricetta modificata richiede la nuova conferma degli allergeni, anche quando il CSV esportato contiene già `verified`. Provati il round trip in inglese e il ripristino da backup con JSON attivi corrotti e rollback simulato. |
| Stampa | Due build durante e fuori servizio producono file identici a parità di configurazione. HTML e PDF IT/EN includono orari, esauriti dichiarati e ingredienti delle opzioni quando presenti. |
| PDF e QR | Il QR di demo e quello con percorso personalizzato sono stati decodificati da PNG, SVG e PDF A5 e coincidono con il manifest. La scansione su supporto stampato resta da provare. |

Gli otto casi principali di regressione dell'analisi sono coperti dal nuovo flusso: allergeni mancanti/identificativi testuali, dieta nascosta sulla cantina, focus delle categorie, accesso al locale mobile, contrasto, riquadro senza fotografia, prezzi non numerici e confronto bottiglia/calice.

## Misure locali

Le foto delle schede a 480 px occupano circa 26–32 kB ciascuna, contro circa 212–241 kB per gli originali della demo. La versione principale usa srcset per scegliere una dimensione maggiore quando serve; queste misure non rappresentano il trasferimento di una visita.

L'HTML iniziale della carta pesa circa 183–185 kB, il CSS 34 kB e JavaScript 78 kB prima della compressione. Il peso trasferito dipende anche dalle regole di compressione e cache dell'hosting. I tempi della ricerca su 300 voci misurati nella suite Node descrivono il solo test locale.

## Collaudo sul dominio del cliente

Queste verifiche richiedono browser, dispositivi e hosting reali e non sono state completate qui:

1. iPhone/Safari e Android/Chrome: scorrimento delle categorie, scroll verticale, apertura/chiusura dei dettagli, rotazione e Indietro, compreso il caso iframe.
2. Desktop con i browser di destinazione: tastiera completa, Escape dei dialog, zoom al 200%, nomi lunghi e contenuti di lunghezza diversa.
3. VoiceOver e TalkBack: ordine delle schede, etichette dei filtri, annunci dei risultati, focus nei dialog e lingua dei contenuti.
4. HTTPS, assenza di autenticazione per gli ospiti, cache/rivalidazione di listino e PDF, compressione, intestazioni di sicurezza e autorizzazione all'iframe. Il file `_headers` dipende dal supporto del provider.
5. QR stampato nella dimensione prevista, distanza di scansione, contrasto e accesso senza account su `menu.doublen.it` dopo l'attivazione.
6. PageSpeed e dati sul dominio pubblico: obiettivi LCP ≤2,5 s, INP ≤200 ms, CLS ≤0,1 al 75° percentile. Nessuno di questi valori è stato misurato o promesso per questa versione.
7. Approvazione del locale di ricette, allergeni, traduzioni, foto, contatti, prezzi, orari e condizioni. Le prove software non attestano la correttezza dei dati di un ristorante.

Le prove degli orari usano un orologio simulato e i test del modulo controllano il DOM, non il layout della landing del cliente. I PDF vengono rigenerati senza modifiche al loro impianto grafico. Non è una certificazione di accessibilità, privacy o posizionamento. I test funzionali inclusi usano la carta dimostrativa: se la sostituisci, adatta identificativi e conteggi dei casi di prova; il validatore della build si applica invece a qualsiasi carta configurata.
