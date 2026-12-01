import type { ReciterSource } from '../types/hifz';

export const STATUS_LABELS = {
  f: 'Fest',
  w: 'Wackelig',
  o: 'Offen',
} as const;

export const LIB_CATS = [
  'Tafsīr',
  'ʿAqīda',
  'Fiqh',
  'Hadith',
  'Sīra',
  'Ṣaḥāba',
  'Propheten',
  'Tajwīd',
  'Arabische Sprache',
  'Weitere islamische Wissenschaften',
];

export const DEFAULT_RECITER_SOURCES: Record<string, ReciterSource> = {
  'Mahdi Ash-Shishani': {
    label: 'Mahdi Ash-Shishani (Standard)',
    baseUrl: '',
    recitationId: '',
    source: 'Benutzerdefinierte Audio-Quelle',
  },
  'EveryAyah: Alafasy (128kbps)': {
    label: 'Mishary Rashid Alafasy (EveryAyah)',
    baseUrl: 'https://everyayah.com/data/Alafasy_128kbps/',
    recitationId: '7',
    source: 'everyayah.com (Alafasy_128kbps)',
  },
  'EveryAyah: Husary (128kbps)': {
    label: 'Mahmoud Khalil Al-Husary (EveryAyah)',
    baseUrl: 'https://everyayah.com/data/Husary_128kbps/',
    recitationId: '6',
    source: 'everyayah.com (Husary_128kbps)',
  },
  'EveryAyah: Minshawi Murattal (128kbps)': {
    label: 'Mohamed Siddiq Al-Minshawi Murattal (EveryAyah)',
    baseUrl: 'https://everyayah.com/data/Minshawy_Murattal_128kbps/',
    recitationId: '9',
    source: 'everyayah.com (Minshawy_Murattal_128kbps)',
  },
  'EveryAyah: Abdul Basit Murattal (128kbps)': {
    label: 'Abdul Basit Abdus-Samad Murattal (EveryAyah)',
    baseUrl: 'https://everyayah.com/data/Abdul_Basit_Murattal_128kbps/',
    recitationId: '2',
    source: 'everyayah.com (Abdul_Basit_Murattal_128kbps)',
  },
};

export const ARABIC_FONTS = [
  'Amiri Quran',
  'Amiri',
  'Scheherazade New',
  'Noto Naskh Arabic',
  'Noto Kufi Arabic',
  'Lateef',
  'Markazi Text',
  'Aref Ruqaa',
  'Reem Kufi',
  'Cairo',
  'Tajawal',
];

export const UI_FONTS: Record<string, string> = {
  System: '"Plus Jakarta Sans",-apple-system,system-ui,"Segoe UI",sans-serif',
  Cairo: '"Cairo",-apple-system,sans-serif',
  Tajawal: '"Tajawal",-apple-system,sans-serif',
  Serif: 'Georgia,"Times New Roman",serif',
};

export const THEME_PRESETS: Record<
  string,
  { bg: string; fg: string; card: string; ac: string; fe: string; wa: string }
> = {
  hell: {
    bg: '#faf8f3',
    fg: '#1d2420',
    card: '#ffffff',
    ac: '#1f6f5c',
    fe: '#2e9e6b',
    wa: '#e0a526',
  },
  dunkel: {
    bg: '#141a17',
    fg: '#e8ece9',
    card: '#1d2521',
    ac: '#4fb59b',
    fe: '#3fbf86',
    wa: '#e8b73c',
  },
  sepia: {
    bg: '#efe2c6',
    fg: '#3b2f1e',
    card: '#f7ecd6',
    ac: '#8a5a2b',
    fe: '#5f8f3e',
    wa: '#d99a1e',
  },
  pergament: {
    bg: '#f4efe6',
    fg: '#2b2620',
    card: '#fbf8f2',
    ac: '#6b4e31',
    fe: '#2f7d58',
    wa: '#c98a1e',
  },
  nachtblau: {
    bg: '#0f1722',
    fg: '#e6edf5',
    card: '#162232',
    ac: '#4da3d9',
    fe: '#34a873',
    wa: '#e0a832',
  },
  schwarz: {
    bg: '#000000',
    fg: '#e8e8e8',
    card: '#0d0d0d',
    ac: '#5cc8ad',
    fe: '#3fbf86',
    wa: '#e8b73c',
  },
};

export const COLOR_VAR_MAP: Record<string, string> = {
  bg: '--bg',
  card: '--card',
  fg: '--fg',
  ac: '--ac',
  fe: '--fe',
  wa: '--wa',
};

export const COLOR_LABELS: Record<string, string> = {
  bg: 'Hintergrund',
  card: 'Seitenfläche',
  fg: 'Schriftfarbe',
  ac: 'Akzentfarbe',
  fe: 'Status Fest',
  wa: 'Status Wackelig',
};

