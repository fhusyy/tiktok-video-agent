"""Проверки без сети, Claude и рендера: каждая ловит ошибку, которая уже встречалась в готовых роликах.

Запуск: .venv/Scripts/python -m unittest discover -s tests
"""
from __future__ import annotations

import json
import re
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from pydantic import BaseModel

from videoagent import claude_cli, review, soundtrack, story, subtitles
from videoagent.models import SkitPlan, StoryActing, StoryPlan, VideoPlan
from videoagent.pipeline import Job
from videoagent.providers import eleven, tts

EXAMPLES = Path(__file__).resolve().parent.parent / "examples"


def _story() -> StoryPlan:
    return StoryPlan.model_validate_json((EXAMPLES / "friend_neural.story.json").read_text("utf-8"))


def _seconds(ts: str) -> float:
    h, m, s = ts.split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


class Examples(unittest.TestCase):
    def test_examples_follow_the_schemas(self):
        VideoPlan.model_validate_json((EXAMPLES / "mysterious_places.plan.json").read_text("utf-8"))
        for name in ("night_deadline", "friday_office"):
            plan = SkitPlan.model_validate_json((EXAMPLES / f"{name}.skit.json").read_text("utf-8"))
            self.assertEqual(review.problems_in(plan), [], name)
        self.assertEqual(story.problems_in(_story()), [])


class Subtitles(unittest.TestCase):
    def test_lines_never_overlap(self):
        # Edge TTS отдаёт тайминги слов внахлёст: раньше две строки на долю секунды стояли на экране вместе
        words = [tts.Word(0.0, 0.5, "Пять"), tts.Word(0.45, 0.9, "самых"), tts.Word(0.85, 1.4, "загадочных"),
                 tts.Word(1.3, 1.8, "мест"), tts.Word(1.75, 2.2, "на"), tts.Word(2.1, 2.6, "Земле")]
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "s.ass"
            subtitles.build_ass(words, None, [], out)
            rows = [line.split(",") for line in out.read_text("utf-8-sig").splitlines() if line.startswith("Dialogue: 0,")]
        spans = sorted((_seconds(r[1]), _seconds(r[2])) for r in rows)
        self.assertTrue(spans)
        for (_, end), (start, _) in zip(spans, spans[1:]):
            self.assertLessEqual(end, start + 1e-6)

    def test_short_word_does_not_hang_at_line_end(self):
        words = [tts.Word(i * 0.3, i * 0.3 + 0.25, t) for i, t in enumerate("Версии в комментариях пишите".split())]
        chunks = [[w.text for w in c] for c in subtitles._chunks(words)]
        self.assertFalse(any(c[-1] == "в" for c in chunks[:-1]), chunks)


class Mix(unittest.TestCase):
    def test_same_sound_at_one_moment_plays_once(self):
        events = [("voice", 0, 1.0), ("sfx:drop", 0, 1.0), ("sfx:drop", 0, 1.02), ("sfx:pop", 0, 1.05), ("sfx:ding", 0, 1.08)]
        kept = soundtrack._thin(events)
        sfx = [k for k, _, _ in kept if k != "voice"]
        self.assertEqual(sfx.count("sfx:drop"), 1)
        self.assertLessEqual(len(sfx), soundtrack.SFX_AT_ONCE)
        self.assertIn(("voice", 0, 1.0), kept)

    def test_sounds_apart_in_time_are_kept(self):
        events = [("sfx:pop", 0, 1.0), ("sfx:pop", 1, 2.0), ("sfx:pop", 2, 3.0)]
        self.assertEqual(len(soundtrack._thin(events)), 3)

    def test_no_effect_is_louder_than_voice(self):
        # громкость эффектов подобрана замером: самый громкий был на 6-9 дБ громче речи
        self.assertTrue(all(0 < v <= 0.5 for v in soundtrack.SFX_VOLUME.values()))


