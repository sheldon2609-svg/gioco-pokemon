# PokéNexus

Per ogni aggiornamento del client o del relay, aggiornare nello stesso rilascio il manuale Word in `docs/PokeNexus_Manuale_Operativo.docx`. Mantenere il percorso stabile e lo storico delle versioni. Per le modifiche solo client, pubblicare comunque il manuale aggiornato nel repository.

- Indicare versione e data, motivazione, comportamento per i giocatori, implementazione, compatibilità, installazione ed eventuale deploy.
- Confrontare Smeraldo, Rosso Fuoco, SoulSilver, Platino, Nero e Nero 2. Documentare le differenze di motore e le regole specifiche.
- Riportare i risultati delle suite e delle regressioni. Distinguere le simulazioni dalle prove effettive in gioco. Indicare i problemi aperti.
- Verificare che il DOCX si apra e che la copia pubblicata corrisponda al file validato. Non includere ROM, salvataggi, chiavi o link privati.
- Prima della consegna eseguire `python3 docs/verifica_manuale.py 22.8` sostituendo 22.8 con la versione da pubblicare. Verificare anche la distribuzione se il relay è cambiato.
