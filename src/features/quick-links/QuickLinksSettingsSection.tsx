import { useState } from "react";
import { useTranslation } from "../../i18n";
import { QuickLinkEditor } from "./QuickLinkEditor";
import { QuickLinkIcon } from "./QuickLinkIcon";
import { makeQuickLink, quickLinkTabDisplayName, quickLinksInTab } from "./quickLinks";
import { SEARCH_ENGINE_IDS, CUSTOM_SEARCH_ENGINES_MAX } from "./searchEngines";
import {
  addCustomSearchEngine,
  addQuickLink,
  addQuickLinkTab,
  moveQuickLink,
  removeCustomSearchEngine,
  removeQuickLink,
  removeQuickLinkTab,
  renameQuickLinkTab,
  setQuickLinkActiveTab,
  setQuickLinksSearchEngine,
  useCustomSearchEngines,
  useQuickLinkActiveTab,
  useQuickLinks,
  useQuickLinksSearchEngine,
  useQuickLinkTabs,
  type QuickLinkSaveResult,
} from "./useQuickLinks";
import "./QuickLinksSettingsSection.css";

/** Manage the quick-links plugin from the settings window, not only from the island. */
export function QuickLinksSettingsSection() {
  const copy = useTranslation().quickLinks;
  const text = copy.settings;
  const tabText = copy.tabs;
  const { links } = useQuickLinks();
  const tabs = useQuickLinkTabs();
  const activeTabId = useQuickLinkActiveTab();
  const engine = useQuickLinksSearchEngine();
  const customEngines = useCustomSearchEngines();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [addError, setAddError] = useState<QuickLinkSaveResult | null>(null);
  const [engineName, setEngineName] = useState("");
  const [engineTemplate, setEngineTemplate] = useState("");
  const [engineInvalid, setEngineInvalid] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.id === activeTabId));
  const activeTab = tabs[activeIndex] ?? tabs[0];
  const visibleLinks = activeTab ? quickLinksInTab(links, tabs, activeTab.id) : [];
  const enginesFull = customEngines.length >= CUSTOM_SEARCH_ENGINES_MAX;
  const canDeleteTab = tabs.length > 1 && activeTab && activeTab.id !== tabs[0].id;
  const engineOptions = [
    ...SEARCH_ENGINE_IDS.map((id) => ({ id, name: text.engineNames[id] })),
    ...customEngines.map((item) => ({ id: item.id, name: item.name })),
  ];

  const add = () => {
    const link = makeQuickLink(name, url);
    if (!link) {
      setAddError("invalid-url");
      return;
    }
    const result = addQuickLink({ ...link, tab: activeTab?.id });
    if (result !== "ok") {
      setAddError(result);
      return;
    }
    setAddError(null);
    setName("");
    setUrl("");
  };

  const addEngine = () => {
    if (enginesFull) return;
    const created = addCustomSearchEngine(engineName, engineTemplate);
    setEngineInvalid(!created);
    if (!created) return;
    setEngineName("");
    setEngineTemplate("");
  };

  const addDescription =
    addError === "invalid-url"
      ? text.invalidUrl
      : addError === "duplicate-url"
        ? text.duplicateUrl
        : addError === "full"
          ? text.full
          : addError === "storage"
            ? text.saveFailed
            : text.addHint;

  return (
    <section className="settings-section quick-links-settings">
      <div className="settings-section__header">
        <span>{text.title}</span>
      </div>
      <p className="quick-links-settings__hint">{text.linksHint}</p>

      <div className="quick-links-settings__group">
        <div className="quick-links-settings__label">{text.searchEngine}</div>
        <div className="quick-links-settings__chips">
          {engineOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`quick-links-settings__chip${engine === option.id ? " quick-links-settings__chip--active" : ""}`}
              aria-pressed={engine === option.id}
              onClick={() => setQuickLinksSearchEngine(option.id)}
            >
              {option.name}
            </button>
          ))}
        </div>
        <p className="quick-links-settings__subhint">{text.searchEngineHint}</p>
      </div>

      <div className="quick-links-settings__group">
        <div className="quick-links-settings__label">{text.customEngines}</div>
        <div className="quick-links-settings__inline">
          <input
            className="quick-links-settings__input"
            aria-label={text.customEngineName}
            value={engineName}
            placeholder={text.customEngineNamePlaceholder}
            onChange={(event) => { setEngineName(event.target.value); setEngineInvalid(false); }}
          />
          <input
            className="quick-links-settings__input"
            aria-label={text.customEngineTemplate}
            value={engineTemplate}
            placeholder={text.customEngineTemplatePlaceholder}
            onChange={(event) => { setEngineTemplate(event.target.value); setEngineInvalid(false); }}
            onKeyDown={(event) => { if (event.key === "Enter") addEngine(); }}
          />
          <button type="button" className="quick-links-settings__button" disabled={enginesFull} onClick={addEngine}>
            {text.customEngineAdd}
          </button>
        </div>
        <p className="quick-links-settings__subhint">
          {engineInvalid ? text.customEngineInvalid : enginesFull ? text.customEngineFull : text.customEnginesHint}
        </p>
        {customEngines.map((item) => (
          <div key={item.id} className="quick-links-settings__row">
            <span className="quick-links-settings__name">{item.name}</span>
            <span className="quick-links-settings__url" title={item.template}>{item.template}</span>
            <button type="button" className="quick-links-settings__link-button quick-links-settings__link-button--danger" onClick={() => removeCustomSearchEngine(item.id)}>
              {text.customEngineRemove}
            </button>
          </div>
        ))}
      </div>

      <div className="quick-links-settings__group">
        <div className="quick-links-settings__label">{tabText.label}</div>
        <div className="quick-links-settings__chips">
          {tabs.map((tab, index) => (
            <button
              key={tab.id}
              type="button"
              className={`quick-links-settings__chip${activeTab?.id === tab.id ? " quick-links-settings__chip--active" : ""}`}
              onClick={() => setQuickLinkActiveTab(tab.id)}
            >
              {quickLinkTabDisplayName(tab, index, tabText)}
            </button>
          ))}
          <button type="button" className="quick-links-settings__chip" onClick={() => { addQuickLinkTab(); }}>
            + {tabText.add}
          </button>
        </div>
        {activeTab && (
          <div className="quick-links-settings__inline">
            <input
              className="quick-links-settings__input"
              aria-label={tabText.name}
              value={activeTab.name}
              placeholder={quickLinkTabDisplayName(activeTab, activeIndex, tabText)}
              maxLength={4}
              onChange={(event) => renameQuickLinkTab(activeTab.id, event.target.value)}
            />
            {canDeleteTab && (
              <button type="button" className="quick-links-settings__link-button quick-links-settings__link-button--danger" onClick={() => removeQuickLinkTab(activeTab.id)}>
                {tabText.remove}
              </button>
            )}
          </div>
        )}
        <p className="quick-links-settings__subhint">{tabText.settingsHint}</p>
      </div>

      <div className="quick-links-settings__group">
        {visibleLinks.length === 0 && <p className="quick-links-settings__subhint">{text.empty}</p>}
        {visibleLinks.map((link, index) => (
          <div key={link.id} className="quick-links-settings__link">
            {editingId === link.id ? (
              <QuickLinkEditor link={link} onDone={() => setEditingId(null)} />
            ) : (
              <>
                <QuickLinkIcon link={link} size={28} />
                <div className="quick-links-settings__link-meta">
                  <span className="quick-links-settings__name">{link.name}</span>
                  <span className="quick-links-settings__url" title={link.url}>{link.url}</span>
                </div>
                <div className="quick-links-settings__link-actions">
                  <button type="button" disabled={index === 0} className="quick-links-settings__link-button" title="上移" onClick={() => moveQuickLink(link.id, index - 1)}>↑</button>
                  <button type="button" disabled={index === visibleLinks.length - 1} className="quick-links-settings__link-button" title="下移" onClick={() => moveQuickLink(link.id, index + 1)}>↓</button>
                  <button type="button" className="quick-links-settings__link-button" onClick={() => setEditingId(link.id)}>{text.edit}</button>
                  <button type="button" className="quick-links-settings__link-button quick-links-settings__link-button--danger" onClick={() => removeQuickLink(link.id)}>{text.remove}</button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="quick-links-settings__group">
        <div className="quick-links-settings__label">{text.add}</div>
        <div className="quick-links-settings__inline">
          <input className="quick-links-settings__input" aria-label={text.name} placeholder={text.name} value={name} maxLength={40} onChange={(event) => { setName(event.target.value); setAddError(null); }} />
          <input className="quick-links-settings__input" aria-label={text.url} placeholder={text.urlPlaceholder} value={url} maxLength={2048} onChange={(event) => { setUrl(event.target.value); setAddError(null); }} onKeyDown={(event) => { if (event.key === "Enter") add(); }} />
          <button type="button" className="quick-links-settings__button" onClick={add}>{text.add}</button>
        </div>
        <p className="quick-links-settings__subhint">{addDescription}</p>
      </div>
    </section>
  );
}
