import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

let cachedKey = '';
let cachedClient: GoogleGenAI | null = null;

export class GeminiConfigError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 503) {
    super(message);
    this.name = 'GeminiConfigError';
    this.statusCode = statusCode;
  }
}

export function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new GeminiConfigError(
      'Kein Gemini API-Schlüssel (GEMINI_API_KEY) hinterlegt. Bitte wähle oder ergänze deinen Schlüssel im AI-Studio-Panel unter „Settings > Secrets“ und versuche es erneut.',
      503
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const FREE_MODELS = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;
let preferredFreeModelIdx = 0;
let preferredModelSetAt = 0;

function getOrderedFreeModels(): Array<(typeof FREE_MODELS)[number]> {
  /* Reset sticky preference after 3 minutes so primary model is tried again */
  if (Date.now() - preferredModelSetAt > 3 * 60 * 1000) {
    preferredFreeModelIdx = 0;
  }
  return [
    ...FREE_MODELS.slice(preferredFreeModelIdx),
    ...FREE_MODELS.slice(0, preferredFreeModelIdx),
  ];
}

function isTransientHighDemand(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('429') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('timeout') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('fetch failed')
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`503 UNAVAILABLE timeout (${label})`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseGeminiJson<T>(rawText: string | undefined, fallback: T): T {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

/**
 * Salvages complete vocab objects from a truncated lessons JSON response
 * if an extraordinarily dense page hits the model's output token limit.
 */
function salvageTruncatedLessons(rawText: string | undefined): ExtractedLessonResult | null {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned.includes('"vocab"')) return null;

  const vocabMatches = cleaned.match(
    /\{\s*"arabicVoweled"\s*:\s*"(?:\\.|[^"\\])*"[\s\S]*?"translationOrigin"\s*:\s*"(?:\\.|[^"\\])*"\s*\}/g
  );
  if (!vocabMatches || !vocabMatches.length) return null;

  const recovered: ExtractedLessonResult['lessons'][number]['vocab'] = [];
  for (const chunk of vocabMatches) {
    try {
      const obj = JSON.parse(chunk);
      if (obj && (obj.arabicVoweled || obj.arabicPlain)) {
        recovered.push(obj);
      }
    } catch {
      /* skip malformed partial object */
    }
  }
  if (!recovered.length) return null;

  const titleMatch = cleaned.match(/"title"\s*:\s*"((?:\\.|[^"\\])*)"/);
  const fromMatch = cleaned.match(/"fromPage"\s*:\s*(\d+)/);
  const toMatch = cleaned.match(/"toPage"\s*:\s*(\d+)/);
  const summaryMatch = cleaned.match(/"bookSummary"\s*:\s*"((?:\\.|[^"\\])*)"/);
  const pageNums = recovered.map((v) => Number(v.pageNumber) || 1);

  return {
    bookSummary: summaryMatch ? summaryMatch[1] : '',
    lessons: [
      {
        title: titleMatch ? titleMatch[1] : 'Extrahierte Vokabeln',
        fromPage: fromMatch ? Number(fromMatch[1]) : Math.min(...pageNums),
        toPage: toMatch ? Number(toMatch[1]) : Math.max(...pageNums),
        summary: '',
        grammarNotes: '',
        vocab: recovered,
      },
    ],
  };
}

async function callWithFallback<T>(
  fn: (model: (typeof FREE_MODELS)[number]) => Promise<T>,
  timeoutMs = 26000
): Promise<T> {
  const models = getOrderedFreeModels();
  let lastError: unknown;

  /* 2 rounds: each round tries every free model once before waiting, so a busy model fails over immediately */
  for (let round = 0; round < 2; round++) {
    if (round > 0) {
      await sleep(1800);
    }
    for (const model of models) {
      try {
        const result = await withTimeout(fn(model), timeoutMs, model);
        const idx = FREE_MODELS.indexOf(model);
        if (idx >= 0) {
          preferredFreeModelIdx = idx;
          preferredModelSetAt = Date.now();
        }
        return result;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const switchImmediately =
          msg.includes('404') ||
          msg.includes('NOT_FOUND') ||
          msg.includes('400') ||
          msg.includes('INVALID_ARGUMENT');
        if (switchImmediately) {
          console.warn(`[gemini] ${model} rejected request, switching model.`);
          continue;
        }
        if (!isTransientHighDemand(err)) {
          throw mapGeminiError(err);
        }
        console.warn(`[gemini] ${model} round ${round + 1} busy/timeout, failing over immediately.`);
      }
    }
  }
  throw mapGeminiError(lastError);
}

