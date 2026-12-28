import { useEffect, useMemo, useState } from 'react';
import Home from './components/Home.jsx';
import Quiz from './components/Quiz.jsx';
import TitleIndex from './components/TitleIndex.jsx';
import Subjects from './components/Subjects.jsx';
import Prapti from './components/Prapti.jsx';
import Admin, { baseId } from './components/Admin.jsx';
import Pravachan from './components/Pravachan.jsx';
import Adhiveshan from './components/Adhiveshan.jsx';
import PrasangPage from './components/PrasangPage.jsx';
import LivePlay from './components/LivePlay.jsx';
import Videos from './components/Videos.jsx';
import Sankali from './components/Sankali.jsx';
import Psm from './components/Psm.jsx';
import Saar from './components/Saar.jsx';
import AdminTabs from './components/AdminTabs.jsx';
import HighlightsPage, { HighlightBar } from './components/Highlights.jsx';
import { buildCustomQuizzes } from './customQuizzes.js';
import { isAdminUnlocked } from './storage.js';
import { PickBar } from './components/PickBox.jsx';
import { CODE_HASH } from './components/Admin.jsx';
import { getTheme, setTheme, getLang, setLang } from './storage.js';
import { LangContext, makeT } from './i18n.js';

// Hash routes: (no hash) → prapti   #/  #/home/titles  #/home/topics  #/home/study  #/home/subject  #/quiz/<id>  #/practice/<sectionId|all>  #/titles
//              #/sankali[/<themeId>] (Vachanamrut Sankali)
//              #/subjects  #/subjects/<subjectId>  #/subject-quiz/<subjectId>  #/title-mix (20 random titles, all sections)  #/prasang-mix[/<categoryId>] (25 random prasang questions)  #/granth-mix[/yg,sp,sd] (25 random questions from the picked books)
//              #/prapti  #/prapti/<from yyyy-mm-dd>   (પ્રાપ્તિનો વિચાર section, one tab per date range)
//              #/enabledisablequizes   (hidden admin page: quiz visibility, behind an access code)
//              #/pravachan[/<id>[/<itemKey>]]   (pravachan library, linked only from the admin page)
//              #/live   (join a live game as a player; hosting is an admin tab)
//              #/videos[/<view>[/<key>]]   (આશીર્વાદ વિડિયો section: Guruhari Ashirwad playlist by subject etc.)
//              #/adhiveshan[/<n>]   (અધિવેશન પ્રસંગ section: 100 Satsang Prasang, gu/en)
//              #/prasang   (પ્રસંગ page: prasangs added from photos on the admin page)
//              #/saar   (વચનામૃત સાર section: subjects of each Vachanamrut with short answers)
//              #/psm[/<part>-<n> | /topic/<topicId> | /touching]   (PSM જીવનચરિત્ર section: prasangs by topic)
//              #/highlights   (text the reader highlighted, kept in this browser)
//              #/prapti/build   (admin: make the next પ્રાપ્તિનો વિચાર range from site prasangs)
const ADMIN = 'enabledisablequizes';
const ADMIN_TABS = ['create', 'host', 'suggestions', 'prashna', 'add-prasang', 'builder', 'shastra'];