class StoryRules(unittest.TestCase):
    def test_absent_character_cannot_speak(self):
        plan = _story()
        scene = plan.scenes[1]
        late = scene.cast[-1].id
        scene.beats[-1].acting.append(StoryActing(id=late, presence="enter"))
        scene.beats[0].speaker = late
        scene.beats[0].line = scene.beats[0].line or "Привет"
        self.assertTrue(any("нет в кадре" in p for p in story.problems_in(plan)))

    def test_enter_only_once_and_before_leave(self):
        plan = _story()
        scene = plan.scenes[0]
        who = scene.cast[0].id
        scene.beats[0].acting.append(StoryActing(id=who, presence="leave"))
        scene.beats[-1].acting.append(StoryActing(id=who, presence="enter"))
        self.assertTrue(any("войти и уйти" in p for p in story.problems_in(plan)))

    def test_presence_finds_beats(self):
        plan = _story()
        scene = plan.scenes[0]
        who = scene.cast[0].id
        self.assertEqual(story.presence(scene, who), (None, None))
        scene.beats[-1].acting.append(StoryActing(id=who, presence="leave"))
        self.assertEqual(story.presence(scene, who), (None, len(scene.beats) - 1))

    def test_effects_land_on_the_accent_word(self):
        beat = story.StoryBeat(line="И тут пришла бабушка", accents=["бабушка"])
        words = [tts.Word(0.0, 0.2, "И"), tts.Word(0.25, 0.5, "тут"), tts.Word(0.55, 0.9, "пришла"), tts.Word(1.0, 1.5, "бабушка")]
        self.assertAlmostEqual(story._effects_time(beat, words, 10.0, 2.0), 10.96, places=2)
        beat.effects_at = "end"
        self.assertAlmostEqual(story._effects_time(beat, words, 10.0, 2.0), 11.65, places=2)
        self.assertAlmostEqual(story._effects_time(story.StoryBeat(line="Тишина"), [], 10.0, 1.0), 10.05, places=2)

    def test_captions_are_short_and_continuous(self):
        beat = story.StoryBeat(line="Ты вышел на экзамен вовремя. Впервые в жизни, и это подозрительно")
        words = [tts.Word(i * 0.35, i * 0.35 + 0.3, t) for i, t in enumerate(beat.line.split())]
        caps = story._captions(beat, words, 0.0, 5.0)
        self.assertTrue(all(len(c["words"]) <= story.CAPTION_WORDS for c in caps))
        self.assertEqual([w["text"] for c in caps for w in c["words"]], beat.line.split())
        for a, b in zip(caps, caps[1:]):
            self.assertEqual(a["end"], b["start"])

    def test_captions_survive_word_count_mismatch(self):
        # TTS считает «2026» и «кое-что» иначе, чем split(): текст раскладывается по времени речи
        beat = story.StoryBeat(line="В 2026 году кое-что случилось")
        words = [tts.Word(0.0, 0.3, "В"), tts.Word(0.3, 0.6, "две"), tts.Word(0.6, 0.9, "тысячи"), tts.Word(0.9, 1.6, "году")]
        caps = story._captions(beat, words, 0.0, 2.0)
        self.assertEqual([w["text"] for c in caps for w in c["words"]], beat.line.split())


class ReviewLoop(unittest.TestCase):
    def _run(self, score: int, rounds: int = 3) -> list[dict]:
        with tempfile.TemporaryDirectory() as tmp:
            job = Job(Path(tmp))
            builds = []
            rules = review.Rules(beats=lambda p: [], measure=lambda *a: [],
                                 judge=lambda *a: SimpleNamespace(score=score, summary="ок"), apply=lambda p, v: 1)
            fake = SimpleNamespace(review_rounds=rounds, has_claude=True)
            job.p("review").mkdir()  # настоящий snapshot создаёт папку круга сам
            with mock.patch.object(review, "settings", fake), \
                    mock.patch.object(review, "snapshot", lambda job, *a: ([], [], job.p("sheet.jpg"))):
                plan = mock.Mock(model_dump_json=lambda **k: "{}")
                review.run(job, plan, lambda p: builds.append(1) or {}, rules)
            return json.loads(job.p("review/review.json").read_text("utf-8"))

    def test_good_score_stops_after_applying_fixes(self):
        self.assertEqual(len(self._run(score=8)), 1)

    def test_weak_score_keeps_going(self):
        self.assertEqual(len(self._run(score=6)), 3)


class ClaudeCli(unittest.TestCase):
    class Answer(BaseModel):
        title: str
        n: int

    def test_json_inside_prose_and_retry_on_bad_schema(self):
        replies = iter(['Вот ответ: {"title": "x"}', 'Исправил:\n```json\n{"title": "Кот", "n": 3}\n```'])
        with mock.patch.object(claude_cli, "_ask", lambda prompt, folder: next(replies)):
            got = claude_cli.parse(self.Answer, "system", "запрос")
        self.assertEqual(got, self.Answer(title="Кот", n=3))

    def test_images_go_to_files(self):
        import base64

        with tempfile.TemporaryDirectory() as tmp:
            text = claude_cli._as_text([{"type": "text", "text": "кадр:"},
                                        {"type": "image", "source": {"data": base64.b64encode(b"jpg").decode()}}], Path(tmp))
            self.assertTrue((Path(tmp) / "frame_001.jpg").exists())
        self.assertRegex(text, r"frame_001\.jpg")


class Voices(unittest.TestCase):
    def tearDown(self):
        tts.DOWN.clear()

    def test_backup_voice_comes_after_the_proper_one(self):
        line = tts.Line("Привет", Path("x.mp3"), "ru-RU-DmitryNeural", "+10%")
        voices = [t.voice for t, _ in tts._tries(line)]
        self.assertEqual(voices[0], "ru-RU-DmitryNeural")
        self.assertIn("en-US-AndrewMultilingualNeural", voices)
        self.assertTrue(any(speed_up for _, speed_up in tts._tries(line)))

    def test_voice_that_failed_is_skipped_for_the_rest_of_the_run(self):
        tts.DOWN.add("ru-RU-DmitryNeural")
        line = tts.Line("Привет", Path("x.mp3"), "ru-RU-DmitryNeural")
        self.assertNotIn("ru-RU-DmitryNeural", [t.voice for t, _ in tts._tries(line)])


