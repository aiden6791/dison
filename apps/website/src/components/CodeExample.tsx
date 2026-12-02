import { useLocale } from "@/content/i18n";
import { useState } from "react";

import { source } from "@/content/site";
import { examples } from "@/content/examples";
import { CopyButton } from "@/components/CopyButton";

function HighlightedCode({ code }: { code: string }) {
  const tokens = code.split(
    /("(?:[^"\\]|\\.)*"|#[^\n]*|\b(?:import|from|type|class|extends|public|protected|async|const|if|await|export|default|new|void)\b)/g,
  );

  return (
    <code>
      {tokens.map((token, index) => {
        const color = token.startsWith('"')
          ? "str"
          : token.startsWith("#")
            ? "comment"
            : index % 2 === 1
              ? "kw"
              : undefined;
        return (
          <span className={color} key={index}>
            {token}
          </span>
        );
      })}
    </code>
  );
}

export function CodeExample() {
  const { t } = useLocale();
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const example = examples[selected] ?? examples[0];

  return (
    <div className={expanded ? "example-wrap expanded" : "example-wrap"}>
      <button
        className="example-toggle"
        type="button"
        aria-controls="example-panel"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <strong>{t("example.title")}</strong>
        <span aria-hidden="true">{expanded ? "−" : "+"}</span>
      </button>
      <div className="codebox" id="example-panel">
        <div className="code-top">
          <span>{t("example.title")}</span>
          <CopyButton key={example.id} value={example.code} label={t("example.copy")} />
        </div>
        <div className="tabs" role="tablist" aria-label={t("example.title")}>
          {examples.map((item, index) => (
            <button
              key={item.id}
              type="button"
              id={`tab-${item.id}`}
              role="tab"
              tabIndex={index === selected ? 0 : -1}
              aria-selected={index === selected}
              aria-controls={`panel-${item.id}`}
              onClick={() => setSelected(index)}
              onKeyDown={(event) => {
                const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
                if (!step && event.key !== "Home" && event.key !== "End") {
                  return;
                }
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? examples.length - 1
                      : (index + step + examples.length) % examples.length;
                setSelected(next);
                document.getElementById(`tab-${examples[next]?.id}`)?.focus();
              }}
            >
              {item.title}
            </button>
          ))}
        </div>
        {examples.map((item, index) => (
          <pre
            key={item.id}
            id={`panel-${item.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${item.id}`}
            hidden={selected !== index}
            tabIndex={0}
          >
            <HighlightedCode code={item.code} />
          </pre>
        ))}
      </div>
      <p className="example-note">
        {t("example.note")}{" "}
        <a href={`${source}/examples/NativeDiscord.ts`}>
          {t("example.view")} ↗
        </a>
      </p>
    </div>
  );
}
