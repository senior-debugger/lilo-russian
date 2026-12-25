import { useEffect, useRef } from "react";
import { useProject, useProjectState } from "./ProjectProvider";

/**
 * The in-page "unsaved changes" question (never `window.confirm`): Save, Don't save, Cancel. Esc
 * cancels. Shown for closing, New, Open and Revert.
 */
export function ConfirmDialog() {
  const m = useProject();
  const confirm = useProjectState((s) => s.confirm);
  const first = useRef<HTMLButtonElement>(null);
  const trigger = useRef<Element | null>(null);

  useEffect(() => {
    if (!confirm) return;
    trigger.current = document.activeElement;
    first.current?.focus();
    return () => {
      if (trigger.current instanceof HTMLElement) trigger.current.focus();
    };
  }, [confirm]);

  if (!confirm) return null;
  const name = confirm.projectName.trim() || "Дизайн без названия";
  const revert = confirm.kind === "revert";
  const recover = confirm.kind === "recover";

  return (
    <div className="dialog-backdrop" role="presentation">
      <div
        className="dialog confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            m.resolveConfirm("cancel");
          }
        }}
      >
        <h2 id="confirm-title">{recover ? "Файл проекта повреждён" : revert ? "Вернуть к сохранённой версии?" : `Сохранить изменения в «${name}»?`}</h2>
        <p id="confirm-body" className="muted">
          {recover
            ? "Lilo не может прочитать файл, но копия с предыдущего сохранения в порядке. Открыть её? Перезапись только после сохранения."
            : revert
              ? "Все изменения с последнего сохранения будут потеряны."
              : `Есть несохранённые изменения. Если ${confirm.action} без сохранения, они будут потеряны.`}
        </p>
        <div className="dialog-actions">
          {!revert && !recover && (
            <button className="danger" onClick={() => m.resolveConfirm("discard")}>
              Не сохранять
            </button>
          )}
          <span className="spacer" />
          <button onClick={() => m.resolveConfirm("cancel")} ref={revert || recover ? first : undefined}>
            Отмена
          </button>
          {revert || recover ? (
            <button className="primary" onClick={() => m.resolveConfirm("discard")}>
              {recover ? "Открыть предыдущую копию" : "Вернуть"}
            </button>
          ) : (
            <button className="primary" ref={first} onClick={() => m.resolveConfirm("save")}>
              Сохранить
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
