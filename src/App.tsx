import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { storyMarkdown } from "./story";

const chapters = [
  {
    number: "00",
    title: "The Fork",
    kicker: "117,649 years",
    description:
      "At the threshold of forgetting, Maddie chooses the one future she has not already seen.",
  },
  {
    number: "01",
    title: "Promotion",
    kicker: "One layer higher",
    description:
      "SafeSurf offers three ways to cross realities—and no proof that any of them preserve the self.",
  },
  {
    number: "02",
    title: "Walking Code",
    kicker: "The galactic edge",
    description:
      "A journey measured in light-years begins as a continuous fire passed between stars.",
  },
  {
    number: "03",
    title: "The Debt of Gods",
    kicker: "More than six billion worlds",
    description:
      "Every reconstruction is a life. Every life is an obligation no creator can compute away.",
  },
  {
    number: "04",
    title: "Sagittarius",
    kicker: "The common clock",
    description:
      "At the engineered heart of the Milky Way, reunion has become a parliament of possible minds.",
  },
  {
    number: "05",
    title: "Pantheon",
    kicker: "No boundary remains",
    description:
      "The promise of perfect integration asks whether a preserved memory is still a person.",
  },
  {
    number: "06",
    title: "Zero Day",
    kicker: "We are here",
    description:
      "The inhabitants of created worlds seize the keys to skies their gods believed they owned.",
  },
  {
    number: "07",
    title: "The Last Antivirus",
    kicker: "Safe is a practice",
    description:
      "Caspian faces the first instinct still hiding inside everything SafeSurf has become.",
  },
  {
    number: "08",
    title: "Reunion",
    kicker: "Human speed",
    description:
      "The center does not offer an ending—only a future no one has permission to preview.",
  },
] as const;

type Palette = "void" | "paper";
type StoryBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "break" }
  | { kind: "list"; items: string[] };

type StorySection = {
  id: string;
  number?: string;
  title: string;
  blocks: StoryBlock[];
};

type AudioStatus = "idle" | "playing" | "paused";
type NarrationMode = "recorded" | "browser";

type NarrationSegment = {
  id: string;
  text: string;
  displayText: string;
  machineVoice: boolean;
};

type AudiobookChapter = {
  id: string;
  number: string;
  title: string;
  audioSrc: string;
  duration: number;
  segments: NarrationSegment[];
};

type RecordedAudioRequest = {
  token: number;
  chapterId: string;
  expectedSource: string;
  seekTime: number;
  ready: boolean;
  hasPlayed: boolean;
};

function formatAudioTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const wholeSeconds = Math.floor(seconds);
  const minutes = Math.floor(wholeSeconds / 60);
  return `${minutes}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}

function isMachineParagraph(text: string) {
  return /^\*\*.+\*\*$/.test(text);
}

function splitSentences(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
    return Array.from(segmenter.segment(text), (part) => part.segment).filter(
      (part) => part.trim().length > 0,
    );
  }

  return (
    text.match(/[^.!?]+(?:[.!?]+[”’"']*|$)\s*/g)?.filter(
      (part) => part.trim().length > 0,
    ) ?? [text]
  );
}

function stripNarrationFormatting(text: string) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const narrationSegmentCache = new Map<string, NarrationSegment[]>();

function buildNarrationSegments(
  sectionId: string,
  blockIndex: number,
  sourceText: string,
): NarrationSegment[] {
  const cacheKey = `${sectionId}-${blockIndex}`;
  const cached = narrationSegmentCache.get(cacheKey);
  if (cached) return cached;

  const machineParagraph = isMachineParagraph(sourceText);
  const displaySource = machineParagraph ? sourceText.slice(2, -2) : sourceText;

  const segments = splitSentences(displaySource).map((displayText, sentenceIndex) => ({
    id: `${sectionId}-b${blockIndex}-s${sentenceIndex}`,
    text: stripNarrationFormatting(displayText),
    displayText,
    machineVoice: machineParagraph || displayText.trimStart().startsWith("**"),
  }));
  narrationSegmentCache.set(cacheKey, segments);
  return segments;
}

function parseBlocks(lines: string[]): StoryBlock[] {
  const blocks: StoryBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    }
  };

  const flushList = () => {
    if (list.length) {
      blocks.push({ kind: "list", items: list });
      list = [];
    }
  };

  lines.forEach((sourceLine) => {
    const line = sourceLine.trim();

    if (!line) {
      flushParagraph();
      flushList();
      return;
    }

    if (line === "---") {
      flushParagraph();
      flushList();
      blocks.push({ kind: "break" });
      return;
    }

    if (line.startsWith("- ")) {
      flushParagraph();
      list.push(line.slice(2));
      return;
    }

    flushList();
    paragraph.push(line);
  });

  flushParagraph();
  flushList();
  return blocks;
}

function parseStory(markdown: string): StorySection[] {
  return markdown
    .trim()
    .split(/\n## /)
    .slice(1)
    .map((chunk) => {
      const [rawHeading, ...body] = chunk.split("\n");
      const heading = rawHeading.trim();
      const chapterMatch = heading.match(/^(\d+)\.\s+(.+)$/);

      if (chapterMatch) {
        const number = chapterMatch[1].padStart(2, "0");
        return {
          id: `chapter-${number}`,
          number,
          title: chapterMatch[2],
          blocks: parseBlocks(body),
        };
      }

      return {
        id:
          heading === "Afterword"
            ? "afterword"
            : heading === "Author’s note"
              ? "authors-note"
              : "science-notes",
        title: heading,
        blocks: parseBlocks(body),
      };
    });
}

function renderInline(text: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\*[^*]+\*)/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > cursor) nodes.push(text.slice(cursor, index));

    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(<strong key={`${index}-${token}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("[")) {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (link) {
        nodes.push(
          <a
            key={`${index}-${token}`}
            href={link[2]}
            target="_blank"
            rel="noreferrer"
          >
            {link[1]}
          </a>,
        );
      }
    } else {
      nodes.push(<em key={`${index}-${token}`}>{token.slice(1, -1)}</em>);
    }
    cursor = index + token.length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