export function mapGeminiError(err: unknown): GeminiConfigError {
  if (err instanceof GeminiConfigError) return err;
  const msg = err instanceof Error ? err.message : String(err);

  if (
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('403')
  ) {
    return new GeminiConfigError(
      'Der hinterlegte Gemini API-Schlüssel wurde abgelehnt. Bitte prüfe oder wähle deinen Schlüssel unter „Settings > Secrets“.',
      403
    );
  }

  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return new GeminiConfigError(
      'Das kostenlose Anfrage-Kontingent der Gemini API ist kurzzeitig ausgeschöpft. Bitte warte etwa 1 Minute und versuche es erneut.',
      429
    );
  }

  if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
    return new GeminiConfigError(
      'Die Gemini-Server sind gerade kurzzeitig stark ausgelastet. Bitte versuche es in wenigen Sekunden erneut.',
      503
    );
  }

  return new GeminiConfigError(`KI-Verarbeitung fehlgeschlagen: ${msg}`, 500);
}

export interface PdfPageInput {
  pageNumber: number;
  text?: string;
  imageBase64?: string;
  mimeType?: string;
}

export interface ExtractedLessonResult {
  bookSummary: string;
  lessons: Array<{
    title: string;
    fromPage: number;
    toPage: number;
    summary: string;
    grammarNotes: string;
    vocab: Array<{
      arabicVoweled: string;
      arabicPlain: string;
      transliteration: string;
      translation: string;
      partOfSpeech: string;
      exampleAr: string;
      exampleDe: string;
      pageNumber: number;
      translationOrigin: 'book' | 'generated';
    }>;
  }>;
}

export interface GeneratedExerciseItem {
  exerciseType: 'multiple_choice' | 'cloze' | 'no_harakat' | 'match_sentence';
  prompt: string;
  promptAr: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export async function analyzePdfPagesWithGemini(
  bookTitle: string,
  pages: PdfPageInput[]
): Promise<ExtractedLessonResult> {
  const ai = getGeminiClient();
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  parts.push({
    text:
      `Du bist ein extrem gründlicher Arabisch-Didaktik- und OCR-Experte für arabische Lehrbücher, Vokabellisten und Glossare (wie „Al-ʿArabiyya bayna yadayk“).\n` +
      `Buchtitel: "${bookTitle}".\n` +
      `WICHTIGSTE REGEL (VOLLSTÄNDIGKEIT):\n` +
      `- Extrahiere JEDES EINZELNE arabische Vokabelwort, jeden Ausdruck, jedes Verb, jedes Nomen, jedes Adjektiv, jede Partikel und JEDEN Eintrag aus Tabellen, Spalten, Listen, Kästchen und Dialogen auf ALLEN gezeigten Seiten!\n` +
      `- Lasse KEINE Vokabeln aus, kürze NICHT ab und beschränke dich NICHT auf eine Auswahl — lies jede Spalte (rechts nach links und links nach rechts) und jede Zeile von oben bis unten vollständig aus.\n` +
      `- Falls auf einer Seite 40, 60 oder mehr Vokabeln stehen, gib ALLE 40, 60 oder mehr Vokabeln vollständig zurück!\n\n` +
      `Struktur:\n` +
      `1. Lektionen / Einheiten (Titel, Startseite, Endseite, kurze deutsche Zusammenfassung, kurze Grammatikhinweise).\n` +
      `2. JEDE arabische Vokabel auf den Seiten:\n` +
      `   - arabicVoweled: vollständige arabische Schreibung MIT Ḥarakāt (Vokalzeichen).\n` +
      `   - arabicPlain: identisches Wort OHNE Ḥarakāt.\n` +
      `   - transliteration: klare wissenschaftliche Umschrift.\n` +
      `   - translation: präzise deutsche Bedeutung (übernimm vorhandene Übersetzungen aus dem Buch; falls das Buch rein arabisch oder englisch ist, übersetze präzise ins Deutsche).\n` +
      `   - translationOrigin: "book" wenn direkt im Buch enthalten, sonst "generated".\n` +
      `   - partOfSpeech: z. B. "Nomen", "Verb", "Adjektiv", "Ausdruck", "Partikel".\n` +
      `   - exampleAr: kurzer Beispielsatz aus dem Buch (mit Ḥarakāt), falls vorhanden; sonst sehr kurzer Beispielsatz (3–6 Wörter) oder leerer String bei reinen Vokabellisten.\n` +
      `   - exampleDe: kurze deutsche Übersetzung von exampleAr (oder leerer String, falls exampleAr leer ist).\n` +
      `   - pageNumber: genaue Seitenzahl aus dem PDF.\n` +
      `Erfinde keine falschen Seitenzahlen und entferne nur echte 1:1-Duplikate.`,
  });

  for (const page of pages) {
    const textPreview = (page.text || '').trim().slice(0, 24000);
    parts.push({
      text: `--- SEITE ${page.pageNumber} ---\n${textPreview || '[Kein extrahierter Text – bitte Seitenbild zeilenweise und spaltenweise vollständig auslesen]'}`,
    });
    if (page.imageBase64) {
      parts.push({
        inlineData: {
          mimeType: page.mimeType || 'image/jpeg',
          data: page.imageBase64,
        },
      });
    }
  }

  const response = await callWithFallback(
    (model) =>
      ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          maxOutputTokens: 16384,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              bookSummary: {
                type: Type.STRING,
                description: 'Kurze deutsche Zusammenfassung der analysierten Seiten.',
              },
              lessons: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    fromPage: { type: Type.INTEGER },
                    toPage: { type: Type.INTEGER },
                    summary: { type: Type.STRING },
                    grammarNotes: { type: Type.STRING },
                    vocab: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          arabicVoweled: { type: Type.STRING },
                          arabicPlain: { type: Type.STRING },
                          transliteration: { type: Type.STRING },
                          translation: { type: Type.STRING },
                          partOfSpeech: { type: Type.STRING },
                          exampleAr: { type: Type.STRING },
                          exampleDe: { type: Type.STRING },
                          pageNumber: { type: Type.INTEGER },
                          translationOrigin: { type: Type.STRING },
                        },
                        required: [
                          'arabicVoweled',
                          'arabicPlain',
                          'transliteration',
                          'translation',
                          'partOfSpeech',
                          'exampleAr',
                          'exampleDe',
                          'pageNumber',
                          'translationOrigin',
                        ],
                      },
                    },
                  },
                  required: ['title', 'fromPage', 'toPage', 'summary', 'grammarNotes', 'vocab'],
                },
              },
            },
            required: ['bookSummary', 'lessons'],
          },
        },
      }),
    32000
  );

  let parsed = parseGeminiJson<ExtractedLessonResult>(response.text, {
    bookSummary: '',
    lessons: [],
  });
  if (!parsed.lessons.length) {
    const salvaged = salvageTruncatedLessons(response.text);
    if (salvaged) parsed = salvaged;
  }
  return {
    bookSummary: parsed.bookSummary || '',
    lessons: Array.isArray(parsed.lessons) ? parsed.lessons : [],
  };
}