class ElevenLabs(unittest.TestCase):
    CATALOG = [{"id": f"id{n}", "name": n, "gender": g} for n, g in
               [("Brian - Deep", "male"), ("Eric", "male"), ("George", "male"), ("Ivan", "male"),
                ("Jessica", "female"), ("Sarah", "female"), ("Lily", "female"),
                ("River", "neutral")]]

    def setUp(self):
        for p in (mock.patch.object(eleven, "_down", False), mock.patch.object(eleven, "_catalog", lambda: self.CATALOG),
                  mock.patch.object(eleven.settings, "eleven_api_key", "test")):
            p.start()
            self.addCleanup(p.stop)

    def test_letters_become_words_like_edge(self):
        text = "Мой эй-ай, 15%!"
        times = [i / 10 for i in range(len(text))]
        words = eleven.words_of({"characters": list(text), "character_start_times_seconds": times,
                                 "character_end_times_seconds": [t + 0.1 for t in times]})
        self.assertEqual([w.text for w in words], ["Мой", "эй-ай", "15"])
        self.assertAlmostEqual(words[1].start, 0.4)

    def test_roles_get_different_voices_and_keep_them(self):
        full = eleven.cast(set(eleven.ROLES))
        self.assertEqual(len(set(full.values())), len(eleven.ROLES))
        self.assertEqual(eleven.cast({"robot"})["robot"], full["robot"])

    def test_failure_in_the_middle_revoices_everything_with_edge(self):
        def edge(lines, save):
            for n, line in enumerate(lines):
                line.out.write_bytes(b"edge")
                save(n, [tts.Word(0, 1, "Да")], line.voice)

        def broken(line):
            if line.text == "Нет":
                raise eleven.Unavailable("лимит")
            line.out.write_bytes(b"eleven")
            return [tts.Word(0, 1, "Да")]

        with tempfile.TemporaryDirectory() as d, mock.patch.object(eleven, "_speak", broken), \
                mock.patch.object(tts, "speak_lines", edge):
            job = SimpleNamespace(p=lambda name: Path(d) / name)
            lines = {0: soundtrack.Line("Да", "male", "neutral"), 1: soundtrack.Line("Нет", "cute", "happy")}
            self.assertEqual(set(soundtrack.speak(job, lines, "ru")), {0, 1})
            self.assertEqual([job.p(f"line_0{i}.mp3").read_bytes() for i in (0, 1)], [b"edge", b"edge"])
            self.assertFalse(eleven.available())


class Pronounce(unittest.TestCase):
    def test_time_brands_and_dash_are_rewritten_for_the_speaker(self):
        from videoagent import pronounce

        said = pronounce.say("В 03:12 открыл TikTok — и всё!!!")
        self.assertEqual(said, "В три двенадцать открыл тикток, и всё!")
        self.assertEqual(pronounce.say("Сдать к 09:00."), "Сдать к девять ноль-ноль.")
        self.assertEqual(pronounce.say("Open TikTok", "en"), "Open TikTok")
        self.assertEqual(pronounce.say("AI-агент на C++!"), "эй-ай-агент на си-плюс-плюс!")
        self.assertEqual(pronounce.say("Кто-то пришёл"), "Кто-то пришёл")

    def test_screen_words_get_the_time_of_what_was_said(self):
        from videoagent import pronounce

        spoken = ["В", "три", "двенадцать", "открыл", "тикток"]
        words = [tts.Word(i * 0.5, i * 0.5 + 0.4, w) for i, w in enumerate(spoken)]
        aligned = pronounce.align("В 03:12 открыл TikTok", words)
        self.assertEqual([w.text for w in aligned], ["В", "03:12", "открыл", "TikTok"])
        self.assertEqual((aligned[1].start, aligned[1].end), (0.5, 1.4))
        self.assertIsNone(pronounce.align("В 03:12 открыл TikTok", words[:3]))

    def test_two_roles_never_share_a_voice(self):
        from videoagent import voices

        with mock.patch.object(voices, "overrides", return_value={}):
            cast = voices.cast({"narrator", "male", "cute"}, "ru")
            self.assertEqual(cast["narrator"], "ru-RU-DmitryNeural")
            self.assertEqual(len(set(cast.values())), 3)
            self.assertEqual(voices.cast({"male"}, "ru")["male"], "ru-RU-DmitryNeural")
            self.assertTrue(voices.cast({"male"}, "en")["male"].startswith("en-"))


class Video(unittest.TestCase):
    def test_final_encode_is_tagged_bt709(self):
        from videoagent import editor

        self.assertIn("out_color_matrix=bt709", editor.BT709)
        self.assertTrue(re.search(r"bt709", " ".join(editor.BT709_TAGS)))


if __name__ == "__main__":
    unittest.main()
