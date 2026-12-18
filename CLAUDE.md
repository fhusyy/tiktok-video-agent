# VideoAgent: инструкции для Claude Code

Этот проект — ИИ-агент, который по промпту делает вертикальный ролик и публикует его в TikTok.
Код на Python лежит в `videoagent/`, окружение в `.venv/`.

## Тема или готовый сценарий

Если пользователь дал общую тему («кот на работе»), сначала предложи 3-4 разных сюжета в 2-4 предложениях каждый
(правила — `IDEAS_SYSTEM` и `STYLE_LIMITS` в `brain.py`) и дождись выбора. Если дал готовый сценарий, снимай ровно его:
реплики дословно, порядок и финал не менять; с ключом — `make "<текст>" --as-is --style <стиль>`.

## Когда пользователь просит сделать ролик

Если в `.env` есть `ANTHROPIC_API_KEY`, просто запусти:

```
.venv/Scripts/python -m videoagent make "<промпт>" --duration <сек>
```

Если ключа нет, мозгом работаешь ты сам:

1. Напиши план ролика в `plans/<короткое-имя>.plan.json` по схеме `VideoPlan` из `videoagent/models.py`.
   Образец: `examples/mysterious_places.plan.json`. Следуй правилам сценариста из `PLANNER_SYSTEM`
   в `videoagent/brain.py`: крючок в первой фразе, сцены по 3-6 с, ~2 слова в секунду
   (40 с ≈ 80 слов), visual_prompt на английском в едином стиле, правдивые факты.
2. Запусти `.venv/Scripts/python -m videoagent make --plan plans/<имя>.plan.json`.
3. Посмотри кадры `jobs/<задача>/img_*.jpg` (инструментом Read). Если кадр плохой (не по теме, артефакты,
   заглушка-градиент), поправь `visual_prompt` этой сцены в `jobs/<задача>/plan.json`, удали этот `img_XX.jpg`,
   все `clip_*.mp4` и `final.mp4`, затем выполни `python -m videoagent resume jobs/<задача>`.
4. Покажи пользователю `final.mp4` и `caption.txt`.

## 3D-сценка (`--style skit`)

Если пользователь просит сценку, диалог, скетч, персонажей или «как в рилсах с кубиком», делай скетч.

С ключом: `.venv/Scripts/python -m videoagent make "<промпт>" --style skit --duration <сек>`.

Без ключа:

1. Напиши сценарий в `plans/<короткое-имя>.skit.json` по схеме `SkitPlan` из `videoagent/models.py`.
   Образец: `examples/night_deadline.skit.json`. Правила — `SKIT_SYSTEM` в `videoagent/brain.py`:
   конфликт и панчлайн, реплики 3-12 слов, чередование планов, экран ноутбука задан на первом бите.
   Локацию (`location`: cozy_room, night_room, office, kitchen, street) выбирай под сюжет.
2. Запусти `.venv/Scripts/python -m videoagent preview plans/<имя>.skit.json`. Команда напечатает путь к раскадровке.
3. Самопроверка: посмотри раскадровку инструментом Read как придирчивый зритель. Критерии — `SKIT_REVIEW_SYSTEM`
   в `brain.py`: лица не закрыты, эмоция совпадает с репликой, нет одинаковых планов подряд, работает панчлайн.
   Правь `jobs/<задача>/plan.json` и повторяй `preview jobs/<задача>`, пока не станет хорошо (обычно 1-2 круга).
4. Запусти `.venv/Scripts/python -m videoagent resume jobs/<задача>` и покажи `final.mp4` и `caption.txt`.

## Мультфильм-история (`--style story`)

Если просят мультик, анимированную историю, «что если…», «твой друг стал…» — это `story`. С ключом:
`make "<промпт>" --style story --duration 50`. Без ключа — те же шаги, что у сценки, но файл
`plans/<имя>.story.json` по схеме `StoryPlan`, образец `examples/friend_neural.story.json`, правила `STORY_SYSTEM`
и `STORY_REVIEW_SYSTEM` в `brain.py`. Сюжет придумывай свой, чужие ролики не копируй. Команды `preview` и `resume` те же.

Голоса ролей — `videoagent/voices.py`, выбор пользователя — `voices.json`: не меняй его без просьбы.
Страница для запуска из браузера: `.venv/Scripts/python -m videoagent ui`.

Готовые файлы переиспользуются, только если не изменились данные: вручную удалять ничего не нужно.

## Публикация

Публикуй в TikTok (`--publish` или `python -m videoagent publish`) только по явной просьбе пользователя.