export const TAJWID_VERSES = [
  {
    id: 'tuhfa_1',
    poem: 'Tuḥfat al-Aṭfāl',
    no: 1,
    ar: 'يَقُولُ رَاجِي رَحْمَةِ الْغَفُورِ * يَوْمًا هُوَ الْجُمَزُورِيُّ الْحُورِي',
    tr: 'Yaqūlu rājī raḥmati l-Ġafūri * yawman huwa l-Jamzūrīyu l-Ḥūrī',
    de: 'Es spricht der, der auf die Barmherzigkeit des Allvergebenden hofft, Sulaimān al-Jamzūrī:',
    exp: 'Einleitungsbitte des Autors Sulaimān ibn Ḥusain al-Jamzūrī (gest. nach 1198 H) um die Barmherzigkeit Allahs vor der Darlegung der Tajwīd-Regeln.',
    terms:
      'Tajwīd: kunstgerechte Rezitation des Quran unter Beachtung der Buchstabenorte (Makhārij) und Eigenschaften (Ṣifāt).',
    exVerse: 1001,
  },
  {
    id: 'tuhfa_6',
    poem: 'Tuḥfat al-Aṭfāl',
    no: 6,
    ar: 'لِلنُّونِ إِنْ تَسْكُنْ وَلِلتَّنْوِينِ * أَرْبَعُ أَحْكَامٍ فَخُذْ تَبْيِينِي',
    tr: 'Li-n-nūni in taskun wa-li-t-tanwīni * arbaʿu aḥkāmin fa-khuḏ tabyīnī',
    de: 'Für das sukūnierte Nūn und das Tanwīn gibt es vier Regeln – so nimm meine Erläuterung an.',
    exp: 'Grundregel über Nūn sākinah und Tanwīn: Iẓhār (Deutliche Aussprache), Idġām (Verschmelzung), Iqlāb (Umwandlung in Mīm) und Ikhfāʾ (Verbergen).',
    terms:
      'Tanwīn: doppelte Vokalzeichen (-an, -in, -un) am Wortende, die phonetisch einem sukūnierten Nūn entsprechen.',
    exVerse: 2002,
  },
  {
    id: 'jazari_1',
    poem: 'Al-Muqaddima al-Jazariyya',
    no: 1,
    ar: 'يَقُولُ رَاجِي عَفْوِ رَبٍّ سَامِعِ * مُحَمَّدُ بْنُ الْجَزَرِي الشَّافِعِي',
    tr: 'Yaqūlu rājī ʿafwi rabbin sāmiʿi * Muḥammadu bnu l-Jazarīyi sh-Shāfiʿī',
    de: 'Es spricht der, der auf die Vergebung eines allhörenden Herrn hofft, Muḥammad ibn al-Jazarī, der Schāfiʿīt:',
    exp: 'Eröffnung der Muqaddima von Imām Ibn al-Jazarī (gest. 833 H), einem Hauptwerk der klassischen Tajwīd- und Qirāʾāt-Wissenschaft.',
    terms:
      'Qirāʾāt: authentische Lesarten des Quran, überliefert über anerkannte Kette bis zum Propheten Muḥammad ﷺ.',
    exVerse: 1002,
  },
];

