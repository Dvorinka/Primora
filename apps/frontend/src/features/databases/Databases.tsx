import {
  CreateDBConnectionRequest,
  DatabasesService,
  type DBConnection,
  type DBForeignKeyEdge,
  type DBMDTable,
  type DBObject,
  type DBQueryResponse,
  type DBTransferResponse,
} from "@grille/api-client";
import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { errorMessage } from "../../lib/api";
import { plural } from "../../lib/format";
import { Button, Check, Choice, CopyButton, DeleteButton, Input, Select, Textarea } from "../../ui/controls";
import { IconPlay, IconPlus, IconRefresh } from "../../ui/icons";
import { Empty, Failed, Listing, Loading, PageIntro, Plate, Sheet, SheetForm, Table, Tag } from "../../ui/layout";
import { SchemaGraph } from "./SchemaGraph";

type Tab = "browse" | "query" | "graph" | "transfer" | "console";

const DB_TYPES = Object.values(CreateDBConnectionRequest.db_type);
const sqlish = (dbType?: string) => dbType !== "redis";
const BLANK_CONN = {
  name: "",
  db_type: "postgres",
  host: "",
  port: "",
  database: "",
  username: "",
  password: "",
  ssl: false,
};

function ResultGrid(props: { table: DBMDTable; onRow?: (row: string[]) => void }) {
  return (
    <>
      <Table raw label="Query results" columns={props.table.columns}>
        <For
          each={props.table.rows}
          fallback={
            <tr>
              <td colSpan={Math.max(1, props.table.columns.length)} class="soft">No rows returned.</td>
            </tr>
          }
        >
          {(row) => (
            <tr class={props.onRow ? "pick" : undefined} onClick={() => props.onRow?.(row)}>
              <For each={row}>
                {(cell) => <td class="mono whitespace-nowrap" style="max-width:18rem;overflow:hidden;text-overflow:ellipsis">{cell}</td>}
              </For>
            </tr>
          )}
        </For>
      </Table>
      <Show when={props.table.note}>
        <p class="plate-foot">{props.table.note}</p>
      </Show>
    </>
  );
}

