"""Структуры данных: план ролика, который пишет мозг, и состояние задачи."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

VisualSource = Literal["ai_image", "ai_video", "stock_video"]
Motion = Literal["zoom_in", "zoom_out", "pan_left", "pan_right", "pan_up", "pan_down"]
MusicMood = Literal["mysterious", "epic", "calm", "upbeat", "dark", "emotional"]


class Scene(BaseModel):
    narration: str = Field(description="Текст диктора для этой сцены, 1-2 коротких предложения, на языке ролика.")
    visual_prompt: str = Field(
        description="Детальный промпт для генератора изображений НА АНГЛИЙСКОМ: объект, окружение, свет, "
        "ракурс, стиль (cinematic, photorealistic...). Вертикальный кадр 9:16. Без текста в кадре."
    )
    visual_source: VisualSource = Field(
        description="ai_image — картинка + движение камеры (дёшево, по умолчанию); "
        "ai_video — нейросетевой видеоклип (дорого, только для ключевых сцен); "
        "stock_video — реальное стоковое видео (природа, города, люди)."
    )
    stock_query: str = Field(description="2-4 английских слова для поиска стокового видео.")
    motion: Motion = Field(description="Движение камеры по картинке.")
    on_screen_text: str = Field(
        description="Крупная надпись поверх сцены (номер пункта, цифра, 1-4 слова) или пустая строка."
    )


class VideoPlan(BaseModel):
    title: str = Field(description="Короткое рабочее название ролика.")
    language: Literal["ru", "en"]
    hook: str = Field(description="Крупный текст-крючок на первые 2 секунды, до 6 слов.")
    scenes: list[Scene]
    music_mood: MusicMood
    caption: str = Field(description="Описание для TikTok, 1-2 предложения. Заканчивай вопросом к зрителю, на который хочется ответить в комментариях («А у тебя так было?»).")
    hashtags: list[str] = Field(description="4-6 хештегов без символа #: два-три широких по теме и два-три узких по сюжету; без пустых вроде fyp, рекомендации, viral.")


# ---------- 3D-скетч ----------

CharacterKind = Literal["cube", "robot", "human"]
VoicePreset = Literal["boy", "male", "deep", "female", "cute", "robot"]
Emotion = Literal["neutral", "happy", "angry", "sad", "surprised", "suspicious", "whisper"]
Action = Literal["none", "jump", "shake", "nod", "bounce"]
ShotName = Literal["wide", "desk", "closeup", "medium", "screen", "insert"]
Location = Literal["cozy_room", "night_room", "office", "kitchen", "street"]


class SkitCharacter(BaseModel):
    id: str = Field(description="Короткий латинский идентификатор: guy, cube, bot…")
    kind: CharacterKind = Field(
        description="human — человечек за столом (только один); cube — кубик-маскот на столе; "
        "robot — робот с экраном вместо лица на столе. Маскотов не больше двух."
    )
    name: str = Field(description="Имя для подписи (у робота пишется на груди, до 6 букв).")
    color: str = Field(description="Основной цвет в HEX, например #d97757. Кубик всегда оранжевый, цвет задаётся для робота.")
    voice: VoicePreset = Field(description="Голос; у разных персонажей должны быть разные голоса. "
                               "boy — мальчишеский, обычный выбор для human; male — взрослый парень.")


class ScreenMessage(BaseModel):
    role: Literal["user", "bot"]
    text: str


class SkitScreen(BaseModel):
    app: str = Field(description="Название приложения в шапке окна на ноутбуке.")
    accent: str = Field(description="Цвет приложения в HEX.")
    messages: list[ScreenMessage] = Field(description="Все сообщения чата на экране; последнее «печатается».")
    banner_title: str = Field(description="Крупная плашка поверх чата (например, «Лимит исчерпан») или пусто.")
    banner_subtitle: str = Field(description="Вторая строка плашки или пусто.")


class SkitBeat(BaseModel):
    speaker: str = Field(description="id говорящего персонажа или пусто для немой паузы/действия.")
    line: str = Field(description="Реплика, 1-2 коротких разговорных предложения. Пусто для паузы.")
    emotion: Emotion
    action: Action = Field(description="Движение говорящего в начале реплики.")
    shot: ShotName = Field(
        description="wide — общий план; desk — стол с маскотами; closeup — крупный план персонажа (shot_target); "
        "medium — средний план персонажа по пояс (shot_target); screen — через плечо на экран ноутбука; "
        "insert — врезка предмета на столе крупно (shot_target: lamp, glass, pencils, books, plant, notes)."
    )
    shot_target: str = Field(description="id персонажа для closeup и medium, предмет для insert, иначе пусто.")
    screen: SkitScreen | None = Field(description="Новое состояние экрана ноутбука с этого момента или null.")
    stickers: list[str] = Field(description="2-4 слова-наклейки, вылетающие на экран, или пустой список.")
    emoji: list[str] = Field(description="1-3 эмодзи для всплеска или пустой список.")
    pause: float = Field(description="Дополнительная пауза после реплики в секундах (0-1.5); для немого бита — его длина.")


class SkitPlan(BaseModel):
    title: str
    language: Literal["ru", "en"]
    hook: str = Field(description="Крупный текст на первые 1.5-2 секунды: время, цифра или 1-4 слова.")
    location: Location = Field(
        default="cozy_room",
        description="Где происходит сценка: cozy_room — уютная комната вечером, лампа, книги, гирлянда (по умолчанию); "
        "night_room — ночная комната с огнями города; office — светлый офис днём; "
        "kitchen — уютная кухня на закате; street — столик уличного кафе. Выбирай под сюжет.",
    )
    light: float = Field(default=1.0, description="Яркость сцены: 1 — обычная, 0.7 — темнее, 1.5 — светлее.")
    characters: list[SkitCharacter]
    beats: list[SkitBeat]
    music_mood: MusicMood
    caption: str = Field(description="Описание для TikTok, 1-2 предложения. Заканчивай вопросом к зрителю, на который хочется ответить в комментариях («А у тебя так было?»).")
    hashtags: list[str] = Field(description="4-6 хештегов без символа #: два-три широких по теме и два-три узких по сюжету; без пустых вроде fyp, рекомендации, viral.")


class BeatFix(BaseModel):
    beat_index: int = Field(description="Номер бита из подписи к кадру.")
    problem: str = Field(description="Что не так, одной короткой фразой.")
    beat: SkitBeat = Field(description="Бит целиком, уже исправленный. Что не меняется, скопируй как было.")


class SkitReview(BaseModel):
    score: int = Field(description="Оценка ролика от 1 до 10 глазами зрителя.")
    summary: str = Field(description="Главное впечатление, одно предложение.")
    light: float = Field(description="Яркость сцены: верни текущую, если свет в порядке. Диапазон 0.6-1.8.")
    fixes: list[BeatFix] = Field(description="Только биты, которые правда нужно менять. Пусто, если всё хорошо.")


# ---------- Анимированная история ----------

StoryMood = Literal["neutral", "happy", "laugh", "smug", "angry", "sad", "cry", "surprised", "scared", "suspicious",
                    "bored", "love", "frozen"]
StoryPose = Literal["idle", "hips", "explain", "point", "think", "facepalm", "shrug", "cheer", "offer", "phone", "wave",
                    "cross", "cry"]
StoryItem = Literal["none", "phone", "bread", "brick", "plate", "flower", "cup", "book", "money", "bag", "cat", "fish",
                    "sword", "gift"]
StoryWear = Literal["none", "salad", "bandage", "soot"]
StoryLook = Literal["left", "viewer", "right"]


def _all_required(schema: dict) -> None:
    """Для Claude все поля обязательны (так схема проще и ответ полнее), а в файле сценария умолчания можно опустить."""
    schema["required"] = list(schema["properties"])


class StoryPart(BaseModel):
    model_config = ConfigDict(json_schema_extra=_all_required)


class StoryCharacter(StoryPart):
    id: str = Field(description="Короткий латинский идентификатор: friend, you, mom…")
    name: str = Field(description="Кто это, одним-двумя словами.")
    voice: Literal["boy", "male", "deep", "female", "woman", "cute", "robot"] = Field(
        description="boy — мальчик, male — парень, deep — низкий мужской, female — девушка, woman — взрослая женщина, cute — ребёнок "
        "или зверёк, robot — механический. У тех, кто говорит в одной сцене, голоса разные.")
    skin: str = Field(default="#f2c19b", description="Цвет кожи в HEX, естественный.")
    hair: Literal["messy", "short", "quiff", "curly", "long", "bob", "bun", "bald"] = "messy"
    hair_color: str = Field(default="#4a2c2a", description="HEX.")
    eyes: str = Field(default="#4a7fb5", description="Цвет радужки в HEX.")
    face: Literal["round", "oval", "square"] = "oval"
    build: Literal["slim", "normal", "big"] = "normal"
    outfit: Literal["hoodie", "tee", "sweater", "suit", "dress", "apron"] = "hoodie"
    color: str = Field(default="#4a8fe0", description="Главный цвет одежды в HEX; у каждого персонажа свой.")
    accent: str = Field(default="#ffffff", description="Второй цвет одежды в HEX.")
    pants: str = Field(default="#3a3f63", description="HEX.")
    beard: Literal["none", "stubble", "mustache", "beard"] = "none"
    glasses: bool = False
    feminine: bool = False
    old: bool = False
    extra: Literal["none", "neural", "curlers", "cap", "headphones", "crown"] = Field(
        default="none", description="Отличительная деталь: neural — светящиеся нейроны над головой, curlers — бигуди.")


class StoryCast(StoryPart):
    id: str = Field(description="id персонажа.")
    place: Literal["left", "center", "right"] = "center"
    look: StoryLook = Field(default="viewer", description="Куда смотрит. Собеседники смотрят друг на друга.")
    mood: StoryMood = "neutral"
    pose: StoryPose = "idle"
    item: StoryItem = Field(default="none", description="Предмет в руке; поза offer или phone его показывает.")
    wear: StoryWear = Field(default="none", description="Что на голове или лице: салат, пластырь, сажа.")
    enter: Literal["none", "left", "right", "pop"] = Field(
        default="none", description="Как входит в кадр: left/right — шагает с края, pop — возникает на месте. Без "
        "presence=enter в acting входит в начале сцены; с ним — на том бите.")
    behind: bool = Field(default=False, description="Стоит за прилавком (shop, справа) или за столиком (cafe).")


class StoryActing(StoryPart):
    id: str
    when: Literal["start", "middle", "end"] = Field(default="start", description="Момент бита.")
    mood: StoryMood | Literal["same"] = Field(default="same", description="same — не меняется.")
    pose: StoryPose | Literal["same"] = "same"
    look: StoryLook | Literal["same"] = "same"
    item: StoryItem | Literal["same"] = "same"
    wear: StoryWear | Literal["same"] = "same"
    presence: Literal["same", "enter", "leave"] = Field(
        default="same", description="enter — входит в кадр на этом бите, до него его в сцене не видно; "
        "leave — уходит из кадра, после бита его не видно.")


class StoryMeterValue(StoryPart):
    label: str
    value: int = Field(description="Новое значение, 0-100.")


class StoryBeat(StoryPart):
    speaker: str = Field(default="", description="id персонажа, если говорит он сам; пусто — говорит рассказчик.")
    line: str = Field(default="", description="Текст, 3-14 слов. Пусто — немая пауза или действие.")
    accents: list[str] = Field(default=[], description="1-2 самых важных слова из line: их выделит цвет.")
    acting: list[StoryActing] = Field(default=[], description="Кто как меняет эмоцию, позу, взгляд, предмет.")
    shot: Literal["wide", "medium", "close"] = Field(default="wide", description="Общий, по пояс, крупный план лица.")
    shot_target: str = Field(default="", description="На кого смотрит камера в medium и close.")
    badge: str = Field(default="", description="Наклейка сверху, 1-3 слова («07:00», «ОШИБКА»), или пусто.")
    badge_tone: Literal["good", "bad", "info"] = "info"
    burst: Literal["none", "stars", "hearts", "money", "question", "glitch", "shake"] = "none"
    burst_target: str = Field(default="", description="У кого всплеск; пусто — у говорящего.")
    meters: list[StoryMeterValue] = Field(default=[], description="Изменения шкал на этом бите.")
    effects_at: Literal["start", "middle", "end"] = Field(
        default="start", description="Когда срабатывают наклейка, всплеск и шкалы.")
    pause: float = Field(default=0.0, description="Пауза после реплики, 0-1.5 с; для немого бита — его длина.")


class StoryScene(StoryPart):
    set: Literal["bedroom", "street", "kitchen", "shop", "cafe", "classroom", "office", "burst"] = Field(
        description="Декорация; burst — лучи на цветном фоне, для поворотов и выводов.")
    time: Literal["day", "evening", "night"] = "day"
    cast: list[StoryCast] = Field(description="Кто в сцене, от одного до трёх.")
    beats: list[StoryBeat]


class StoryMeter(StoryPart):
    label: str = Field(description="Одно слово: «Лимит», «Правда».")
    icon: Literal["bolt", "brain", "heart", "coin", "star", "skull"]
    color: str = Field(description="HEX.")
    value: int = Field(description="Начальное значение, 0-100.")


class StoryPlan(StoryPart):
    title: str = Field(description="Название-крючок, 3-6 слов: «Твой друг стал нейросетью».")
    language: Literal["ru", "en"]
    characters: list[StoryCharacter]
    meters: list[StoryMeter] = Field(default=[], description="Одна-две шкалы состояния героя: сквозная шутка истории.")
    scenes: list[StoryScene]
    music_mood: MusicMood
    caption: str = Field(description="Описание для TikTok, 1-2 предложения. Заканчивай вопросом к зрителю, на который хочется ответить в комментариях («А у тебя так было?»).")
    hashtags: list[str] = Field(description="4-6 хештегов без символа #: два-три широких по теме и два-три узких по сюжету; без пустых вроде fyp, рекомендации, viral.")


class StoryBeatFix(StoryPart):
    beat_index: int = Field(description="Номер бита из подписи к кадру.")
    problem: str = Field(description="Что не так, одной короткой фразой.")
    beat: StoryBeat = Field(description="Бит целиком, уже исправленный. Что не меняется, скопируй как было.")


class StoryReview(StoryPart):
    score: int = Field(description="Оценка ролика от 1 до 10 глазами зрителя.")
    summary: str = Field(description="Главное впечатление, одно предложение.")
    fixes: list[StoryBeatFix] = Field(description="Только биты, которые правда нужно менять. Пусто, если всё хорошо.")


class ImageVerdict(BaseModel):
    scene_index: int
    ok: bool
    problem: str
    new_visual_prompt: str


class ImageReview(BaseModel):
    verdicts: list[ImageVerdict]


class IdeaOption(BaseModel):
    title: str = Field(description="Название-крючок, 3-6 слов.")
    tone: str = Field(description="Чем вариант отличается от остальных, 1-3 слова: «абсурд», «с грустным финалом».")
    plot: str = Field(description="Сюжет в 3-5 коротких предложениях: первая фраза-крючок, что происходит по шагам, "
                                  "чем заканчивается. Конкретно: кто, где, какая шутка или факт.")


class IdeaSet(BaseModel):
    options: list[IdeaOption]


class TopicIdeas(BaseModel):
    ideas: list[str]