const arDigits = (n: number) =>
  String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export const NAWAWI_40 = [
  {
    no: 1,
    title: 'Die Taten hängen von den Absichten ab',
    ar: 'إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى',
    tr: 'Innamā l-aʿmālu bi-n-niyyāti, wa-innamā li-kulli mriʾin mā nawā',
    de: 'Die Taten gelten nur gemäß den Absichten, und jedem Menschen steht nur das zu, was er beabsichtigt hat.',
    source:
      'Ṣaḥīḥ al-Bukhārī (Nr. 1) & Ṣaḥīḥ Muslim (Nr. 1907) – al-Arbaʿīn an-Nawawiyya Nr. 1',
    grade: 'Muttafaqun ʿalayhi (Ṣaḥīḥ)',
    exp: 'Grundlegende Überlieferung über Niyyah (innere Ausrichtung und Absicht) als Maßstab für religiöse und alltägliche Handlungen.',
    terms: 'Niyyah: Absicht und Ausrichtung des Herzens auf Allah.',
  },
  {
    no: 2,
    title: 'Islam, Īmān und Iḥsān (Hadith von Jibrīl)',
    ar: 'بَيْنَمَا نَحْنُ جُلُوسٌ عِنْدَ رَسُولِ اللَّهِ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ ذَاتَ يَوْمٍ إِذْ طَلَعَ عَلَيْنَا رَجُلٌ شَدِيدُ بَيَاضِ الثِّيَابِ',
    tr: 'Baynamā naḥnu julūsun ʿinda Rasūli llāhi ṣallā llāhu ʿalayhi wa-sallama ḏāta yawmin iḏ ṭalaʿa ʿalaynā rajulun shadīdu bayāḍi ṯ-ṯiyābi',
    de: 'Während wir eines Tages beim Gesandten Allahs ﷺ saßen, trat plötzlich ein Mann vor uns mit strahlend weißen Gewändern...',
    source: 'Ṣaḥīḥ Muslim (Nr. 8) – al-Arbaʿīn an-Nawawiyya Nr. 2',
    grade: 'Ṣaḥīḥ',
    exp: 'Umfasst die Säulen des Islam, des Glaubens (Īmān) und der Vollkommenheit/Achtsamkeit (Iḥsān) sowie Hinweise auf die Stunde.',
    terms:
      'Iḥsān: Allah zu dienen, als ob man Ihn sähe; denn auch wenn man Ihn nicht sieht, sieht Er dich.',
  },
  {
    no: 3,
    title: 'Die fünf Säulen des Islam',
    ar: 'بُنِيَ الْإِسْلَامُ عَلَى خَمْسٍ: شَهَادَةِ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَأَنَّ مُحَمَّدًا رَسُولُ اللَّهِ',
    tr: 'Buniya l-islāmu ʿalā khamsin: shahādati an lā ilāha illā llāhu wa-anna Muḥammadan rasūlu llāhi',
    de: 'Der Islam ist auf fünf Säulen aufgebaut: dem Zeugnis, dass es keinen anbetungswürdigen Gott gibt außer Allah und dass Muḥammad der Gesandte Allahs ist...',
    source:
      'Ṣaḥīḥ al-Bukhārī (Nr. 8) & Ṣaḥīḥ Muslim (Nr. 16) – al-Arbaʿīn an-Nawawiyya Nr. 3',
    grade: 'Muttafaqun ʿalayhi (Ṣaḥīḥ)',
    exp: 'Nennt das Glaubensbekenntnis, das Gebet (Ṣalāh), die Abgabe (Zakāh), die Pilgerfahrt (Ḥajj) und das Fasten im Ramaḍān.',
    terms: 'Ṣalāh / Zakāh / Ḥajj / Ṣawm: die zentralen gottesdienstlichen Grundpfeiler.',
  },
  {
    no: 4,
    title: 'Die Stufen der Schöpfung und der Lebensabschluss',
    ar: 'إِنَّ أَحَدَكُمْ يُجْمَعُ خَلْقُهُ فِي بَطْنِ أُمِّهِ أَرْبَعِينَ يَوْمًا نُطْفَةً',
    tr: 'Inna aḥadakum yujmaʿu khalqahu fī baṭni ummihi arbaʿīna yawman nuṭfatan',
    de: 'Jeder von euch wird im Leib seiner Mutter vierzig Tage lang als Nuṭfah zusammengefügt...',
    source:
      'Ṣaḥīḥ al-Bukhārī (Nr. 3208) & Ṣaḥīḥ Muslim (Nr. 2643) – al-Arbaʿīn an-Nawawiyya Nr. 4',
    grade: 'Muttafaqun ʿalayhi (Ṣaḥīḥ)',
    exp: 'Mahnt zur Gottesfurcht und zu rechtschaffenem Handeln, da der Ausgang des Lebens im Verborgenen liegt.',
    terms: 'Nuṭfah / ʿAlaqah / Muḍġah: überlieferte Entwicklungsstufen.',
  },
  {
    no: 5,
    title: 'Zurückweisung von Neuerungen in der Religion',
    ar: 'مَنْ أَحْدَثَ فِي أَمْرِنَا هَذَا مَا لَيْسَ مِنْهُ فَهُوَ رَدٌّ',
    tr: 'Man aḥdaṯa fī amrinā hāḏā mā laysa minhu fa-huwa raddun',
    de: 'Wer in diese unsere Angelegenheit etwas einführt, das nicht dazugehört, dessen Tat wird zurückgewiesen.',
    source:
      'Ṣaḥīḥ al-Bukhārī (Nr. 2697) & Ṣaḥīḥ Muslim (Nr. 1718) – al-Arbaʿīn an-Nawawiyya Nr. 5',
    grade: 'Muttafaqun ʿalayhi (Ṣaḥīḥ)',
    exp: 'Betont die Bindung gottesdienstlicher Handlungen an die authentische Überlieferung.',
    terms: 'Radd: zurückgewiesen / ungültig im Hinblick auf die Akzeptanz.',
  },
  ...Array.from({ length: 35 }, (_, idx) => {
    const n = idx + 6;
    return {
      no: n,
      title: `Hadith Nr. ${n} aus al-Arbaʿīn an-Nawawiyya`,
      ar: `الْأَرْبَعُونَ النَّوَوِيَّة – حَدِيثُ رَقْمِ ${arDigits(n)}`,
      tr: `Al-Arbaʿīn an-Nawawiyya · Ḥadīṯ Nr. ${n}`,
      de: `Eintrag für Hadith Nr. ${n} aus der Sammlung von Imām Yaḥyā ibn Sharaf an-Nawawī (gest. 676 H). Vollständigen Text bei Bedarf in deiner Hadith-Quelle/PDF ergänzen.`,
      source: `al-Arbaʿīn an-Nawawiyya (Imām an-Nawawī), Nr. ${n}`,
      grade: 'Siehe Kette/Sammlung bei an-Nawawī',
      exp: `Lernplatzhalter für Hadith Nr. ${n}: unterteile den Hadith in kurze Sinnabschnitte, wiederhole jeden Abschnitt laut und verbinde ihn mit dem nächsten.`,
      terms:
        'Ḥifẓ al-Ḥadīṯ: abschnittsweises Auswendiglernen mit Überprüfung von Matn (Wortlaut) und Quelle.',
    };
  }),
];

