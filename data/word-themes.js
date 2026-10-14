/* Lezioni tematiche di vocabolario: "inglese|italiano|emoji" */
window.WORD_THEMES = [
  { id: 'people', title: 'Persone', icon: '🧑', words: [
    'man|uomo|👨', 'woman|donna|👩', 'child|bambino|🧒', 'boy|ragazzo|👦', 'girl|ragazza|👧',
    'baby|neonato|👶', 'friend|amico|🧑‍🤝‍🧑', 'person|persona|🧍', 'people|persone|👥', 'adult|adulto|🧑',
    'teenager|adolescente|🧑‍🎤', 'neighbour|vicino di casa|🏘️', 'guest|ospite|🛎️', 'stranger|sconosciuto|🕵️', 'couple|coppia|💑'
  ] },
  { id: 'family', title: 'Famiglia', icon: '👪', words: [
    'family|famiglia|👪', 'mother|madre|👩', 'father|padre|👨', 'parent|genitore|🧑‍🍼', 'son|figlio|👦',
    'daughter|figlia|👧', 'brother|fratello|👦', 'sister|sorella|👧', 'husband|marito|🤵', 'wife|moglie|👰',
    'grandmother|nonna|👵', 'grandfather|nonno|👴', 'uncle|zio|👨', 'aunt|zia|👩', 'cousin|cugino|🧑'
  ] },
  { id: 'body1', title: 'Parti del corpo 1', icon: '🧍', words: [
    'head|testa|🗣️', 'face|viso|🙂', 'eye|occhio|👁️', 'ear|orecchio|👂', 'nose|naso|👃',
    'mouth|bocca|👄', 'tooth|dente|🦷', 'hair|capelli|💇', 'neck|collo|🦒', 'hand|mano|✋',
    'arm|braccio|💪', 'finger|dito|☝️', 'leg|gamba|🦵', 'foot|piede|🦶', 'back|schiena|🔙'
  ] },
  { id: 'body2', title: 'Parti del corpo 2', icon: '🫀', words: [
    'heart|cuore|❤️', 'brain|cervello|🧠', 'skin|pelle|🖐️', 'blood|sangue|🩸', 'bone|osso|🦴',
    'shoulder|spalla|🤷', 'knee|ginocchio|🦵', 'stomach|stomaco|🤰', 'lip|labbro|👄', 'tongue|lingua|👅',
    'chest|petto|🫁', 'thumb|pollice|👍', 'toe|dito del piede|🦶', 'body|corpo|🧍', 'muscle|muscolo|💪'
  ] },
  { id: 'home', title: 'Casa', icon: '🏠', words: [
    'house|casa|🏠', 'flat|appartamento|🏢', 'room|stanza|🚪', 'kitchen|cucina|🍳', 'bedroom|camera da letto|🛏️',
    'bathroom|bagno|🛁', 'garden|giardino|🌷', 'door|porta|🚪', 'window|finestra|🪟', 'wall|muro|🧱',
    'floor|pavimento|🟫', 'roof|tetto|🏠', 'stairs|scale|🪜', 'key|chiave|🔑', 'furniture|mobili|🛋️'
  ] },
  { id: 'objects', title: 'Oggetti di casa', icon: '🛋️', words: [
    'bed|letto|🛏️', 'chair|sedia|🪑', 'table|tavolo|🍽️', 'sofa|divano|🛋️', 'lamp|lampada|💡',
    'mirror|specchio|🪞', 'clock|orologio|🕰️', 'cup|tazza|☕', 'plate|piatto|🍽️', 'glass|bicchiere|🥛',
    'knife|coltello|🔪', 'fork|forchetta|🍴', 'spoon|cucchiaio|🥄', 'towel|asciugamano|🧻', 'box|scatola|📦'
  ] },
  { id: 'food', title: 'Cibo', icon: '🍎', words: [
    'food|cibo|🍲', 'bread|pane|🍞', 'cheese|formaggio|🧀', 'egg|uovo|🥚', 'meat|carne|🥩',
    'chicken|pollo|🍗', 'fish|pesce|🐟', 'rice|riso|🍚', 'pasta|pasta|🍝', 'soup|zuppa|🍜',
    'salad|insalata|🥗', 'cake|torta|🎂', 'chocolate|cioccolato|🍫', 'sugar|zucchero|🧂', 'butter|burro|🧈'
  ] },
  { id: 'fruit', title: 'Frutta e verdura', icon: '🥕', words: [
    'fruit|frutta|🍇', 'apple|mela|🍎', 'banana|banana|🍌', 'orange|arancia|🍊', 'lemon|limone|🍋',
    'grape|uva|🍇', 'strawberry|fragola|🍓', 'vegetable|verdura|🥦', 'potato|patata|🥔', 'tomato|pomodoro|🍅',
    'carrot|carota|🥕', 'onion|cipolla|🧅', 'garlic|aglio|🧄', 'mushroom|fungo|🍄', 'bean|fagiolo|🫘'
  ] },
  { id: 'drinks', title: 'Bevande e ristorante', icon: '☕', words: [
    'water|acqua|💧', 'milk|latte|🥛', 'coffee|caffè|☕', 'tea|tè|🍵', 'juice|succo|🧃',
    'wine|vino|🍷', 'beer|birra|🍺', 'restaurant|ristorante|🍽️', 'menu|menù|📜', 'waiter|cameriere|🤵',
    'bill|conto|🧾', 'breakfast|colazione|🥐', 'lunch|pranzo|🥪', 'dinner|cena|🍽️', 'hungry|affamato|😋'
  ] },
  { id: 'animals', title: 'Animali', icon: '🐶', words: [
    'animal|animale|🐾', 'dog|cane|🐶', 'cat|gatto|🐱', 'bird|uccello|🐦', 'horse|cavallo|🐴',
    'cow|mucca|🐄', 'pig|maiale|🐷', 'sheep|pecora|🐑', 'mouse|topo|🐭', 'rabbit|coniglio|🐰',
    'lion|leone|🦁', 'elephant|elefante|🐘', 'snake|serpente|🐍', 'insect|insetto|🐞', 'bee|ape|🐝'
  ] },
  { id: 'nature', title: 'Natura', icon: '🌳', words: [
    'tree|albero|🌳', 'flower|fiore|🌸', 'grass|erba|🌱', 'forest|foresta|🌲', 'mountain|montagna|⛰️',
    'river|fiume|🏞️', 'lake|lago|🏞️', 'sea|mare|🌊', 'beach|spiaggia|🏖️', 'island|isola|🏝️',
    'sky|cielo|🌌', 'sun|sole|☀️', 'moon|luna|🌙', 'star|stella|⭐', 'stone|pietra|🪨'
  ] },
  { id: 'weather', title: 'Tempo atmosferico', icon: '🌦️', words: [
    'weather|tempo (meteo)|🌦️', 'rain|pioggia|🌧️', 'snow|neve|❄️', 'wind|vento|💨', 'cloud|nuvola|☁️',
    'storm|tempesta|⛈️', 'sunny|soleggiato|☀️', 'cold|freddo|🥶', 'hot|caldo|🥵', 'warm|tiepido|🌤️',
    'ice|ghiaccio|🧊', 'fog|nebbia|🌫️', 'temperature|temperatura|🌡️', 'umbrella|ombrello|☂️', 'season|stagione|🍂'
  ] },
  { id: 'clothes', title: 'Vestiti', icon: '👕', words: [
    'clothes|vestiti|👚', 'shirt|camicia|👔', 'dress|vestito (da donna)|👗', 'skirt|gonna|👗', 'trousers|pantaloni|👖',
    'jeans|jeans|👖', 'jacket|giacca|🧥', 'coat|cappotto|🧥', 'hat|cappello|🎩', 'shoe|scarpa|👞',
    'sock|calzino|🧦', 'boot|stivale|👢', 'bag|borsa|👜', 'glove|guanto|🧤', 'pocket|tasca|👖'
  ] },
  { id: 'colours', title: 'Colori e forme', icon: '🎨', words: [
    'colour|colore|🎨', 'red|rosso|🔴', 'blue|blu|🔵', 'green|verde|🟢', 'yellow|giallo|🟡',
    'black|nero|⚫', 'white|bianco|⚪', 'brown|marrone|🟤', 'pink|rosa|🩷', 'grey|grigio|🩶',
    'purple|viola|🟣', 'circle|cerchio|⭕', 'square|quadrato|🟥', 'line|linea|➖', 'shape|forma|🔷'
  ] },
  { id: 'school', title: 'Scuola', icon: '🏫', words: [
    'school|scuola|🏫', 'student|studente|🧑‍🎓', 'teacher|insegnante|🧑‍🏫', 'class|classe|👩‍🏫', 'lesson|lezione|📖',
    'book|libro|📕', 'pen|penna|🖊️', 'pencil|matita|✏️', 'paper|carta|📄', 'exam|esame|📝',
    'homework|compiti|📓', 'question|domanda|❓', 'answer|risposta|💬', 'learn|imparare|🧠', 'study|studiare|📚'
  ] },
  { id: 'work', title: 'Lavoro', icon: '💼', words: [
    'job|lavoro (impiego)|💼', 'work|lavorare|🛠️', 'office|ufficio|🏢', 'company|azienda|🏙️', 'boss|capo|👔',
    'meeting|riunione|🤝', 'salary|stipendio|💶', 'doctor|medico|🧑‍⚕️', 'nurse|infermiere|🧑‍⚕️', 'farmer|contadino|🧑‍🌾',
    'driver|autista|🚗', 'engineer|ingegnere|👷', 'lawyer|avvocato|⚖️', 'manager|dirigente|📊', 'customer|cliente|🛍️'
  ] },
  { id: 'city', title: 'Città', icon: '🏙️', words: [
    'city|città|🏙️', 'town|cittadina|🏘️', 'street|strada|🛣️', 'shop|negozio|🏪', 'bank|banca|🏦',
    'hospital|ospedale|🏥', 'church|chiesa|⛪', 'museum|museo|🏛️', 'park|parco|🌳', 'bridge|ponte|🌉',
    'square|piazza|⛲', 'market|mercato|🛒', 'library|biblioteca|📚', 'cinema|cinema|🎬', 'hotel|albergo|🏨'
  ] },
  { id: 'travel', title: 'Viaggi', icon: '🧳', words: [
    'travel|viaggiare|🧳', 'trip|viaggio|🗺️', 'holiday|vacanza|🏖️', 'ticket|biglietto|🎫', 'passport|passaporto|🛂',
    'airport|aeroporto|🛫', 'plane|aereo|✈️', 'train|treno|🚆', 'station|stazione|🚉', 'bus|autobus|🚌',
    'car|auto|🚗', 'bike|bicicletta|🚲', 'boat|barca|⛵', 'map|mappa|🗺️', 'suitcase|valigia|🧳'
  ] },
  { id: 'time', title: 'Tempo e calendario', icon: '📅', words: [
    'time|tempo|⏰', 'day|giorno|🌞', 'night|notte|🌃', 'morning|mattina|🌅', 'evening|sera|🌆',
    'week|settimana|📅', 'month|mese|🗓️', 'year|anno|🎆', 'hour|ora|🕐', 'minute|minuto|⏱️',
    'today|oggi|📍', 'tomorrow|domani|➡️', 'yesterday|ieri|⬅️', 'weekend|fine settimana|🛋️', 'birthday|compleanno|🎂'
  ] },
  { id: 'sport', title: 'Sport e tempo libero', icon: '⚽', words: [
    'sport|sport|🏅', 'football|calcio|⚽', 'tennis|tennis|🎾', 'swim|nuotare|🏊', 'run|correre|🏃',
    'game|gioco|🎲', 'team|squadra|👥', 'ball|palla|🏐', 'music|musica|🎵', 'song|canzone|🎤',
    'film|film|🎬', 'dance|ballare|💃', 'paint|dipingere|🖌️', 'photo|foto|📷', 'hobby|hobby|🧩'
  ] },
  { id: 'tech', title: 'Tecnologia', icon: '📱', words: [
    'phone|telefono|📱', 'computer|computer|💻', 'internet|internet|🌐', 'email|email|📧', 'message|messaggio|💬',
    'screen|schermo|🖥️', 'keyboard|tastiera|⌨️', 'camera|macchina fotografica|📷', 'battery|batteria|🔋', 'website|sito web|🌍',
    'password|password|🔒', 'app|app|📲', 'video|video|📹', 'download|scaricare|⬇️', 'online|online|🟢'
  ] },
  { id: 'health', title: 'Salute', icon: '🩺', words: [
    'health|salute|🩺', 'ill|malato|🤒', 'pain|dolore|🤕', 'medicine|medicina|💊', 'cold|raffreddore|🤧',
    'fever|febbre|🌡️', 'headache|mal di testa|🤯', 'dentist|dentista|🦷', 'healthy|sano|🥦', 'tired|stanco|😴',
    'sleep|dormire|😴', 'exercise|esercizio fisico|🏋️', 'injury|ferita|🩹', 'ambulance|ambulanza|🚑', 'chemist|farmacia|💊'
  ] },
  { id: 'feelings', title: 'Emozioni', icon: '😊', words: [
    'happy|felice|😊', 'sad|triste|😢', 'angry|arrabbiato|😠', 'afraid|spaventato|😨', 'surprised|sorpreso|😮',
    'bored|annoiato|🥱', 'excited|emozionato|🤩', 'worried|preoccupato|😟', 'proud|orgoglioso|😌', 'nervous|nervoso|😬',
    'calm|calmo|😌', 'love|amore|❤️', 'hate|odiare|😤', 'laugh|ridere|😂', 'cry|piangere|😭'
  ] },
  { id: 'verbs1', title: 'Verbi di base 1', icon: '🏃', words: [
    'be|essere|🟰', 'have|avere|🤲', 'do|fare|✅', 'go|andare|🚶', 'come|venire|👋',
    'eat|mangiare|🍽️', 'drink|bere|🥤', 'see|vedere|👀', 'hear|sentire|👂', 'speak|parlare|🗣️',
    'read|leggere|📖', 'write|scrivere|✍️', 'buy|comprare|🛒', 'open|aprire|🔓', 'close|chiudere|🔒'
  ] },
  { id: 'verbs2', title: 'Verbi di base 2', icon: '🧠', words: [
    'think|pensare|🤔', 'know|sapere|💡', 'want|volere|🙏', 'like|piacere|👍', 'need|avere bisogno|🆘',
    'give|dare|🎁', 'take|prendere|✊', 'make|fare (creare)|🔨', 'find|trovare|🔍', 'help|aiutare|🤝',
    'wait|aspettare|⏳', 'sell|vendere|🏷️', 'pay|pagare|💳', 'start|iniziare|▶️', 'finish|finire|🏁'
  ] },
  { id: 'adjectives', title: 'Aggettivi utili', icon: '📏', words: [
    'big|grande|🐘', 'small|piccolo|🐜', 'long|lungo|📏', 'short|corto|✂️', 'new|nuovo|✨',
    'old|vecchio|🏚️', 'young|giovane|🧒', 'good|buono|👍', 'bad|cattivo|👎', 'easy|facile|🙂',
    'difficult|difficile|🧗', 'cheap|economico|🪙', 'expensive|costoso|💎', 'fast|veloce|⚡', 'slow|lento|🐢'
  ] },
  { id: 'money', title: 'Soldi e acquisti', icon: '💶', words: [
    'money|soldi|💶', 'price|prezzo|🏷️', 'cash|contanti|💵', 'card|carta|💳', 'coin|moneta|🪙',
    'shopping|fare acquisti|🛍️', 'sale|saldi|🔖', 'receipt|scontrino|🧾', 'change|resto|💱', 'cost|costare|💲',
    'free|gratis|🆓', 'rich|ricco|🤑', 'poor|povero|🥺', 'save|risparmiare|🐷', 'spend|spendere|💸'
  ] }
];
