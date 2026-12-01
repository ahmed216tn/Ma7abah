import type { KnowledgeDomain, KnowledgePdfEntry, LibDoc } from '../types/hifz';

export interface LocalPdfHit {
  doc: LibDoc;
  page: number;
  snippet: string;
  citation: string;
}

function normArLocal(s: string): string {
  return (s || '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و');
}

function normQuery(s: string): string {
  return normArLocal(
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[ʿʾ’'`]/g, '')
  ).trim();
}

export function formatCitation(
  docTitle: string,
  docAuthor: string,
  pageFrom: number,
  pageTo?: number
): string {
  const authorPart =
    docAuthor && docAuthor !== 'Nicht angegeben' ? ` · ${docAuthor}` : '';
  const pagePart =
    pageTo && pageTo > pageFrom ? `S. ${pageFrom}–${pageTo}` : `S. ${pageFrom}`;
  return `${docTitle}${authorPart} · ${pagePart}`;
}

/**
 * Fast 100% offline local matching of uploaded PDF pages against Arabic/German terms.
 * Returns exact page number, readable snippet, and formatted source citation.
 */
export function findLocalPdfHits(
  docs: LibDoc[],
  keywords: string[],
  preferredCategories?: string[],
  maxHits = 4
): LocalPdfHit[] {
  if (!docs.length || !keywords.length) return [];
  const normKeywords = keywords
    .map(normQuery)
    .filter((k) => k.length >= 3);
  if (!normKeywords.length) return [];

  const prioritized = [...docs].sort((a, b) => {
    const aPref = preferredCategories?.includes(a.category) ? 0 : 1;
    const bPref = preferredCategories?.includes(b.category) ? 0 : 1;
    return aPref - bPref;
  });

  const hits: LocalPdfHit[] = [];

  for (const doc of prioritized) {
    for (const pg of doc.pages || []) {
      if (!pg.text || pg.text.length < 15) continue;
      const normPage = normQuery(pg.text);
      let matchedKeyword = '';
      for (const kw of normKeywords) {
        if (normPage.includes(kw)) {
          matchedKeyword = kw;
          break;
        }
      }
      if (!matchedKeyword) continue;

      // Build focused readable snippet around the match
      const lowerRaw = pg.text.toLowerCase();
      let idx = lowerRaw.indexOf(matchedKeyword.slice(0, 6));
      if (idx < 0) idx = 0;
      const start = Math.max(0, idx - 100);
      const snippet = pg.text.slice(start, start + 420).trim();

      hits.push({
        doc,
        page: pg.p,
        snippet: (start > 0 ? '…' : '') + snippet + (start + 420 < pg.text.length ? '…' : ''),
        citation: formatCitation(doc.title, doc.author, pg.p),
      });

      if (hits.length >= maxHits) return hits;
    }
  }

  return hits;
}

export function getProphetKeywords(name: string): string[] {
  const map: Record<string, string[]> = {
    'Ādam عليه السلام': ['adam', 'ādam', 'آدم'],
    'Idrīs عليه السلام': ['idris', 'idrīs', 'إدريس', 'ادريس'],
    'Nūḥ عليه السلام': ['nuh', 'nūḥ', 'noah', 'نوح'],
    'Hūd عليه السلام': ['hud', 'hūd', 'هود', 'عاد'],
    'Ṣāliḥ عليه السلام': ['salih', 'ṣāliḥ', 'thamud', 'صالح', 'ثمود'],
    'Ibrāhīm عليه السلام': ['ibrahim', 'ibrāhīm', 'abraham', 'إبراهيم', 'ابراهيم'],
    'Lūṭ عليه السلام': ['lut', 'lūṭ', 'لوط'],
    'Ismāʿīl عليه السلام': ['ismail', 'ismāʿīl', 'إسماعيل', 'اسماعيل'],
    'Isḥāq عليه السلام': ['ishaq', 'isḥāq', 'إسحاق', 'اسحاق'],
    'Yaʿqūb عليه السلام': ['yaqub', 'yaʿqūb', 'jakob', 'يعقوب'],
    'Yūsuf عليه السلام': ['yusuf', 'yūsuf', 'josef', 'يوسف'],
    'Ayyūb عليه السلام': ['ayyub', 'ayyūb', 'hiob', 'أيوب', 'ايوب'],
    'Shuʿayb عليه السلام': ['shuayb', 'shuʿayb', 'madyan', 'شعيب', 'مدين'],
    'Mūsā عليه السلام': ['musa', 'mūsā', 'moses', 'موسى', 'فرعون'],
    'Hārūn عليه السلام': ['harun', 'hārūn', 'هارون'],
    'Dhū l-Kifl عليه السلام': ['kifl', 'ذو الكفل', 'ذا الكفل'],
    'Dāwūd عليه السلام': ['dawud', 'dāwūd', 'david', 'داود', 'داوود'],
    'Sulaymān عليه السلام': ['sulayman', 'sulaymān', 'salomon', 'سليمان'],
    'Ilyās عليه السلام': ['ilyas', 'ilyās', 'إلياس', 'الياس'],
    'al-Yasaʿ عليه السلام': ['yasa', 'اليسع'],
    'Yūnus عليه السلام': ['yunus', 'yūnus', 'jonas', 'يونس'],
    'Zakariyyā عليه السلام': ['zakariyya', 'zakariyyā', 'زكريا'],
    'Yaḥyā عليه السلام': ['yahya', 'yaḥyā', 'يحيى'],
    'ʿĪsā عليه السلام': ['isa', 'ʿīsā', 'jesus', 'عيسى', 'مريم'],
    'Muḥammad ﷺ': ['muhammad', 'muḥammad', 'mohammed', 'محمد', 'رسول الله'],
  };
  return map[name] || [name.split(' ')[0]];
}

export function getSiraStageKeywords(stage: string): string[] {
  const num = stage.split('.')[0];
  const map: Record<string, string[]> = {
    '1': ['elefant', 'fil', 'fīl', 'quraisch', 'quraish', 'الفيل', 'قريش', 'عام الفيل'],
    '2': ['geburt', 'kindheit', 'halima', 'ḥalīmah', 'abdulmuttalib', 'مولد', 'حليمة', 'رضاعة'],
    '3': ['jugend', 'amin', 'amīn', 'khadija', 'الأمين', 'شباب', 'خديجة'],
    '4': ['offenbarung', 'hira', 'ḥirā', 'alaq', 'jibril', 'حراء', 'الوحي', 'اقرأ'],
    '5': ['mekkanisch', 'abessinien', 'habascha', 'isra', 'miraj', 'الحبشة', 'الإسراء', 'المعراج', 'الدعوة'],
    '6': ['hijra', 'hidschra', 'auswanderung', 'thawr', 'quba', 'الهجرة', 'غار ثور', 'قباء'],
    '7': ['medinensisch', 'madina', 'medina', 'verbrüderung', 'moschee', 'المدينة', 'المؤاخاة', 'المسجد النبوي'],
    '8': ['badr', 'uhud', 'uḥud', 'khandaq', 'graben', 'hudaibiyya', 'befreiung mekkas', 'بدر', 'أحد', 'الخندق', 'الحديبية', 'فتح مكة'],
    '9': ['abschiedspilgerfahrt', 'wada', 'wadā', 'delegationen', 'حجة الوداع', 'الوفود'],
    '10': ['tod des propheten', 'rabi al-awwal', 'وفاة النبي', 'وفاته'],
  };
  return map[num] || [stage];
}

/**
 * Matches AI-extracted KnowledgePdfEntry items to a specific card (verse, hadith, prophet, sira stage, sahabi).
 */
export function matchKnowledgeEntries(
  entries: KnowledgePdfEntry[],
  domain: KnowledgeDomain,
  matchKeys: string[]
): KnowledgePdfEntry[] {
  const normKeys = matchKeys.map(normQuery).filter((k) => k.length >= 2);
  return entries.filter((e) => {
    if (e.domain !== domain) return false;
    const tk = normQuery(e.targetKey);
    const title = normQuery(e.title);
    if (!tk && !title) return false;
    return normKeys.some(
      (k) => tk === k || tk.includes(k) || k.includes(tk) || (k.length >= 4 && title.includes(k))
    );
  });
}