export const ARABIC_VOCAB = [
  { ar: 'كِتَابٌ', noHar: 'كتاب', tr: 'kitābun', de: 'Buch / Schrift', src: 'Quran-Wortschatz' },
  { ar: 'عِلْمٌ', noHar: 'علم', tr: 'ʿilmun', de: 'Wissen', src: 'Quran & klassisches Arabisch' },
  { ar: 'صَلَاةٌ', noHar: 'صلاة', tr: 'ṣalātun', de: 'Gebet', src: 'Quran-Wortschatz' },
  { ar: 'ذِكْرٌ', noHar: 'ذكر', tr: 'ḏikrun', de: 'Gedenken / Ermahnung', src: 'Quran-Wortschatz' },
  { ar: 'قَلْبٌ', noHar: 'قلب', tr: 'qalbun', de: 'Herz', src: 'Quran-Wortschatz' },
  { ar: 'رَحْمَةٌ', noHar: 'رحمة', tr: 'raḥmatun', de: 'Barmherzigkeit', src: 'Quran-Wortschatz' },
];

export const ARABIC_LESSONS = [
  {
    title: 'Lektion 1: Buchstaben, Ḥarakāt und Lesen ohne Vokalzeichen',
    gram: 'Unterscheidung von Grundbuchstaben (Rasm) und Vokalzeichen (Ḥarakāt: Fatḥa, Kasra, Ḍamma, Sukūn) – wichtig für Texte ohne Ḥarakāt.',
    drill:
      'Lies „كِتَابٌ“ und „عِلْمٌ“ zunächst mit Vokalzeichen und danach unvokalisiert („كتاب“ / „علم“) aus dem Kontext.',
  },
  {
    title: 'Lektion 2: Nomina, Status (Iʿrāb) und Genitivverbindung (Iḍāfa)',
    gram: 'Im Arabischen zeigt die Endung oft die grammatische Rolle (Rafʿ, Naṣb, Jarr); bei Texten ohne Ḥarakāt hilft Satzstruktur.',
    drill: 'Erkenne in „رَبُّ الْعَالَمِينَ“ die Verbindung aus Bezugswort und Genitiv.',
  },
  {
    title: 'Lektion 3: Verben, Wurzeln (Juḏūr) und Stammformen',
    gram: 'Die meisten arabischen Wörter bauen auf einer 3-Konsonanten-Wurzel auf (z. B. ع-ل-م -> ʿalima, ʿallama, ʿilmun).',
    drill: 'Bilde und deute Wörter aus bekannten Wurzeln im Quran-Vokabular.',
  },
];