export async function generateExercisesWithGemini(
  lessonTitle: string,
  vocabList: Array<{
    arabicVoweled: string;
    arabicPlain: string;
    transliteration: string;
    translation: string;
    exampleAr: string;
    exampleDe: string;
  }>
): Promise<GeneratedExerciseItem[]> {
  const ai = getGeminiClient();
  const limited = vocabList.slice(0, 25);

  const response = await callWithFallback((model) =>
    ai.models.generateContent({
      model,
      contents:
        `Erstelle 8 abwechslungsreiche, didaktisch hochwertige Arabisch-Übungen für die Lektion "${lessonTitle}" auf Deutsch.\n` +
        `Verwende ausschließlich diesen Vokabel- und Satzbestand:\n${JSON.stringify(limited)}\n\n` +
        `Erzeuge eine ausgewogene Mischung dieser 4 Typen:\n` +
        `- "multiple_choice": Frage nach der Bedeutung eines arabischen Wortes (4 Antwortoptionen).\n` +
        `- "cloze": Lückentext auf Basis eines Beispielsatzes (markiere die Lücke mit _____, 4 arabische Wortoptionen).\n` +
        `- "no_harakat": Zeige das Wort OHNE Ḥarakāt in promptAr und frage nach der korrekten vokalisierten Lesung/Bedeutung (4 Optionen).\n` +
        `- "match_sentence": Zeige einen arabischen Beispielsatz und frage nach der passenden deutschen Übersetzung (4 Optionen).\n` +
        `Stelle sicher, dass correctAnswer EXAKT einem der Elemente in options entspricht.`,
      config: {
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              exerciseType: { type: Type.STRING },
              prompt: { type: Type.STRING },
              promptAr: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: [
              'exerciseType',
              'prompt',
              'promptAr',
              'options',
              'correctAnswer',
              'explanation',
            ],
          },
        },
      },
    })
  );

  const parsed = parseGeminiJson<GeneratedExerciseItem[]>(response.text, []);
  return Array.isArray(parsed) ? parsed : [];
}