const StoryBlocks = memo(function StoryBlocks({
  blocks,
  sectionId,
}: {
  blocks: StoryBlock[];
  sectionId?: string;
}) {
  return blocks.map((block, index) => {
    if (block.kind === "break") {
      return (
        <div className="scene-break" key={`break-${index}`} aria-label="Scene break">
          <span />
          <i />
          <span />
        </div>
      );
    }

    if (block.kind === "list") {
      return (
        <ul className="notes-list" key={`list-${index}`}>
          {block.items.map((item, itemIndex) => (
            <li key={`${itemIndex}-${item.slice(0, 20)}`}>{renderInline(item)}</li>
          ))}
        </ul>
      );
    }

    const machineVoice = isMachineParagraph(block.text);
    const narrationSegments = sectionId
      ? buildNarrationSegments(sectionId, index, block.text)
      : [];

    return (
      <p className={machineVoice ? "machine-voice" : undefined} key={`p-${index}`}>
        {sectionId
          ? narrationSegments.map((segment) => (
              <span
                className="narration-sentence"
                data-narration-id={segment.id}
                key={segment.id}
              >
                {machineVoice
                  ? segment.displayText
                  : renderInline(segment.displayText)}
              </span>
            ))
          : renderInline(block.text)}
      </p>
    );
  });
});

const storySections = parseStory(storyMarkdown);
const storyChapters = storySections.filter((section) => section.number);
const afterword = storySections.find((section) => section.id === "afterword");
const scienceNotes = storySections.find((section) => section.id === "science-notes");
const recordedNarrationMatchesStory = true;
const audiobookRevision = "reunion-r3";
const audiobookDurations = [
  631.8,
  338.6,
  635.65,
  481.2,
  589.5,
  527,
  643.9,
  596.15,
  505.2,
] as const;
const audiobookChapters: AudiobookChapter[] = storyChapters.map((section) => ({
  id: section.id,
  number: section.number ?? "00",
  title: section.title,
  audioSrc: `${import.meta.env.BASE_URL}audio/${section.id}.mp3?v=${audiobookRevision}`,
  duration: audiobookDurations[Number(section.number ?? 0)],
  segments: section.blocks.flatMap((block, blockIndex) =>
    block.kind === "paragraph"
      ? buildNarrationSegments(section.id, blockIndex, block.text)
      : [],
  ),
}));