export const PROPHETS = [
  { name: 'Ādam عليه السلام', era: 'Schöpfung & Anfang', verses: [2030, 2031, 2034, 2035, 2037], place: 'Jannah und Erde', lesson: 'Reue (Tawbah) und Annahme der Rechtleitung von Allah.', source: 'Quran (u. a. al-Baqarah 2:30–38); klassische Tafsīr- und Prophetenwerke (bei Bedarf PDF verknüpfen).' },
  { name: 'Idrīs عليه السلام', era: 'Frühe Prophetenzeit', verses: [], place: 'Nicht im Detail im Quran benannt', lesson: 'Wahrhaftigkeit und hoher Rang bei Allah.', source: 'Quran (Maryam 19:56–57; al-Anbiyāʾ 21:85–86); bei historischen Zusatzberichten Quelle/Authentizität prüfen.' },
  { name: 'Nūḥ عليه السلام', era: 'Die Flut', verses: [], place: 'Gebiet des Volkes Nūḥs & Jūdī', lesson: 'Geduld bei langjähriger Verkündung und Vertrauen auf Allahs Rettung.', source: 'Quran (Sūrah Nūḥ 71; Hūd 11:25–49).' },
  { name: 'Hūd عليه السلام', era: 'Volk ʿĀd', verses: [], place: 'Al-Aḥqāf', lesson: 'Warnung vor Übermut und Machtstolz ohne Dank gegenüber dem Schöpfer.', source: 'Quran (Hūd 11:50–60; al-Aʿrāf 7:65–72).' },
  { name: 'Ṣāliḥ عليه السلام', era: 'Volk Thamūd', verses: [], place: 'Al-Ḥijr', lesson: 'Prüfung durch das Zeichen der Kamelstute und Folgen des Ungehorsams.', source: 'Quran (Hūd 11:61–68; ash-Shuʿarāʾ 26:141–159).' },
  { name: 'Ibrāhīm عليه السلام', era: 'Tawḥīd & Bau der Kaʿbah', verses: [2124, 2125, 2126, 2127, 2128, 2129, 2258, 2260], place: 'Mesopotamien, Palästina & Mekka', lesson: 'Hingabe an den Einzigen Gott (Islām) und Bittgebet für Nachkommen.', source: 'Quran (al-Baqarah 2:124–132; Ibrāhīm 14:35–41).' },
  { name: 'Lūṭ عليه السلام', era: 'Zeit Ibrāhīms', verses: [], place: 'Region des Volkes Lūṭs', lesson: 'Schutz der Rechtschaffenen und Warnung vor schwerem Frevel.', source: 'Quran (Hūd 11:69–83; al-ʿAnkabūt 29:28–35).' },
  { name: 'Ismāʿīl عليه السلام', era: 'Mekka & Kaʿbah', verses: [2125, 2127, 2128], place: 'Mekka', lesson: 'Gehorsam, Geduld und Mithilfe bei der Errichtung der Kaʿbah.', source: 'Quran (aṣ-Ṣāffāt 37:100–111; Maryam 19:54–55).' },
  { name: 'Isḥāq عليه السلام', era: 'Prophetenlinie in der Levante', verses: [], place: 'Levante (Shām)', lesson: 'Segen und Rechtschaffenheit in der Prophetennachkommenschaft.', source: 'Quran (aṣ-Ṣāffāt 37:112–113; Hūd 11:71).' },
  { name: 'Yaʿqūb عليه السلام', era: 'Isrāʾīl & Familie', verses: [2132, 2133], place: 'Levante & Ägypten', lesson: 'Festhalten am Monotheismus bis zum Lebensende und Vertrauen auf Allah.', source: 'Quran (al-Baqarah 2:132–133; Yūsuf 12).' },
  { name: 'Yūsuf عليه السلام', era: 'Prüfung & Verantwortung in Ägypten', verses: [], place: 'Kanaan & Ägypten', lesson: 'Keuschheit, Vergebung und anvertraute Verantwortung.', source: 'Quran (Sūrah Yūsuf 12).' },
  { name: 'Ayyūb عليه السلام', era: 'Geduld in Krankheit', verses: [], place: 'Überlieferung: Raum Hauran/Levante', lesson: 'Standhaftigkeit und Bittgebet in schwerer Prüfung.', source: 'Quran (al-Anbiyāʾ 21:83–84; Ṣād 38:41–44).' },
  { name: 'Shuʿayb عليه السلام', era: 'Volk von Madyan', verses: [], place: 'Madyan', lesson: 'Gerechtigkeit in Handel und Maß sowie Ermahnung des Volkes.', source: 'Quran (Hūd 11:84–95; al-Aʿrāf 7:85–93).' },
  { name: 'Mūsā عليه السلام', era: 'Befreiung der Banū Isrāʾīl', verses: [2049, 2050, 2051, 2053, 2054, 2055, 2060, 2061], place: 'Ägypten, Sinai & Wüste Tīh', lesson: 'Vertrauen auf Allah gegenüber Tyrannei und Annahme der Offenbarung.', source: 'Quran (al-Baqarah 2:49–73; Ṭāhā 20).' },
  { name: 'Hārūn عليه السلام', era: 'Beistand für Mūsā', verses: [2248], place: 'Ägypten & Sinai', lesson: 'Unterstützung in der Verkündung und Bewahrung der Gemeinschaft.', source: 'Quran (al-Furqān 25:35–36; Ṭāhā 20:29–36).' },
  { name: 'Dhū l-Kifl عليه السلام', era: 'Prophetenüberlieferung', verses: [], place: 'Nicht im Detail im Quran benannt', lesson: 'Geduld und Rechtschaffenheit.', source: 'Quran (al-Anbiyāʾ 21:85–86; Ṣād 38:48).' },
  { name: 'Dāwūd عليه السلام', era: 'Königtum, Zabūr & Gebet', verses: [2251], place: 'Palästina', lesson: 'Verbindung von Macht/Verantwortung, Lobpreis und Gerechtigkeit.', source: 'Quran (al-Baqarah 2:251; Ṣād 38:17–26).' },
  { name: 'Sulaymān عليه السلام', era: 'Königtum & Weisheit', verses: [2102], place: 'Jerusalem / Levante', lesson: 'Dankbarkeit für verliehene Gaben und Demut vor Allah.', source: 'Quran (an-Naml 27:15–44; Ṣād 38:30–40).' },
  { name: 'Ilyās عليه السلام', era: 'Aufforderung gegen Baʿl-Verehrung', verses: [], place: 'Levante', lesson: 'Standhaftigkeit im Bekenntnis zu Allah.', source: 'Quran (aṣ-Ṣāffāt 37:123–132).' },
  { name: 'al-Yasaʿ عليه السلام', era: 'Prophetenüberlieferung', verses: [], place: 'Levante', lesson: 'Vorbildhaftigkeit unter den Rechtschaffenen.', source: 'Quran (al-Anʿām 6:86; Ṣād 38:48).' },
  { name: 'Yūnus عليه السلام', era: 'Prüfung & Umkehr', verses: [], place: 'Ninive & Meer', lesson: 'Reue und Lobpreis in der Bedrängnis.', source: 'Quran (al-Anbiyāʾ 21:87–88; aṣ-Ṣāffāt 37:139–148).' },
  { name: 'Zakariyyā عليه السلام', era: 'Bittgebet um Nachkommenschaft', verses: [3037, 3038, 3039, 3040, 3041], place: 'Jerusalem (Miḥrāb)', lesson: 'Hoffnung auf Allahs Wirken auch im hohen Alter.', source: 'Quran (Āl ʿImrān 3:37–41; Maryam 19:2–11).' },
  { name: 'Yaḥyā عليه السلام', era: 'Frühe Weisheit & Frömmigkeit', verses: [3039], place: 'Levante', lesson: 'Sanftmut, Ehrfurcht und Treue zu den Eltern.', source: 'Quran (Maryam 19:12–15).' },
  { name: 'ʿĪsā عليه السلام', era: 'Zeichen & Erhebung', verses: [2087, 3045, 3046, 3047, 3048, 3049, 3050, 3052, 3055, 3059], place: 'Bethlehem / Nazareth / Jerusalem', lesson: 'Bestätigung der Wahrheit und Erhebung durch Allah.', source: 'Quran (Āl ʿImrān 3:45–59; an-Nisāʾ 4:157–158; Maryam 19).' },
  { name: 'Muḥammad ﷺ', era: 'Siegel der Propheten', verses: [3144], place: 'Mekka & Madīnah', lesson: 'Barmherzigkeit, Vorbild im Charakter und Vollendung der Botschaft.', source: 'Quran & authentische Sunnah (Ṣaḥīḥ al-Bukhārī / Ṣaḥīḥ Muslim; ar-Raḥīq al-Makhtūm).' },
];

