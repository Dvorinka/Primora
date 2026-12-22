import type { DBForeignKeyEdge } from "@grille/api-client";
import { For, Show, createMemo, createSignal } from "solid-js";

/** Renders tables on a circle with foreign key edges in the Grille palette. */
export function SchemaGraph(props: {
  nodes: string[];
  edges: DBForeignKeyEdge[];
  onPick: (table: string) => void;
}) {
  const width = 760;
  const height = 460;
  const cx = width / 2;
  const cy = height / 2;
  const [hover, setHover] = createSignal<string>();

  const positions = createMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const count = Math.max(1, props.nodes.length);
    const radius = Math.min(195, Math.max(120, count * 18));
    props.nodes.forEach((name, i) => {
      const angle = (i / count) * 2 * Math.PI - Math.PI / 2;
      map.set(name, { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
    });
    return map;
  });

  const adjacent = (edge: DBForeignKeyEdge) => !!hover() && (edge.table === hover() || edge.ref_table === hover());
  const nodeWidth = (name: string) => Math.max(82, name.length * 8 + 22);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} class="schema-graph" role="img" aria-label="Schema graph">
      <defs>
        <marker id="grille-fk-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--soft)" />
        </marker>
      </defs>
      <For each={props.edges}>
        {(edge) => {
          const from = () => positions().get(edge.table);
          const to = () => positions().get(edge.ref_table);
          const path = () => {
            const pa = from();
            const pb = to();
            if (!pa || !pb) return "";
            if (edge.table === edge.ref_table) {
              return `M ${pa.x - 10} ${pa.y - 12} C ${pa.x - 34} ${pa.y - 46} ${pa.x + 34} ${pa.y - 46} ${pa.x + 10} ${pa.y - 12}`;
            }
            const mx = (pa.x + pb.x) / 2;
            const my = (pa.y + pb.y) / 2;
            const bx = mx + (my - cy) * 0.18;
            const by = my - (mx - cx) * 0.18;
            const dx = pb.x - bx;
            const dy = pb.y - by;
            const len = Math.hypot(dx, dy) || 1;
            const ex = pb.x - (dx / len) * (nodeWidth(edge.ref_table) / 2 + 6);
            const ey = pb.y - (dy / len) * 18;
            return `M ${pa.x} ${pa.y} Q ${bx} ${by} ${ex} ${ey}`;
          };
          return (
            <Show when={from() && to()}>
              <path
                d={path()}
                fill="none"
                stroke={adjacent(edge) ? "var(--accent)" : "var(--line)"}
                stroke-width={adjacent(edge) ? 2 : 1.3}
                marker-end="url(#grille-fk-arrow)"
                opacity={hover() && !adjacent(edge) ? 0.2 : 0.95}
              >
                <title>{`${edge.table}.${edge.column} -> ${edge.ref_table}.${edge.ref_column}`}</title>
              </path>
            </Show>
          );
        }}
      </For>
      <For each={props.nodes}>
        {(name) => {
          const pos = () => positions().get(name)!;
          const w = () => nodeWidth(name);
          const hot = () => hover() === name;
          return (
            <g
              transform={`translate(${pos().x - w() / 2}, ${pos().y - 14})`}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHover(name)}
              onMouseLeave={() => setHover(undefined)}
              onClick={() => props.onPick(name)}
            >
              <rect
                width={w()}
                height="28"
                fill={hot() ? "var(--lamp)" : "var(--raised)"}
                stroke={hot() ? "var(--lamp)" : "var(--line)"}
                stroke-width="1"
              />
              <text
                x={w() / 2}
                y="18"
                text-anchor="middle"
                font-size="11"
                font-family="var(--mono)"
                font-weight={hot() ? "700" : "500"}
                fill={hot() ? "var(--on-lamp)" : "var(--text)"}
              >
                {name}
              </text>
            </g>
          );
        }}
      </For>
    </svg>
  );
}