export function Databases() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const status = createFetch(() => projectId, () => api(DatabasesService).getDbxStatus());
  const conns = createFetch(
    () => projectId,
    async (id) => (await api(DatabasesService).listDbConnections({ projectId: id })).items,
    { keep: true },
  );

  const [activeID, setActiveID] = createSignal<string>();
  const [tab, setTab] = createSignal<Tab>("browse");
  const [databases, setDatabases] = createSignal<string[]>([]);
  const [selectedDB, setSelectedDB] = createSignal("");
  const [schemaInput, setSchemaInput] = createSignal("");
  const [appliedSchema, setAppliedSchema] = createSignal("");
  const [tables, setTables] = createSignal<DBObject[] | null>(null);
  const [tablesRaw, setTablesRaw] = createSignal("");
  const [schemaContext, setSchemaContext] = createSignal("");
  const [browseError, setBrowseError] = createSignal("");
  const [browseBusy, setBrowseBusy] = createSignal(false);
  const [described, setDescribed] = createSignal<{ name: string; table?: DBMDTable; raw?: string }>();
  const [edges, setEdges] = createSignal<DBForeignKeyEdge[]>([]);
  const [edgesNote, setEdgesNote] = createSignal("");
  const [graphKey, setGraphKey] = createSignal("");
  const [graphBusy, setGraphBusy] = createSignal(false);

  const [sql, setSql] = createSignal("SELECT 1;");
  const [queryResult, setQueryResult] = createSignal<DBQueryResponse>();
  const [detailRow, setDetailRow] = createSignal<{ columns: string[]; row: string[] }>();

  const [redisCmd, setRedisCmd] = createSignal("");
  const [consoleLog, setConsoleLog] = createSignal<{ cmd: string; out: string }[]>([]);

  const [transfer, setTransfer] = createSignal({ targetId: "", query: "SELECT * FROM users LIMIT 50", targetTable: "", keyPattern: "row:{id}", valueColumn: "", ttlSeconds: "", limit: "100" });
  const [transferResult, setTransferResult] = createSignal<DBTransferResponse>();

  const [addOpen, setAddOpen] = createSignal(false);
  const [form, setForm] = createSignal(BLANK_CONN);

  const active = createMemo(() => {
    const list = conns.data() ?? [];
    return list.find((c) => c.id === activeID()) ?? list[0];
  });
  const otherConns = createMemo(() => (conns.data() ?? []).filter((c) => c.id !== active()?.id));
  const transferTarget = createMemo(() => otherConns().find((c) => c.id === transfer().targetId) ?? otherConns()[0]);

  const loadTables = async (conn: DBConnection, database: string, schema: string) => {
    setBrowseBusy(true);
    setBrowseError("");
    try {
      const [list, ctx] = await Promise.all([
        api(DatabasesService).listDbTables({
          projectId,
          connectionId: conn.id,
          database: database || undefined,
          schema: schema || undefined,
        }),
        api(DatabasesService)
          .getDbSchemaContext({
            projectId,
            connectionId: conn.id,
            database: database || undefined,
            schema: schema || undefined,
          })
          .catch(() => ({ context: "" })),
      ]);
      setTables(list.tables ?? null);
      setTablesRaw(list.raw ?? "");
      setSchemaContext(ctx.context ?? "");
    } catch (cause) {
      setBrowseError(errorMessage(cause, "Could not list tables"));
      setTables(null);
    } finally {
      setBrowseBusy(false);
    }
  };

  let loadedConn = "";
  createEffect(() => {
    const conn = active();
    if (!conn || conn.id === loadedConn) return;
    loadedConn = conn.id;
    setDatabases([]);
    setSelectedDB("");
    setSchemaInput("");
    setAppliedSchema("");
    setTables(null);
    setTablesRaw("");
    setSchemaContext("");
    setDescribed(undefined);
    setQueryResult(undefined);
    setConsoleLog([]);
    setEdges([]);
    setEdgesNote("");
    setGraphKey("");
    setTransferResult(undefined);
    setBrowseError("");
    if (!sqlish(conn.db_type)) {
      setTab("console");
      return;
    }
    setTab("browse");
    setBrowseBusy(true);
    api(DatabasesService)
      .listDbDatabases({ projectId, connectionId: conn.id })
      .then((res) => {
        if (loadedConn !== conn.id) return;
        setDatabases(res.databases);
        const db = conn.database && res.databases.includes(conn.database) ? conn.database : (res.databases[0] ?? conn.database ?? "");
        setSelectedDB(db);
        return loadTables(conn, db, "");
      })
      .catch((cause) => {
        if (loadedConn === conn.id) setBrowseError(errorMessage(cause, "Could not reach this database"));
      })
      .finally(() => {
        if (loadedConn === conn.id) setBrowseBusy(false);
      });
  });

  const describe = async (name: string) => {
    const conn = active();
    if (!conn) return;
    await ws.act(`db-desc-${name}`, "", async () => {
      const res = await api(DatabasesService).describeDbTable({
        projectId,
        connectionId: conn.id,
        table: name,
        database: selectedDB() || undefined,
        schema: appliedSchema() || undefined,
      });
      setDescribed({ name, table: res.table, raw: res.raw });
    });
  };

  const loadGraph = async () => {
    const conn = active();
    if (!conn) return;
    const key = `${conn.id}|${selectedDB()}|${appliedSchema()}`;
    if (graphKey() === key) return;
    setGraphBusy(true);
    setBrowseError("");
    try {
      if (!tables()) await loadTables(conn, selectedDB(), appliedSchema());
      const res = await api(DatabasesService).listDbForeignKeys({
        projectId,
        connectionId: conn.id,
        database: selectedDB() || undefined,
        schema: appliedSchema() || undefined,
      });
      setEdges(res.edges ?? []);
      setEdgesNote(res.note ?? res.raw ?? "");
      setGraphKey(key);
    } catch (cause) {
      setBrowseError(errorMessage(cause, "Could not build the schema graph"));
    } finally {
      setGraphBusy(false);
    }
  };

  const graphNodes = createMemo(() => {
    const names = new Set<string>((tables() ?? []).map((t) => t.name));
    for (const edge of edges()) {
      names.add(edge.table);
      names.add(edge.ref_table);
    }
    return [...names].sort();
  });

  const runQuery = () => {
    const conn = active();
    if (!conn || !sql().trim()) return;
    void ws.act("db-query", "", async () => {
      const res = await api(DatabasesService).executeDbQuery({
        projectId,
        connectionId: conn.id,
        requestBody: { sql: sql(), database: selectedDB() || undefined },
      });
      setQueryResult(res);
    });
  };

  const runRedis = () => {
    const conn = active();
    const cmd = redisCmd().trim();
    if (!conn || !cmd) return;
    void ws.act("db-redis", "", async () => {
      const res = await api(DatabasesService).executeDbRedisCommand({
        projectId,
        connectionId: conn.id,
        requestBody: { command: cmd },
      });
      setConsoleLog((prev) => [{ cmd, out: res.output }, ...prev]);
      setRedisCmd("");
    });
  };

  const runTransfer = () => {
    const conn = active();
    const target = transferTarget();
    if (!conn || !target) return;
    const f = transfer();
    void ws.act("db-transfer", `Transferred rows from ${conn.name} to ${target.name}`, async () => {
      const res = await api(DatabasesService).transferDbRows({
        projectId,
        connectionId: conn.id,
        requestBody: {
          target_connection_id: target.id,
          query: f.query.trim(),
          database: selectedDB() || undefined,
          target_table: sqlish(target.db_type) ? f.targetTable.trim() || undefined : undefined,
          key_pattern: !sqlish(target.db_type) ? f.keyPattern.trim() || undefined : undefined,
          value_column: !sqlish(target.db_type) ? f.valueColumn.trim() || undefined : undefined,
          ttl_seconds: !sqlish(target.db_type) && f.ttlSeconds ? Number(f.ttlSeconds) : undefined,
          limit: f.limit ? Number(f.limit) : undefined,
        },
      });
      setTransferResult(res);
    });
  };

  const testConn = (conn: DBConnection) =>
    ws.act(`db-test-${conn.id}`, "", async () => {
      const res = await api(DatabasesService).testDbConnection({ projectId, connectionId: conn.id });
      if (res.ok) ws.say("done", `${conn.name}: connection OK`);
      else ws.fail(`${conn.name}: ${res.error ?? "connection failed"}`);
    });

  const addConnection = async () => {
    const f = form();
    const ok = await ws.act("db-add", `Added connection ${f.name.trim()}`, () =>
      api(DatabasesService).createDbConnection({
        projectId,
        requestBody: {
          name: f.name.trim(),
          db_type: f.db_type as CreateDBConnectionRequest.db_type,
          host: f.host.trim(),
          port: f.port ? Number(f.port) : undefined,
          database: f.database.trim() || undefined,
          username: f.username.trim() || undefined,
          password: f.password || undefined,
          ssl: f.ssl || undefined,
        },
      }),
    );
    if (!ok) return;
    setAddOpen(false);
    setForm(BLANK_CONN);
    await conns.reload();
  };

  const removeConn = async (conn: DBConnection) => {
    const ok = await ws.act(`db-del-${conn.id}`, `Removed connection ${conn.name}`, () =>
      api(DatabasesService).deleteDbConnection({ projectId, connectionId: conn.id }),
    );
    if (!ok) return;
    loadedConn = "";
    setActiveID(undefined);
    await conns.reload();
  };

  const tabs = () => {
    const conn = active();
    if (!conn) return [];
    if (!sqlish(conn.db_type)) return [{ value: "console" as Tab, label: "Console" }];
    const items: { value: Tab; label: string }[] = [
      { value: "browse", label: "Browse" },
      { value: "query", label: "Query" },
      { value: "graph", label: "Graph" },
    ];
    if (otherConns().length > 0 && ws.canWrite()) items.push({ value: "transfer", label: "Transfer" });
    return items;
  };

  return (
    <>
      <PageIntro
        actions={
          <Show when={ws.canWrite()}>
            <Button tone="primary" onClick={() => setAddOpen(true)}><IconPlus />Add connection</Button>
          </Show>
        }
      >
        Saved database connections run through DBX on the server. Passwords stay sealed server-side and never reach the browser.
      </PageIntro>

      <Show when={status.data() && !status.data()!.available}>
        <div class="failed" role="alert">
          <p>
            DBX is not available: {status.data()!.reason ?? "unknown reason"}.
            <Show when={status.data()!.install}> Install with <code>{status.data()!.install}</code>.</Show>
          </p>
        </div>
      </Show>

      <div class="split">
        <Plate title="Connections">
          <Listing from={conns} empty={<Empty title="No connections yet">Add Postgres, MySQL, SQLite, Redis, or MongoDB.</Empty>}>
            {(items) => (
              <div class="picker">
                <For each={items()}>
                  {(conn) => (
                    <button type="button" aria-current={conn.id === active()?.id ? "true" : undefined} onClick={() => setActiveID(conn.id)}>
                      <span>{conn.name}</span>
                      <Tag tone={conn.is_managed ? "lit" : "plain"}>{conn.db_type}</Tag>
                    </button>
                  )}
                </For>
              </div>
            )}
          </Listing>
        </Plate>

        <Show
          when={active()}
          fallback={
            <Plate>
              <Empty title="Select a connection">Choose a database connection on the left to inspect schemas or run queries.</Empty>
            </Plate>
          }
        >
          {(conn) => (
            <div class="grid gap-4 min-w-0">
              <Plate
                title={
                  <span class="flex items-center gap-2 flex-wrap">
                    {conn().name}
                    <Show when={conn().is_managed}><Tag tone="lit">managed</Tag></Show>
                    <Tag>{conn().db_type}</Tag>
                  </span>
                }
                note={`${conn().host || "local"}${conn().port ? `:${conn().port}` : ""}${conn().database ? ` / ${conn().database}` : ""}`}
                actions={
                  <>
                    <Button small busy={ws.busy(`db-test-${conn().id}`)} onClick={() => void testConn(conn())}>Test</Button>
                    <Show when={!conn().is_managed && ws.canWrite()}>
                      <DeleteButton label={`Delete ${conn().name}`} disabled={ws.busy(`db-del-${conn().id}`)} onConfirm={() => void removeConn(conn())} />
                    </Show>
                  </>
                }
              >
                <div class="plate-body">
                  <Choice
                    tabs
                    label="Database views"
                    value={tab()}
                    options={tabs()}
                    onPick={(next) => {
                      setTab(next);
                      if (next === "graph") void loadGraph();
                    }}
                  />
                </div>
              </Plate>

              <Show when={browseError()}><Failed text={browseError()} retry={() => loadTables(conn(), selectedDB(), appliedSchema())} /></Show>
              <Show when={ws.failure()}><Failed text={ws.failure()} /></Show>

              <Show when={tab() === "browse" && sqlish(conn().db_type)}>
                <Plate
                  title="Tables"
                  actions={
                    <Show when={schemaContext()}>
                      <CopyButton text={schemaContext()} label="Copy schema context">Copy schema</CopyButton>
                    </Show>
                  }
                >
                  <div class="toolbar">
                    <Select
                      label="Database"
                      value={selectedDB()}
                      options={databases().length ? databases() : [conn().database || "default"]}
                      onPick={(db) => {
                        setSelectedDB(db);
                        setDescribed(undefined);
                        void loadTables(conn(), db, appliedSchema());
                      }}
                    />
                    <Input
                      label="Schema"
                      placeholder="default"
                      value={schemaInput()}
                      onInput={(e) => setSchemaInput(e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          setAppliedSchema(schemaInput().trim());
                          setDescribed(undefined);
                          void loadTables(conn(), selectedDB(), schemaInput().trim());
                        }
                      }}
                    />
                    <Button
                      busy={browseBusy()}
                      onClick={() => {
                        setAppliedSchema(schemaInput().trim());
                        setDescribed(undefined);
                        void loadTables(conn(), selectedDB(), schemaInput().trim());
                      }}
                    >
                      <IconRefresh />
                      Refresh
                    </Button>
                  </div>
                  <Show when={!browseBusy()} fallback={<Loading rows={4} />}>
                    <Show
                      when={(tables() ?? []).length > 0}
                      fallback={<Empty title="No tables found">{tablesRaw() || "Pick a database or adjust the schema filter."}</Empty>}
                    >
                      <Table label="Tables" columns={["Name", "Kind"]}>
                        <For each={tables() ?? []}>
                          {(item) => (
                            <tr class="pick" aria-selected={described()?.name === item.name ? "true" : undefined} onClick={() => void describe(item.name)}>
                              <td class="mono name">{item.name}</td>
                              <td class="soft" data-label="Kind">{item.kind}</td>
                            </tr>
                          )}
                        </For>
                      </Table>
                    </Show>
                  </Show>
                </Plate>
                <Show when={described()}>
                  {(desc) => (
                    <Plate title={desc().name} note="Column definitions">
                      <Show when={desc().table} fallback={<div class="plate-body"><pre class="block">{desc().raw || "No column metadata returned."}</pre></div>}>
                        {(table) => <ResultGrid table={table()} />}
                      </Show>
                    </Plate>
                  )}
                </Show>
              </Show>

              <Show when={tab() === "query" && sqlish(conn().db_type)}>
                <Plate title="SQL query" note="Press Ctrl/Cmd + Enter to run. Results are capped at 100 rows.">
                  <div class="plate-body grid gap-3">
                    <Textarea
                      label="SQL"
                      hideLabel
                      class="code"
                      rows={6}
                      spellcheck={false}
                      value={sql()}
                      onInput={(e) => setSql(e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                          e.preventDefault();
                          runQuery();
                        }
                      }}
                    />
                    <div class="actions">
                      <Button tone="primary" busy={ws.busy("db-query")} disabled={!sql().trim()} onClick={runQuery}>
                        <IconPlay />
                        Run query
                      </Button>
                    </div>
                  </div>
                  <Show when={queryResult()}>
                    {(res) => (
                      <Show when={res().table} fallback={<div class="plate-body"><pre class="block">{res().raw || "No result returned."}</pre></div>}>
                        {(table) => <ResultGrid table={table()} onRow={(row) => setDetailRow({ columns: table().columns, row })} />}
                      </Show>
                    )}
                  </Show>
                </Plate>
              </Show>

              <Show when={tab() === "graph" && sqlish(conn().db_type)}>
                <Plate title="Schema graph" note={`${plural(edges().length, "foreign key")}. Click any table to inspect its columns.`}>
                  <div class="plate-body">
                    <Show when={!graphBusy()} fallback={<Loading rows={4} />}>
                      <Show when={graphNodes().length > 0} fallback={<Empty title="No tables in scope">{edgesNote() || "Pick a database under Browse first."}</Empty>}>
                        <SchemaGraph
                          nodes={graphNodes()}
                          edges={edges()}
                          onPick={(table) => {
                            setTab("browse");
                            void describe(table);
                          }}
                        />
                        <Show when={edgesNote()}><p class="hint mt-2">{edgesNote()}</p></Show>
                      </Show>
                    </Show>
                  </div>
                </Plate>
              </Show>

              <Show when={tab() === "transfer" && sqlish(conn().db_type) && transferTarget()}>
                {(target) => (
                  <Plate title="Transfer rows" note="Query this connection and write up to 1,000 rows directly into another saved connection server-side.">
                    <form
                      class="plate-body grid gap-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        runTransfer();
                      }}
                    >
                      <Select
                        label="Destination connection"
                        value={target().id}
                        options={otherConns().map((c) => ({ value: c.id, label: `${c.name} (${c.db_type})` }))}
                        onPick={(targetId) => setTransfer((t) => ({ ...t, targetId }))}
                      />
                      <Textarea
                        label="Source query (SELECT)"
                        class="code"
                        rows={4}
                        required
                        value={transfer().query}
                        onInput={(e) => setTransfer((t) => ({ ...t, query: e.currentTarget.value }))}
                      />
                      <Show
                        when={sqlish(target().db_type)}
                        fallback={
                          <div class="halves">
                            <Input label="Redis key pattern" class="code" hint="Use {column} placeholders." required value={transfer().keyPattern} onInput={(e) => setTransfer((t) => ({ ...t, keyPattern: e.currentTarget.value }))} />
                            <Input label="Value column (optional)" class="code" hint="Blank stores the whole row as JSON." value={transfer().valueColumn} onInput={(e) => setTransfer((t) => ({ ...t, valueColumn: e.currentTarget.value }))} />
                            <Input label="TTL seconds (optional)" type="number" min={1} value={transfer().ttlSeconds} onInput={(e) => setTransfer((t) => ({ ...t, ttlSeconds: e.currentTarget.value }))} />
                          </div>
                        }
                      >
                        <Input label="Target table" class="code" placeholder="analytics.user_snapshot" required value={transfer().targetTable} onInput={(e) => setTransfer((t) => ({ ...t, targetTable: e.currentTarget.value }))} />
                      </Show>
                      <Input label="Row limit" type="number" min={1} max={1000} value={transfer().limit} onInput={(e) => setTransfer((t) => ({ ...t, limit: e.currentTarget.value }))} />
                      <div class="actions">
                        <Button tone="primary" type="submit" busy={ws.busy("db-transfer")}>Transfer rows</Button>
                      </div>
                      <Show when={transferResult()}>
                        {(res) => (
                          <div class="notice">
                            <p>
                              Moved <b>{plural(res().transferred, "row")}</b> from <code>{res().source}</code> to <code>{res().target}</code>
                              {res().truncated ? " (truncated at limit)." : "."}
                            </p>
                          </div>
                        )}
                      </Show>
                    </form>
                  </Plate>
                )}
              </Show>

              <Show when={tab() === "console" || !sqlish(conn().db_type)}>
                <Plate title="Redis console" note="Run commands directly against the saved cache connection.">
                  <form
                    class="toolbar"
                    onSubmit={(e) => {
                      e.preventDefault();
                      runRedis();
                    }}
                  >
                    <Input label="Command" hideLabel class="code" placeholder="PING, INFO, GET key" value={redisCmd()} onInput={(e) => setRedisCmd(e.currentTarget.value)} />
                    <Button tone="primary" type="submit" busy={ws.busy("db-redis")} disabled={!redisCmd().trim()}>
                      <IconPlay />
                      Run
                    </Button>
                  </form>
                  <div class="plate-body grid gap-3">
                    <For each={consoleLog()} fallback={<p class="soft">Run a command to see output here.</p>}>
                      {(entry) => (
                        <div class="grid gap-1">
                          <code class="font-semibold">$ {entry.cmd}</code>
                          <pre class="block">{entry.out}</pre>
                        </div>
                      )}
                    </For>
                  </div>
                </Plate>
              </Show>
            </div>
          )}
        </Show>
      </div>

      <Sheet open={!!detailRow()} onClose={() => setDetailRow(undefined)} title="Row detail" wide>
        <Show when={detailRow()}>
          {(row) => (
            <Table label="Row columns" columns={["Column", "Value"]}>
              <For each={row().columns}>
                {(col, i) => (
                  <tr>
                    <td class="mono soft">{col}</td>
                    <td class="mono whitespace-pre-wrap" data-label={col}>{row().row[i()]}</td>
                  </tr>
                )}
              </For>
            </Table>
          )}
        </Show>
      </Sheet>

      <Sheet open={addOpen()} onClose={() => setAddOpen(false)} title="Add connection" note="Credentials are encrypted server-side and never returned.">
        <SheetForm submit="Add connection" busy={ws.busy("db-add")} disabled={!form().name.trim() || !form().host.trim()} onSubmit={() => void addConnection()} onCancel={() => setAddOpen(false)}>
          <Input label="Name" placeholder="analytics-replica" required value={form().name} onInput={(e) => setForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Select label="Type" value={form().db_type} options={DB_TYPES} onPick={(db_type) => setForm((f) => ({ ...f, db_type }))} />
          <div class="halves">
            <Input
              label={form().db_type === "sqlite" ? "File path" : "Host"}
              placeholder={form().db_type === "sqlite" ? "/data/app.db" : "db.internal"}
              required
              value={form().host}
              onInput={(e) => setForm((f) => ({ ...f, host: e.currentTarget.value }))}
            />
            <Input label="Port" inputmode="numeric" placeholder="5432" value={form().port} onInput={(e) => setForm((f) => ({ ...f, port: e.currentTarget.value }))} />
          </div>
          <div class="halves">
            <Input label="Database" value={form().database} onInput={(e) => setForm((f) => ({ ...f, database: e.currentTarget.value }))} />
            <Input label="Username" value={form().username} onInput={(e) => setForm((f) => ({ ...f, username: e.currentTarget.value }))} />
          </div>
          <Input label="Password" type="password" value={form().password} onInput={(e) => setForm((f) => ({ ...f, password: e.currentTarget.value }))} />
          <Check label="Require SSL" checked={form().ssl} onChange={(ssl) => setForm((f) => ({ ...f, ssl }))} />
        </SheetForm>
      </Sheet>
    </>
  );
}