export const SIRA_STAGES = [
  { stage: '1. Vor der Geburt', period: 'Vor 571 n. Chr.', place: 'Mekka & Umgebung', summary: 'Historischer Hintergrund Arabiens, die Kaʿbah, Quraiš und die Begebenheit mit den Gefährten des Elefanten (Sūrah al-Fīl).', ref: 'ar-Raḥīq al-Makhtūm (Ṣafī ar-Raḥmān al-Mubārakfūrī)' },
  { stage: '2. Geburt und Kindheit', period: 'Ab 571 n. Chr. (ʿĀm al-Fīl)', place: 'Mekka & Banū Saʿd', summary: 'Geburt in Mekka, Ammenzeit bei Ḥalīmah as-Saʿdiyyah und frühe Fürsorge durch ʿAbd al-Muṭṭalib und Abū Ṭālib.', ref: 'ar-Raḥīq al-Makhtūm' },
  { stage: '3. Jugend', period: 'Vor dem Prophetentum', place: 'Mekka', summary: 'Bekannt für Vertrauenswürdigkeit (al-Amīn) und Rechtschaffenheit inmitten der vorislamischen Gesellschaft.', ref: 'ar-Raḥīq al-Makhtūm' },
  { stage: '4. Beginn der Offenbarung', period: 'Ramaḍān (ca. 40. Lebensjahr)', place: 'Höhle Ḥirāʾ (Jabal an-Nūr)', summary: 'Erste Offenbarung durch Engel Jibrīl mit den Anfangsversen von Sūrah al-ʿAlaq.', ref: 'ar-Raḥīq al-Makhtūm; Ṣaḥīḥ al-Bukhārī' },
  { stage: '5. Die mekkanische Periode', period: 'Ca. 13 Jahre in Mekka', place: 'Mekka', summary: 'Geheime und öffentliche Einladung zum Tawḥīd, Standhaftigkeit unter Bedrängnis, Auswanderung nach Abessinien sowie Isrāʾ und Miʿrāḏ.', ref: 'ar-Raḥīq al-Makhtūm' },
  { stage: '6. Die Auswanderung, Hijra', period: '1. Hijra-Jahr (622 n. Chr.)', place: 'Von Mekka nach Yathrib / al-Madīnah', summary: 'Aufbruch mit Abū Bakr aṣ-Ṣiddīq, Aufenthalt in der Höhle Thawr und Ankunft in Qubāʾ und Madīnah.', ref: 'ar-Raḥīq al-Makhtūm' },
  { stage: '7. Die medinensische Periode', period: '1.–10. Hijra-Jahr', place: 'al-Madīnah al-Munawwarah', summary: 'Bau der Moschee, Verbrüderung (Muʾākhāh), rechtliche und gemeinschaftliche Ordnung in Madīnah.', ref: 'ar-Raḥīq al-Makhtūm' },
  { stage: '8. Wichtige Ereignisse und Feldzüge', period: '2.–8. Hijra-Jahr', place: 'Arabische Halbinsel', summary: 'Badr, Uḥud, der Grabenkrieg (al-Aḥzāb / Khandaq), der Vertrag von Ḥudaibiyyah und die Befreiung Mekkas.', ref: 'ar-Raḥīq al-Makhtūm' },
  { stage: '9. Die letzten Lebensjahre', period: '9.–11. Hijra-Jahr', place: 'Madīnah & Mekka', summary: 'Empfang von Delegationen, Pilgerfahrt des Abschieds (Ḥajjat al-Wadāʿ) und Verkündung der abschließenden Offenbarungen.', ref: 'ar-Raḥīq al-Makhtūm' },
  { stage: '10. Der Tod des Propheten ﷺ', period: 'Rabīʿ al-Awwal, 11. Hijra-Jahr', place: 'al-Madīnah al-Munawwarah', summary: 'Abschied und Einkehr zu Allah in Madīnah nach Vollendung der Botschaft.', ref: 'ar-Raḥīq al-Makhtūm; Ṣaḥīḥ al-Bukhārī / Muslim' },
];

export interface SahabiItem {
  name: string;
  arabicName: string;
  title: string;
  era: string;
  summary: string;
  virtues: string;
  ref: string;
  keywords: string[];
}