const TRANSCRIBE_MODELS = [
  'gemini-3.5-transcribe',
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

export async function transcribeQuranAudioWithGemini(
  audioBase64: string,
  mimeType: string
): Promise<string> {
  const ai = getGeminiClient();
  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';

  let lastError: unknown;
  for (const model of TRANSCRIBE_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMime,
                    data: audioBase64,
                  },
                },
                {
                  text:
                    'Transkribiere ausschließlich die tatsächlich klar hörbare arabische Sprache in dieser Audioaufnahme WORTGETREU auf Arabisch.\n' +
                    'REGELN:\n' +
                    '- Gib NUR die wirklich gesprochenen arabischen Wörter zurück (keine Übersetzung, keine Erklärungen, keine Versnummern, kein Markdown).\n' +
                    '- Korrigiere KEINE Aussprachefehler aus dem Gedächtnis und erfinde KEINE Verse dazu.\n' +
                    '- Wenn nur Stille, Atemgeräusche oder Hintergrundrauschen ohne deutliche Sprache hörbar sind, antworte exakt mit: [STILLE]',
                },
              ],
            },
            config:
              model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : undefined,
          }),
          18000,
          model
        );

        const rawText = (response.text ?? '')
          .replace(/[`*_#]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!rawText || /\[?STILLE\]?/i.test(rawText)) {
          return '';
        }
        return rawText;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const switchModelImmediately =
          msg.includes('404') ||
          msg.includes('NOT_FOUND') ||
          msg.includes('400') ||
          msg.includes('INVALID_ARGUMENT');

        if (switchModelImmediately) {
          console.warn(`[transcribe] ${model} rejected request, trying fallback model.`);
          break;
        }

        if (isTransientHighDemand(err)) {
          console.warn(
            `[transcribe] ${model} attempt ${attempt + 1} unavailable/busy, retrying/falling back.`
          );
          if (attempt === 0) {
            await sleep(800);
            continue;
          }
          break;
        }

        throw mapGeminiError(err);
      }
    }
  }

  throw mapGeminiError(lastError);
}

export type KnowledgeDomainServer = 'tafsir' | 'hadith' | 'prophets' | 'sira' | 'sahaba';

export interface ExtractedKnowledgeItem {
  targetKey: string;
  title: string;
  contentDe: string;
  arabicQuote: string;
  pageFrom: number;
  pageTo: number;
}

const DOMAIN_INSTRUCTIONS: Record<KnowledgeDomainServer, string> = {
  tafsir:
    'Bereich: TAFSĪR (Quran-Auslegung).\n' +
    'Erkenne für jede besprochene Sūra/Āya die genaue Zuordnung:\n' +
    '- targetKey: exakter Vers-Schlüssel im Format "Sura:Aya" (z. B. "1:1", "2:255") oder "Sura:allgemein" für Suren-Einleitungen.\n' +
    '- title: kurzer deutscher Titel (z. B. "Tafsīr zu Sūrah al-Baqarah 2:255 (Āyat al-Kursī)").\n' +
    '- contentDe: klare, gut lesbare deutsche Auslegung basierend NUR auf dem PDF-Inhalt.\n' +
    '- arabicQuote: kurzes arabisches Originalzitat aus der PDF-Seite (oder leer, falls rein deutsch).',
  hadith:
    'Bereich: HADITH & HADITH-ERLÄUTERUNG.\n' +
    'Erkenne alle Hadithe und Erläuterungen auf den PDF-Seiten:\n' +
    '- targetKey: wenn es zu einem der 40 Nawawī-Hadithe gehört, schreibe exakt "hadith:N" (z. B. "hadith:1", "hadith:2"); ansonsten einen klaren kurzen Titel oder Nummer aus dem Buch (z. B. "Bukhārī 5027" oder das Thema).\n' +
    '- title: präziser deutscher Titel des Hadiths / Abschnitts.\n' +
    '- contentDe: gut lesbare deutsche Wiedergabe des Hadiths, seiner Bedeutung und ggf. Überlieferungskette/Authentizität aus dem PDF.\n' +
    '- arabicQuote: arabischer Wortlaut (Matn) aus dem PDF, falls vorhanden.',
  prophets:
    'Bereich: PROPHETENGESCHICHTEN (Qiṣaṣ al-Anbiyāʾ).\n' +
    'Ordne jeden Abschnitt dem jeweiligen Propheten zu:\n' +
    '- targetKey: exakter Name des Propheten (z. B. "Ādam", "Nūḥ", "Ibrāhīm", "Yūsuf", "Mūsā", "Dāwūd", "Sulaymān", "Yūnus", "ʿĪsā", "Muḥammad").\n' +
    '- title: Kapitel- oder Ereignistitel auf Deutsch (z. B. "Ibrāhīm und der Bau der Kaʿbah").\n' +
    '- contentDe: zusammenhängender, gut lesbarer deutscher Lesetext direkt aus dem PDF-Inhalt mit allen wichtigen Ereignissen und Lehren.\n' +
    '- arabicQuote: kurzes arabisches Zitat oder Quranvers aus dem PDF, falls enthalten.',
  sira:
    'Bereich: SĪRA AN-NABAWIYYA (Biographie des Propheten Muḥammad ﷺ).\n' +
    'Ordne jeden Abschnitt einer passenden Lebensphase zu:\n' +
    '- targetKey: bevorzugt eine dieser Phasen (exakt übernehmen wenn passend): "1. Vor der Geburt", "2. Geburt und Kindheit", "3. Jugend", "4. Beginn der Offenbarung", "5. Die mekkanische Periode", "6. Die Auswanderung, Hijra", "7. Die medinensische Periode", "8. Wichtige Ereignisse und Feldzüge", "9. Die letzten Lebensjahre", "10. Der Tod des Propheten ﷺ" – oder eigener Kapitelname.\n' +
    '- title: Kapitel- oder Ereignistitel auf Deutsch.\n' +
    '- contentDe: ausführlicher, klar lesbarer deutscher Lesetext basierend auf dem PDF.\n' +
    '- arabicQuote: kurzes arabisches Zitat aus dem PDF, falls vorhanden.',
  sahaba:
    'Bereich: ṢAḤĀBA-SĪRA (Biographien der Gefährten des Propheten ﷺ).\n' +
    'Erkenne alle behandelten Gefährten (Ṣaḥāba رضي الله عنهم) und ihre Geschichten:\n' +
    '- targetKey: Name des Ṣaḥābī / der Ṣaḥābiyyah (z. B. "Abū Bakr aṣ-Ṣiddīq", "ʿUmar ibn al-Khaṭṭāb", "Bilāl ibn Rabāḥ", "Khadīja bint Khuwaylid", "Salmān al-Fārisī", "Khālid ibn al-Walīd", "Muṣʿab ibn ʿUmayr" oder jeder weitere Gefährte aus dem Buch).\n' +
    '- title: Titel des Biographie-Abschnitts auf Deutsch.\n' +
    '- contentDe: gut lesbare, zusammenhängende deutsche Biographie / Episode direkt aus dem PDF zum Lesen in der App.\n' +
    '- arabicQuote: kurzes arabisches Zitat oder Überlieferung aus dem PDF, falls vorhanden.',
};

export async function extractKnowledgeFromPdfWithGemini(
  domain: KnowledgeDomainServer,
  bookTitle: string,
  bookAuthor: string,
  pages: PdfPageInput[],
  focusHint?: string
): Promise<{ summary: string; entries: ExtractedKnowledgeItem[] }> {
  const ai = getGeminiClient();
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  parts.push({
    text:
      `Du bist ein präziser islamwissenschaftlicher Lektor und OCR-Experte.\n` +
      `Buchtitel: "${bookTitle}" · Autor: "${bookAuthor || 'Nicht angegeben'}".\n` +
      `${DOMAIN_INSTRUCTIONS[domain]}\n` +
      (focusHint ? `Aktueller Fokus des Nutzers: ${focusHint}\n` : '') +
      `WICHTIGE REGELN:\n` +
      `- Arbeite streng quellengetreu: übernimm NUR Inhalte, die tatsächlich auf den gezeigten PDF-Seiten stehen.\n` +
      `- Gib für jeden Eintrag die EXAKTEN Seitenzahlen (pageFrom und pageTo) aus dem PDF an, damit der Nutzer genau sieht, woher die Stelle stammt.\n` +
      `- Schreibe contentDe flüssig und gut lesbar auf Deutsch (auch wenn das PDF arabisch ist, übersetze und fasse präzise zusammen, damit man es direkt in der App lesen kann).\n` +
      `- Erfinde nichts hinzu. Wenn auf den Seiten nichts Relevantes steht, gib ein leeres Array zurück.`,
  });

  for (const page of pages) {
    const textPreview = (page.text || '').trim().slice(0, 6500);
    parts.push({
      text: `--- SEITE ${page.pageNumber} ---\n${textPreview || '[Scan/Bildseite – bitte Seitenbild vollständig auslesen]'}`,
    });
    if (page.imageBase64) {
      parts.push({
        inlineData: {
          mimeType: page.mimeType || 'image/jpeg',
          data: page.imageBase64,
        },
      });
    }
  }

  const response = await callWithFallback((model) =>
    ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Kurze deutsche Zusammenfassung der erkannten Inhalte.',
            },
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  targetKey: { type: Type.STRING },
                  title: { type: Type.STRING },
                  contentDe: { type: Type.STRING },
                  arabicQuote: { type: Type.STRING },
                  pageFrom: { type: Type.INTEGER },
                  pageTo: { type: Type.INTEGER },
                },
                required: [
                  'targetKey',
                  'title',
                  'contentDe',
                  'arabicQuote',
                  'pageFrom',
                  'pageTo',
                ],
              },
            },
          },
          required: ['summary', 'entries'],
        },
      },
    })
  );

  const parsed = parseGeminiJson<{
    summary?: string;
    entries?: ExtractedKnowledgeItem[];
  }>(response.text, { summary: '', entries: [] });
  return {
    summary: parsed.summary || '',
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
  };
}

export interface PdfChatSourcePage {
  docTitle: string;
  pageNumber: number;
  text: string;
  imageBase64?: string;
  mimeType?: string;
}

export interface PdfChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface PdfChatSourceCitation {
  docTitle: string;
  pageNumber: number;
}

export interface PdfChatResult {
  answer: string;
  grounded: boolean;
  sources: PdfChatSourceCitation[];
}

export async function chatWithPdfsWithGemini(params: {
  question: string;
  docTitles: string[];
  pages: PdfChatSourcePage[];
  extractedNotes?: string;
  history?: PdfChatHistoryItem[];
}): Promise<PdfChatResult> {
  const ai = getGeminiClient();
  const { question, docTitles, pages, extractedNotes, history = [] } = params;

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  const inventory = docTitles.length
    ? `Ausgewählte PDF-Dokumente des Nutzers: ${docTitles.map((t) => `"${t}"`).join(', ')}.`
    : 'Keine PDF-Dokumente angegeben.';

  parts.push({
    text:
      `${inventory}\n` +
      `Unten folgen die relevanten Auszüge und ggf. gescannte Seitenbilder aus den PDFs des Nutzers.`,
  });

  if (extractedNotes && extractedNotes.trim()) {
    parts.push({
      text: `--- BEREITS EXTRAHIERTE LEKTIONEN & VOKABELN AUS DIESEN PDFS ---\n${extractedNotes.trim().slice(0, 6000)}`,
    });
  }

  let imageCount = 0;
  for (const page of pages.slice(0, 24)) {
    const cleanText = (page.text || '').trim().slice(0, 4000);
    parts.push({
      text:
        `=== QUELLE: "${page.docTitle}" | SEITE ${page.pageNumber} ===\n` +
        (cleanText || '[Bild-/Scanseite – Inhalt bitte direkt aus dem angehängten Seitenbild ablesen]'),
    });
    if (page.imageBase64 && imageCount < 4) {
      imageCount += 1;
      parts.push({
        inlineData: {
          mimeType: page.mimeType || 'image/jpeg',
          data: page.imageBase64,
        },
      });
    }
  }

  const recentHistory = history.slice(-8);
  if (recentHistory.length > 0) {
    const formattedHistory = recentHistory
      .map((m) => `${m.role === 'user' ? 'Nutzer' : 'Assistent'}: ${m.content.slice(0, 1200)}`)
      .join('\n\n');
    parts.push({
      text: `--- BISHERIGER CHATVERLAUF ---\n${formattedHistory}`,
    });
  }

  parts.push({
    text: `--- AKTUELLE FRAGE DES NUTZERS ---\n${question.trim()}`,
  });

  const systemInstruction =
    'You are a precise, helpful study assistant that answers questions STRICTLY based on the PDF documents provided by the user.\n' +
    'CORE RULES:\n' +
    '1. Ground every factual claim strictly in the provided PDF excerpts, scanned page images, or extracted PDF notes. Do NOT invent or bring in external information that is not in the provided PDFs.\n' +
    '2. Reply in the EXACT same language as the user\'s question (e.g. English if asked in English, German if asked in German, Arabic if asked in Arabic).\n' +
    '3. Cite exact sources inline using the book title and page number, e.g. [Book Title, p. 12] or [Buchtitel, S. 12], and list every cited document & page in the `sources` array.\n' +
    '4. If the provided PDF pages do not contain enough information to answer the question, set `grounded` to false and honestly state that this was not found in the provided PDFs (and optionally suggest specifying a page number or uploading the relevant PDF).\n' +
    '5. When quoting Arabic text from the PDFs, preserve the Arabic script accurately (including harakat/vowels if shown).\n' +
    '6. Keep answers clear, structured, and easy to read with short paragraphs or bullet points when helpful.';

  const response = await callWithFallback(
    (model) =>
      ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction,
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: {
                type: Type.STRING,
                description:
                  'Clear, well-structured answer in the user language based strictly on the provided PDFs, with inline citations like [Title, p. X].',
              },
              grounded: {
                type: Type.BOOLEAN,
                description:
                  'True if the provided PDFs contained the information needed to answer; false if not found in the PDFs.',
              },
              sources: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    docTitle: { type: Type.STRING },
                    pageNumber: { type: Type.INTEGER },
                  },
                  required: ['docTitle', 'pageNumber'],
                },
                description: 'List of exact PDF titles and page numbers cited in the answer.',
              },
            },
            required: ['answer', 'grounded', 'sources'],
          },
        },
      }),
    32000
  );

  const rawText = (response.text || '').trim();
  const parsed = parseGeminiJson<{
    answer?: string;
    grounded?: boolean;
    sources?: Array<{ docTitle?: string; pageNumber?: number }>;
  }>(rawText, {});

  if (parsed.answer && typeof parsed.answer === 'string') {
    const dedupedSources: PdfChatSourceCitation[] = [];
    const seen = new Set<string>();
    for (const src of Array.isArray(parsed.sources) ? parsed.sources : []) {
      const docTitle = String(src?.docTitle || '').trim();
      const pageNumber = Number(src?.pageNumber) || 0;
      if (!docTitle || pageNumber <= 0) continue;
      const key = `${docTitle.toLowerCase()}#${pageNumber}`;
      if (seen.has(key)) continue;
      seen.add(key);
      dedupedSources.push({ docTitle, pageNumber });
    }
    return {
      answer: parsed.answer.trim(),
      grounded: parsed.grounded !== false,
      sources: dedupedSources,
    };
  }

  return {
    answer: rawText || 'Ich konnte aus den ausgewählten PDF-Seiten keine Antwort erzeugen.',
    grounded: true,
    sources: [],
  };
}

