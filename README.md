# Lume · Menù digitale 2.0.2

Template statico personalizzabile per ristoranti. Italiano e inglese, tema automatico/chiaro/scuro, ingredienti e allergeni, ricerca, vini al calice, menù fissi programmabili, preferiti sul dispositivo, QR e stampa. Nessun pannello, account applicativo, database o servizio di ordini. Puoi adattarlo direttamente dai file e pubblicarlo sul dominio del cliente.

## Avvio rapido

Il sito pronto è nella cartella `dist/`. Apri `dist/index.html` per controllare i contenuti; i collegamenti condivisibili e la navigazione con Indietro vanno verificati su HTTPS. Per una consegna reale usa un dominio pubblico del cliente.

1. Modifica `config/site.json`: locale, lingue, marchio, contatti, colori, URL e testi.
2. Modifica `config/menu.json`: categorie, piatti, vini, menù fissi, prezzi e informazioni alimentari.
3. Rivedi ricette, allergeni, traduzioni, orari e foto con il locale. La demo non costituisce una carta approvata da un ristorante.
4. Rigenera con Node 20+ e Python 3.11+:

```bash
python3 -m pip install -r requirements.txt
npm run build
```

La build completa usa Node, Pillow e ReportLab. Le dipendenze JavaScript servono ai test DOM e browser. Dopo una build completa, puoi usare `npm run build:content` per modifiche alla sola interfaccia. Il comando riusa PDF, QR e immagini generate solo se i relativi input corrispondono al manifest precedente. Per modifiche a prezzi, ingredienti, allergeni, marchio o destinazione del QR, esegui `npm run build`. Serve una build completa anche se il manifest esistente non registra l'impronta degli input.

La validazione precede la sostituzione del sito generato. Se fallisce, `dist/` rimane nella precedente versione valida. I sorgenti modificati sono una bozza finché non rigeneri e pubblichi `dist/`.

## Configurazione del locale

| Campo | Come usarlo |
| --- | --- |
| `restaurant.name` | Nome visibile, senza modificare il codice. Supporta nomi lunghi. |
| `restaurant.logo` | Facoltativo: `assets/logo.svg`. Metti il file in `assets/custom/logo.svg`. È usato come immagine, non incorporato come codice. |
| `restaurant.tagline/location/description/hours/closed` | Oggetti con chiavi `it` ed `en`. Per orari non uniformi usa una descrizione chiara; i calendari delle voci sono separati. |
| `restaurant.address` | `null`, testo o oggetto con `streetAddress`, `postalCode`, `addressLocality`, `addressCountry`; l'oggetto genera anche PostalAddress. |
| `phone/email/reservationUrl/mapsUrl/landingUrl` | Lascia `null` i servizi non utilizzati. I collegamenti appaiono solo se configurati; i link esterni devono usare HTTPS. |
| `coverCharge/currency/timezone` | Numero, codice ISO valuta (es. EUR), fuso IANA (es. Europe/Rome). |
| `baseUrl/menuPath` | Origine HTTPS e percorso con `/` finale, es. `https://locale.it`, `/menu/`. Generano canonical, QR e pagine. |
| `assetScope` | Facoltativo. Con `menu`, immagini, bundle, PDF e QR sono nella cartella della carta, ad esempio `/menu/assets/`. Il valore predefinito `root` mantiene `/assets/`. |
| `languages/defaultLanguage` | Lingue disponibili `it`/`en` e predefinita. Entrambe hanno metadati e URL dedicati. |
| `updatedAt` | Data di aggiornamento `YYYY-MM-DD`, visibile online e nei PDF. |
| `isDemo/contentReviewed` | Per un cliente reale imposta `false/true` dopo la verifica dei dati. Registra poi la revisione approvata come indicato nella [procedura di consegna](docs/CONSEGNA.md). |
| `seo` | Titoli e descrizioni localizzati, immagine, indicizzazione. La demo impone `indexable:false`. Abilita l'indicizzazione solo sul dominio pubblico reale. |
| `branding` | Colori di carta, superfici, testo, testo secondario, accento, bordi e sfondo tenue per entrambi i temi; `typography`: serif/sans. |
| `features` | Attiva/disattiva riquadro principale, preferiti, stampa, voci non disponibili e vista compatta da QR. |
| `featured` | Identificativo del piatto, titolo e didascalia localizzati. Senza foto, il riquadro diventa solo testo. |
| `editorial/privacy` | Tutte le frasi editoriali, testo privacy ed eventuale informativa. Adattali ai servizi realmente utilizzati. |

