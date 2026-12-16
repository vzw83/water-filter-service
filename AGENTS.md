<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Правила проекта

### Next.js и сборка

- Перед изменениями Next.js изучай руководство для установленной версии в `node_modules/next/dist/docs/`. В App Router `params` — асинхронный Promise: используй `await` или документированный React API.
- Конфигурация разделяет два режима. Без `GITHUB_PAGES=true` включены Cache Components и Partial Prefetching; сверяйся с их актуальными руководствами, особенно при добавлении динамических данных и Suspense-границ.
- Для GitHub Pages используется статический экспорт с `basePath: "/water-filter-service"` и `trailingSlash: true`. Динамические маршруты должны перечислять экспортируемые пути через `generateStaticParams`; не добавляй серверные функции, несовместимые со статическим экспортом.
- `experimental.agentFeedback` намеренно включён. Не удаляй управляемые Next.js блоки `AGENTS.md`; собственные инструкции располагай вне их маркеров.

### Архитектура и стили

- Соблюдай FSD-порядок `app` → `widgets` → `features` → `entities` → `shared`: импортируй только из нижележащих слоёв и избегай связей между слайсами одного слоя. `src/app` — маршрутизация Next.js, отдельного FSD-слоя `pages` нет.
- В новом коде для межслайсовых импортов предпочитай публичные экспорты из `index.ts`; относительные импорты используй внутри слайса. Алиас `@/*` указывает на корень репозитория, текущий шаблон импорта — `@/src/...`.
- Стили компонентов размещай в соседних CSS Modules (`.module.css` или `.module.scss`). Для повторно используемой типографики применяй миксины из `src/shared/styles/_typography.scss`. Глобальные стили подключай через `src/app/globals.css`, общие значения бери из `src/shared/styles/tokens.css`. Tailwind в проекте не настроен — не вводи его без отдельного решения.

### Supabase и проверки

- В браузерном коде используй только публичные `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Никогда не помещай `service_role` или другие секретные ключи в клиентский код; авторизацию и права обеспечивают политики RLS.
- При изменении схемы или политик обновляй SQL-миграции и соответствующую документацию. При изменении SDK-вызовов сверяйся с `node_modules/@supabase/supabase-js/README.md`, исходниками `src/` и миграционными заметками `migrations/` установленной версии.
- CI использует Node.js 22. Запускай `npm run lint` и `npm run build`; статический вариант проверяй с `GITHUB_PAGES=true`. Тестового раннера сейчас нет.
- Не редактируй вручную генерируемые `.next/`, `out/`, `next-env.d.ts` и `*.tsbuildinfo`.

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