export const SAHABA_LIST: SahabiItem[] = [
  {
    name: 'Abū Bakr aṣ-Ṣiddīq رضي الله عنه',
    arabicName: 'أبو بكر الصديق',
    title: 'Der Wahrhaftige · 1. Rechtgeleiteter Kalif',
    era: 'Mekka & Madīnah (gest. 13 H)',
    summary: 'Engster Gefährte des Propheten ﷺ, Begleiter auf der Hijra in der Höhle Thawr und Bewahrer der Gemeinschaft nach dem Tod des Propheten ﷺ.',
    virtues: 'Tiefe Aufrichtigkeit (Ṣidq), Freigebigkeit für Allahs Sache und Standhaftigkeit.',
    ref: 'Ṣaḥīḥ al-Bukhārī; al-Iṣābah fī Tamyīz aṣ-Ṣaḥābah',
    keywords: ['abu bakr', 'abū bakr', 'siddiq', 'ṣiddīq', 'أبو بكر', 'أبي بكر', 'الصديق'],
  },
  {
    name: 'ʿUmar ibn al-Khaṭṭāb رضي الله عنه',
    arabicName: 'عمر بن الخطاب',
    title: 'Al-Fārūq · 2. Rechtgeleiteter Kalif',
    era: 'Mekka & Madīnah (gest. 23 H)',
    summary: 'Bekannt für Gerechtigkeit, Entschlossenheit und den Aufbau der islamischen Verwaltung und Rechtsprechung.',
    virtues: 'Gerechtigkeit, Gottesfurcht und Schutz der Schwachen.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Siyar Aʿlām an-Nubalāʾ',
    keywords: ['umar', 'ʿumar', 'omar', 'faruq', 'fārūq', 'عمر بن الخطاب', 'الفاروق'],
  },
  {
    name: 'ʿUthmān ibn ʿAffān رضي الله عنه',
    arabicName: 'عثمان بن عفان',
    title: 'Dhū n-Nūrayn · 3. Rechtgeleiteter Kalif',
    era: 'Mekka & Madīnah (gest. 35 H)',
    summary: 'Ausgezeichnet durch tiefe Schamhaftigkeit, Großzügigkeit (u. a. Brunnen von Rūmah) und die Vereinheitlichung der Mushaf-Abschriften.',
    virtues: 'Liebe zum Quran, Schamhaftigkeit (Ḥayāʾ) und Freigebigkeit.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Siyar Aʿlām an-Nubalāʾ',
    keywords: ['uthman', 'ʿuthmān', 'osman', 'عثمان بن عفان', 'ذو النورين'],
  },
  {
    name: 'ʿAlī ibn Abī Ṭālib رضي الله عنه',
    arabicName: 'علي بن أبي طالب',
    title: 'Vetter & Schwiegersohn des Propheten ﷺ · 4. Kalif',
    era: 'Mekka, Madīnah & Kūfa (gest. 40 H)',
    summary: 'Erster Jugendlicher, der den Islam annahm; bekannt für Mut, tiefes Verständnis des Quran und Urteilskraft.',
    virtues: 'Wissen, Tapferkeit, Genügsamkeit und Beredsamkeit.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Ṣaḥīḥ Muslim',
    keywords: ['ali ibn abi talib', 'ʿalī', 'علي بن أبي طالب', 'أبو تراب'],
  },
  {
    name: 'Khadīja bint Khuwaylid رضي الله عنها',
    arabicName: 'خديجة بنت خويلد',
    title: 'Mutter der Gläubigen',
    era: 'Mekka (gest. 3 v. H.)',
    summary: 'Erste Ehefrau des Propheten ﷺ und erste Person, die an die Offenbarung glaubte und ihn in den schwersten Jahren stützte.',
    virtues: 'Weisheit, Treue, Selbstlosigkeit und unerschütterlicher Glaube.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Ṣaḥīḥ Muslim',
    keywords: ['khadija', 'khadīja', 'chadidscha', 'خديجة'],
  },
  {
    name: 'ʿĀʾisha bint Abī Bakr رضي الله عنها',
    arabicName: 'عائشة بنت أبي بكر',
    title: 'Mutter der Gläubigen · Gelehrte der Sunnah',
    era: 'Mekka & Madīnah (gest. 58 H)',
    summary: 'Eine der bedeutendsten Überlieferinnen von Hadithen und Rechtsgelehrten der frühen Ummah.',
    virtues: 'Scharfsinn, tiefes Fiqh-Wissen und Lehre für ganze Generationen.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Siyar Aʿlām an-Nubalāʾ',
    keywords: ['aisha', 'ʿāʾisha', 'aischa', 'عائشة'],
  },
  {
    name: 'Bilāl ibn Rabāḥ رضي الله عنه',
    arabicName: 'بلال بن رباح',
    title: 'Erster Muʾadhdhin des Islam',
    era: 'Mekka, Madīnah & Shām (gest. 20 H)',
    summary: 'Hielt unter schwerer Folter in Mekka am Wort „Aḥad, Aḥad“ (Der Eine) fest und rief als Erster zum Gebet.',
    virtues: 'Standhaftigkeit im Tawḥīd und reine Liebe zum Gesandten Allahs ﷺ.',
    ref: 'Ṣaḥīḥ al-Bukhārī; al-Iṣābah',
    keywords: ['bilal', 'bilāl', 'بلال بن رباح', 'بلال'],
  },
  {
    name: 'Salmān al-Fārisī رضي الله عنه',
    arabicName: 'سلمان الفارسي',
    title: 'Der Suchende nach der Wahrheit',
    era: 'Persien, Madīnah & al-Madāʾin (gest. 36 H)',
    summary: 'Reiste jahrelang auf der Suche nach der Wahrheit bis nach Madīnah und gab den strategischen Rat für den Graben (Khandaq).',
    virtues: 'Ausdauernde Wahrheitssuche, Weisheit und Bescheidenheit.',
    ref: 'Musnad Aḥmad; Siyar Aʿlām an-Nubalāʾ',
    keywords: ['salman', 'salmān', 'فارسي', 'سلمان الفارسي', 'سلمان'],
  },
  {
    name: 'Khālid ibn al-Walīd رضي الله عنه',
    arabicName: 'خالد بن الوليد',
    title: 'Sayf Allāh al-Maslūl (Das gezogene Schwert Allahs)',
    era: 'Mekka, Madīnah & Shām (gest. 21 H)',
    summary: 'Unbesiegter Feldherr, der nach seiner Annahme des Islam bei Muʾtah und in der Levante große Entschlossenheit zeigte.',
    virtues: 'Mut, strategische Klugheit und Gehorsam gegenüber dem Kalifen.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Siyar Aʿlām an-Nubalāʾ',
    keywords: ['khalid', 'khālid', 'chalid', 'خالد بن الوليد', 'سيف الله'],
  },
  {
    name: 'Muṣʿab ibn ʿUmayr رضي الله عنه',
    arabicName: 'مصعب بن عمير',
    title: 'Erster Botschafter des Islam in Madīnah',
    era: 'Mekka & Madīnah (gest. 3 H bei Uḥud)',
    summary: 'Gab ein Leben im Wohlstand für den Islam auf und bereitete durch seine Lehrtätigkeit die Hijra nach Madīnah vor.',
    virtues: 'Opferbereitschaft, Weisheit in der Daʿwah und Hingabe.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Ṣuwar min Ḥayāt aṣ-Ṣaḥābah',
    keywords: ['musab', 'muṣʿab', 'مصعب بن عمير', 'مصعب'],
  },
  {
    name: 'ʿAbdullāh ibn Masʿūd رضي الله عنه',
    arabicName: 'عبد الله بن مسعود',
    title: 'Meister der Quran-Rezitation & des Fiqh',
    era: 'Mekka, Madīnah & Kūfa (gest. 32 H)',
    summary: 'Lernte über 70 Suren direkt vom Propheten ﷺ und war einer der ersten, die den Quran öffentlich an der Kaʿbah rezitierten.',
    virtues: 'Tiefe Quran-Kenntnis, Demut und Gewissenhaftigkeit.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Ṣaḥīḥ Muslim',
    keywords: ['ibn masud', 'ibn masʿūd', 'masud', 'ابن مسعود', 'عبد الله بن مسعود'],
  },
  {
    name: 'ʿAbdullāh ibn ʿAbbās رضي الله عنهما',
    arabicName: 'عبد الله بن عباس',
    title: 'Tarjumān al-Qurʾān (Ausleger des Quran)',
    era: 'Mekka, Madīnah & aṭ-Ṭāʾif (gest. 68 H)',
    summary: 'Der Prophet ﷺ sprach ein Bittgebet für ihn um Verständnis der Religion und Kenntnis der Auslegung (Taʾwīl).',
    virtues: 'Unermüdlicher Wissensdurst, Tafsīr-Kompetenz und Ehrfurcht.',
    ref: 'Ṣaḥīḥ al-Bukhārī; Siyar Aʿlām an-Nubalāʾ',
    keywords: ['ibn abbas', 'ibn ʿabbās', 'abbas', 'ابن عباس', 'عبد الله بن عباس'],
  },
];