export interface ExtractedSiraStudioEvent {
  title: string;
  stage: string;
  yearLabel: string;
  place: string;
  summary: string;
  lifeLesson: string;
  people: string[];
  quranRef: string;
  arabicQuote: string;
  pageFrom: number;
  pageTo: number;
}

export interface ExtractedSiraStudioQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  pageNumber: number;
}

export interface ExtractedSiraStudioResult {
  chapterSummary: string;
  events: ExtractedSiraStudioEvent[];
  quiz: ExtractedSiraStudioQuiz[];
}

export async function extractSiraStudioWithGemini(
  bookTitle: string,
  bookAuthor: string,
  pages: PdfPageInput[]
): Promise<ExtractedSiraStudioResult> {
  const ai = getGeminiClient();
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  parts.push({
    text:
      `Du bist ein erfahrener Sīra-Lehrer und Lern-Designer. Verwandle die folgenden Seiten aus einem Sīra-PDF in ein interaktives, tiefgehendes Lern-Erlebnis (viel nützlicher als bloßes PDF-Lesen).\n` +
      `Buchtitel: "${bookTitle}" · Autor: "${bookAuthor || 'Nicht angegeben'}".\n\n` +
      `AUFGABEN:\n` +
      `1. Extrahiere alle historischen Ereignisse / Stationen aus den gezeigten Seiten als strukturierte \`events\`:\n` +
      `   - title: prägnanter deutscher Titel des Ereignisses.\n` +
      `   - stage: ordne es EXAKT einer dieser 10 Lebensphasen zu: "1. Vor der Geburt", "2. Geburt und Kindheit", "3. Jugend", "4. Beginn der Offenbarung", "5. Die mekkanische Periode", "6. Die Auswanderung, Hijra", "7. Die medinensische Periode", "8. Wichtige Ereignisse und Feldzüge", "9. Die letzten Lebensjahre", "10. Der Tod des Propheten ﷺ".\n` +
      `   - yearLabel: historische Zeitangabe laut PDF (z. B. "ca. 610 n. Chr.", "1 n. H. (622 n. Chr.)", "2 n. H.") oder "Laut Kontext".\n` +
      `   - place: genauer Schauplatz (z. B. "Mekka", "Höhle Ḥirāʾ", "Ṭāʾif", "Medina", "Badr", "Uḥud").\n` +
      `   - summary: klare, lebendige Zusammenfassung des Geschehens auf Deutsch (2–4 Sätze, leicht merkbar, streng quellengetreu aus dem PDF).\n` +
      `   - lifeLesson: eine konkrete, inspirierende Lebenslehre (ʿIbra) für den heutigen Alltag, abgeleitet aus genau diesem Ereignis (1–2 Sätze).\n` +
      `   - people: Liste aller wichtigen beteiligten Personen (z. B. ["Prophet Muḥammad ﷺ", "Abū Bakr aṣ-Ṣiddīq", "Khadīja bint Khuwaylid"]).\n` +
      `   - quranRef: falls ein Qurʾān-Vers im PDF erwähnt oder direkt verbunden ist, gib ihn im Format "Sura:Aya" an (z. B. "9:40" oder "96:1"), sonst "".\n` +
      `   - arabicQuote: kurzes arabisches Zitat/Schlüsselbegriff falls im PDF vorhanden, sonst "".\n` +
      `   - pageFrom / pageTo: EXAKTE Seitenzahlen aus den unten genannten Seiten.\n` +
      `2. Erstelle 2–5 gezielte Verständnis- & Chronologie-Quizfragen (\`quiz\`) direkt aus dem Inhalt dieser PDF-Seiten:\n` +
      `   - Jede Frage hat genau 4 plausible deutsche Antwortmöglichkeiten (\`options\`), \`correctIndex\` (0–3), eine kurze Begründung (\`explanation\`) und die exakte \`pageNumber\`.\n` +
      `WICHTIG: Arbeite streng quellengetreu anhand der Seiten (inkl. gescannter Seitenbilder). Wenn die Seiten nur Titelblatt/Inhaltsverzeichnis enthalten, gib leere Arrays zurück.`,
  });

  for (const page of pages) {
    const textPreview = (page.text || '').trim().slice(0, 6500);
    parts.push({
      text: `--- SEITE ${page.pageNumber} ---\n${textPreview || '[Scan/Bildseite – bitte Seitenbild vollständig auslesen]'}`,
    });
    if (page.imageBase64) {
      parts.push({
        inlineData: {
          mimeType: page.mimeType || 'image/jpeg',
          data: page.imageBase64,
        },
      });
    }
  }

  const response = await callWithFallback(
    (model) =>
      ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              chapterSummary: {
                type: Type.STRING,
                description: 'Kurze deutsche Gesamtübersicht der verarbeiteten Sīra-Seiten.',
              },
              events: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    stage: { type: Type.STRING },
                    yearLabel: { type: Type.STRING },
                    place: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    lifeLesson: { type: Type.STRING },
                    people: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    quranRef: { type: Type.STRING },
                    arabicQuote: { type: Type.STRING },
                    pageFrom: { type: Type.INTEGER },
                    pageTo: { type: Type.INTEGER },
                  },
                  required: [
                    'title',
                    'stage',
                    'yearLabel',
                    'place',
                    'summary',
                    'lifeLesson',
                    'people',
                    'quranRef',
                    'arabicQuote',
                    'pageFrom',
                    'pageTo',
                  ],
                },
              },
              quiz: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                    pageNumber: { type: Type.INTEGER },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation', 'pageNumber'],
                },
              },
            },
            required: ['chapterSummary', 'events', 'quiz'],
          },
        },
      }),
    35000
  );

  const parsed = parseGeminiJson<Partial<ExtractedSiraStudioResult>>(response.text, {});
  return {
    chapterSummary: String(parsed.chapterSummary || '').trim(),
    events: Array.isArray(parsed.events) ? parsed.events : [],
    quiz: Array.isArray(parsed.quiz)
      ? parsed.quiz.filter(
          (q) =>
            q &&
            typeof q.question === 'string' &&
            Array.isArray(q.options) &&
            q.options.length >= 2
        )
      : [],
  };
}




