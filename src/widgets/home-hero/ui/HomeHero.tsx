import Image from "next/image";
import { Button } from "@/src/shared/ui/button";
import { CONTACT_PHONE } from "@/src/shared/lib/contactLinks";
import logoMark from "@/src/photo/logo-mark.svg";
import styles from "./HomeHero.module.css";

export function HomeHero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.content}>
        <p className={styles.eyebrow}><span className={styles.eyebrowDot} />Фильтры обратного осмоса · Москва и область</p>
        <h1 className={styles.title} id="hero-title">
          Чистая вода дома.<br /><span>Фильтр под контролем.</span>
        </h1>
        <p className={styles.description}>
          Подберу и установлю систему обратного осмоса, проверю ваш фильтр или помогу с ремонтом. Напрямую общаетесь с мастером — от первого вопроса до результата.
        </p>
        <div className={styles.actions}>
          <Button as="link" variant="primary" className={styles.heroAction} href="/#contacts">
            Обсудить задачу <span aria-hidden="true">↗</span>
          </Button>
          <a className={styles.phoneLink} href={`tel:${CONTACT_PHONE}`}>Позвонить мастеру</a>
        </div>
        <div className={styles.trustRow}>
          <span><span className={styles.check} aria-hidden="true">✓</span>Подбор и установка</span>
          <span><span className={styles.check} aria-hidden="true">✓</span>Обслуживание и ремонт</span>
        </div>
      </div>

      <div className={styles.visual}>
        <div className={styles.visualGlow} />
        <div className={styles.waterOrb}>
          <Image className={styles.logoMark} src={logoMark} alt="" width={142} height={142} priority />
        </div>
        <span className={styles.visualLabel}>ЛЁГКАЯ ВОДА</span>
        <div className={styles.visualCaption}>
          <span className={styles.captionIcon} aria-hidden="true">⌁</span>
          <span><strong>Вода, которой доверяете</strong><small>Установка и забота о фильтре</small></span>
        </div>
        <div className={styles.coverageBadge}><span />Москва и Московская область</div>
      </div>
    </section>
  );
}
