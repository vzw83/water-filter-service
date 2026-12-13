# Лёгкая вода

Сайт услуг по подбору, установке, обслуживанию и ремонту фильтров обратного осмоса. Приложение построено на Next.js App Router, React, TypeScript, CSS Modules и Sass (SCSS).

## Требования

- Node.js 22
- npm

## Локальный запуск

```bash
npm ci
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000).

Для подключения общей базы скопируйте `.env.example` в `.env.local` и укажите значения `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Без настроенного Supabase отзывы работают в локальном режиме через IndexedDB и доступны только в текущем браузере.

Настройка Supabase, SQL-миграции, администратор и правила перенаправления описаны в [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md).

## Команды

| Команда | Назначение |
| --- | --- |
| `npm run dev` | Локальная разработка |
| `npm run lint` | Проверка ESLint |
| `npm run build` | Сборка обычного серверного режима Next.js |
| `npm start` | Запуск ранее собранного серверного режима |

Тестовый раннер в проекте пока не настроен.

## Маршруты

- `/` — главная
- `/services/[slug]` — страницы услуг
- `/prices` — прайс
- `/articles` — статьи
- `/reviews` — отзывы и форма отправки
- `/reviews/admin` — администрирование отзывов
- `/reviews/admin/reset-password` и `/reviews/admin/update-password` — восстановление пароля
- `/clients/admin` — общая база клиентов
- `/clients/admin/next-week` — согласование дат визитов, список ТО на следующую неделю и просроченные ТО; выгрузка расписания в `.xlsx`

## GitHub Pages

Workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) собирает и публикует статический сайт при push в `main` или вручную. Для этого режима задаётся `GITHUB_PAGES=true`; статические файлы попадают в `out/`, а сайт публикуется с `basePath` `/water-filter-service`.

В настройках GitHub Actions задайте `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY`, если сайт должен подключаться к Supabase. Эти значения доступны клиентскому коду; `service_role` и другие секретные ключи в сайт добавлять нельзя. Доступ к данным ограничивается политиками RLS.

## Документы

- [`TECHNOLOGIES.md`](./TECHNOLOGIES.md) — журнал используемых технологий
- [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md) — настройка базы, авторизации и GitHub Pages
