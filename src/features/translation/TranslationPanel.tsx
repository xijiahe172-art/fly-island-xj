import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Check, Clipboard, Copy, LoaderCircle, X } from "lucide-react";
import { useTranslation } from "../../i18n";
import {
  copyTranslationResult,
  deleteTranslationSecret,
  hasTranslationSecret,
  readTranslationClipboard,
  saveTranslationSecret,
  translateText,
} from "../../windows/translation/api";
import {
  loadSettings,
  saveTranslationSettings,
  type Direction,
  type TranslationSettings,
} from "../../windows/translation/storage";
import "./TranslationPanel.css";

type SourceChoice = "auto" | "zh" | "en";
type TargetChoice = "bilingual" | "zh" | "en";

function toChoices(direction: Direction): [SourceChoice, TargetChoice] {
  if (direction === "zh-en") return ["zh", "en"];
  if (direction === "en-zh") return ["en", "zh"];
  return ["auto", "bilingual"];
}

function toDirection(source: SourceChoice, target: TargetChoice): Direction {
  if (target === "bilingual") {
    if (source === "zh") return "zh-en";
    if (source === "en") return "en-zh";
    return "auto";
  }
  return target === "en" ? "zh-en" : "en-zh";
}

export function TranslationPanel() {
  const t = useTranslation();
  const [settings, setSettings] = useState<TranslationSettings>(loadSettings);
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [hasSecret, setHasSecret] = useState(false);
  const [didCopy, setDidCopy] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [secretDraft, setSecretDraft] = useState("");
  const [savingSecret, setSavingSecret] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestId = useRef(0);
  const [source, target] = toChoices(settings.direction);

  useEffect(() => {
    saveTranslationSettings(settings);
  }, [settings]);

  useEffect(() => {
    let disposed = false;
    void hasTranslationSecret()
      .then((saved) => {
        if (!disposed) setHasSecret(saved);
      })
      .catch((failure) => {
        if (!disposed) setError(String(failure));
      });
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
    };
  }, []);

  const updateDirection = (nextSource: SourceChoice, nextTarget: TargetChoice) => {
    setSettings((current) => ({
      ...current,
      direction: toDirection(nextSource, nextTarget),
    }));
    setOutput("");
    setError("");
    setDidCopy(false);
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  const submit = async () => {
    const text = input.trim();
    if (!text) {
      setError(t.translator.emptySource);
      return;
    }
    if (Array.from(text).length > 5000) {
      setError(t.translator.tooLong);
      return;
    }
    const currentId = ++requestId.current;
    setError("");
    setOutput("");
    setIsLoading(true);
    try {
      const translated = await translateText(text, settings.direction);
      if (currentId === requestId.current) setOutput(translated);
    } catch (failure) {
      if (currentId === requestId.current) setError(String(failure));
    } finally {
      if (currentId === requestId.current) setIsLoading(false);
    }
  };

  const paste = async () => {
    try {
      const text = await readTranslationClipboard();
      if (text) {
        setInput(text);
        setError("");
        setOutput("");
        setDidCopy(false);
      } else {
        setError(t.translator.emptyClipboard);
      }
      inputRef.current?.focus();
    } catch (failure) {
      setError(String(failure));
    }
  };

  const clearSource = () => {
    requestId.current += 1;
    setInput("");
    setOutput("");
    setError("");
    setDidCopy(false);
    setIsLoading(false);
    inputRef.current?.focus();
  };

  const copyResult = async () => {
    if (!output) return;
    try {
      await copyTranslationResult(output);
      setDidCopy(true);
    } catch (failure) {
      setError(String(failure));
    }
  };

  const saveSecret = async () => {
    if (!secretDraft.trim()) return;
    setSavingSecret(true);
    try {
      await saveTranslationSecret(secretDraft);
      setSecretDraft("");
      setHasSecret(true);
      setError("");
    } catch (failure) {
      setError(String(failure));
    } finally {
      setSavingSecret(false);
    }
  };

  const removeSecret = async () => {
    try {
      await deleteTranslationSecret();
      setHasSecret(false);
      setSecretDraft("");
    } catch (failure) {
      setError(String(failure));
    }
  };

  const openConfig = useCallback(() => {
    setError("");
    setShowConfig(true);
  }, []);

  if (showConfig) {
    return (
      <div className="translation-panel translation-panel--config">
        <header className="translation-panel__config-head">
          <button
            className="translation-panel__icon"
            type="button"
            title={t.translator.closeLabel}
            aria-label={t.translator.closeLabel}
            onClick={() => setShowConfig(false)}
          >
            <X size={14} />
          </button>
          <h2>{t.translator.settings}</h2>
        </header>
        <p className="translation-panel__hint">{t.translator.credentialHint}</p>
        <label className="translation-panel__field">
          <span>
            {t.translator.secret}
            {hasSecret && <em>{t.common.saved}</em>}
          </span>
          <input
            type="password"
            autoComplete="off"
            value={secretDraft}
            onChange={(event) => setSecretDraft(event.target.value)}
            placeholder={hasSecret ? t.translator.replaceSecret : t.translator.enterSecret}
          />
        </label>
        <div className="translation-panel__config-actions">
          <button
            className="translation-panel__primary"
            type="button"
            onClick={() => void saveSecret()}
            disabled={!secretDraft.trim() || savingSecret}
          >
            {t.translator.saveSecret}
          </button>
          {hasSecret && (
            <button
              className="translation-panel__secondary"
              type="button"
              onClick={() => void removeSecret()}
            >
              {t.translator.deleteSecret}
            </button>
          )}
        </div>
        {error && (
          <p className="translation-panel__error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="translation-panel">
      <div className="translation-panel__toolbar">
        <div className="translation-panel__languages">
          <select
            aria-label={t.translator.direction}
            value={source}
            disabled={isLoading}
            onChange={(event) => {
              const nextSource = event.target.value as SourceChoice;
              const nextTarget: TargetChoice =
                nextSource === "auto" ? "bilingual" : nextSource === "zh" ? "en" : "zh";
              updateDirection(nextSource, nextTarget);
            }}
          >
            <option value="auto">{t.translator.auto}</option>
            <option value="zh">{t.translator.chinese}</option>
            <option value="en">{t.translator.english}</option>
          </select>
          <ArrowRight size={14} aria-hidden="true" />
          <select
            aria-label={t.translator.direction}
            value={target}
            disabled={isLoading}
            onChange={(event) => {
              updateDirection(source, event.target.value as TargetChoice);
            }}
          >
            {source === "auto" && <option value="bilingual">{t.translator.bilingual}</option>}
            {source === "zh" && <option value="en">{t.translator.english}</option>}
            {source === "en" && <option value="zh">{t.translator.chinese}</option>}
          </select>
        </div>
        <span className="translation-panel__provider">DeepSeek</span>
      </div>
      <div className="translation-panel__source">
        <textarea
          ref={inputRef}
          aria-label={t.translator.source}
          value={input}
          placeholder={t.translator.panelPlaceholder}
          onChange={(event) => {
            setInput(event.target.value);
            setError("");
            setDidCopy(false);
          }}
          onKeyDown={handleInputKeyDown}
        />
        {input && (
          <button
            className="translation-panel__clear"
            type="button"
            title={t.translator.clearSource}
            aria-label={t.translator.clearSource}
            onClick={clearSource}
          >
            <X size={13} />
          </button>
        )}
      </div>
      <div
        className={`translation-panel__result${output ? " translation-panel__result--filled" : ""}`}
        aria-live="polite"
        aria-busy={isLoading}
        aria-label={t.translator.result}
      >
        {output || (
          <span className="translation-panel__empty">
            {isLoading && (
              <LoaderCircle className="translation-panel__spinner" size={14} aria-hidden="true" />
            )}
            {isLoading ? t.translator.loading : t.translator.emptyResult}
          </span>
        )}
      </div>
      <div className="translation-panel__footer">
        <div className="translation-panel__status">
          {error ? (
            <span className="translation-panel__error" role="alert">
              {error}
            </span>
          ) : (
            !hasSecret && (
              <button className="translation-panel__setup" type="button" onClick={openConfig}>
                {t.translator.configureService}
              </button>
            )
          )}
        </div>
        <button
          className="translation-panel__icon"
          type="button"
          title={t.translator.paste}
          aria-label={t.translator.paste}
          onClick={() => void paste()}
        >
          <Clipboard size={14} />
        </button>
        <button
          className="translation-panel__icon"
          type="button"
          title={t.translator.copy}
          aria-label={didCopy ? t.translator.copied : t.translator.copy}
          onClick={() => void copyResult()}
          disabled={!output}
        >
          {didCopy ? <Check size={14} /> : <Copy size={14} />}
        </button>
        <button
          className="translation-panel__primary"
          type="button"
          onClick={() => void submit()}
          disabled={isLoading}
        >
          {isLoading ? t.translator.loading : t.translator.translate}
        </button>
      </div>
    </div>
  );
}