Tre preset di base, senza pannello:

```bash
node scripts/preset.mjs osteria
node scripts/preset.mjs contemporaneo
node scripts/preset.mjs pizzeria
```

Il comando sostituisce colori e tipografia in `branding`. Rigenera il menù dopo aver scelto il preset. La build valida un contrasto di almeno 4,5:1 per testo principale, testo secondario e accento sugli sfondi della carta, in entrambi i temi. Per una consegna cliente verifica anche gli stati dei controlli e il CSS della landing.

## Carta e informazioni alimentari

Gli identificativi sono univoci, minuscoli, con trattini: `tagliatelle`, `vino-casa`. L'ordine di categorie e voci negli array determina l'ordine della carta. I prezzi sono **numeri JSON** (`12.50`, senza virgolette); un testo `"12,50"` blocca la build. L'importazione CSV accetta invece la virgola italiana e la converte.

Una voce deve riportare `allergensStatus:"verified"` e un array esplicito di identificativi **numerici** `allergens:[1,7]`. `[]` significa assenza dichiarata dei 14 gruppi nella ricetta verificata; dato mancante, sconosciuto o non verificato blocca la generazione. Varianti, supplementi e inclusioni dei menù fissi seguono la stessa regola. La legenda completa dei 14 gruppi è modificabile in entrambe le lingue.

Il filtro non attesta l'assenza di contaminazioni. Per prudenza considera l'unione degli allergeni di varianti, supplementi e tutte le alternative. I dettagli riportano anche i dati delle singole opzioni. Una ricetta senza allergeni dichiarati non viene presentata come garanzia sanitaria.

`ingredients` è un array di oggetti localizzati; `diet` è facoltativo (`vegetarian`/`vegan`) e assegnato dopo verifica. I badge `house`, `recommended`, `popular` sono scelte editoriali manuali, non statistiche raccolte sugli ospiti. La ricerca dà precedenza al nome ufficiale, poi ai nomi alternativi, e indica corrispondenze negli ingredienti, nei dettagli e negli abbinamenti. Tollera un solo errore nei nomi di almeno cinque caratteri. Durante la ricerca e con ordinamento per prezzo o nome, i risultati formano un elenco unico: l’ordine è globale e ogni scheda indica la propria categoria. Tornando all’ordine della carta senza ricerca vengono ripristinate le sezioni. Le esclusioni alimentari non utilizzano questa tolleranza.

### Nomi alternativi per la ricerca

In `config/menu.json`, ogni piatto, vino, bevanda e menù fisso può avere un campo facoltativo `aliases`. Inserisci termini brevi e veritieri che un ospite potrebbe cercare:

```json
"aliases": {
  "it": ["Pasta al ragù", "Tagliatelle al sugo di carne"],
  "en": ["Pasta with meat sauce", "Tagliatelle with ragù"]
}
```

La sezione «Cerca anche» li mostra sotto i pulsanti della scheda, con la lingua attuale per prima. Entrambi gli elenchi sono cercabili in italiano e in inglese. I vecchi elenchi semplici (per esempio `"aliases": ["Pasta al ragù"]`) restano supportati e appaiono senza sigla di lingua. Modifica gli alias nel JSON e rigenera il menù; l’importazione CSV conserva quelli presenti.

### Formati, vini e disponibilità

