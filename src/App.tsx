import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarDays,
  Clock,
  Compass,
  FileText,
  Home,
  Library,
  MessageSquareText,
  Mic,
  Moon,
  MoreHorizontal,
  ScrollText,
  Settings,
  Sparkles,
  Sun,
  User,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { LaunchSplash } from './components/LaunchSplash';
import { MahabbaBrand } from './components/MahabbaBrand';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AuthProvider, useAuth } from './context/AuthContext';
import { HifzProvider, useHifz } from './context/HifzContext';
import type { ViewId } from './types/hifz';
import { AbfrageView } from './views/AbfrageView';
import { ArabicPdfView } from './views/ArabicPdfView';
import { FortschrittView } from './views/FortschrittView';
import { HeuteView } from './views/HeuteView';
import {
  AdhkarView,
  HadithView,
  ProphetsView,
  SahabaView,
  TajwidView,
} from './views/KnowledgeViews';
import { LibraryView } from './views/LibraryView';
import { MushafView } from './views/MushafView';
import { PdfChatView } from './views/PdfChatView';
import { PlanView } from './views/PlanView';
import { PrayerCalendarView } from './views/PrayerCalendarView';
import { SettingsView } from './views/SettingsView';
import { SiraStudioView } from './views/SiraStudioView';
import { TafsirView } from './views/TafsirView';

