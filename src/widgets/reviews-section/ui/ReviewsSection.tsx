"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Button } from "@/src/shared/ui/button";
import { ReviewForm, type NewReview } from "@/src/features/submit-review";
import { ClientAdminNavigation } from "@/src/features/manage-clients";
import masterPortrait from "@/src/photo/photo_2026-11-03_11-33-15.jpg";
import { deleteReview, getReviewStorageMode, getReviews, saveReview, setReviewStatus, type Review } from "./reviewsRepository";
import { VisitStats } from "./VisitStats";
import styles from "./ReviewsSection.module.scss";

type ReviewsSectionProps = {
  mode?: "public" | "admin";
};

export function ReviewsSection({ mode = "public" }: ReviewsSectionProps) {
  const isAdmin = mode === "admin";
  const [reviews, setReviews] = useState<Review[]>([]);
  const localPhotoUrls = useRef(new Set<string>());
  const publishedCarouselRef = useRef<HTMLDivElement>(null);
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const storageMode = getReviewStorageMode();

  const refresh = useCallback(async () => {
    try {
      const loadedReviews = await getReviews(isAdmin);
      localPhotoUrls.current.forEach((url) => URL.revokeObjectURL(url));
      localPhotoUrls.current = new Set(loadedReviews.flatMap((review) =>
        review.storage === "local" ? [review.photoUrl, review.videoUrl].filter((url): url is string => Boolean(url)) : [],
      ));
      setReviews(loadedReviews);
      setStorageError(false);
    } catch {
      setStorageError(true);
    } finally {
      setLoaded(true);
    }
  }, [isAdmin]);

  useEffect(() => {
    const refreshId = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(refreshId);
  }, [refresh]);

  useEffect(() => () => {
    localPhotoUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    if (!selectedReview) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedReview(null);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedReview]);

  useEffect(() => {
    if (!selectedReview) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [selectedReview]);

  function openReview(review: Review) {
    setSelectedReview(review);
  }

  async function submitReview(review: NewReview): Promise<"local" | "cloud"> {
    const mode = await saveReview(review);
    await refresh();
    return mode;
  }

  async function moderate(review: Review, status: Review["status"]) {
    await setReviewStatus(review, status);
    await refresh();
  }

  async function removeReview(review: Review) {
    await deleteReview(review);
    await refresh();
  }

  const published = useMemo(() => reviews.filter((review) => review.status === "approved"), [reviews]);
  const pending = useMemo(() => reviews.filter((review) => review.status === "pending"), [reviews]);
  const average = published.length
    ? (published.reduce((sum, review) => sum + review.rating, 0) / published.length).toFixed(1)
    : null;

  return (
    <main className={styles.page}>
      {isAdmin && <ClientAdminNavigation active="reviews" />}
      <section className={styles.profile} aria-labelledby="reviews-title">
        <div className={styles.masterPhoto}>
          <Image
            className={styles.masterPortrait}
            src={masterPortrait}
            alt="Владимир, мастер по установке и обслуживанию фильтров"
            fill
            sizes="(max-width: 650px) 220px, 220px"
            priority
          />
        </div>
        <div className={styles.profileCopy}>
          <p className={styles.eyebrow}>Лёгкая вода</p>
          <h1 className={styles.title} id="reviews-title">{isAdmin ? "Проверка отзывов" : "Отзывы клиентов"}</h1>
          <p className={styles.description}>
            {isAdmin
              ? "Здесь можно проверить новые отзывы и решить, какие из них опубликовать."
              : "Я Владимир — мастер по установке, обслуживанию и ремонту фильтров обратного осмоса. Буду благодарен, если вы поделитесь впечатлением о моей работе."}
          </p>
          {!isAdmin && <p className={styles.ratingSummary}>
              {average ? (
                <>
                  <strong className={styles.averageValue}>{average}</strong>
                  <span className={styles.averageStars} aria-label={`${average} из 10 звёзд`}>{"★".repeat(10)}</span>
                  <span className={styles.reviewCount}>{published.length} {published.length === 1 ? "отзыв" : published.length < 5 ? "отзыва" : "отзывов"}</span>
                </>
              ) : "Пока нет опубликованных оценок"}
            </p>}
        </div>
      </section>

      {isAdmin ? (
        <div className={styles.localNotice} role="note">
          {storageMode === "local"
            ? "Локальный тестовый режим: отзывы доступны только в этом браузере и на этом устройстве."
            : "Ты вошёл в режим администратора. Изменения отзывов сохраняются в общей базе сайта."}
        </div>
      ) : (
        <div className={styles.localNotice}>
          {storageMode === "local"
            ? "Тестовый режим: отзыв сохранится только в этом браузере. Для реальных отзывов подключи Supabase."
            : "Отзывы публикуются после проверки. Регистрация для отправки отзыва не нужна."}
        </div>
      )}

      {isAdmin && <VisitStats />}

      <div className={styles.content}>
        {!isAdmin && <ReviewForm onSubmit={submitReview} />}
        <section className={styles.published} aria-labelledby="published-title">
          {!isAdmin && <p className={styles.eyebrow}>Ваши впечатления помогают другим</p>}
          {isAdmin ? (
            <div className={styles.queueHeader}>
              <h2 className={styles.publishedTitle} id="published-title">Ожидают проверки ({pending.length})</h2>
              <Button variant="text" onClick={() => void refresh()}>Обновить</Button>
            </div>
          ) : (
            <h2 className={styles.publishedTitle} id="published-title">Отзывы о работе</h2>
          )}
          {storageError && <p className={styles.emptyState} role="alert">Не удалось загрузить отзывы. Проверь настройки Supabase и подключение к интернету.</p>}
          {!loaded && <p className={styles.emptyState}>Загружаем сохранённые отзывы…</p>}
          {loaded && (isAdmin ? pending.length === 0 : published.length === 0) && !storageError && (
            <p className={styles.emptyState}>{isAdmin ? "Новых отзывов на проверку нет." : "Одобренные отзывы появятся здесь."}</p>
          )}
          {!isAdmin && published.length > 1 && <div className={styles.carouselControls} aria-label="Управление каруселью отзывов">
            <Button className={styles.carouselControl} variant="secondary" aria-label="Предыдущие отзывы" aria-controls="published-reviews-carousel" onClick={() => publishedCarouselRef.current?.scrollBy({ left: -230, behavior: "smooth" })}>←</Button>
            <Button className={styles.carouselControl} variant="secondary" aria-label="Следующие отзывы" aria-controls="published-reviews-carousel" onClick={() => publishedCarouselRef.current?.scrollBy({ left: 230, behavior: "smooth" })}>→</Button>
          </div>}
          <div id={!isAdmin ? "published-reviews-carousel" : undefined} ref={!isAdmin ? publishedCarouselRef : undefined} className={`${styles.reviewList} ${!isAdmin ? styles.carouselList : ""}`} role={!isAdmin ? "region" : undefined} aria-roledescription={!isAdmin ? "карусель" : undefined} aria-label={!isAdmin ? "Опубликованные отзывы" : undefined}>
            {(isAdmin ? pending : published).map((review) => (
              <article className={styles.reviewCard} key={review.id} role="button" tabIndex={0} onClick={() => openReview(review)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openReview(review); } }} aria-label={`Подробнее об отзыве: ${review.authorName}`}>
                <div className={styles.reviewHeading}>
                  <h3>{review.authorName}</h3>
                  <span className={styles.reviewStars} aria-label={`${review.rating} из 10 звёзд`}>{"★".repeat(review.rating)}{"☆".repeat(10 - review.rating)}</span>
                </div>
                <time className={styles.reviewDate} dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString("ru-RU")}</time>
                <p className={styles.reviewComment}>{review.comment}</p>
                {review.photoUrl && <div className={styles.photoButton}><img className={styles.reviewPhoto} src={review.photoUrl} alt={`Фото к отзыву ${review.authorName}`} /></div>}
                {review.videoUrl && <div className={styles.photoButton}><video className={styles.reviewVideo} src={review.videoUrl} preload="metadata" muted aria-label={`Видео к отзыву ${review.authorName}`} /></div>}
                {isAdmin && <div className={styles.actions}>
                  <Button className={styles.reviewAction} variant="secondary" onClick={(event) => { event.stopPropagation(); void moderate(review, "approved"); }}>Опубликовать</Button>
                  <Button className={styles.reviewAction} variant="text" onClick={(event) => { event.stopPropagation(); void removeReview(review); }}>Удалить</Button>
                </div>}
              </article>
            ))}
          </div>

          {isAdmin && <section className={styles.moderation} aria-labelledby="published-admin-title">
            <h2 className={styles.publishedTitle} id="published-admin-title">Опубликованные отзывы ({published.length})</h2>
            {loaded && published.length === 0 && <p className={styles.emptyState}>Пока нет опубликованных отзывов.</p>}
            <div className={styles.reviewList}>
              {published.map((review) => (
                <article className={styles.reviewCard} key={review.id} role="button" tabIndex={0} onClick={() => openReview(review)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openReview(review); } }} aria-label={`Подробнее об отзыве: ${review.authorName}`}>
                  <div className={styles.reviewHeading}>
                    <h3>{review.authorName}</h3>
                    <span className={styles.reviewStars} aria-label={`${review.rating} из 10 звёзд`}>{"★".repeat(review.rating)}{"☆".repeat(10 - review.rating)}</span>
                  </div>
                  <time className={styles.reviewDate} dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString("ru-RU")}</time>
                  <p className={styles.reviewComment}>{review.comment}</p>
                  {review.photoUrl && <div className={styles.photoButton}><img className={styles.reviewPhoto} src={review.photoUrl} alt={`Фото к отзыву ${review.authorName}`} /></div>}
                  {review.videoUrl && <div className={styles.photoButton}><video className={styles.reviewVideo} src={review.videoUrl} preload="metadata" muted aria-label={`Видео к отзыву ${review.authorName}`} /></div>}
                  <Button className={styles.reviewAction} variant="text" onClick={(event) => { event.stopPropagation(); void removeReview(review); }}>Снять с публикации</Button>
                </article>
              ))}
            </div>
          </section>}
        </section>
      </div>
      {selectedReview && (
        <div className={styles.reviewDialogBackdrop} role="presentation" onClick={() => setSelectedReview(null)}>
          <section className={styles.reviewDialog} role="dialog" aria-modal="true" aria-labelledby="review-dialog-title" onClick={(event) => event.stopPropagation()}>
            <button className={styles.photoClose} type="button" aria-label="Закрыть отзыв" onClick={() => setSelectedReview(null)}>×</button>
            <h2 className={styles.dialogTitle} id="review-dialog-title">Отзыв {selectedReview.authorName}</h2>
            <p className={styles.dialogRating} aria-label={`Оценка ${selectedReview.rating} из 10`}>{"★".repeat(selectedReview.rating)}{"☆".repeat(10 - selectedReview.rating)} <span>{selectedReview.rating}/10</span></p>
            <time className={styles.reviewDate} dateTime={selectedReview.createdAt}>{new Date(selectedReview.createdAt).toLocaleDateString("ru-RU")}</time>
            {isAdmin && <p className={styles.dialogStatus}>Статус: {selectedReview.status === "pending" ? "ожидает проверки" : "опубликован"}</p>}
            <p className={styles.dialogComment}>{selectedReview.comment}</p>
            {selectedReview.photoUrl && <img className={styles.dialogPhoto} src={selectedReview.photoUrl} alt={`Фото к отзыву ${selectedReview.authorName}`} />}
            {selectedReview.videoUrl && <video className={styles.dialogPhoto} src={selectedReview.videoUrl} controls playsInline preload="metadata" aria-label={`Видео к отзыву ${selectedReview.authorName}`} />}
          </section>
        </div>
      )}
    </main>
  );
}
