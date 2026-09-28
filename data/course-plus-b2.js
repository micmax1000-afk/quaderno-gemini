/* Materiale extra B2: regola in italiano (g), parole (w), frasi (p) e riscritture (replace) */
window.COURSE_PLUS = Object.assign(window.COURSE_PLUS || {}, {
  "b2-01": {
    replace: {
      title: "Present perfect: simple vs continuous",
      words: [
        { en: "result vs duration", it: "risultato o durata" },
        { en: "how long", it: "da quanto tempo (durata)" },
        { en: "how many / how much", it: "quanti / quanto (risultato)" },
        { en: "just / already", it: "appena / già" },
        { en: "stative verbs", it: "verbi di stato (know, like, want)" }
      ],
      phrases: [
        "I have written five emails this morning.",
        "I have been writing emails all morning.",
        "She has painted the kitchen.",
        "She has been painting the kitchen since nine.",
        "How long have you known him?",
        "How many books have you read this year?"
      ],
      quiz: [
        { q: "«I ___ the report. Here it is.» (conta il risultato)", options: ["have finished", "have been finishing", "am finishing", "finish"], a: 0 },
        { q: "«How long ___ English?» (conta la durata)", options: ["have you been learning", "are you learning", "did you learned", "have you learned yesterday"], a: 0 },
        { q: "Quale frase è corretta con un verbo di stato?", options: ["I have known her for years.", "I have been knowing her for years.", "I am knowing her for years.", "I know her since years."], a: 0 }
      ]
    },
    g: { r: "Il present perfect semplice mette l'accento sul risultato o sulla quantità («I've written three emails»), il continuous sulla durata o sull'attività in sé («I've been writing emails all morning»). I verbi di stato (know, like, want, belong) non si usano al continuous: «I have known her for years».",
      ex: [["I have read three chapters today.", "Oggi ho letto tre capitoli."], ["I have been reading all afternoon.", "Ho letto tutto il pomeriggio."], ["She has known him since school.", "Lo conosce dai tempi della scuola."]],
      e: "Con i verbi di stato non si usa la forma in -ing: «I have been knowing» è sbagliato." },
    w: [["for ages", "da una vita"], ["all day long", "tutto il giorno"], ["so far this week", "finora questa settimana"], ["lately", "ultimamente"]],
    p: ["He has been running, so he is tired.", "They have finished the first draft.", "I've been meaning to call you.", "It has rained twice this week."]
  },
  "b2-02": {
    g: { r: "Nelle email formali: apertura «Dear Mr / Ms + cognome» (o «Dear Sir or Madam» se non conosci il nome) e chiusura «Yours sincerely» (con il nome) oppure «Yours faithfully» (senza nome). Evita le contrazioni (I am, non I'm) e i phrasal verbs troppo colloquiali: preferisci «enquire» a «ask about», «receive» a «get».",
      ex: [["I am writing to apply for the position of…", "Scrivo per candidarmi al posto di…"], ["I would be grateful if you could confirm.", "Le sarei grato se potesse confermare."], ["Please do not hesitate to contact me.", "Non esiti a contattarmi."]],
      e: "«Yours faithfully» va con «Dear Sir or Madam», «Yours sincerely» con «Dear Mr Rossi»: non si mescolano." },
    w: [["enquire", "informarsi"], ["regarding", "riguardo a"], ["enclosed", "allegato (cartaceo)"], ["at your earliest convenience", "appena possibile"], ["I would appreciate", "apprezzerei"], ["sincerely", "cordialmente"]],
    p: ["I am writing regarding your advertisement.", "I would appreciate a prompt reply.", "Please find the invoice enclosed.", "Please reply at your earliest convenience."]
  },
  "b2-03": {
    g: { r: "Nelle notizie si usano spesso il passivo e i verbi di riferimento: «It is reported that…», «The minister is said to…». Per prudenza: «allegedly», «reportedly». Vocabolario: headline, article, journalist, press, broadcast. «News» è non numerabile e singolare: «The news is bad».",
      ex: [["The minister is said to be resigning.", "Si dice che il ministro si dimetterà."], ["It was reported that prices had risen.", "Si è riferito che i prezzi erano aumentati."], ["The news is worrying.", "Le notizie sono preoccupanti."]],
      e: "«Le notizie sono…» è «The news is…»: «news» è singolare e «a news» non esiste (si dice «a piece of news»)." },
    w: [["journalist", "giornalista"], ["article", "articolo"], ["breaking news", "ultime notizie"], ["broadcast", "trasmettere / trasmissione"], ["allegedly", "presumibilmente"], ["press", "stampa"]],
    p: ["The journalist interviewed the mayor.", "This is breaking news.", "The company has allegedly ignored the warnings.", "The story appeared in the press."]
  },
  "b2-04": {
    replace: {
      title: "Passive con modali e tempi complessi",
      words: [
        { en: "must be + participle", it: "deve essere + participio" },
        { en: "can be seen", it: "può essere visto" },
        { en: "has / have been + participle", it: "è stato / sono stati" },
        { en: "will be + participle", it: "sarà + participio" },
        { en: "being + participle", it: "essere + participio (forma in -ing)" }
      ],
      phrases: [
        "The report must be finished by Friday.",
        "The results can be seen on our website.",
        "The road has been closed for repairs.",
        "The new bridge will be opened next year.",
        "She hates being told what to do.",
        "Nothing could have been done to save it."
      ],
      quiz: [
        { q: "«The form ___ before the deadline.»", options: ["must be sent", "must send", "must to be sent", "must been sent"], a: 0 },
        { q: "Passivo del present perfect: «The window ___ broken.»", options: ["has been", "have be", "is been", "was being"], a: 0 },
        { q: "«She dislikes ___ interrupted.»", options: ["being", "to be", "been", "be"], a: 0 }
      ]
    },
    g: { r: "Il passivo con i modali si forma con modale + be + participio passato: «must be done», «can be seen». Con il present perfect si usa «has/have been + participio»; con il futuro «will be + participio»; dopo verbi come like, hate, avoid si usa «being + participio».",
      ex: [["The window must be closed at night.", "La finestra deve essere chiusa di notte."], ["The tickets have been sold out.", "I biglietti sono esauriti."], ["He doesn't like being criticised.", "Non gli piace essere criticato."]],
      e: "Dopo un modale il verbo è alla base: «must be done», non «must to be done» né «must been done»." },
    w: [["should be done", "dovrebbe essere fatto"], ["could have been avoided", "avrebbe potuto essere evitato"], ["is due to be", "è previsto che sia"], ["be carried out", "essere eseguito"]],
    p: ["The problem could have been avoided.", "The meeting is due to be held on Monday.", "The tests will be carried out next week.", "This shouldn't be done in a hurry."]
  },
  "b2-05": {
    replace: {
      title: "Reported questions & time shifts",
      words: [
        { en: "asked whether", it: "ha chiesto se" },
        { en: "wanted to know", it: "voleva sapere" },
        { en: "wondered", it: "si chiedeva" },
        { en: "the next day", it: "il giorno dopo" },
        { en: "that day", it: "quel giorno" },
        { en: "there", it: "là (da here)" }
      ],
      phrases: [
        "She asked whether I had finished.",
        "He wanted to know where the station was.",
        "They wondered if we would come.",
        "She said she would call the next day.",
        "He told me he had been there the day before.",
        "I asked her what time the meeting started."
      ],
      quiz: [
        { q: "Diretto: «Where do you live?» → She asked me…", options: ["where I lived", "where did I live", "do I live where", "where I am lived"], a: 0 },
        { q: "«tomorrow» nel discorso indiretto al passato diventa:", options: ["the next day", "tomorrow", "yesterday", "the day before"], a: 0 },
        { q: "Diretto: «Have you finished?» → He asked…", options: ["if I had finished", "if had I finished", "did I finish", "whether I have finished"], a: 0 }
      ]
    },
    g: { r: "Nelle domande riportate non c'è inversione e il tempo scivola indietro: «Where do you live?» → «She asked where I lived». Le domande sì/no usano «if» o «whether». Cambiano anche gli indicatori: now → then, today → that day, tomorrow → the next day, yesterday → the day before, here → there.",
      ex: [["“What time is it?” → He asked what time it was.", "Ha chiesto che ora fosse."], ["“Will you help me?” → She asked if I would help her.", "Ha chiesto se l'avrei aiutata."], ["“I saw him yesterday.” → She said she had seen him the day before.", "Ha detto di averlo visto il giorno prima."]],
      e: "Non si inverte: «He asked where was the station» è sbagliato, si dice «where the station was»." },
    w: [["then", "allora (da now)"], ["the week before", "la settimana prima"], ["the following week", "la settimana dopo"], ["at that time", "in quel momento"]],
    p: ["She asked me if I had ever been to Paris.", "He said he was leaving the following week.", "They wondered where we had been.", "I asked when the shop would open."]
  },
  "b2-06": {
    g: { r: "Il condizionale misto unisce due tempi diversi. Tipo 1, passato → presente: «If I had studied (passato), I would have a job now (presente)». Tipo 2, presente → passato: «If I were braver (presente), I would have said yes (passato)». Nella parte con «if» non compare mai «would».",
      ex: [["If I had taken that job, I would be rich now.", "Se avessi accettato quel lavoro, ora sarei ricco."], ["If she weren't so shy, she would have spoken.", "Se non fosse così timida, avrebbe parlato."], ["If we had booked, we would be on the beach.", "Se avessimo prenotato, saremmo in spiaggia."]],
      e: "Non «If I would have studied»: nella parte con «if» si usa «had studied»." },
    w: [["as a result", "di conseguenza"], ["by now", "a quest'ora"], ["nowadays", "oggigiorno"], ["back then", "allora"], ["had it not been for", "se non fosse stato per"]],
    p: ["If I were you, I would have called him.", "Had it not been for the rain, we would have gone out.", "If she had listened, she would be safe now.", "If I had more money, I would have bought it."]
  },
  "b2-07": {
    g: { r: "«Wish» + past simple esprime un desiderio irreale sul presente (I wish I were taller); «wish» + past perfect un rimpianto sul passato (I wish I had studied); «wish» + would una critica o il desiderio che qualcuno cambi (I wish you would stop). «If only» è più enfatico. Con «be» si preferisce «were».",
      ex: [["I wish I lived by the sea.", "Vorrei vivere al mare."], ["She wishes she had left earlier.", "Vorrebbe essere partita prima."], ["I wish it would stop raining.", "Vorrei che smettesse di piovere."]],
      e: "Dopo «wish» il tempo va indietro: non «I wish I have more time», ma «I wish I had more time»." },
    w: [["hindsight", "con il senno di poi"], ["in an ideal world", "in un mondo ideale"], ["pity", "peccato"], ["what a shame", "che peccato"], ["I'd rather", "preferirei"]],
    p: ["I regret not learning German.", "If only I had known!", "I'd rather stay at home.", "It's a pity we can't come."]
  },
  "b2-08": {
    g: { r: "«Have something done» indica un servizio ricevuto da altri: «I had my hair cut» (me lo sono fatto tagliare). Struttura: have + oggetto + participio passato. «Get something done» è più informale. Con «it is said / believed that» si costruiscono passivi impersonali: «It is believed that…» = «X is believed to…».",
      ex: [["I'm having my windows cleaned.", "Mi faccio pulire le finestre."], ["She got her passport renewed.", "Si è fatta rinnovare il passaporto."], ["He is believed to be in France.", "Si crede che sia in Francia."]],
      e: "«I had my hair cut» significa che l'ha fatto il parrucchiere; «I cut my hair» significa che l'hai tagliato tu." },
    w: [["be believed to", "si crede che"], ["be thought to", "si pensa che"], ["be reported to", "si riferisce che"], ["be expected to", "ci si aspetta che"], ["get repaired", "far riparare"]],
    p: ["I had my laptop repaired last week.", "She is thought to be the best in her field.", "He is expected to arrive soon.", "We are having the house painted."]
  },
  "b2-09": {
    g: { r: "I verbi di reporting reggono strutture diverse: «suggest + -ing / that + frase», «promise / offer / refuse / agree + to + infinito», «admit / deny / apologise for + -ing», «advise / warn / remind + persona + to». Impara ogni verbo insieme alla sua struttura.",
      ex: [["He admitted breaking the window.", "Ha ammesso di aver rotto la finestra."], ["She reminded me to call him.", "Mi ha ricordato di chiamarlo."], ["They refused to pay.", "Hanno rifiutato di pagare."]],
      e: "Con «suggest» non si usa «to»: «She suggested to go» è sbagliato, si dice «suggested going» o «suggested that we go»." },
    w: [["admit", "ammettere"], ["deny", "negare"], ["refuse", "rifiutare"], ["remind", "ricordare"], ["agree", "accettare"], ["offer", "offrire"]],
    p: ["She denied taking the money.", "He offered to drive us home.", "They agreed to meet at six.", "She reminded us to bring a passport."]
  },
  "b2-10": {
    g: { r: "Con avverbi negativi o restrittivi a inizio frase (never, rarely, hardly, not only, no sooner, only then) si inverte l'ausiliare e il soggetto, come in una domanda: «Never have I seen…», «Not only did he win, but…». È uno stile formale o enfatico; se manca l'ausiliare compare «do / does / did».",
      ex: [["Rarely do we eat out.", "Raramente mangiamo fuori."], ["No sooner had we sat down than it began to rain.", "Ci eravamo appena seduti quando ha iniziato a piovere."], ["Not only did she agree, but she also helped.", "Non solo ha accettato, ma ha anche aiutato."]],
      e: "L'inversione vuole l'ausiliare prima del soggetto: «Never I have seen» è sbagliato." },
    w: [["no sooner… than", "appena… che"], ["under no circumstances", "in nessun caso"], ["little did I know", "poco sapevo"], ["seldom", "raramente"], ["only after", "solo dopo"]],
    p: ["Seldom have I felt so tired.", "Under no circumstances should you open it.", "Little did they know what was coming.", "Only after the meeting did I understand."]
  },
  "b2-11": {
    g: { r: "I connettori organizzano il discorso: apertura («firstly», «to begin with»), aggiunta («furthermore», «in addition»), contrasto («nevertheless», «on the contrary»), conclusione («all in all», «to sum up»). Mettili all'inizio della frase, seguiti dalla virgola: «Nevertheless, we decided to go.»",
      ex: [["To begin with, the price is too high.", "Per cominciare, il prezzo è troppo alto."], ["Nevertheless, the results are promising.", "Tuttavia, i risultati sono promettenti."], ["All in all, it was a success.", "Tutto sommato, è stato un successo."]],
      e: "«Actually» non significa «attualmente» ma «in realtà»: per «attualmente» si dice «currently»." },
    w: [["furthermore", "inoltre"], ["nevertheless", "tuttavia"], ["on the contrary", "al contrario"], ["to sum up", "riassumendo"], ["all in all", "tutto sommato"], ["frankly", "francamente"]],
    p: ["Frankly, I'm not convinced.", "Furthermore, the cost is too high.", "On the contrary, it was very easy.", "To sum up, we need more time."]
  },
  "b2-12": {
    g: { r: "Le collocazioni sono combinazioni abituali di parole: si dice «make a mistake» e «do homework», «heavy rain» e non «strong rain». In inglese britannico si dice «take a decision», in americano «make a decision». Impara verbo + nome insieme: cambiare il verbo suona innaturale.",
      ex: [["I made a big mistake.", "Ho fatto un grosso errore."], ["We had heavy rain all night.", "Ha piovuto forte tutta la notte."], ["She does the shopping on Saturdays.", "Fa la spesa il sabato."]],
      e: "«Fare» si traduce con «make» (creare, produrre) o «do» (attività, compiti): non sono intercambiabili." },
    w: [["make a mistake", "fare un errore"], ["do the shopping", "fare la spesa"], ["pay attention", "fare attenzione"], ["take a break", "fare una pausa"], ["strong coffee", "caffè forte"], ["keep in touch", "restare in contatto"]],
    p: ["Please pay attention.", "Let's take a short break.", "We should keep in touch.", "I like strong coffee."]
  },
  "b2-13": {
    g: { r: "Registro informale: contrazioni (I'm), phrasal verbs (find out), parole corte (buy). Registro formale: forme complete (I am), verbi di origine latina (discover, purchase), costruzioni impersonali e condizionali di cortesia («Would you mind…?»). Adatta le frasi a chi ascolta: un capo o un amico.",
      ex: [["Could you possibly send it by Friday?", "Potrebbe inviarlo entro venerdì?"], ["Can you send it by Friday?", "Puoi mandarlo entro venerdì?"], ["I would like to enquire about…", "Vorrei informarmi su…"]],
      e: "Una richiesta troppo diretta suona scortese in inglese: «Give me the file» diventa «Could you send me the file, please?»." },
    w: [["purchase", "acquistare"], ["discover", "scoprire"], ["assist", "assistere / aiutare"], ["require", "richiedere"], ["inform", "informare"], ["commence", "iniziare (formale)"]],
    p: ["We would like to inform you of a change.", "Would you mind waiting a moment?", "I would appreciate your assistance.", "Thanks for getting back to me."]
  },
  "b2-14": {
    g: { r: "Per argomentare su temi sociali servono sostantivi astratti (inequality, freedom, justice, welfare) e verbi di causa ed effetto: «lead to», «result in», «contribute to», «be due to». Strutture tipiche: «X can lead to Y», «Y is largely due to X».",
      ex: [["Poor housing can lead to health problems.", "Abitazioni scadenti possono portare a problemi di salute."], ["This is largely due to low wages.", "Ciò è dovuto in gran parte ai salari bassi."], ["Education contributes to social mobility.", "L'istruzione contribuisce alla mobilità sociale."]],
      e: "«Result in» significa causare, «result from» significa derivare da: hanno direzione opposta." },
    w: [["freedom", "libertà"], ["justice", "giustizia"], ["welfare", "welfare / benessere"], ["discrimination", "discriminazione"], ["social mobility", "mobilità sociale"], ["lead to", "portare a"]],
    p: ["Discrimination remains a serious problem.", "Strong welfare can reduce poverty.", "Better schools lead to more opportunities.", "Freedom of speech is essential."]
  },
  "b2-15": {
    g: { r: "Nelle riunioni si usano formule fisse: per aprire «Let's get started», per interrompere con garbo «Sorry to interrupt, but…», per chiedere chiarimenti «Could you clarify…?», per chiudere «To wrap up…». Nelle trattative: «We could meet you halfway», «That's our best offer», «Let's agree on…».",
      ex: [["Sorry to interrupt, but may I add something?", "Scusa se interrompo, ma posso aggiungere una cosa?"], ["We could meet you halfway.", "Potremmo venirvi incontro a metà strada."], ["Let's wrap up and agree on next steps.", "Concludiamo e mettiamoci d'accordo sui prossimi passi."]],
      e: "«Meeting» è la riunione di lavoro; l'appuntamento personale (dal medico, dal dentista) si dice «appointment»." },
    w: [["minutes", "verbale"], ["chair", "presiedere"], ["postpone", "rinviare"], ["deadline", "scadenza"], ["deal", "accordo"], ["on hold", "in sospeso"]],
    p: ["Who is taking the minutes?", "Let's postpone the decision.", "The project is on hold.", "We finally closed the deal."]
  },
  "b2-16": {
    g: { r: "Per valutare una notizia: chiediti chi è la fonte («who says so?»), quali prove ci sono («what is the evidence?»), se c'è un punto di vista di parte («is it biased?»). Espressioni utili: «It is claimed that…», «There is no proof that…», «As far as I know…».",
      ex: [["There is no proof that it is true.", "Non c'è prova che sia vero."], ["The article appears to be biased.", "L'articolo sembra di parte."], ["As far as I know, that is wrong.", "Per quanto ne so, è sbagliato."]],
      e: "«Proof» ed «evidence» sono non numerabili: «a proof» e «evidences» suonano sbagliati." },
    w: [["fact-check", "verificare i fatti"], ["misleading", "fuorviante"], ["reliable", "affidabile"], ["rumour", "voce / diceria"], ["clickbait", "titolo esca"], ["viral", "virale"]],
    p: ["That story is completely misleading.", "Always check whether the source is reliable.", "The rumour turned out to be false.", "The video went viral overnight."]
  },
  "b2-17": {
    g: { r: "Il future perfect si forma con will have + participio passato e indica un'azione conclusa prima di un momento futuro: «By 2030 I will have finished». Il future continuous si forma con will be + -ing e indica un'azione in corso in un momento futuro: «This time tomorrow I will be flying». Con «by» si usa il future perfect, con «this time next…» il continuous.",
      ex: [["By Friday I will have finished the report.", "Entro venerdì avrò finito il rapporto."], ["At nine tomorrow, I will be driving to work.", "Domani alle nove sarò in viaggio verso il lavoro."], ["Will you be needing the car later?", "Ti servirà l'auto più tardi?"]],
      e: "«Entro» si dice «by» (limite di tempo); «until» significa «fino a», non «entro»." },
    w: [["by the time", "quando (entro il momento in cui)"], ["by then", "entro allora"], ["this time next week", "fra una settimana a quest'ora"], ["by the end of", "entro la fine di"], ["in a few years", "fra qualche anno"]],
    p: ["By the end of the year, I will have saved enough.", "This time next week we will be on holiday.", "By the time you arrive, she will have left.", "In ten years, robots will be doing many jobs."]
  },
  "b2-18": {
    g: { r: "Le frasi scisse mettono in evidenza un elemento: «It was John who called» (non Peter), «What I need is a break». Strutture: «It is / was + elemento + that / who…» e «What + soggetto + verbo + is / was + elemento». Servono per enfatizzare, nel parlato e nello scritto formale.",
      ex: [["It was in Milan that we met.", "È a Milano che ci siamo conosciuti."], ["What she wants is more time.", "Quello che vuole è più tempo."], ["It is her attitude that annoys me.", "È il suo atteggiamento che mi infastidisce."]],
      e: "Non ripetere il pronome: «It was John who he called» è sbagliato, si dice «It was John who called»." },
    w: [["what matters is", "ciò che conta è"], ["the thing is", "il fatto è che"], ["all I want is", "tutto ciò che voglio è"], ["the only thing", "l'unica cosa"], ["the person who", "la persona che"]],
    p: ["All I want is a quiet evening.", "The thing is, I have no time.", "It was Maria who found the mistake.", "What matters is the result."]
  }
});