interface NavItem {
  id: ViewId;
  label: string;
  shortLabel?: string;
  icon: React.FC<{ size?: number; strokeWidth?: number }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Quran & Hifz',
    items: [
      { id: 'h', label: 'Heute', icon: Home },
      { id: 'm', label: 'Mushaf', icon: BookOpen },
      { id: 'w', label: 'Plan', icon: Calendar },
      { id: 'q', label: 'Abfrage', icon: Mic },
      { id: 'pt', label: 'Gebet & Hijri', icon: CalendarDays },
      { id: 'p', label: 'Fortschritt', icon: BarChart3 },
    ],
  },
  {
    title: 'Sprache & Wissen',
    items: [
      { id: 'a', label: 'Arabisch & PDF', shortLabel: 'Arabisch', icon: FileText },
      { id: 'chat', label: 'PDF-Chat', icon: MessageSquareText },
      { id: 't', label: 'Tafsīr', icon: BookMarked },
      { id: 'j', label: 'Tajwīd', icon: Volume2 },
      { id: 'd', label: 'Hadith', icon: ScrollText },
      { id: 'pr', label: 'Propheten', icon: Compass },
      { id: 'si', label: 'Sīra', icon: Clock },
      { id: 'sa', label: 'Ṣaḥāba', icon: Users },
    ],
  },
  {
    title: 'Weiteres',
    items: [
      { id: 'ad', label: 'Adhkār', icon: Sparkles },
      { id: 'li', label: 'Bibliothek', icon: Library },
      { id: 's', label: 'Einstellungen', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
const PRIMARY_MOBILE_IDS: ViewId[] = ['h', 'm', 'q', 'a'];
const PRIMARY_MOBILE_TABS: NavItem[] = PRIMARY_MOBILE_IDS.map(
  (id) => ALL_NAV_ITEMS.find((item) => item.id === id)!
);

const AppShell: React.FC = () => {
  const { user } = useAuth();
  const {
    view,
    setView,
    curPage,
    banner,
    setBanner,
    previewMode,
    cfg,
    updateCfg,
    loadingQuran,
  } = useHifz();

  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const isDark =
    cfg.preset === 'dunkel' ||
    cfg.preset === 'schwarz' ||
    cfg.preset === 'nachtblau';

  const toggleLightDark = () => {
    updateCfg((prev) => ({
      ...prev,
      preset: isDark ? 'hell' : 'dunkel',
      c: {},
    }));
  };

  const activeNav = ALL_NAV_ITEMS.find((item) => item.id === view);
  const isMoreActive = !PRIMARY_MOBILE_IDS.includes(view);

  const navigateTo = (id: ViewId) => {
    setView(id);
    setDrawerOpen(false);
  };

  return (
    <div className="hifz-shell">
      <LaunchSplash loading={loadingQuran} />
      {/* Desktop Left Sidebar Rail */}
      <aside className="hifz-sidebar" aria-label="Hauptnavigation">
        <button
          type="button"
          className="hifz-sidebar-brand"
          style={{ background: 'none', border: 0, cursor: 'pointer', textAlign: 'left' }}
          onClick={() => navigateTo('h')}
          aria-label="محبة Startseite"
        >
          <MahabbaBrand variant="sidebar" />
        </button>

        <nav style={{ flex: 1 }}>
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="hifz-sidebar-group">
              <div className="hifz-sidebar-group-title">{group.title}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`hifz-nav-item ${active ? 'on' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigateTo(item.id)}
                  >
                    <Icon size={17} strokeWidth={active ? 2.1 : 1.75} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div style={{ paddingTop: 8 }}>
          <PWAInstallButton compact />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="hifz-content-wrap">
        <header className="hifz-top">
          <div className="hifz-top-left">
            <button
              type="button"
              className="hifz-top-brand-mobile"
              style={{
                background: 'none',
                border: 0,
                padding: 0,
                cursor: 'pointer',
                display: undefined,
                alignItems: 'center',
                flexShrink: 0,
              }}
              onClick={() => navigateTo('h')}
              aria-label="محبة Startseite"
            >
              <MahabbaBrand variant="compact" />
            </button>
            <span className="hifz-top-brand-mobile hifz-top-divider" aria-hidden="true" />
            <span className="hifz-top-title">
              {activeNav?.label || 'محبة'}
            </span>
            {(view === 'm' || previewMode) && (
              <span className="hifz-top-sub">
                {view === 'm' ? `Seite ${curPage} / 604` : ''}
                {view === 'm' && previewMode ? ' · ' : ''}
                {previewMode ? 'Vorschau' : ''}
              </span>
            )}
          </div>

          <div className="hifz-top-actions">
            <button
              type="button"
              className="hifz-btn ghost icon-btn"
              onClick={toggleLightDark}
              title={isDark ? 'Helles Design' : 'Dunkles Design'}
              aria-label={isDark ? 'Helles Design' : 'Dunkles Design'}
            >
              {isDark ? <Sun size={18} strokeWidth={1.85} /> : <Moon size={18} strokeWidth={1.85} />}
            </button>

            <button
              type="button"
              className="hifz-btn sm"
              onClick={() => navigateTo('s')}
              title={user?.email || 'Konto & Synchronisation'}
            >
              <User size={15} strokeWidth={1.85} />
              <span>{user ? 'Konto' : 'Anmelden'}</span>
            </button>
          </div>
        </header>

        <main className="hifz-main">
          {banner && (
            <div className="hifz-ban" role="status">
              <span>{banner}</span>
              <button
                type="button"
                className="hifz-btn ghost icon-btn"
                style={{ width: 28, height: 28, minHeight: 28 }}
                onClick={() => setBanner('')}
                aria-label="Hinweis schließen"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {loadingQuran && (view === 'h' || view === 'm' || view === 'q' || view === 'p') ? (
            <div className="box">
              <div className="mu">Mushaf (604 Seiten) wird geladen…</div>
            </div>
          ) : (
            <>
              {view === 'h' && <HeuteView />}
              {view === 'm' && <MushafView />}
              {view === 'w' && <PlanView />}
              {view === 'q' && <AbfrageView />}
              {view === 'pt' && <PrayerCalendarView />}
              {view === 'p' && <FortschrittView />}
              {view === 'a' && <ArabicPdfView />}
              {view === 'chat' && <PdfChatView />}
              {view === 't' && <TafsirView />}
              {view === 'j' && <TajwidView />}
              {view === 'd' && <HadithView />}
              {view === 'pr' && <ProphetsView />}
              {view === 'si' && <SiraStudioView />}
              {view === 'sa' && <SahabaView />}
              {view === 'ad' && <AdhkarView />}
              {view === 'li' && <LibraryView />}
              {view === 's' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      <OfflineIndicator />
      <AudioPlayerBar />

      {/* Mobile 5-Tab Thumb-Zone Bottom Bar */}
      <nav className="hifz-tabs" aria-label="Mobile Navigation">
        {PRIMARY_MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = view === tab.id && !drawerOpen;
          return (
            <button
              key={tab.id}
              type="button"
              className={active ? 'on' : ''}
              aria-current={active ? 'page' : undefined}
              onClick={() => navigateTo(tab.id)}
            >
              <Icon size={20} strokeWidth={active ? 2.1 : 1.75} />
              <span>{tab.shortLabel || tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          className={drawerOpen || isMoreActive ? 'on' : ''}
          aria-expanded={drawerOpen}
          aria-controls="hifz-more-drawer"
          onClick={() => setDrawerOpen((prev) => !prev)}
        >
          <MoreHorizontal size={20} strokeWidth={drawerOpen || isMoreActive ? 2.1 : 1.75} />
          <span>Mehr</span>
        </button>
      </nav>

      {/* Mobile "Mehr" Bottom-Sheet Drawer */}
      {drawerOpen && (
        <div
          className="hifz-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Alle Bereiche"
          id="hifz-more-drawer"
          onClick={() => setDrawerOpen(false)}
        >
          <div className="hifz-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="hifz-drawer-handle" />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.02em' }}>
                Alle Bereiche
              </span>
              <button
                type="button"
                className="hifz-btn ghost icon-btn"
                onClick={() => setDrawerOpen(false)}
                aria-label="Menü schließen"
              >
                <X size={18} />
              </button>
            </div>

            {NAV_GROUPS.map((group) => (
              <div key={group.title} className="hifz-drawer-group">
                <div className="hifz-drawer-label">{group.title}</div>
                <div className="hifz-drawer-grid">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = view === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`hifz-drawer-item ${active ? 'on' : ''}`}
                        onClick={() => navigateTo(item.id)}
                      >
                        <Icon size={18} strokeWidth={active ? 2.1 : 1.75} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div style={{ marginTop: 8 }}>
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      message: error?.message || 'Unerwarteter Anzeigefehler.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="hifz-main" style={{ paddingTop: 48 }}>
          <div className="box">
            <div className="box-hd">
              <span>Ansicht konnte nicht geladen werden</span>
            </div>
            <div className="mu" style={{ marginBottom: 12 }}>
              {this.state.message}
            </div>
            <button
              type="button"
              className="hifz-btn sm pri"
              onClick={() => this.setState({ hasError: false, message: '' })}
            >
              Neu laden
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <HifzProvider>
          <AppShell />
        </HifzProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
};

export default App;