// While the admin is unlocked, show the admin prefix on every page's address. replaceState
// fires no hashchange and adds no history entry, so links and Back work as before.
function keepAdminUrl() {
  const { hash } = window.location;
  if (!isAdminUnlocked(CODE_HASH) || hash.startsWith(`#/${ADMIN}`)) return;
  const path = hash.replace(/^#\/?/, '') || 'prapti';
  window.history.replaceState(window.history.state, '', `#/${ADMIN}/${path}`);
}

function parseHash() {
  // The site root, with or without #/, lands on પ્રાપ્તિનો વિચાર; the quiz home is #/home
  if (['', '/'].includes(window.location.hash.replace(/^#/, ''))) return { page: 'prapti', arg: null, arg2: null };
  let parts = window.location.hash.replace(/^#\/?/, '').split('/');
  // In an admin session every page sits under #/enabledisablequizes/<page>; only the names
  // in ADMIN_TABS are admin tabs, anything else there is the site page itself
  if (parts[0] === ADMIN && parts[1] && !ADMIN_TABS.includes(parts[1])) parts = parts.slice(1);
  return { page: parts[0] || 'home', arg: parts[1] || null, arg2: parts[2] || null };
}

export function navigate(path) {
  window.location.hash = path;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Header sections other than the quiz one
const OTHER_SECTIONS = ['prapti', 'saar', 'adhiveshan', 'prasang', 'psm', 'videos', 'highlights'];

// Each language has its own generated data file
const DATA_URL = { gu: '/data/quizzes.json', en: '/data/quizzes.en.json' };
// Pages that don't use the quiz data: they render at once, and the quiz file is only
// downloaded when a page that needs it is first opened
const NO_DATA_PAGES = ['prapti', 'adhiveshan', 'psm', 'pravachan', 'live', 'prasang'];

export default function App() {
  const [lang, setLangState] = useState(() => getLang());
  const [rawData, setData] = useState(null);
  const [error, setError] = useState(null);
  const [route, setRoute] = useState(parseHash);
  const [theme, setThemeState] = useState(() => getTheme());
  const [practiceKey, setPracticeKey] = useState(0);
  const [prapti, setPrapti] = useState(null);
  // Quiz visibility set on the admin page; hidden quizzes are dropped everywhere
  const [quizConfig, setQuizConfig] = useState(null);

  useEffect(() => {
    fetch('/data/quiz-config.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : {}))
      .then((c) => setQuizConfig({ disabled: c.disabled || [], custom: c.custom || [] }))
      .catch(() => setQuizConfig({ disabled: [], custom: [] }));
  }, []);

  // Once a page needs the quiz data (or prapti.json) it stays loaded
  const needsData = !NO_DATA_PAGES.includes(route.page);
  const [wantData, setWantData] = useState(needsData);
  if (needsData && !wantData) setWantData(true);
  const [wantPrapti, setWantPrapti] = useState(route.page === 'prapti');
  if (route.page === 'prapti' && !wantPrapti) setWantPrapti(true);

  // Daily પ્રાપ્તિનો વિચાર content is language-independent (Gujarati), loaded once when first opened
  useEffect(() => {
    if (!wantPrapti) return;
    fetch('/data/prapti.json')
      .then((r) => (r.ok ? r.json() : null))
      .then(setPrapti)
      .catch(() => setPrapti({ days: [] }));
  }, [wantPrapti]);
  // All quizzes incl. admin-made custom ones (quiz-config.json `custom`), then the
  // visible subset everything else uses
  const fullData = useMemo(() => {
    if (!rawData || !quizConfig) return null;
    return { ...rawData, quizzes: [...rawData.quizzes, ...buildCustomQuizzes(rawData.quizzes, quizConfig.custom, lang)] };
  }, [rawData, quizConfig, lang]);
  const data = useMemo(() => {
    if (!fullData) return null;
    const hidden = new Set(quizConfig.disabled);
    return { ...fullData, quizzes: fullData.quizzes.filter((q) => !hidden.has(baseId(q.id))) };
  }, [fullData, quizConfig]);
  const L = useMemo(() => makeT(lang), [lang]);
  const { t } = L;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = makeT(lang).t('appName');
  }, [lang]);

  useEffect(() => {
    if (!wantData) return;
    let cancelled = false;
    setData(null);
    setError(null);
    // Adhiveshan prasang quizzes and Yogi Gita / Shikshapatri / Satsang Diksha quizzes are
    // Gujarati only and live in their own files
    const own = (file) => (lang === 'gu' ? fetch(file).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null));
    const extra = own('/data/adhiveshan-quiz.json');
    const extra2 = own('/data/granth-quiz.json');
    fetch(DATA_URL[lang])
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(async (d) => {
        const x = await extra;
        const g = await extra2;
        let out = d;
        if (x?.quizzes?.length) out = { ...out, quizzes: [...out.quizzes, ...x.quizzes], epics: { ...out.epics, prasang: x.epic } };
        if (g?.quizzes?.length) out = { ...out, quizzes: [...out.quizzes, ...g.quizzes], epics: { ...out.epics, granth: g.epic } };
        return out;
      })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [lang, wantData]);

  useEffect(() => {
    keepAdminUrl();
  }, [route]);

  useEffect(() => {
    let prev = parseHash();
    const onHash = () => {
      const next = parseHash();
      // Switching between the Home tabs (knowledge/titles/topics/study) keeps the scroll
      // position so the quiz cards stay in view; any other navigation starts at the top.
      if (!(prev.page === 'home' && next.page === 'home')) window.scrollTo({ top: 0 });
      prev = next;
      setRoute(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
  }, [theme]);

  const toggleTheme = () => {
    const isDark =
      theme === 'dark' || (!theme && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const next = isDark ? 'light' : 'dark';
    setThemeState(next);
    setTheme(next);
  };

  const toggleLang = () => {
    const next = lang === 'gu' ? 'en' : 'gu';
    // Quiz ids differ per language, so leave a running quiz for the home page
    if (route.page === 'quiz') navigate('/home');
    setLangState(next);
    setLang(next);
  };

  // Random practice quiz: 20 questions from a section, a subject, or everything
  const practiceQuiz = useMemo(() => {
    if (!data) return null;
    if (route.page === 'subject-quiz') {
      // Subject quiz: questions about the Vachanamrut tagged with this subject.
      // Date/asker questions are left out since they don't test the subject.
      const subject = (data.subjects || []).find((s) => s.id === route.arg);
      if (!subject) return null;
      const inSubject = new Set(subject.vachnos);
      const pool = data.quizzes
        .filter((q) => !['titles', 'subject', 'custom', 'ramayan', 'mahabharat', 'prasang', 'granth'].includes(q.kind))
        .flatMap((q) => q.questions)
        .filter((q) => inSubject.has(q.vachno) && !['date', 'asker'].includes(q.type));
      if (!pool.length) return null;
      return {
        id: `practice-subject-${subject.id}`,
        title: t('subjectQuizTitle', { s: subject.name }),
        back: `#/subjects/${subject.id}`,
        questions: shuffle(pool).slice(0, 20),
      };
    }
    if (route.page === 'prasang-mix') {
      // Random mix of Adhiveshan prasang questions: 25 from every category (or from the
      // category in route.arg); a new set each time; unscored like practice
      const part = data.epics?.prasang?.parts.find((p) => p.id === route.arg);
      const byId = new Map();
      for (const q of data.quizzes.filter((x) => x.kind === 'prasang' && (!part || x.section === part.id))) {
        for (const x of q.questions) byId.set(x.id, x);
      }
      if (!byId.size) return null;
      return {
        id: 'practice-prasang-mix',
        kind: 'prasang',
        title: part ? `${part.name} — ${t('prasangMixTitle')}` : t('prasangMixTitle'),
        back: '#/home/prasang',
        questions: shuffle([...byId.values()]).slice(0, 25),
      };
    }
    if (route.page === 'granth-mix') {
      // Random mix of Yogi Gita / Shikshapatri / Satsang Diksha questions from the books picked
      // on the quiz page (route.arg = comma list of book ids, none = all); unscored like practice
      const parts = data.epics?.granth?.parts || [];
      const want = new Set((route.arg || '').split(',').filter(Boolean));
      const chosen = parts.filter((p) => !want.size || want.has(p.id.replace(/^gr-/, '')));
      const byId = new Map();
      for (const q of data.quizzes.filter((x) => x.kind === 'granth' && chosen.some((p) => p.id === x.section))) {
        for (const x of q.questions) byId.set(x.id, x);
      }
      if (!byId.size) return null;
      return {
        id: 'practice-granth-mix',
        kind: 'granth',
        title: `${chosen.map((p) => p.name).join(' + ')} — ${t('granthMixTitle')}`,
        back: '#/home/granth',
        questions: shuffle([...byId.values()]).slice(0, 25),
      };
    }
    if (route.page === 'title-mix') {
      // Mixed title quiz: 20 random title questions across every section (only
      // from title quizzes that are switched on); unscored like practice.
      // Section and mixed title quizzes share questions, so dedupe by question id
      const byId = new Map();
      for (const q of data.quizzes.filter((x) => x.kind === 'titles')) for (const x of q.questions) byId.set(x.id, x);
      const pool = [...byId.values()];
      if (!pool.length) return null;
      return {
        id: 'practice-titles-mix',
        kind: 'titles',
        title: t('titleMixTitle'),
        questions: shuffle(pool).slice(0, 20),
      };
    }
    if (route.page !== 'practice') return null;
    const sec = data.sections.find((s) => s.id === route.arg);
    const pool = data.quizzes
      .filter((q) => !['titles', 'subject', 'custom', 'ramayan', 'mahabharat', 'prasang', 'granth'].includes(q.kind) && (!sec || q.section === sec.id))
      .flatMap((q) => q.questions);
    if (!pool.length) return null;
    return {
      id: `practice-${sec ? sec.id : 'all'}`,
      title: sec ? t('practiceSection', { s: sec.name }) : t('practiceAll'),
      questions: shuffle(pool).slice(0, 20),
    };
    // practiceKey forces a new random set on "play again"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, route.page, route.arg, practiceKey]);

  const notFound = (
    <div className="center-msg">
      {t('notFound')} <a href="#/home">{t('goHome')}</a>
    </div>
  );

  let content;
  if (route.page === 'prapti') {
    content = <Prapti prapti={prapti} date={route.arg} />;
  } else if (route.page === 'live') {
    content = <LivePlay />;
  } else if (route.page === 'adhiveshan') {
    content = <Adhiveshan n={route.arg} />;
  } else if (route.page === 'prasang') {
    content = <PrasangPage />;
  } else if (route.page === 'psm') {
    content = <Psm arg={route.arg} arg2={route.arg2} />;
  } else if (route.page === 'pravachan') {
    content = <Pravachan id={route.arg} itemKey={route.arg2} />;
  } else if (route.page === 'highlights') {
    content = <HighlightsPage />;
  } else if (error) {
    content = <div className="center-msg">{t('loadError', { e: error })}</div>;
  } else if (!data) {
    content = (
      <div className="center-msg">
        <div className="spinner" aria-hidden="true" />
        {t('loading')}
      </div>
    );
  } else if (route.page === 'enabledisablequizes') {
    content = <Admin key={lang} data={rawData} config={quizConfig} onSaved={setQuizConfig} tab={route.arg} />;
  } else if (route.page === 'videos') {
    content = <Videos data={data} view={route.arg} sel={route.arg2} />;
  } else if (route.page === 'saar') {
    content = <Saar data={data} />;
  } else if (route.page === 'quiz') {
    // While the admin page is unlocked, hidden quizzes open too (preview before enabling)
    const quiz =
      data.quizzes.find((q) => q.id === route.arg) ||
      (isAdminUnlocked(CODE_HASH) ? fullData.quizzes.find((q) => q.id === route.arg) : null);
    content = quiz ? <Quiz key={quiz.id} quiz={quiz} data={data} /> : notFound;
  } else if (route.page === 'sankali') {
    content = <Sankali data={data} themeId={route.arg} />;
  } else if (route.page === 'subjects') {
    content = <Subjects data={data} subjectId={route.arg} />;
  } else if (['practice', 'subject-quiz', 'title-mix', 'prasang-mix', 'granth-mix'].includes(route.page)) {
    content = practiceQuiz ? (
      <Quiz
        key={`${lang}-${practiceQuiz.id}-${practiceKey}`}
        quiz={practiceQuiz}
        data={data}
        onNewSet={() => setPracticeKey((k) => k + 1)}
      />
    ) : (
      notFound
    );
  } else if (route.page === 'titles') {
    content = <TitleIndex data={data} />;
  } else {
    content = <Home key={lang} data={data} mode={['titles', 'topics', 'study', 'subject', 'custom', 'ramayan', 'mahabharat', 'prasang', 'granth'].includes(route.arg) ? route.arg : 'quiz'} />;
  }

  return (
    <LangContext.Provider value={L}>
      <div className="app">
        <header className="topbar">
          <a href="#/prapti" className="brand" aria-label={t('appHome')}>
            <span className="brand-mark">{lang === 'gu' ? 'અ' : 'A'}</span>
            <span className="brand-text">
              <strong>{t('appName')}</strong>
              <small>{t('appAlt')}</small>
            </span>
          </a>
          <nav className="topnav">
            {/* Sections: Vachanamrut Quiz, પ્રાપ્તિનો વિચાર, અધિવેશન પ્રસંગ, PSM જીવનચરિત્ર, આશીર્વાદ વિડિયો */}
            <span className="sections" role="tablist" aria-label={t('sectionsLabel')}>
              <a href="#/prapti" className={route.page === 'prapti' ? 'section on' : 'section'}>{t('sectionPrapti')}</a>
              <a href="#/home" className={!OTHER_SECTIONS.includes(route.page) ? 'section on' : 'section'}>{t('sectionQuiz')}</a>
              <a href="#/saar" className={route.page === 'saar' ? 'section on' : 'section'}>{t('sectionSaar')}</a>
              <a href="#/prasang" className={['prasang', 'adhiveshan'].includes(route.page) ? 'section on' : 'section'}>{t('sectionPrasang')}</a>
              <a href="#/psm" className={route.page === 'psm' ? 'section on' : 'section'}>{t('sectionPsm')}</a>
              <a href="#/videos" className={route.page === 'videos' ? 'section on' : 'section'}>{t('sectionVideos')}</a>
            </span>
            {!OTHER_SECTIONS.includes(route.page) && (
              <>
                <a href="#/home" className={route.page === 'home' ? 'active' : ''}>{t('navQuiz')}</a>
                <a href="#/subjects" className={route.page === 'subjects' ? 'active' : ''}>{t('navSubjects')}</a>
                <a href="#/sankali" className={route.page === 'sankali' ? 'active' : ''}>{t('navSankali')}</a>
                <a href="#/titles" className={route.page === 'titles' ? 'active' : ''}>{t('navTitles')}</a>
              </>
            )}
            <a href="#/highlights" className={route.page === 'highlights' ? 'icon-btn on' : 'icon-btn'} aria-label={t('hlTitle')} title={t('hlTitle')}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path fill="currentColor" d="M15.2 3.4 20.6 8.8 11 18.4l-5.4-5.4 9.6-9.6zM4.9 13.7l5.4 5.4-1.6 1.6H3.3v-5.4l1.6-1.6zM3 22h18v-1.5H3V22z" />
              </svg>
            </a>
            <button
              className="lang-btn"
              onClick={toggleLang}
              aria-label={t('langSwitchLabel')}
              title={t('langSwitchLabel')}
            >
              {t('langSwitch')}
            </button>
            <button className="icon-btn" onClick={toggleTheme} aria-label={t('theme')} title={t('theme')}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z"
                />
              </svg>
            </button>
          </nav>
        </header>
        <main className="container">
          {/* In an admin session the admin tabs stay on top of every site page too
              (the admin and library pages draw their own) */}
          {isAdminUnlocked(CODE_HASH) && !['enabledisablequizes', 'pravachan', 'quiz', 'live'].includes(route.page) && (
            <AdminTabs active={null} />
          )}
          {content}
        </main>
        <PickBar page={route.page} arg={route.arg} />
        <HighlightBar />
        <footer className="footer">
          {t('footerSource')}{' '}
          <a href="https://www.anirdesh.com/vachanamrut/" target="_blank" rel="noreferrer">
            anirdesh.com
          </a>{' '}
          · {t('footerJai')}
          <div className="footer-credit">Developed by Sanjay Patel (Toronto)</div>
        </footer>
      </div>
    </LangContext.Provider>
  );
}
