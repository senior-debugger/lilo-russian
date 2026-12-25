import { Field, Segmented, Toggle } from "../panels/controls";
import { HintScope } from "../guide/Hint";
import { useEditor } from "../state/store";

/** Карточка «разместить по пути»: число копий, интервал, поворот по пути. */
export function MapDialog() {
  const { state, actions } = useEditor();
  const draft = state.mapDraft;
  if (!draft) return null;
  const o = draft.options;
  const hasPath = !!draft.path && draft.path.length >= 2;
  const editing = !!draft.groupId;
  const n = draft.sourceIds.length;
  return (
    <HintScope scope="map">
    <div className="map-dialog" role="dialog" aria-label="Размещение по пути">
      <h3>Размещение по пути</h3>
      {!hasPath ? (
        <p className="muted small">Нарисуйте путь: щёлкайте точки, затем Enter.</p>
      ) : (
        <p className="muted small">{editing ? "Редактирование размещения." : `${n} фигур${n === 1 ? "а" : ""} вдоль пути.`}</p>
      )}
      <Segmented
        label="Размещение"
        value={o.mode}
        options={[
          { id: "count", label: "Количество", help: "Точное число копий, равномерно от конца к концу пути." },
          { id: "spacing", label: "Автозаполнение", help: "Столько копий, сколько поместится с фиксированным интервалом." },
        ]}
        onChange={(mode) => actions.updateMapDraft({ mode })}
      />
      {o.mode === "count" ? (
        <Field label="Копий" value={o.count} min={1} max={60} step={1} onChange={(count) => actions.updateMapDraft({ count: Math.max(1, Math.round(count)) })} />
      ) : (
        <Field label="Интервал" value={o.spacingMm} min={1} max={60} step={0.5} unit="mm" help="Расстояние вдоль пути между копиями." onChange={(spacingMm) => actions.updateMapDraft({ spacingMm: Math.max(0.5, spacingMm) })} />
      )}
      <Toggle label="Поворачивать по пути" checked={o.rotate} onChange={(rotate) => actions.updateMapDraft({ rotate })} help="Каждая копия поворачивается вместе с путём." />
      <Toggle label="Обратное направление" checked={o.reverse} onChange={(reverse) => actions.updateMapDraft({ reverse })} help="Начать с другого конца пути." />
      <div className="button-row">
        <button onClick={() => actions.setMode(state.mode === "pickPath" ? "none" : "pickPath")} aria-pressed={state.mode === "pickPath"}>
          {hasPath ? "Перерисовать путь" : "Нарисовать путь"}
        </button>
      </div>
      <div className="button-row end">
        {editing && draft.groupId && (
          <button onClick={() => actions.detachMap(draft.groupId!)} title="Превратить копии в обычные фигуры">
            Отвязать
          </button>
        )}
        <button onClick={actions.closeMapDraft}>Отмена</button>
        <button className="primary" disabled={!hasPath} onClick={actions.applyMapDraft}>
          Применить
        </button>
      </div>
    </div>
    </HintScope>
  );
}