export const ADHKAR_LIST = [
  {
    id: 'morn_1',
    cat: 'Morgen',
    target: 1,
    ar: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ',
    tr: 'Aṣbaḥnā wa-aṣbaḥa l-mulku li-llāhi, wa-l-ḥamdu li-llāhi, lā ilāha illā llāhu waḥdahu lā sharīka lahū',
    de: 'Wir sind in den Morgen gelangt und mit uns gehört die Herrschaft Allah; Lobpreis gebührt Allah; es gibt keinen anbetungswürdigen Gott außer Allah allein, Er hat keinen Teilhaber.',
    src: 'Ḥiṣn al-Muslim (nach Ṣaḥīḥ Muslim Nr. 2723)',
  },
  {
    id: 'eve_1',
    cat: 'Abend',
    target: 1,
    ar: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ',
    tr: 'Amsaynā wa-amsā l-mulku li-llāhi, wa-l-ḥamdu li-llāhi, lā ilāha illā llāhu waḥdahu lā sharīka lahū',
    de: 'Wir sind in den Abend gelangt und mit uns gehört die Herrschaft Allah; Lobpreis gebührt Allah; es gibt keinen anbetungswürdigen Gott außer Allah allein, Er hat keinen Teilhaber.',
    src: 'Ḥiṣn al-Muslim (nach Ṣaḥīḥ Muslim Nr. 2723)',
  },
  {
    id: 'tasbih_33',
    cat: 'Täglich',
    target: 33,
    ar: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    tr: 'Subḥāna llāhi wa-bi-ḥamdihī',
    de: 'Gepriesen ist Allah und mit Seinem Lob.',
    src: 'Ḥiṣn al-Muslim (nach Ṣaḥīḥ Muslim Nr. 2692)',
  },
];
