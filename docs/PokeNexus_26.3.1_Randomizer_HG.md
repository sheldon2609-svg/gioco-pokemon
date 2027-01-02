# PokéNexus 26.3.1 — HeartGold Expanded Randomizer
2 gennaio 2027 — ramo di collaudo Expanded, due partecipanti.

## Intervento
Aggiornamento cumulativo a partire dal client 26.2. Usa la stessa interfaccia Randomizer delle Expanded, preset separati per questa build, due seed indipendenti e controllo deterministico delle ROM personali. La build locale 26.0.4 resta immutata, i salvataggi rimangono isolati. Nessun file ROM o risorsa del gioco viene pubblicato.
- Starter casuali anche regionali, con livello e strumento simultanei; script del rivale e scelta personalizzata per numero Pokédex.
- Incontri per metodo, alberi, Safari e 40 slot della Gara Pigliamosche; quattro erranti con tabella e lookup nativo coordinati.
- Statici riconosciuti, inclusi quelli con variabili di script; regali riconosciuti, starter secondari, uovo della storia e sette fossili con mapping locale verificato.
- Allenatori, rivali, boss da 0 a 5 Pokémon aggiuntivi (massimo 6), statistiche, evoluzioni, tipi, abilità, mosse, MT, tutor, strumenti, negozi, raccolta, scambi ordinari e Parco Lotta.
- Schema remoto identico, capacità hgRandom263=2, revisione nx-hg-2631-v2; entrambi i client devono essere 26.3.1. Non riaprire una stanza randomizzata sperimentale 26.3 con il nuovo generatore; creare una nuova stanza. Le stanze 26.2 classiche restano ammesse.
- Il relay Expanded abilita il nuovo randomizer; il relay classico non cambia.

## Verifiche e limiti
10 test locali mirati passati, 9 regressioni locali e 9 test del relay con gli import di distribuzione passati (alcuni test si sovrappongono). Il codice Thumb dei nuovi accessor e lookup è stato esercitato tramite un interprete mirato; i test della console usano un host sintetico, non melonDS in gioco. Nessuna certificazione di una run completa su Windows.
Preservati deliberatamente gli eventi speciali con Pokémon/formazioni obbligatorie e script di prestito/consegna, le scorte speciali non identificate con certezza e le compatibilità native delle MN. La voce GBA del PC iniziale è disabilitata perché non presente. Non è promessa la parità assoluta degli eventi promozionali e delle scorte speciali. Senza collaudo in gioco non chiamare questa una release stabile.
Tracker DS HeartGold, level cap e caramelle restano fuori da questa fase; nessuna modifica a quelli degli altri giochi.
