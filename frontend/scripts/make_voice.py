"""Make the Bangla voice pack: public/voice/*.mp3 and src/lib/voiceClips.json.

Run it again after changing any Bangla sentence that is read aloud (src/lib/voice.test.js fails when one is missing):

    pip install coqui-tts torch torchaudio torchcodec soundfile
    python scripts/make_voice.py <folder with pytorch_model.pth and config.json>

Voice: "Bangladeshi Bangla TTS: VITS", Emtiaz Uddin Ahmed, 2025 (Apache-2.0),
https://huggingface.co/EMTIAZZ/bangladeshi-bangla-tts-vits, revision 1b5744da223d5079b81ab813a6e1554d7f27f098.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from TTS.utils.synthesizer import Synthesizer

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "voice"
VOICE = "emtiazz-vits-1b5744da"
KEYS = r"speak\.(?!listen|stop|noVoice)\w+|advice\.\w+|farmer\.(?:soon|noPrice)|lots\.(?:status\.\w+|pricePending|empty)|sell\.(?:told|bring|kilos|cancelled|error)"
CROPS = ["টমেটো", "আম", "পেঁপে", "আপেল"]
WORDS = CROPS + ["ভোর", "সকাল", "দুপুর", "বিকেল", "সন্ধ্যা", "টা"]
ONES = """শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ
বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ
চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ পঞ্চাশ একান্ন বায়ান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট
ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি
আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি আটাশি ঊননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই""".split()
BANGLA = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
HUNDREDS = "একশ দুইশ তিনশ চারশ পাঁচশ ছয়শ সাতশ আটশ নয়শ".split()


def clock(hour):
    """As useLang().time in src/i18n.jsx writes it."""
    part = "সকাল" if hour < 12 else "দুপুর" if hour < 15 else "বিকেল" if hour < 18 else "সন্ধ্যা"
    return f"{part} {str(hour % 12 or 12).translate(BANGLA)}:০০"


def filled(text):
    """The sentence with every value that is one of a few put in its slot, so the voice says it in one breath:
    a word spoken alone is short and unclear."""
    hours = [clock(h) for h in range(5, 22)]
    choices = {"crop": CROPS, "n": [str(n).translate(BANGLA) for n in range(1, 8)], "opens": hours, "closes": hours}
    out = [text]
    for slot, values in choices.items():
        if f"{{{slot}}}" in text:
            out += [text.replace(f"{{{slot}}}", value) for value in values]
    return out


def spoken(text):
    """Digits and clock times as words: the voice cannot read digits."""
    text = re.sub(r":০০ টায়", "টায়", text)
    text = re.sub(r":০০-এর", "টার", text).replace(":০০", "টা")
    return re.sub(r"[০-৯]+", lambda m: ONES[int(m[0])], text)


def phrases():
    """Every fixed piece of a spoken sentence, and how to say it: "।" lets the voice fall at the end of a sentence,
    "," keeps it open when a {slot} follows."""
    bangla = (ROOT / "src" / "i18n.jsx").read_text(encoding="utf-8").split("\n  bn: {", 1)[1]
    found = {w: "," for w in WORDS}
    for text in [t for line in re.findall(rf'^    "(?:{KEYS})": "(.*)",$', bangla, re.M) for t in filled(line)]:
        for sentence in re.split(r"[।.!?]", text):
            pieces = re.split(r"\{\w+\}", sentence)
            for i, piece in enumerate(pieces):
                piece = piece.strip(" ,-").removeprefix("থেকে ")
                if piece:
                    end = "।" if i == len(pieces) - 1 else ","
                    found[piece] = end if end == "।" else found.get(piece, end)
                    tail = re.sub(r"^(টাকা|কেজি) ", "", piece)  # what is left after "৩৪ টাকা" below
                    found[tail] = end if end == "।" else found.get(tail, end)
    for n in range(1, 100):
        digits = str(n).translate(BANGLA)
        found |= {f"{digits} টাকা": "।", f"{digits} কেজি": "।", f"{digits} থেকে": ","}
    return {piece: spoken(piece) + end for piece, end in found.items()}


def numbers():
    assert len(ONES) == 100 and len(set(ONES)) == 100, len(ONES)
    out = {f"#{i}": w for i, w in enumerate(ONES)}
    out |= {f"#{(i + 1) * 100}": w for i, w in enumerate(HUNDREDS)}
    return out | {"#1000": "হাজার", "#100000": "লাখ", "#10000000": "কোটি", "#.": "দশমিক"}


def trim(wav, rate):
    """Cut the silence at both ends, so joined clips sound like one sentence."""
    size = rate // 100
    loud = [np.sqrt(np.mean(wav[i : i + size] ** 2)) for i in range(0, len(wav), size)]
    keep = [i for i, v in enumerate(loud) if v > 0.02 * np.abs(wav).max()]
    start, end = max(0, keep[0] - 2) * size, min(len(loud), keep[-1] + 4) * size
    wav = wav[start:end].copy()
    fade = rate // 200
    wav[:fade] *= np.linspace(0, 1, fade)
    wav[-fade:] *= np.linspace(1, 0, fade)
    return wav


def main(model):
    voice = Synthesizer(tts_checkpoint=f"{model}/pytorch_model.pth", tts_config_path=f"{model}/config.json", use_cuda=False)
    rate = voice.output_sample_rate
    OUT.mkdir(parents=True, exist_ok=True)
    clips = {}
    for key, text in (phrases() | {k: w + "," for k, w in numbers().items()}).items():
        # The name changes with the words and the voice, so browsers may keep a clip for ever.
        name = hashlib.sha256(f"{VOICE}|{text}".encode()).hexdigest()[:10]
        voice.tts_model.length_scale = 1 if " " in text else 1.3  # a word on its own is otherwise swallowed
        torch.manual_seed(1)  # the voice varies a little each time: same words, same clip
        wav = trim(np.asarray(voice.tts(text), dtype=np.float32), rate)
        rms = np.sqrt(np.mean(wav**2))
        wav = np.clip(wav * min(0.12 / rms, 0.97 / np.abs(wav).max()), -1, 1)  # same loudness for every clip
        sf.write(OUT / f"{name}.mp3", wav, rate, format="MP3", bitrate_mode="CONSTANT", compression_level=0.8)
        clips[key] = name
    for old in OUT.glob("*.mp3"):
        if old.stem not in clips.values():
            old.unlink()
    (ROOT / "src" / "lib" / "voiceClips.json").write_text(json.dumps(clips, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(len(clips), "clips,", sum(f.stat().st_size for f in OUT.glob("*.mp3")) // 1024, "KB")


if __name__ == "__main__":
    main(sys.argv[1])