- `priceUnit`: `portion`, `person`, `bottle`, `100g`, `kg`.
- `variants`: opzioni con prezzo completo, etichetta e allergeni; nella carta è mostrato il prezzo minimo con «da».
- `supplements`: aggiunte con prezzo e allergeni; il supplemento si aggiunge al prezzo base.
- Vini: produttore localizzato, tipologia, regione, vitigni, annata, alcol, formato, eventuale `glassPrice/glassVolume`, testo e identificativi di abbinamento. Il selettore bottiglia/calice determina il prezzo di confronto; un vino senza prezzo al calice è escluso da un limite al calice.
- `status`: `available`, `sold-out`, `suspended`, `seasonal`. Le voci sospese spariscono dalla carta, dal riquadro in evidenza e dagli abbinamenti cliccabili. Nei menù fissi rimangono indicate come non disponibili, senza collegamenti alla scheda. Le altre possono restare visibili con indicazione. `features.showUnavailable:false` nasconde quelle non disponibili al momento. «Solo disponibili adesso» resta un filtro esplicito dell'ospite.
- `schedule`: giorni (1=lunedì, 7=domenica), date `from/until` e fasce `times`. È calcolato nel fuso del locale. Una fascia oltre mezzanotte appartiene al giorno in cui inizia; l'estremo finale è escluso. Le date di validità sono incluse. L'orario deriva dal dispositivo del visitatore: senza server non è un controllo operativo autoritativo. La pagina rivaluta la disponibilità a ogni cambio di minuto e al ritorno sulla scheda del browser. Se cambia, aggiorna anche le finestre aperte preservando focus e scorrimento. Quando il browser nasconde la pagina, sospende il timer e recupera al ritorno.

```json
{"days":[2,3,4,5],"from":"2026-10-01","until":"2026-12-31","times":[{"start":"12:30","end":"14:30"}]}
```

### Menù fissi

`courses` contiene le portate con `itemIds` dei cibi esistenti. `mode:"all"` include tutti i piatti elencati; `mode:"choice",choose:1` indica una scelta fra le alternative. `inclusions` contiene pane, acqua, calice ecc. con ingredienti e allergeni propri. `extraAllergens` serve per eventuali ulteriori preparazioni dichiarate.

Per voci di servizio come il coperto incluso, usa `nonFood:true` con nome e descrizione. Ingredienti e allergeni della voce devono essere assenti o vuoti. Le inclusioni alimentari richiedono la consueta dichiarazione verificata.

`availability` e `conditions` sono testi bilingui da mantenere coerenti con il calendario. Sono supportati anche `reservationRequired`, `minPeople` e `audience:"children"`; usa `name/description/conditions` per spiegare sostituzioni, porzioni e condizioni del menù bambini. Una proposta diventa non disponibile se manca una portata necessaria o non restano abbastanza alternative disponibili.

Il collegamento di un piatto si copia dalla sua scheda. Se la Clipboard API non è disponibile o nega il permesso (anche nell’iframe), nella stessa finestra appare un campo già selezionato per la copia manuale. Una risposta tardiva non modifica la scheda di un altro piatto.

## Foto e file generati

Metti le fotografie WebP originali in `assets/originals/` e nella voce usa `image:"assets/nome.webp"`. La build pubblica le foto delle voci attive, crea varianti 480/960/1536 e ricodifica i file. Per il logo e l'immagine di condivisione puoi usare i percorsi indicati nella configurazione sotto `assets/custom/`. Scegli nomi distinti dagli asset generati, come `favicon.svg` e `social-preview.png`. Una foto assente usa il layout senza immagine. Per rapporti diversi da 3:2 valuta il ritaglio nei riquadri durante il collaudo.

Vengono prodotti favicon dal marchio, anteprima di condivisione 1200×630, `menu-qr.svg/png`, `menu-it.pdf`, `menu-en.pdf` e `supporto-qr.pdf` A5. Il QR apre categorie e ricerca in modalità tavolo. La demo usa `https://menu.doublen.it/menu/?mode=table`. Per un locale rigenera il QR con il dominio definitivo e prova la scansione alla dimensione reale. Puoi aggiornare la carta senza ristampare il QR se l'indirizzo resta stabile.

