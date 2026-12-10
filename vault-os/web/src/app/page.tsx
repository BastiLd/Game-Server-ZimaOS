import { de } from '@/i18n/de';
import styles from './page.module.css';

// Stage 0 placeholder: proves that the build, the fonts and the theme
// attribute work. Stage 2 replaces it with boot, login and desktop.
export default function StartPage() {
  const t = de.start;
  return (
    <main className={styles.stage}>
      <section className={styles.card} aria-labelledby="start-title">
        <h1 id="start-title" className={styles.title}>
          {t.title}
        </h1>
        <div className={styles.body}>
          <p>{t.subtitle}</p>
          <p>{t.version}</p>
          <p>{t.foundation}</p>
          <dl className={styles.samples} aria-label={t.fonts}>
            <dt>{t.fontUi}</dt>
            <dd style={{ fontFamily: 'var(--font-ui)' }}>{t.sample}</dd>
            <dt>{t.fontDoc}</dt>
            <dd style={{ fontFamily: 'var(--font-doc)' }}>{t.sample}</dd>
            <dt>{t.fontMono}</dt>
            <dd style={{ fontFamily: 'var(--font-mono)', fontSize: '1.3em' }}>{t.sample}</dd>
            <dt>{t.fontNote}</dt>
            <dd style={{ fontFamily: 'var(--font-note)', fontSize: '1.5em' }}>{t.sample}</dd>
          </dl>
        </div>
      </section>
    </main>
  );
}