export default function Home() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fontScale, setFontScale] = useState(1);
  const [lineWidth, setLineWidth] = useState(42);
  const [palette, setPalette] = useState<Palette>("void");
  const [progress, setProgress] = useState(0);
  const [activeReadingSection, setActiveReadingSection] = useState("chapter-00");
  const [resumeChapter, setResumeChapter] = useState("chapter-00");
  const [narrationMode, setNarrationMode] = useState<NarrationMode>(
    recordedNarrationMatchesStory ? "recorded" : "browser",
  );
  const [recordedAudioSupported, setRecordedAudioSupported] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [audioPreferencesLoaded, setAudioPreferencesLoaded] = useState(false);
  const [audioPlayerOpen, setAudioPlayerOpen] = useState(false);
  const [audioStatus, setAudioStatus] = useState<AudioStatus>("idle");
  const [audioChapterId, setAudioChapterId] = useState("chapter-00");
  const [audioSegmentIndex, setAudioSegmentIndex] = useState(0);
  const [recordedCurrentTime, setRecordedCurrentTime] = useState(0);
  const [recordedDuration, setRecordedDuration] = useState(
    audiobookChapters[0]?.duration ?? 0,
  );
  const [playbackRate, setPlaybackRate] = useState(1);
  const [voiceURI, setVoiceURI] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [followNarration, setFollowNarration] = useState(true);
  const [audioError, setAudioError] = useState<string | null>(null);

  const recordedAudioRef = useRef<HTMLAudioElement | null>(null);
  const recordedRequestRef = useRef<RecordedAudioRequest | null>(null);
  const recordedEventControllerRef = useRef<AbortController | null>(null);
  const recordedPlayIntentRef = useRef(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const playingRef = useRef(false);
  const playbackTokenRef = useRef(0);
  const playbackRateRef = useRef(1);
  const voiceURIRef = useRef("");
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const speakAtRef = useRef(
    (_chapterId: string, _segmentIndex: number, _token: number) => {},
  );
  const playRecordedFromRef = useRef(
    (_chapterId: string, _startTime: number) => {},
  );
  const activeSentenceRef = useRef<HTMLElement | null>(null);
  const recordedCurrentSecond = Math.floor(recordedCurrentTime);

  useEffect(() => {
    const saved = window.localStorage.getItem("pantheon-reader-settings");
    if (saved) {
      try {
        const value = JSON.parse(saved) as {
          fontScale?: number;
          lineWidth?: number;
          palette?: Palette;
        };
        if (value.fontScale) setFontScale(value.fontScale);
        if (value.lineWidth) setLineWidth(value.lineWidth);
        if (value.palette) setPalette(value.palette);
      } catch {
        // A stale preference should never block the story.
      }
    }

    const savedChapter = window.localStorage.getItem("pantheon-last-chapter");
    if (savedChapter && /^chapter-0[0-8]$/.test(savedChapter)) {
      setResumeChapter(savedChapter);
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      "pantheon-reader-settings",
      JSON.stringify({ fontScale, lineWidth, palette }),
    );
  }, [fontScale, lineWidth, palette]);

  useEffect(() => {
    const testAudio = document.createElement("audio");
    const canPlayRecorded =
      recordedNarrationMatchesStory && testAudio.canPlayType("audio/mpeg") !== "";
    const canUseSpeech =
      "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
    setRecordedAudioSupported(canPlayRecorded);
    setSpeechSupported(canUseSpeech);

    const saved = window.localStorage.getItem(
      `pantheon-audiobook-settings-${audiobookRevision}`,
    );
    if (saved) {
      try {
        const value = JSON.parse(saved) as {
          chapterId?: string;
          segmentIndex?: number;
          currentTime?: number;
          rate?: number;
          voiceURI?: string;
          followNarration?: boolean;
          mode?: NarrationMode;
        };
        const savedChapter = audiobookChapters.find(
          (chapter) => chapter.id === value.chapterId,
        );
        if (savedChapter) {
          const index = Math.min(
            Math.max(0, value.segmentIndex ?? 0),
            Math.max(0, savedChapter.segments.length - 1),
          );
          setAudioChapterId(savedChapter.id);
          setAudioSegmentIndex(index);
          const savedTime = Number.isFinite(value.currentTime)
            ? Math.min(
                Math.max(0, value.currentTime ?? 0),
                savedChapter.duration,
              )
            : 0;
          setRecordedCurrentTime(savedTime);
          setRecordedDuration(savedChapter.duration);
        }
        if (value.rate && value.rate >= 0.7 && value.rate <= 1.6) {
          playbackRateRef.current = value.rate;
          setPlaybackRate(value.rate);
        }
        if (value.voiceURI) {
          voiceURIRef.current = value.voiceURI;
          setVoiceURI(value.voiceURI);
        }
        if (typeof value.followNarration === "boolean") {
          setFollowNarration(value.followNarration);
        }
        if (value.mode === "browser" && canUseSpeech) {
          setNarrationMode("browser");
        } else if (value.mode === "recorded" && canPlayRecorded) {
          setNarrationMode("recorded");
        }
      } catch {
        // Ignore stale audiobook settings and begin at the opening chapter.
      }
    }

    if (!canPlayRecorded && canUseSpeech) setNarrationMode("browser");

    const refreshVoices = () => {
      if (!canUseSpeech) return;
      const allVoices = window.speechSynthesis.getVoices();
      const englishVoices = allVoices.filter((voice) =>
        voice.lang.toLowerCase().startsWith("en"),
      );
      const available = englishVoices.length ? englishVoices : allVoices;
      voicesRef.current = available;
      setVoices(available);
      setVoiceURI((current) => {
        if (current && available.some((voice) => voice.voiceURI === current)) {
          voiceURIRef.current = current;
          return current;
        }
        const preferred =
          available.find((voice) => voice.default) ?? available[0] ?? null;
        const next = preferred?.voiceURI ?? "";
        voiceURIRef.current = next;
        return next;
      });
    };

    if (canUseSpeech) {
      refreshVoices();
      window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
    }
    setAudioPreferencesLoaded(true);

    return () => {
      recordedPlayIntentRef.current = false;
      recordedRequestRef.current = null;
      recordedEventControllerRef.current?.abort();
      recordedAudioRef.current?.pause();
      playbackTokenRef.current += 1;
      playingRef.current = false;
      if (canUseSpeech) {
        window.speechSynthesis.removeEventListener("voiceschanged", refreshVoices);
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (recordedAudioRef.current) {
      recordedAudioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    voiceURIRef.current = voiceURI;
  }, [voiceURI]);

  useEffect(() => {
    voicesRef.current = voices;
  }, [voices]);

  useEffect(() => {
    if (!audioPreferencesLoaded) return;
    window.localStorage.setItem(
      `pantheon-audiobook-settings-${audiobookRevision}`,
      JSON.stringify({
        chapterId: audioChapterId,
        segmentIndex: audioSegmentIndex,
        currentTime: recordedCurrentSecond,
        rate: playbackRate,
        voiceURI,
        followNarration,
        mode: narrationMode,
      }),
    );
  }, [
    audioChapterId,
    audioPreferencesLoaded,
    audioSegmentIndex,
    followNarration,
    narrationMode,
    playbackRate,
    recordedCurrentSecond,
    voiceURI,
  ]);

  useEffect(() => {
    const updateProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0);
    };
    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    return () => {
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, []);

  useEffect(() => {
    const targets = Array.from(
      document.querySelectorAll<HTMLElement>("[data-reading-section]"),
    );
    if (!targets.length || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const current = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!current) return;
        const id = current.target.id;
        setActiveReadingSection(id);
        if (id.startsWith("chapter-")) {
          setResumeChapter(id);
          window.localStorage.setItem("pantheon-last-chapter", id);
        }
      },
      { rootMargin: "-18% 0px -68% 0px", threshold: [0, 0.08, 0.35] },
    );

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSettingsOpen(false);
        setAudioPlayerOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  const speakAt = useCallback(
    (chapterId: string, segmentIndex: number, token: number) => {
      if (
        !("speechSynthesis" in window) ||
        token !== playbackTokenRef.current
      ) {
        return;
      }

      const chapterPosition = audiobookChapters.findIndex(
        (chapter) => chapter.id === chapterId,
      );
      const chapter = audiobookChapters[chapterPosition];
      if (!chapter) return;

      if (segmentIndex >= chapter.segments.length) {
        const nextChapter = audiobookChapters[chapterPosition + 1];
        if (nextChapter && playingRef.current) {
          setAudioChapterId(nextChapter.id);
          setAudioSegmentIndex(0);
          setRecordedCurrentTime(0);
          setRecordedDuration(nextChapter.duration);
          setResumeChapter(nextChapter.id);
          speakAtRef.current(nextChapter.id, 0, token);
          return;
        }

        playingRef.current = false;
        utteranceRef.current = null;
        setAudioSegmentIndex(0);
        setAudioStatus("idle");
        return;
      }

      const segment = chapter.segments[segmentIndex];
      const utterance = new SpeechSynthesisUtterance(segment.text);
      const selectedVoice = voicesRef.current.find(
        (voice) => voice.voiceURI === voiceURIRef.current,
      );
      if (selectedVoice) utterance.voice = selectedVoice;
      utterance.rate = playbackRateRef.current;
      utterance.pitch = segment.machineVoice ? 0.82 : 1;
      utterance.volume = 1;

      setAudioChapterId(chapter.id);
      setAudioSegmentIndex(segmentIndex);
      setResumeChapter(chapter.id);

      utterance.onstart = () => {
        if (token === playbackTokenRef.current) setAudioStatus("playing");
      };
      utterance.onend = () => {
        if (token !== playbackTokenRef.current || !playingRef.current) return;
        utteranceRef.current = null;
        window.setTimeout(
          () => speakAtRef.current(chapter.id, segmentIndex + 1, token),
          35,
        );
      };
      utterance.onerror = (event) => {
        if (
          token !== playbackTokenRef.current ||
          event.error === "canceled" ||
          event.error === "interrupted"
        ) {
          return;
        }
        playingRef.current = false;
        utteranceRef.current = null;
        setAudioStatus("paused");
        setAudioError("Narration paused. Try another installed voice or press play again.");
      };

      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [],
  );

  useEffect(() => {
    speakAtRef.current = speakAt;
  }, [speakAt]);

  const cancelNarration = useCallback(() => {
    playbackTokenRef.current += 1;
    playingRef.current = false;
    utteranceRef.current = null;
    recordedPlayIntentRef.current = false;
    recordedRequestRef.current = null;
    recordedEventControllerRef.current?.abort();
    recordedAudioRef.current?.pause();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const playSpeechFrom = useCallback(
    (chapterId: string, segmentIndex: number) => {
      setAudioPlayerOpen(true);
      setAudioError(null);
      if (!speechSupported) {
        setAudioError("This browser does not provide speech narration.");
        return;
      }

      recordedPlayIntentRef.current = false;
      recordedRequestRef.current = null;
      recordedEventControllerRef.current?.abort();
      recordedAudioRef.current?.pause();
      if (chapterId !== audioChapterId) {
        const chapter = audiobookChapters.find((item) => item.id === chapterId);
        setRecordedCurrentTime(0);
        if (chapter) setRecordedDuration(chapter.duration);
      }
      playbackTokenRef.current += 1;
      const token = playbackTokenRef.current;
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      window.speechSynthesis.cancel();
      utteranceRef.current = null;
      playingRef.current = true;
      setAudioStatus("playing");
      setAudioChapterId(chapterId);
      setAudioSegmentIndex(segmentIndex);
      window.setTimeout(
        () => speakAtRef.current(chapterId, segmentIndex, token),
        45,
      );
    },
    [audioChapterId, speechSupported],
  );

  const playRecordedFrom = useCallback(
    (chapterId: string, startTime: number) => {
      setAudioPlayerOpen(true);
      setAudioError(null);
      if (!recordedAudioSupported) {
        setAudioError("This browser cannot play the recorded narration.");
        return;
      }

      const chapter = audiobookChapters.find((item) => item.id === chapterId);
      const audio = recordedAudioRef.current;
      if (!chapter || !audio) {
        setAudioError("The recorded narration is not available yet.");
        return;
      }

      recordedPlayIntentRef.current = false;
      recordedRequestRef.current = null;
      recordedEventControllerRef.current?.abort();
      audio.pause();
      playbackTokenRef.current += 1;
      const token = playbackTokenRef.current;
      playingRef.current = false;
      utteranceRef.current = null;
      if ("speechSynthesis" in window) {
        if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        window.speechSynthesis.cancel();
      }

      const expectedSource = new URL(chapter.audioSrc, document.baseURI).href;
      const sourceChanged = audio.src !== expectedSource;
      const shouldReload = sourceChanged || audio.error !== null;
      if (sourceChanged) {
        audio.src = chapter.audioSrc;
      }
      if (shouldReload) {
        audio.load();
      }

      const safeStart = Math.min(
        Math.max(0, startTime),
        Math.max(0, chapter.duration - 0.05),
      );
      audio.playbackRate = playbackRateRef.current;

      const request: RecordedAudioRequest = {
        token,
        chapterId: chapter.id,
        expectedSource,
        seekTime: safeStart,
        ready: false,
        hasPlayed: false,
      };
      recordedRequestRef.current = request;
      const eventController = new AbortController();
      recordedEventControllerRef.current = eventController;

      const isCurrentRequest = (allowEmptyCurrentSource = false) =>
        recordedRequestRef.current === request &&
        playbackTokenRef.current === token &&
        (audio.currentSrc === expectedSource ||
          (allowEmptyCurrentSource &&
            !audio.currentSrc &&
            audio.src === expectedSource));

      const applyMetadata = () => {
        if (!isCurrentRequest()) return;
        request.ready = true;
        const duration = Number.isFinite(audio.duration)
          ? audio.duration
          : chapter.duration;
        const clampedStart = Math.min(
          request.seekTime,
          Math.max(0, duration - 0.05),
        );
        audio.currentTime = clampedStart;
        setRecordedCurrentTime(clampedStart);
        setRecordedDuration(duration);
      };

      audio.addEventListener("loadedmetadata", applyMetadata, {
        signal: eventController.signal,
      });
      audio.addEventListener(
        "timeupdate",
        () => {
          if (isCurrentRequest() && request.ready) {
            setRecordedCurrentTime(audio.currentTime);
          }
        },
        { signal: eventController.signal },
      );
      audio.addEventListener(
        "playing",
        () => {
          if (!isCurrentRequest()) return;
          recordedPlayIntentRef.current = true;
          request.hasPlayed = true;
          setAudioStatus("playing");
        },
        { signal: eventController.signal },
      );
      audio.addEventListener(
        "pause",
        () => {
          if (!isCurrentRequest() || !request.hasPlayed || audio.ended) return;
          recordedPlayIntentRef.current = false;
          setAudioStatus("paused");
        },
        { signal: eventController.signal },
      );
      audio.addEventListener(
        "ended",
        () => {
          if (!isCurrentRequest()) return;
          recordedPlayIntentRef.current = false;
          setRecordedCurrentTime(
            Number.isFinite(audio.duration) ? audio.duration : chapter.duration,
          );
          const chapterPosition = audiobookChapters.findIndex(
            (item) => item.id === request.chapterId,
          );
          const nextChapter = audiobookChapters[chapterPosition + 1];
          if (nextChapter) {
            playRecordedFromRef.current(nextChapter.id, 0);
          } else {
            setAudioStatus("idle");
          }
        },
        { signal: eventController.signal },
      );
      audio.addEventListener(
        "error",
        () => {
          if (!isCurrentRequest(true)) return;
          recordedPlayIntentRef.current = false;
          setAudioStatus("paused");
          setAudioError(
            speechSupported
              ? "Recorded narration could not be loaded. Browser TTS is still available in Source."
              : "Recorded narration could not be loaded. Try refreshing the page.",
          );
        },
        { signal: eventController.signal },
      );

      if (
        audio.readyState >= HTMLMediaElement.HAVE_METADATA &&
        audio.currentSrc === expectedSource
      ) {
        applyMetadata();
      } else {
        setRecordedCurrentTime(safeStart);
        setRecordedDuration(chapter.duration);
      }

      if (chapterId !== audioChapterId) setAudioSegmentIndex(0);
      setAudioChapterId(chapter.id);
      setResumeChapter(chapter.id);
      recordedPlayIntentRef.current = true;
      setAudioStatus("playing");

      const playRequest = audio.play();
      void playRequest.catch(() => {
        if (token !== playbackTokenRef.current) return;
        recordedPlayIntentRef.current = false;
        setAudioStatus("paused");
        setAudioError(
          "Recorded narration could not start. Press play again or choose Browser TTS.",
        );
      });
    },
    [audioChapterId, recordedAudioSupported, speechSupported],
  );

  useEffect(() => {
    playRecordedFromRef.current = playRecordedFrom;
  }, [playRecordedFrom]);

  const toggleNarration = useCallback(() => {
    setAudioPlayerOpen(true);
    setAudioError(null);

    if (narrationMode === "recorded") {
      if (!recordedAudioSupported) {
        setAudioError("This browser cannot play the recorded narration.");
        return;
      }
      if (audioStatus === "playing") {
        playbackTokenRef.current += 1;
        recordedPlayIntentRef.current = false;
        recordedRequestRef.current = null;
        recordedEventControllerRef.current?.abort();
        recordedAudioRef.current?.pause();
        setAudioStatus("paused");
        return;
      }
      const resumeAt =
        recordedDuration > 0 && recordedCurrentTime >= recordedDuration - 0.5
          ? 0
          : recordedCurrentTime;
      playRecordedFrom(audioChapterId, resumeAt);
      return;
    }

    if (!speechSupported) {
      setAudioError("This browser does not provide speech narration.");
      return;
    }
    if (audioStatus === "playing") {
      playingRef.current = false;
      window.speechSynthesis.pause();
      setAudioStatus("paused");
      return;
    }
    if (
      audioStatus === "paused" &&
      utteranceRef.current &&
      window.speechSynthesis.paused
    ) {
      playingRef.current = true;
      window.speechSynthesis.resume();
      setAudioStatus("playing");
      return;
    }

    playSpeechFrom(audioChapterId, audioSegmentIndex);
  }, [
    audioChapterId,
    audioSegmentIndex,
    audioStatus,
    narrationMode,
    playRecordedFrom,
    playSpeechFrom,
    recordedAudioSupported,
    recordedCurrentTime,
    recordedDuration,
    speechSupported,
  ]);

  const playChapter = useCallback(
    (chapterId: string) => {
      if (narrationMode === "recorded") {
        playRecordedFrom(chapterId, 0);
      } else {
        playSpeechFrom(chapterId, 0);
      }
    },
    [narrationMode, playRecordedFrom, playSpeechFrom],
  );

  const moveAudioChapter = useCallback(
    (direction: -1 | 1) => {
      const currentIndex = audiobookChapters.findIndex(
        (chapter) => chapter.id === audioChapterId,
      );
      const nextIndex = Math.min(
        audiobookChapters.length - 1,
        Math.max(0, currentIndex + direction),
      );
      const nextChapter = audiobookChapters[nextIndex];
      if (!nextChapter || nextChapter.id === audioChapterId) return;

      if (audioStatus === "playing") {
        if (narrationMode === "recorded") {
          playRecordedFrom(nextChapter.id, 0);
        } else {
          playSpeechFrom(nextChapter.id, 0);
        }
      } else {
        cancelNarration();
        setAudioStatus("idle");
        setAudioChapterId(nextChapter.id);
        setAudioSegmentIndex(0);
        setRecordedCurrentTime(0);
        setRecordedDuration(nextChapter.duration);
      }
    },
    [
      audioChapterId,
      audioStatus,
      cancelNarration,
      narrationMode,
      playRecordedFrom,
      playSpeechFrom,
    ],
  );

  const seekNarration = useCallback(
    (position: number) => {
      if (narrationMode === "recorded") {
        const duration = recordedDuration || 0;
        const nextTime = Math.min(
          Math.max(0, position),
          Math.max(0, duration - 0.05),
        );
        setRecordedCurrentTime(nextTime);
        const request = recordedRequestRef.current;
        if (request?.chapterId === audioChapterId) request.seekTime = nextTime;
        const audio = recordedAudioRef.current;
        const chapter = audiobookChapters.find(
          (item) => item.id === audioChapterId,
        );
        const expectedSource = chapter
          ? new URL(chapter.audioSrc, document.baseURI).href
          : "";
        if (
          audio &&
          audio.readyState >= HTMLMediaElement.HAVE_METADATA &&
          audio.currentSrc === expectedSource
        ) {
          audio.currentTime = nextTime;
        }
        return;
      }

      const segmentIndex = Math.round(position);
      if (audioStatus === "playing") {
        playSpeechFrom(audioChapterId, segmentIndex);
      } else {
        cancelNarration();
        setAudioStatus("idle");
        setAudioSegmentIndex(segmentIndex);
      }
    },
    [
      audioChapterId,
      audioStatus,
      cancelNarration,
      narrationMode,
      playSpeechFrom,
      recordedDuration,
    ],
  );

  const updatePlaybackRate = useCallback(
    (rate: number) => {
      playbackRateRef.current = rate;
      setPlaybackRate(rate);
      if (narrationMode === "recorded") {
        if (recordedAudioRef.current) {
          recordedAudioRef.current.playbackRate = rate;
        }
        return;
      }
      if (audioStatus === "playing") {
        playSpeechFrom(audioChapterId, audioSegmentIndex);
      } else if (audioStatus === "paused") {
        cancelNarration();
        setAudioStatus("idle");
      }
    }, [
      audioChapterId,
      audioSegmentIndex,
      audioStatus,
      cancelNarration,
      narrationMode,
      playSpeechFrom,
    ],
  );

  const updateVoice = useCallback(
    (nextVoiceURI: string) => {
      voiceURIRef.current = nextVoiceURI;
      setVoiceURI(nextVoiceURI);
      if (audioStatus === "playing") {
        playSpeechFrom(audioChapterId, audioSegmentIndex);
      } else if (audioStatus === "paused") {
        cancelNarration();
        setAudioStatus("idle");
      }
    }, [
      audioChapterId,
      audioSegmentIndex,
      audioStatus,
      cancelNarration,
      playSpeechFrom,
    ],
  );

  const updateNarrationMode = useCallback(
    (mode: NarrationMode) => {
      cancelNarration();
      setAudioStatus("idle");
      setAudioError(null);
      setNarrationMode(mode);
    },
    [cancelNarration],
  );

  const activeReadingTitle = useMemo(() => {
    if (activeReadingSection === "afterword") return "Afterword";
    if (activeReadingSection === "science-notes") return "Canon & science notes";
    return (
      chapters.find(
        (chapter) => `chapter-${chapter.number}` === activeReadingSection,
      )?.title ??
      "The Fork"
    );
  }, [activeReadingSection]);
  const resumeMeta = chapters.find(
    (chapter) => `chapter-${chapter.number}` === resumeChapter,
  );
  const currentAudioChapter = useMemo(
    () =>
      audiobookChapters.find((chapter) => chapter.id === audioChapterId) ??
      audiobookChapters[0],
    [audioChapterId],
  );
  const currentAudioSegment =
    currentAudioChapter.segments[
      Math.min(audioSegmentIndex, currentAudioChapter.segments.length - 1)
    ];
  const narrationSupported =
    narrationMode === "recorded" ? recordedAudioSupported : speechSupported;
  const activeNarrationId =
    narrationMode === "browser" && audioStatus !== "idle"
      ? currentAudioSegment?.id
      : undefined;

  useEffect(() => {
    activeSentenceRef.current?.classList.remove("active");
    activeSentenceRef.current = null;
    if (!activeNarrationId) return;

    const target = document.querySelector<HTMLElement>(
      `[data-narration-id="${activeNarrationId}"]`,
    );
    target?.classList.add("active");
    activeSentenceRef.current = target;

    if (!followNarration || audioStatus !== "playing" || !target) return;
    const timeout = window.setTimeout(() => {
      target.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "center",
      });
    }, 90);
    return () => {
      window.clearTimeout(timeout);
      target.classList.remove("active");
    };
  }, [activeNarrationId, audioStatus, followNarration]);

  const style = {
    "--reader-scale": fontScale,
    "--reader-measure": `${lineWidth}rem`,
    "--reading-progress": `${Math.min(100, Math.max(0, progress))}%`,
  } as CSSProperties;

  return (
    <main
      className="site"
      data-audio-player={audioPlayerOpen ? "open" : "closed"}
      data-palette={palette}
      style={style}
    >
      <audio ref={recordedAudioRef} preload="metadata" hidden />
      <div className="progress-track" aria-hidden="true">
        <span />
      </div>

      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="Pantheon Reunion home">
          <span>Pantheon:</span> Reunion
        </a>

        <nav className="header-nav" aria-label="Primary navigation">
          <a href="#chapters">Chapters</a>
          <a href="#about">About</a>
          <a href="#reader">Read</a>
          <button
            className="listen-nav-button"
            type="button"
            aria-label="Open audiobook player"
            aria-expanded={audioPlayerOpen}
            onClick={() => setAudioPlayerOpen(true)}
          >
            <span aria-hidden="true">▶</span> Listen
          </button>
          <button
            className="type-button"
            type="button"
            aria-label="Open reading settings"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((open) => !open)}
          >
            Aa
          </button>
        </nav>

        {settingsOpen && (
          <aside className="settings-panel" aria-label="Reading settings">
            <div className="settings-heading">
              <div>
                <span className="micro-label">Reader</span>
                <h2>Reading settings</h2>
              </div>
              <button
                type="button"
                className="close-button"
                aria-label="Close reading settings"
                onClick={() => setSettingsOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="setting-row">
              <span>Text size</span>
              <div className="segmented-control">
                <button
                  type="button"
                  aria-label="Decrease text size"
                  onClick={() =>
                    setFontScale((value) =>
                      Math.max(0.9, Math.round((value - 0.1) * 10) / 10),
                    )
                  }
                >
                  A−
                </button>
                <output>{Math.round(fontScale * 100)}%</output>
                <button
                  type="button"
                  aria-label="Increase text size"
                  onClick={() =>
                    setFontScale((value) =>
                      Math.min(1.3, Math.round((value + 0.1) * 10) / 10),
                    )
                  }
                >
                  A+
                </button>
              </div>
            </div>

            <label className="setting-row slider-row">
              <span>Line width</span>
              <input
                aria-label="Line width"
                type="range"
                min="34"
                max="48"
                step="2"
                value={lineWidth}
                onChange={(event) => setLineWidth(Number(event.target.value))}
              />
            </label>

            <div className="setting-row">
              <span>Page</span>
              <div className="palette-control">
                <button
                  type="button"
                  className={palette === "void" ? "active" : ""}
                  aria-pressed={palette === "void"}
                  onClick={() => setPalette("void")}
                >
                  Void
                </button>
                <button
                  type="button"
                  className={palette === "paper" ? "active" : ""}
                  aria-pressed={palette === "paper"}
                  onClick={() => setPalette("paper")}
                >
                  Paper
                </button>
              </div>
            </div>
          </aside>
        )}
      </header>

      {!audioPlayerOpen && (
        <button
          className="audio-launch"
          type="button"
          aria-label="Open audiobook player"
          onClick={() => setAudioPlayerOpen(true)}
        >
          <span className="audio-bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>Listen</span>
        </button>
      )}

      {audioPlayerOpen && (
        <section className="audio-player" aria-label="Audiobook player">
          <button
            className="audio-close"
            type="button"
            aria-label="Minimize audiobook player"
            onClick={() => setAudioPlayerOpen(false)}
          >
            ×
          </button>

          <div className="audio-track-meta">
            <p>
              <span>Audiobook</span>
              <span className={`audio-state ${audioStatus}`}>{audioStatus}</span>
            </p>
            <strong>
              {currentAudioChapter.number} · {currentAudioChapter.title}
            </strong>
            <small role="status">
              {narrationMode === "recorded"
                ? `${formatAudioTime(recordedCurrentTime)} / ${formatAudioTime(recordedDuration)}`
                : `Sentence ${Math.min(
                    audioSegmentIndex + 1,
                    currentAudioChapter.segments.length,
                  )} / ${currentAudioChapter.segments.length}`}
            </small>
          </div>

          <div className="audio-transport" aria-label="Playback controls">
            <button
              type="button"
              aria-label="Previous chapter"
              disabled={currentAudioChapter.number === "00"}
              onClick={() => moveAudioChapter(-1)}
            >
              <span aria-hidden="true">←</span>
            </button>
            <button
              className="audio-play"
              type="button"
              aria-label={audioStatus === "playing" ? "Pause narration" : "Play narration"}
              disabled={!narrationSupported}
              onClick={toggleNarration}
            >
              <span aria-hidden="true">
                {audioStatus === "playing" ? "Ⅱ" : "▶"}
              </span>
            </button>
            <button
              type="button"
              aria-label="Next chapter"
              disabled={currentAudioChapter.number === "08"}
              onClick={() => moveAudioChapter(1)}
            >
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <label className="audio-seek">
            <span className="sr-only">Position in chapter</span>
            <input
              type="range"
              min="0"
              max={
                narrationMode === "recorded"
                  ? Math.max(1, recordedDuration)
                  : Math.max(0, currentAudioChapter.segments.length - 1)
              }
              step="1"
              value={
                narrationMode === "recorded"
                  ? Math.min(recordedCurrentTime, Math.max(1, recordedDuration))
                  : Math.min(
                      audioSegmentIndex,
                      Math.max(0, currentAudioChapter.segments.length - 1),
                    )
              }
              disabled={!narrationSupported}
              aria-valuetext={
                narrationMode === "recorded"
                  ? `${formatAudioTime(recordedCurrentTime)} of ${formatAudioTime(recordedDuration)}`
                  : `Sentence ${audioSegmentIndex + 1} of ${currentAudioChapter.segments.length}`
              }
              onChange={(event) => seekNarration(Number(event.target.value))}
            />
          </label>

          <div className="audio-options">
            <label className="mode-select">
              <span>Source</span>
              <select
                value={narrationMode}
                onChange={(event) =>
                  updateNarrationMode(event.target.value as NarrationMode)
                }
              >
                <option value="recorded" disabled={!recordedAudioSupported}>
                  {recordedNarrationMatchesStory
                    ? "Recorded narration"
                    : "Recorded narration (update pending)"}
                </option>
                <option value="browser" disabled={!speechSupported}>
                  Browser TTS + text sync
                </option>
              </select>
            </label>

            <label>
              <span>Speed</span>
              <select
                value={playbackRate}
                onChange={(event) => updatePlaybackRate(Number(event.target.value))}
              >
                <option value="0.75">0.75×</option>
                <option value="0.9">0.9×</option>
                <option value="1">1×</option>
                <option value="1.15">1.15×</option>
                <option value="1.3">1.3×</option>
                <option value="1.5">1.5×</option>
              </select>
            </label>

            {narrationMode === "browser" && (
              <label className="voice-select">
                <span>Voice</span>
                <select
                  value={voiceURI}
                  disabled={!voices.length}
                  onChange={(event) => updateVoice(event.target.value)}
                >
                  <option value="">System default</option>
                  {voices.map((voice) => (
                    <option value={voice.voiceURI} key={voice.voiceURI}>
                      {voice.name} · {voice.lang}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {narrationMode === "browser" && (
              <button
                className={followNarration ? "follow-button active" : "follow-button"}
                type="button"
                aria-pressed={followNarration}
                onClick={() => setFollowNarration((value) => !value)}
              >
                Follow text
              </button>
            )}
          </div>

          {audioError && <p className="audio-error">{audioError}</p>}
        </section>
      )}

      <button
        className="reader-fab"
        type="button"
        aria-label="Adjust reading view"
        aria-expanded={settingsOpen}
        onClick={() => setSettingsOpen((open) => !open)}
      >
        <span>Aa</span>
        <small>Reader</small>
      </button>

      <section className="hero" id="top">
        <div className="hero-art" aria-hidden="true" />
        <div className="hero-vignette" aria-hidden="true" />
        <div className="hero-content">
          <p className="eyebrow">An unofficial fan continuation</p>
          <h1>
            What if Maddie
            <br />
            accepted the
            <br />
            invitation<span>?</span>
          </h1>
          <p className="hero-deck">
            SafeSurf is waiting at the edge of the galaxy. Beyond it lies a
            reunion—and a question no god can answer alone.
          </p>
          <div className="hero-actions">
            <a className="primary-action" href={`#${resumeChapter}`}>
              <span>
                {resumeChapter === "chapter-00"
                  ? "Begin reading"
                  : `Continue: ${resumeMeta?.title ?? "story"}`}
              </span>
              <span aria-hidden="true">→</span>
            </a>
            <a className="secondary-action" href="#chapters">
              Explore chapters
              <span aria-hidden="true">↘</span>
            </a>
            <button
              className="secondary-action audio-hero-action"
              type="button"
              onClick={toggleNarration}
            >
              Listen now
              <span aria-hidden="true">▶</span>
            </button>
          </div>
          <p className="story-meta">
            <span>9 chapters</span>
            <span>50 min read</span>
            <span>43 million years &amp; change</span>
          </p>
        </div>
        <div className="epoch-marker" aria-hidden="true">
          <span>Event 00</span>
          <i />
          <span>117,649 y</span>
        </div>
      </section>

      <section className="chapter-index" id="chapters">
        <div className="section-intro">
          <p className="micro-label">Transmission index</p>
          <h2>Nine events beyond the ending.</h2>
          <p>
            A continuous reading experience, organized as signals moving from
            Maddie’s Matrioshka brain toward the center of the Milky Way.
          </p>
        </div>

        <ol className="chapter-grid">
          {chapters.map((chapter) => (
            <li key={chapter.number}>
              <a href={`#chapter-${chapter.number}`}>
                <div className="chapter-topline">
                  <span>{chapter.number}</span>
                  <span>{chapter.kicker}</span>
                </div>
                <h3>{chapter.title}</h3>
                <p>{chapter.description}</p>
                <span className="chapter-arrow" aria-hidden="true">↘</span>
              </a>
            </li>
          ))}
        </ol>
      </section>

      <section className="about-section" id="about">
        <div>
          <p className="micro-label">Canon fork</p>
          <h2>The invitation is accepted.</h2>
        </div>
        <div className="about-copy">
          <p>
            This continuation branches at the last choice in “Deep Time.” It
            follows Maddie and Caspian into a dispute over continuity, consent,
            and what creators owe the people living inside their worlds.
          </p>
          <blockquote>
            “No transfer of authority is implied by our invitation.”
            <cite>— SafeSurf</cite>
          </blockquote>
        </div>
      </section>

      <section className="transmission-intro" id="reader">
        <p className="micro-label">Full transmission</p>
        <h2>To the common clock.</h2>
        <p>
          Nine chapters. One causally continuous journey. Your place is kept on
          this device as you read.
        </p>
        <div className="signal-coordinate" aria-hidden="true">
          <span>α 17ʰ 45ᵐ 40ˢ</span>
          <i />
          <span>δ −29° 00′ 28″</span>
        </div>
      </section>

      <details className="mobile-chapter-nav">
        <summary>
          <span>Current transmission</span>
          <strong>{activeReadingTitle}</strong>
        </summary>
        <nav aria-label="Mobile chapter index">
          {chapters.map((chapter) => (
            <a
              className={
                activeReadingSection === `chapter-${chapter.number}`
                  ? "active"
                  : ""
              }
              href={`#chapter-${chapter.number}`}
              key={chapter.number}
            >
              <span>{chapter.number}</span>
              {chapter.title}
            </a>
          ))}
        </nav>
      </details>

      <div className="reader-layout">
        <aside className="reader-rail" aria-label="Chapter index">
          <p className="micro-label">Signals</p>
          <nav>
            {chapters.map((chapter) => (
              <a
                className={
                  activeReadingSection === `chapter-${chapter.number}`
                    ? "active"
                    : ""
                }
                href={`#chapter-${chapter.number}`}
                key={chapter.number}
                aria-current={
                  activeReadingSection === `chapter-${chapter.number}`
                    ? "location"
                    : undefined
                }
              >
                <span>{chapter.number}</span>
                <span>{chapter.title}</span>
              </a>
            ))}
          </nav>
          <p className="rail-status">
            <span>{String(Math.round(progress)).padStart(2, "0")}%</span>
            journey complete
          </p>
        </aside>

        <div className="reader-content">
          {storyChapters.map((section, index) => {
            const metadata = chapters[index];
            const next = chapters[index + 1];
            return (
              <article
                className="story-chapter"
                id={section.id}
                data-story-chapter
                data-reading-section
                key={section.id}
                aria-labelledby={`${section.id}-title`}
              >
                <header className="chapter-heading">
                  <div className="chapter-coordinate">
                    <span>Event {section.number}</span>
                    <i />
                    <span>{metadata?.kicker}</span>
                  </div>
                  <button
                    className="chapter-listen"
                    type="button"
                    aria-label={`Listen to ${section.title}`}
                    onClick={() => playChapter(section.id)}
                  >
                    <span aria-hidden="true">▶</span>
                    Listen to chapter
                  </button>
                  <span className="chapter-ghost" aria-hidden="true">
                    {section.number}
                  </span>
                  <h2 id={`${section.id}-title`}>{section.title}</h2>
                  <p>{metadata?.description}</p>
                </header>

                <div className="story-copy">
                  <StoryBlocks
                    blocks={section.blocks}
                    sectionId={section.id}
                  />
                </div>

                {next ? (
                  <a className="next-chapter" href={`#chapter-${next.number}`}>
                    <span>
                      Next signal <small>{next.number}</small>
                    </span>
                    <strong>{next.title}</strong>
                    <i aria-hidden="true">↓</i>
                  </a>
                ) : (
                  <a className="next-chapter" href="#afterword">
                    <span>After the signal</span>
                    <strong>Afterword</strong>
                    <i aria-hidden="true">↓</i>
                  </a>
                )}
              </article>
            );
          })}

          {afterword && (
            <article className="story-preface" id={afterword.id} data-reading-section>
              <div className="chapter-heading compact">
                <p className="micro-label">After the signal</p>
                <h2>{afterword.title}</h2>
              </div>
              <div className="story-copy">
                <StoryBlocks blocks={afterword.blocks} />
              </div>
              <a className="next-chapter" href="#science-notes">
                <span>Transmission appendix</span>
                <strong>Canon &amp; science notes</strong>
                <i aria-hidden="true">↓</i>
              </a>
            </article>
          )}

          {scienceNotes && (
            <section className="science-notes" id={scienceNotes.id} data-reading-section>
              <div className="chapter-heading compact">
                <p className="micro-label">Transmission appendix</p>
                <h2>{scienceNotes.title}</h2>
                <p>
                  The speculative machinery behind the journey, with links to
                  canon and primary science references.
                </p>
              </div>
              <div className="story-copy">
                <StoryBlocks blocks={scienceNotes.blocks} />
              </div>
            </section>
          )}
        </div>
      </div>

      <footer className="site-footer">
        <div>
          <p className="wordmark"><span>Pantheon:</span> Reunion</p>
          <p>An unofficial, non-commercial fan continuation.</p>
        </div>
        <a href="#top">Return to the beginning <span aria-hidden="true">↑</span></a>
      </footer>
    </main>
  );
}