I PDF, le pagine `/menu/print/`, la stampa della schermata interattiva e l'HTML senza JavaScript usano la carta completa con fasce di servizio ed esauriti dichiarati. Comprendono ingredienti, varianti, prezzi, coperto, allergeni e data. Le voci sospese compaiono come indisponibili quando fanno parte di un menù fisso. La pagina interattiva calcola anche la disponibilità al momento della consultazione. Per le tecnologie assistive usa l'HTML semantico completo.

## Importazione, esportazione e ripristino

```bash
node scripts/data.mjs export-csv carta.csv
node scripts/data.mjs import-csv carta.csv
node scripts/data.mjs import-csv carta.csv --apply
node scripts/data.mjs export-json backup.json
node scripts/data.mjs restore-json backup.json
node scripts/data.mjs restore-json backup.json --apply
```

Importazione e ripristino sono un'anteprima validata finché non aggiungi `--apply`. L’anteprima CSV distingue nuove voci, modifiche e righe invariate e mostra i valori prima e dopo. Usa le intestazioni del CSV esportato. Il comando blocca intestazioni sconosciute o duplicate. Le modifiche applicate generano un backup in `config/backups/`. Un CSV invariato lascia i file intatti. Il CSV preserva le opzioni esistenti e si applica alle sole voci elencate. Usa `status:suspended` o modifica il JSON per togliere una voce. Ingredienti e allergeni nel CSV sono separati da `|`. Il file è UTF-8 con separatore `;`. Il parser gestisce virgolette, ritorni a capo e anche CSV con virgola. Per nuovi vini completa nel JSON i campi specifici.

L'esportazione JSON include tutti i dettagli di sito e carta; conserva anche sorgenti e originali fotografici per un ripristino completo. In un repository Git, lo storico delle versioni integra questi backup manuali.

Per una voce nuova, una ricetta modificata o un elenco di allergeni modificato, compila `allergens` e `allergensStatus` e indica `verified` soltanto dopo aver controllato la dichiarazione. Se cambi gli ingredienti di una voce esistente, conferma il controllo impostando anche `allergensReviewed=yes` nella stessa riga. L'esportazione lascia questa colonna vuota. Le colonne degli ingredienti corrispondono alle lingue attive. Il ripristino accetta un backup valido anche se il JSON attivo è corrotto e conserva i file originali in `config/backups/`. Se fallisce la sostituzione del secondo file, il comando recupera la configurazione precedente.

## Installazione e verifiche

Consulta `docs/INTEGRAZIONE.md` per pagina dedicata, modulo e iframe, `docs/CONSEGNA.md` per l'offerta con aggiornamenti gestiti e `docs/VERIFICHE.md` per risultati e verifiche da eseguire sul dominio definitivo.

```bash
npm ci
python3 -m pip install -r requirements.txt
npm run build
npm test
npm run test:dom
npm run build:content
```

Per ripetere il collaudo browser in locale, installa Chromium di Playwright con `npx playwright install --only-shell chromium` ed esegui `npm run test:browser`. Se usi un Chromium già installato, indica il binario con `CHROMIUM_PATH`.

GitHub Actions esegue i controlli su ogni pull request e su `main`, usando Node 24, Python 3.12 e Chromium. Verifica la corrispondenza di `dist/` con entrambe le build e l’approvazione della revisione per una carta cliente.

Le prove funzionali incluse si basano sulla carta demo. Dopo averla sostituita, adatta identificativi e conteggi dei test. Il validatore della build si applica a qualsiasi carta. Tema e preferiti sono salvati nel localStorage e si cancellano dalla schermata Privacy. Nella pagina dedicata ricerca ed esclusioni alimentari restano nel frammento dell'indirizzo. Il modulo le conserva nella propria cronologia del browser. Il pulsante di condivisione copia il collegamento al solo piatto.
